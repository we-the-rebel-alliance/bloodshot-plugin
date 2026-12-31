import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { after, test } from "node:test"
import { handlersFor } from "../../src/handlers/index.ts"
import { manifest } from "../../src/manifest.ts"
import { studio, type Data } from "../../src/provider/runner.ts"
import { run } from "../support/handlers.ts"

const binaryPath = process.env.BLOODSHOT_BIN
if (!binaryPath) throw new Error("Set BLOODSHOT_BIN to the 0.1.1 executable. Native tests never skip.")
const root = mkdtempSync(join(tmpdir(), "bloodshot-real-"))
after(() => rmSync(root, { force: true, recursive: true }))
mkdirSync(join(root, "cuts"))
const bin = dirname(binaryPath)
const media = process.env.FFMPEG_DIR ?? bin
const env = { PATH: `${media}:/usr/bin:/bin`, LD_LIBRARY_PATH: resolve(bin, "../lib") }
function generate(...args: string[]) {
  execFileSync("ffmpeg", ["-v", "error", "-f", "lavfi", ...args], { cwd: root, env, timeout: 20000 })
}
generate("-i", "testsrc2=size=320x180:rate=24:duration=2", "-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo:d=2", "-c:v", "libx264", "-c:a", "aac", "take one.mp4")
generate("-i", "testsrc2=size=320x180:rate=24:duration=1", "-c:v", "libx264", "two.mov")
generate("-i", "anullsrc=r=48000:cl=stereo:d=2", "quiet.wav")
generate("-i", "color=c=black:s=320x180:d=1", "-frames:v", "1", "black.png")
generate("-i", "color=c=blue:s=320x180:d=1", "-frames:v", "1", "blue.jpg")
const handlers = handlersFor(root, studio({ binaryPath, mediaBinDir: media }), "2.6.7")
const called = new Set<string>()
const video = "take one.mp4"
const file = "cuts/film.json"
const source = readFileSync(join(root, video))
const project = {
  clips: [{ file: video, duration: 12, start: 5 }, { file: "two.mov", duration: 12, start: 4, marker: "join" }],
  rate: "24", width: 320, height: 180, output: file,
}

async function report(method: string, input: Data) {
  called.add(method)
  const answer = await run(handlers, method, input) as { trust: string; report: Data }
  assert.equal(answer.trust, "untrusted")
  assert.ok(!JSON.stringify(answer).includes(root))
  return answer.report
}

async function save(method: string, input: Data & { output: string }) {
  const path = join(root, input.output)
  const plan = await run(handlers, `plan_${method}`, input)
  called.add(`plan_${method}`)
  assert.equal(existsSync(path), false)
  const saved = await run(handlers, method, { planId: "native" }, { plan }) as { trust: string; output: { result: Data } }
  called.add(method)
  assert.equal(saved.trust, "untrusted")
  const bytes = readFileSync(path)
  assert.equal(saved.output.result.bytes, bytes.length)
  assert.equal(saved.output.result.sha256, createHash("sha256").update(bytes).digest("hex"))
  return saved.output.result
}

