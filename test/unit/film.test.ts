import assert from "node:assert/strict"
import { existsSync, mkdirSync, readdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { handlersFor } from "../../src/handlers/index.ts"
import { manifest } from "../../src/manifest.ts"
import { execute, studio, type Data, type Studio } from "../../src/provider/runner.ts"
import { cut } from "../../src/provider/timeline.ts"
import { createTempWorkspace, fake, movie, picture, run, scenarios } from "../support/handlers.ts"

function setup(t: TestContext, cli: Studio = fake) {
  const ws = createTempWorkspace()
  t.after(ws.cleanup)
  const handlers = handlersFor(ws.dir, cli, "2.6.7")
  const path = (file: string) => join(ws.dir, file)
  const invoke = async (method: string, input: Data, plan?: unknown) => await run(handlers, method, input, { plan }) as Data
  return { ...ws, path, invoke, handlers }
}

const request = { ...scenarios[0]?.input, output: "cut.json" }
const sheet = { files: ["sample.mp4"], count: 2, output: "proof.png" }

test("the manifest, action links and handlers agree, without credentials or runtime npm dependencies", t => {
  const { handlers } = setup(t)
  const pkg = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8"))
  assert.equal(pkg.dependencies, undefined)
  assert.deepEqual(Object.keys(handlers).sort(), Object.keys(manifest.methods).sort())
  assert.deepEqual(manifest.actions.map(a => a.id), scenarios.map(a => a.id))
  assert.deepEqual(manifest.sources, [])
  for (const item of manifest.actions) {
    assert.deepEqual(handlers[item.preview]?.input, item.input)
    assert.equal(manifest.methods[item.commit]?.commits, item.preview)
    assert.deepEqual(item.effects, ["local"])
  }
})

test("a missing or incorrect runtime reports an actionable status without running it", async t => {
  for (const binaryPath of ["/path/absent", process.execPath, "relative"]) {
    const { invoke } = setup(t, studio({ binaryPath }))
    const status = await invoke("status", {})
    assert.equal(status.state, "error")
    assert.match(String(status.nextStep), /Bloodshot|absolute/)
    assert.deepEqual(status.accounts, [])
  }
})

test("planning makes no destination and does not start the renderer", async t => {
  const { invoke, dir } = setup(t, { ...fake, async run() { throw new Error("unexpected run") } })
  const result = await invoke("plan_project", request)
  assert.match(JSON.stringify(result.changes), /clip1.*sample.mp4.*0,12/)
  assert.deepEqual(readdirSync(dir), ["sample.mp4"])
  assert.equal(result.trust, "untrusted")
})

test("commit needs the matching stored plan", async t => {
  const { invoke } = setup(t)
  for (const plan of [null, {}, { method: "sheet", payload: {} }, await invoke("plan_project", request)]) {
    await assert.rejects(invoke("sheet", { planId: "x" }, plan), /PLAN_INVALID/)
  }
})

test("a same-size edit to media after preview prevents publishing", async t => {
  const { invoke, path } = setup(t)
  const plan = await invoke("plan_project", request)
  const different = Buffer.from(movie)
  different.writeUInt8(1, different.length - 1)
  writeFileSync(path("sample.mp4"), different)
  await assert.rejects(invoke("project", {}, plan), /PLAN_INVALID/)
  assert.equal(existsSync(path("cut.json")), false)
})

test("a media change during a commit prevents publishing", async t => {
  const { invoke, path } = setup(t, { ...fake, async run(...args) {
    writeFileSync(path("sample.mp4"), Buffer.concat([movie, movie]))
    return fake.run(...args)
  } })
  await assert.rejects(invoke("project", {}, await invoke("plan_project", request)), /PLAN_INVALID/)
  assert.equal(existsSync(path("cut.json")), false)
})

test("hash both the submitted timeline and the referenced movie", async t => {
  for (const file of ["cut.json", "sample.mp4"]) {
    const { invoke, path } = setup(t)
    await invoke("project", {}, await invoke("plan_project", request))
    const plan = await invoke("plan_render", { file: "cut.json", output: "review.mp4" })
    writeFileSync(path(file), " ", { flag: "a" })
    await assert.rejects(invoke("render", {}, plan), /PLAN_INVALID/)
    assert.equal(existsSync(path("review.mp4")), false)
  }
})

test("invalid outputs and files that appear after planning are never replaced", async t => {
  const { invoke, path } = setup(t)
  const plan = await invoke("plan_sheet", sheet)
  writeFileSync(path("proof.png"), "keep")
  await assert.rejects(invoke("sheet", {}, plan), /INPUT_INVALID/)
  assert.equal(readFileSync(path("proof.png"), "utf8"), "keep")
  for (const output of ["proof.png", "out.mov", ".git/a.png", "../a.png", "file:x.png", "missing/a.png", "/a.png"]) {
    await assert.rejects(invoke("plan_sheet", { ...sheet, output }), /INPUT_INVALID/)
  }
})

test("two writers racing for one name can publish only one complete file", async t => {
  const { invoke, path } = setup(t)
  const plan = await invoke("plan_sheet", sheet)
  const saved = await Promise.allSettled([invoke("sheet", {}, plan), invoke("sheet", {}, plan)])
  assert.equal(saved.filter(entry => entry.status === "fulfilled").length, 1)
  assert.deepEqual(readFileSync(path("proof.png")), picture)
})

test("refuse links at leaves and directories, including dangling outputs", async t => {
  const { invoke, path } = setup(t)
  mkdirSync(path("real"))
  symlinkSync(path("real"), path("link"))
  symlinkSync(path("absent"), path("dangling.png"))
  symlinkSync(path("sample.mp4"), path("linked.mp4"))
  await assert.rejects(invoke("media", { files: ["linked.mp4"] }), /INPUT_INVALID/)
  for (const output of ["link/out.png", "dangling.png"]) await assert.rejects(invoke("plan_sheet", { ...sheet, output }), /INPUT_INVALID/)
})

test("reject remote references, unsupported project fields, extra layers and malformed sources", async t => {
  const { invoke, path } = setup(t)
  const doc = cut(request, "cut.json")
  for (const fields of [
    { media: { src1: "../sample.mp4" } }, { media: { src1: "https://example.test/a.mp4" } },
    { media: { src1: "/sample.mp4" } }, { media: { src1: "take.json" } }, { version: 2 },
    { size: [45, 70] }, { generators: {} }, { clips: [{ ...doc.clips[0], track: 1 }] },
    { markers: { hit: 12 } }, { rate: "auto" }, { clips: [doc.clips[0], doc.clips[0]] },
  ]) {
    writeFileSync(path("cut.json"), JSON.stringify({ ...doc, ...fields }))
    await assert.rejects(invoke("inspect", { file: "cut.json" }), /INPUT_INVALID/)
  }
  writeFileSync(path("bad.mp4"), "unrecognised file")
  await assert.rejects(invoke("media", { files: ["bad.mp4"] }), /INPUT_INVALID/)
})

test("bad ranges, QA combinations and ambiguous selectors fail before rendering", async t => {
  const { invoke, path } = setup(t)
  writeFileSync(path("cut.json"), JSON.stringify(cut(request, "cut.json")))
  writeFileSync(path("a.png"), picture)
  for (const [name, params] of [
    ["plan_project", { ...request, width: 41 }],
    ["plan_project", { ...request, clips: [{ file: "sample.mp4", marker: "x", duration: 1 }, { file: "sample.mp4", marker: "x", duration: 2 }] }],
    ["plan_sheet", { ...sheet, frames: [2] }], ["plan_sheet", { ...sheet, files: ["a.png"] }],
    ["plan_sheet", { ...sheet, files: ["sample.mp4", "a.png"] }],
    ["plan_render", { file: "cut.json", output: "a.mp4", to: 13 }],
    ["plan_render", { file: "cut.json", output: "still.png", frame: 12 }],
    ["plan_render", { file: "cut.json", output: "a.mp4", frame: 0 }],
    ["inspect", { file: "cut.json", mode: "validate", frame: 1 }],
    ["qa", { frames: ["a.png", "a.png"] }], ["qa", {}],
    ["qa", { frames: ["a.png"], fps: 24 }], ["qa", { frames: Array(241).fill("a.png"), fps: 24 }],
    ["media", { files: Array(17).fill("sample.mp4") }],
    ["image_stats", { file: "a.png", rect: [1, 1, 0, 0] }],
    ["track", { file: "sample.mp4", to: 241, roi: [1, 1, 2, 2] }],
  ] as const) await assert.rejects(invoke(name, params), /INPUT_INVALID/)
})

test("failed, partial or malformed output leaves no destination", async t => {
  for (const content of ["", "not a PNG"]) {
    const { invoke, path, dir } = setup(t, { ...fake, async run(args, cwd) {
      const report = await fake.run(args, cwd, new AbortController().signal)
      writeFileSync(join(cwd, "out.png"), content)
      return report
    } })
    await assert.rejects(invoke("sheet", {}, await invoke("plan_sheet", sheet)))
    assert.equal(existsSync(path("proof.png")), false)
    assert.deepEqual(readdirSync(dir), ["sample.mp4"])
  }
})

test("cancellation after a native job finishes prevents publication and removes scratch files", async t => {
  const ctrl = new AbortController()
  const { dir, handlers, invoke } = setup(t, { ...fake, async run(...args) {
    const report = await fake.run(...args)
    if (args[0][0] === "image") ctrl.abort()
    return report
  } })
  const plan = await invoke("plan_sheet", sheet)
  await assert.rejects(run(handlers, "sheet", {}, { plan, signal: ctrl.signal }), /cancelled/)
  assert.deepEqual(readdirSync(dir), ["sample.mp4"])
})

test("mismatched render readback refuses the new file", async t => {
  for (const fields of [{ frames: 11 }, { width: 640 }, { video_codec: "hevc" }]) {
    const { invoke, path } = setup(t, { ...fake, async run(...args) {
      if (args[0][1] === "probe") return { sources: [{ width: 320, height: 180, frames: 12, video_codec: "h264", ...fields }] }
      return fake.run(...args)
    } })
    await invoke("project", {}, await invoke("plan_project", request))
    const plan = await invoke("plan_render", { file: "cut.json", output: "review.mp4" })
    await assert.rejects(invoke("render", {}, plan), /did not match the preview/)
    assert.equal(existsSync(path("review.mp4")), false)
  }
})

test("the child process is bounded by time, output and cancellation", async () => {
  for (const script of ["setInterval(()=>{},1000)", "process.stdout.write('a'.repeat(2200000))", "process.stderr.write('a'.repeat(2200000))"]) {
    await assert.rejects(execute(process.execPath, ["-e", script], "/", {}, 500, new AbortController().signal), /limit/)
  }
  const ctrl = new AbortController()
  const call = execute(process.execPath, ["-e", "setInterval(()=>{},1000)"], "/", {}, 5000, ctrl.signal)
  ctrl.abort()
  await assert.rejects(call, /stopped/)
})
