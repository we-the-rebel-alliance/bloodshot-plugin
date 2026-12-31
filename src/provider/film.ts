import { link, writeFile } from "node:fs/promises"
import { basename, extname, join } from "node:path"
import { IMAGE, local, stale, VIDEO, type Job } from "../workspace.ts"
import { invalid, unavailable, type Data, type Studio } from "./runner.ts"
import { cut, integer, rate, timeline } from "./timeline.ts"

async function pictures(job: Job, cli: Studio, names: string[]) {
  const mapped = new Map<string, string>()
  for (const name of names) {
    if (mapped.has(name) || extname(name) === ".png") continue
    const png = `${name}.png`
    await cli.decodeJpeg(name, png, job.dir, job.signal)
    mapped.set(name, png)
  }
  return names.map(name => mapped.get(name) ?? name)
}

function range(input: Data) {
  const start = integer(input.from ?? 0)
  const end = integer(input.to, start + 1)
  return { start, end, flags: ["--from", String(start), "--to", String(end)] }
}

function rect(value: unknown) {
  if (!Array.isArray(value) || value.length !== 4) invalid("Supply x, y, width and height in pixels.")
  return value.map((v, i) => integer(v, i < 2 ? 0 : 1, 65535)).join(",")
}

export async function read(job: Job, cli: Studio, method: string, input: Data) {
  const run = async (...args: string[]) => job.report(await cli.run(args, job.dir, job.signal))
  switch (method) {
    case "media": {
      if (!Array.isArray(input.files) || input.files.length > 16) invalid("Probe 1 to 16 files.")
      return run("project", "probe", ...await job.list(input.files, [...VIDEO, ...IMAGE, ".wav"]))
    }
    case "landmarks": {
      const file = await job.stage(input.file, [...VIDEO, ".wav"])
      const flags = input.from === undefined && input.to === undefined ? [] : range(input).flags
      return run("project", "landmarks", file, "--rate", rate(input.rate), ...flags)
    }
    case "track": {
      const { start, end, flags } = range(input)
      if (end - start > 240) invalid("Track at most 240 frames per call.")
      const model = String(input.model ?? "similarity")
      if (!["translation", "similarity", "affine", "homography"].includes(model)) invalid("Unknown tracking model.")
      return run("track", "--input", await job.stage(input.file, VIDEO), ...flags, "--roi", rect(input.roi), "--model", model)
    }
    case "inspect": {
      const mode = input.mode ?? "inspect"
      const { staged, length } = await timeline(job, local(input.file, [".json"]), "cut")
      if (mode === "inspect") return run("project", mode, staged, ...(input.frame === undefined ? [] : ["--at", `f${integer(input.frame, 0, length - 1)}`]))
      if (input.frame !== undefined || (mode !== "validate" && mode !== "loudness")) invalid("Use frame only with mode inspect.")
      return run("project", mode, staged)
    }
    case "diff": {
      const a = await timeline(job, local(input.before, [".json"]), "before")
      const b = await timeline(job, local(input.after, [".json"]), "after")
      return run("project", "diff", a.staged, b.staged, "--compact")
    }
    case "qa": {
      const flags = ["qa", "--json"]
      if (input.audio) flags.push("--audio", await job.stage(input.audio, [".wav"]))
      if (input.frames) {
        if (!Array.isArray(input.frames) || input.frames.length < 2 || input.frames.length > 240) invalid("Check 2 to 240 ordered pictures.")
        const fps = input.fps
        if (typeof fps !== "number" || !Number.isFinite(fps) || fps < 1 || fps > 240) invalid("Supply the real frame rate for picture QA.")
        const frames = await pictures(job, cli, await job.list(input.frames, IMAGE))
        if (input.seam) flags.push("--seam")
        if (input.flicker) flags.push("--flicker")
        if (input.strictHealth) flags.push("--strict-health")
        flags.push("--fps", String(fps), ...frames)
      } else if (!input.audio || [input.seam, input.flicker, input.strictHealth, input.fps].some(x => x !== undefined)) {
        invalid("Supply WAV audio, or ordered frames with fps for picture checks.")
      }
      return run(...flags)
    }
    case "image_stats": {
      const files = await pictures(job, cli, [await job.stage(input.file, IMAGE)])
      return { ...await run("image", "probe", ...files, ...(!input.rect ? [] : ["--rect", rect(input.rect)]), "--json"), path: input.file }
    }
    case "compare": return run("measure", "compare", ...await pictures(job, cli, await job.list([input.reference, input.candidate], IMAGE)), "--json")
    default: invalid("Unknown inspection.")
  }
}

function sheet(input: Data, files: string[]) {
  const movie = VIDEO.includes(extname(files[0] ?? ""))
  if ((movie && files.length !== 1) || (!movie && (files.some(f => !IMAGE.includes(extname(f))) || input.frames !== undefined || input.count !== undefined))) {
    invalid("Use one video with frame selection, or an ordered list of pictures.")
  }
  const args = ["sheet", "--in", files.join(","), "--labels", "--tile-w", String(integer(input.tileWidth ?? 320, 64, 1024))]
  let count = files.length
  if (input.frames !== undefined) {
    if (input.count !== undefined || !Array.isArray(input.frames) || !input.frames.length) invalid("Choose either frames or count.")
    count = input.frames.length
    args.push("--frames", input.frames.map(n => integer(n)).join(","))
  } else if (movie) {
    count = integer(input.count ?? 6, 1, 32)
    args.push("--count", String(count))
  }
  if (count > 32) invalid("Choose at most 32 tiles.")
  args.push("--cols", String(integer(input.columns ?? Math.min(4, count), 1, Math.min(8, count))), "--out", "out.png", "--json")
  return { args, count }
}