test("release binary, shared libraries and codecs", async () => {
  called.add("status")
  const status = await run(handlers, "status", {}) as Data
  assert.equal(status.state, "ready", String(status.nextStep))
})
test("probe MP4, MOV, PNG, JPEG and WAV in one call", async () => {
  const { sources } = await report("media", { files: [video, "two.mov", "black.png", "blue.jpg", "quiet.wav"] })
  assert.ok(Array.isArray(sources))
  assert.equal(sources.length, 5)
  assert.equal(sources[0].frames, 48)
  assert.equal(sources[0].path, video)
  assert.equal(sources[4].audio, true)
})
test("landmarks and motion over half-open ranges", async () => {
  const marks = await report("landmarks", { file: video, rate: "24", from: 0, to: 24 })
  assert.equal(marks.end, 24)
  assert.equal(marks.peak, 0)
  assert.equal((await report("landmarks", { file: "quiet.wav", rate: "24" })).end, 48)
  for (const model of ["translation", "similarity", "affine", "homography"]) {
    const motion = await report("track", { file: video, from: 0, to: 6, roi: [20, 10, 140, 130], model })
    assert.ok(Array.isArray(motion.frames))
    assert.equal(motion.frames.length, 6)
    assert.equal(motion.model, model)
  }
})
test("edit, reopen in Bloodshot, check the exact cut boundary and validate", async () => {
  assert.equal((await save("project", project)).frames, 24)
  const reopened = JSON.parse(execFileSync(binaryPath, ["project", "inspect", file], { env, cwd: root, encoding: "utf8" }))
  assert.equal(reopened.project.media.src1, "../take one.mp4")
  assert.equal(reopened.markers.join, 12)
  assert.equal((await report("inspect", { file, mode: "validate" })).frames, 24)
  for (const [frame, expect] of [[11, "clip1"], [12, "clip2"]]) {
    const { active } = await report("inspect", { file, frame })
    assert.ok(Array.isArray(active))
    assert.equal(active[0].id, expect)
  }
  assert.equal((await report("inspect", { file, mode: "loudness" })).stage, "pre_encode")
})
test("compare a revised start and report dirty frames", async () => {
  const after = "v2.json"
  await save("project", { ...project, output: after, clips: [{ file: video, start: 10, duration: 24 }] })
  const { changes } = await report("diff", { before: file, after })
  assert.ok((changes as Data).dirty)
})
test("render and independently decode a range across the edit", async () => {
  const output = "range.mp4"
  const result = await save("render", { file, from: 6, to: 18, output })
  assert.equal(result.frames, 12)
  const count = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v:0", "-count_frames", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", output], { env, cwd: root, encoding: "utf8" })
  assert.equal(count.trim(), "12")
  assert.equal((await save("render", { file, output: "all.mp4" })).frames, 24)
})
test("inspect still pixels and compare the two sides of the cut", async () => {
  for (const frame of [11, 12]) await save("render", { file, frame, output: `${frame}.png` })
  assert.equal((await report("image_stats", { file: "11.png", rect: [1, 2, 20, 24] })).pixels, 480)
  assert.equal((await report("image_stats", { file: "blue.jpg" })).path, "blue.jpg")
  assert.equal((await report("compare", { reference: "11.png", candidate: "11.png" })).mae, 0)
  assert.ok(Number((await report("compare", { reference: "11.png", candidate: "12.png" })).mae) > 0)
})
test("make automatic, selected and image-list sheets", async () => {
  assert.equal((await save("sheet", { files: [video], count: 6, output: "a.png" })).tiles, 6)
  assert.equal((await save("sheet", { files: ["two.mov"], frames: [0, 9, 14], output: "b.png" })).tiles, 3)
  assert.equal((await save("sheet", { files: ["black.png", "blue.jpg"], output: "c.png" })).tiles, 2)
})
test("failed picture and audio checks return evidence, including nonzero exits", async () => {
  const frames = Array(36).fill("black.png")
  const check = await report("qa", { frames, fps: 24, seam: true, flicker: true, strictHealth: true, audio: "quiet.wav" })
  assert.equal(check.passed, false)
  assert.equal((check.picture as Data).black_head_frames, 36)
  assert.equal((check.audio as Data).sample_rate, 48000)
  assert.ok(check.seam && check.flicker)
  assert.equal((await report("qa", { audio: "quiet.wav" })).passed, false)
  assert.ok((await report("qa", { frames: ["black.png", "blue.jpg"], fps: 24 })).picture)
})
test("an out-of-bounds trim leaves no project and all methods were exercised", async () => {
  const invalid = { ...project, clips: [{ file: video, duration: 200 }], output: "invalid.json" }
  await assert.rejects(save("project", invalid), /trim exceeds/)
  assert.equal(existsSync(join(root, invalid.output)), false)
  assert.deepEqual(readFileSync(join(root, video)), source)
  assert.deepEqual([...called].sort(), Object.keys(manifest.methods).sort())
})
