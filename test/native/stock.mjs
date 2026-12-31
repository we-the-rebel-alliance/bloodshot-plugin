/** Test the packed entry in an isolated stock OpenCode server, including commit replay. */
import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

const root = resolve(import.meta.dirname, "../..")
const tmp = mkdtempSync(join(tmpdir(), "bloodshot-stock-"))
const work = join(tmp, "work")
const location = { directory: work }
const binaryPath = process.env.BLOODSHOT_BIN
assert.ok(binaryPath)
const mediaBinDir = process.env.FFMPEG_DIR ?? dirname(binaryPath)
const env = { PATH: `${mediaBinDir}:/usr/bin:/bin`, LD_LIBRARY_PATH: resolve(dirname(binaryPath), "../lib") }
const pkg = JSON.parse(readFileSync(join(root, "package.json")))
const version = JSON.parse(readFileSync(join(root, "node_modules/@opencode/server/package.json"))).version
assert.equal(version, pkg.capabilities.plugin.host.opencode)

async function exercise(client) {
  const { id: sessionID } = await client.session.create({ location, agent: "build" })
  let entry
  for (let i = 0; i < 100; i++) {
    entry = (await client.plugin.list({ location })).data.find(x => x.id === "bloodshot" || x.state.status === "failed")
    if (entry?.state.status === "failed" || entry?.state.status === "active") break
    await delay(100)
  }
  assert.equal(entry?.state.status, "active", entry?.state.error)
  assert.equal(entry.id, "bloodshot")
  const methods = new Set()
  const rpc = async (method, input = {}) => {
    const answer = (await client.rpc.call({ rpcID: "bloodshot", method, location, input: { sessionID, input } })).output
    assert.ok(answer && answer.type !== "failed", JSON.stringify(answer)?.slice(0, 320))
    methods.add(method)
    return answer
  }
  const status = await rpc("status")
  assert.equal(status.version, pkg.version)
  assert.equal(status.host.version, version)
  assert.equal(status.state, "ready", status.nextStep)
  const skill = (await client.skill.list({ location })).data.find(s => s.id === "bloodshot")
  assert.ok(skill?.content.includes("tools.bloodshot.plan_render"))
  async function save(name, args) {
    const path = join(work, args.output)
    const { planId, changes, payload } = await rpc(`plan_${name}`, args)
    assert.ok(planId && changes.length)
    assert.equal(payload, undefined)
    assert.equal(existsSync(path), false)
    const commit = await rpc(name, { planId })
    assert.equal(commit.trust, "untrusted")
    const first = statSync(path, { bigint: true })
    assert.deepEqual(await rpc(name, { planId }), commit)
    assert.equal(first.ctimeNs, statSync(path, { bigint: true }).ctimeNs)
  }
  const file = "sample.mp4"
  const clips = [{ file, duration: 12 }, { file, start: 24, duration: 12, marker: "cut" }]
  const project = { clips, rate: "24", width: 320, height: 180, output: "edit.json" }
  const source = readFileSync(join(work, file))
  await save("project", project)
  await save("project", { ...project, clips: [{ file, duration: 18 }], output: "short.json" })
  await save("render", { file: "edit.json", output: "review.mp4" })
  await save("render", { file: "edit.json", frame: 12, output: "join.png" })
  await save("sheet", { files: ["review.mp4"], frames: [0, 11, 12, 23], columns: 2, output: "picks.png" })
  await save("sheet", { files: ["join.png", "blue.jpg"], output: "mixed.png" })
  for (const [name, args, check] of [
    ["media", { files: ["review.mp4"] }, r => r.sources[0].frames === 24],
    ["landmarks", { file, rate: "24" }, r => r.end === 48],
    ["track", { file, to: 5, roi: [20, 10, 140, 130] }, r => r.frames.length === 5],
    ["inspect", { file: "edit.json", frame: 12 }, r => r.active[0].id === "clip2"],
    ["diff", { before: "edit.json", after: "short.json" }, r => r.changes.removed[0] === "clip2"],
    ["qa", { audio: "sound.wav" }, r => r.passed === false],
    ["compare", { reference: "join.png", candidate: "join.png" }, r => r.mae === 0],
    ["image_stats", { file: "join.png" }, r => r.pixels === 57600],
  ]) {
    const answer = await rpc(name, args)
    assert.equal(answer.trust, "untrusted")
    assert.ok(check(answer.report), name)
  }
  assert.deepEqual(readFileSync(join(work, file)), source)
  assert.deepEqual([...methods].sort(), Object.keys(pkg.capabilities.methods).sort())
  console.log(`OpenCode ${version}: ${methods.size} methods, six preview/save/replay flows, source unchanged`)
}

try {
  const [{ filename }] = JSON.parse(execFileSync("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", tmp], { cwd: root }))
  execFileSync("tar", ["-xzf", join(tmp, filename), "-C", tmp])
  // Node's local-directory loader resolves the host API from the installed package's ancestors.
  // Expose only the host's public plugin module, leaving the unpacked files untouched.
  const scope = join(tmp, "node_modules/@opencode")
  mkdirSync(scope, { recursive: true })
  symlinkSync(join(root, "node_modules/@opencode/plugin"), join(scope, "plugin"), "dir")
  const dirs = { HOME: tmp, XDG_CONFIG_HOME: join(tmp, "config"), XDG_CACHE_HOME: join(tmp, "cache"), XDG_DATA_HOME: join(tmp, "data"),
    XDG_STATE_HOME: join(tmp, "state"), XDG_RUNTIME_DIR: join(tmp, "run"), TMPDIR: join(tmp, "tmp") }
  Object.assign(process.env, dirs)
  for (const dir of [...Object.values(dirs), work]) mkdirSync(dir, { recursive: true, mode: 0o700 })
  const generate = (...args) => execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", ...args], { cwd: work, env })
  generate("-i", "testsrc2=size=320x180:rate=24:duration=2", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo:d=2", "-c:v", "libx264", "-c:a", "aac", "sample.mp4")
  generate("-i", "anullsrc=r=48000:cl=stereo:d=2", "sound.wav")
  generate("-i", "color=c=blue:s=320x180:d=1", "-frames:v", "1", "blue.jpg")
  const plugins = [{ package: join(tmp, "package"), options: { binaryPath, mediaBinDir } }]
  const { make } = await import("@opencode/server/fetch")
  const { OpenCode } = await import("@opencode/client/promise")
  const { Effect, Logger } = await import("effect")
  const program = Effect.gen(function* () {
    const handler = yield* make({
      app: { version },
      config: { directory: dirs.XDG_CONFIG_HOME, project: false, claude: false, content: JSON.stringify({ plugins }) },
      database: { path: join(tmp, "check.db") }, models: { fetch: false }, fs: { filewatcher: false },
    })
    const client = OpenCode.make({ baseUrl: "http://opencode.test", fetch: (x, y) => handler(x instanceof Request ? x : new Request(x, y)) })
    yield* Effect.promise(() => exercise(client))
  })
  await Effect.runPromise(program.pipe(Effect.scoped, Effect.provide(Logger.layer([Logger.make(() => {})]))))
} finally {
  rmSync(tmp, { recursive: true, force: true })
}