export type Plan = { input: Data; sources: Record<string, string> }

/** Both phases resolve all paths. Preview never opens a destination or invokes a renderer. */
export async function action(job: Job, cli: Studio, method: string, input: Data, held?: Plan) {
  const run = (...args: string[]) => cli.run(args, job.dir, job.signal)
  const output = await job.destination(input.output, method === "project" ? [".json"] : method === "render" ? [".mp4", ".png"] : [".png"])
  const ext = extname(output).toLowerCase()
  const resultPath = join(job.dir, `out${ext}`)
  const changes = [`Create ${JSON.stringify(output)}. Existing files are never replaced.`]
  let execute: () => Promise<Data>
  if (method === "project") {
    const doc = cut(input, output)
    const { staged, length } = await timeline(job, output, "cut", doc)
    changes.push(`${doc.size.join("x")} at ${doc.rate} fps, ${length} frames.`)
    for (const clip of doc.clips) {
      const marker = Object.keys(doc.markers).find(key => doc.markers[key] === clip.at)
      changes.push(`${clip.id}: ${JSON.stringify(doc.media[clip.src])} [${clip.in},${clip.in + clip.duration}) at ${clip.at}${marker ? `, marker ${marker}` : ""}.`)
    }
    execute = async () => {
      const report = await run("project", "validate", staged)
      if (report.ok !== true || report.frames !== length) unavailable("The cut failed validation.")
      await writeFile(resultPath, `${JSON.stringify(doc, null, 2)}\n`, { flag: "wx", mode: 0o600 })
      return { frames: length, clips: doc.clips.length, rate: doc.rate, size: doc.size }
    }
  } else if (method === "render") {
    const file = local(input.file, [".json"])
    const { staged, length, size } = await timeline(job, file, "cut")
    const still = ext === ".png"
    if (still ? input.from !== undefined || input.to !== undefined : input.frame !== undefined) invalid("Use frame for PNG, from and to for MP4.")
    const start = still ? integer(input.frame, 0, length - 1) : integer(input.from ?? 0, 0, length - 1)
    const end = still ? start + 1 : integer(input.to ?? length, start + 1, length)
    changes.push(`${still ? "PNG" : "H.264 MP4"} from ${JSON.stringify(file)} [${start},${end}), ${size.join("x")}.`)
    for (const name of job.inputs.keys()) if (name !== file) changes.push(`Use ${JSON.stringify(name)}.`)
    execute = async () => {
      const selection = still ? ["--at", `f${start}`] : ["--from", `f${start}`, "--to", `f${end}`]
      const report = await run("project", still ? "still" : "render", staged, "--engine", "ffmpeg", ...selection, "-o", `out${ext}`)
      const check = await run("project", "probe", `out${ext}`)
      const source = Array.isArray(check.sources) ? check.sources[0] : undefined
      if (!source || report.ok !== true || source.width !== size[0] || source.height !== size[1] ||
        source.frames !== end - start || source.video_codec !== (still ? "png" : "h264")) unavailable("The rendered dimensions, codec or frame count did not match the preview.")
      return { frames: source.frames, size, codec: source.video_codec, audio: source.audio, range: [start, end] }
    }
  } else if (method === "sheet") {
    if (!Array.isArray(input.files) || input.files.length > 32) invalid("Use one movie or 1 to 32 pictures.")
    const files = await job.list(input.files, [...VIDEO, ...IMAGE])
    const { args, count } = sheet(input, files)
    changes.push(`${count} tiles, ${input.columns ?? Math.min(4, count)} columns, ${input.tileWidth ?? 320}px wide each. ${input.frames ? `Frames: ${input.frames}.` : ""}`.trim())
    const paths = input.files as string[]
    for (let i = 0; i < paths.length; i += 2) changes.push(`Use ${paths.slice(i, i + 2).map(p => JSON.stringify(p)).join(", ")}.`)
    execute = async () => {
      if (IMAGE.includes(extname(files[0] ?? ""))) {
        const picturesInOrder = await pictures(job, cli, files)
        const labels: string[] = []
        for (const [i, path] of picturesInOrder.entries()) {
          const original = paths[i] ?? ""
          const label = basename(original, extname(original)).replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 30)
          const name = `${String(i + 1).padStart(2, "0")}-${label}.png`
          await link(join(job.dir, path), join(job.dir, name))
          labels.push(name)
        }
        args[2] = labels.join(",")
      }
      const report = await run(...args)
      const stats = await run("image", "probe", "out.png", "--json")
      if (report.tiles !== count || !report.width || !report.height || stats.width !== report.width || stats.height !== report.height) unavailable("The sheet did not match the selected tiles.")
      return { width: report.width, height: report.height, tiles: count, labels: files[0] && VIDEO.includes(extname(files[0])) ? report.labels : paths }
    }
  } else invalid("Unknown action.")
  const sources = job.fingerprints()
  if (changes.some(line => line.length > 500)) invalid("Shorten the paths to fit the preview.")
  const summary = { operation: method, outputPath: output }
  if (!held) return { method, output: summary, changes, cost: "Local CPU and disk only. No service fee.", payload: { input, sources }, trust: "untrusted" }
  if (Object.keys(sources).length !== Object.keys(held.sources).length || Object.entries(sources).some(([p, hash]) => held.sources[p] !== hash)) stale()
  const result = await execute()
  const receipt = await job.publish(resultPath, output)
  return { output: { ...summary, result: { ...result, ...receipt } }, trust: "untrusted" }
}
