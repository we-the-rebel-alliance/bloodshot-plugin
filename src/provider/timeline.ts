import { readFile, writeFile } from "node:fs/promises"
import { dirname, join, relative } from "node:path"
import { local, VIDEO, type Job } from "../workspace.ts"
import { invalid, type Data } from "./runner.ts"

export const rates = ["24", "25", "30", "48", "50", "60", "24000/1001", "30000/1001", "60000/1001"]

function object(value: unknown, keys?: string[]): Data {
  if (!value || typeof value !== "object" || Array.isArray(value) || (keys && Object.keys(value).some(k => !keys.includes(k)))) {
    invalid("Unsupported project structure.", "Use version 1 with a single contiguous track, local video sources and fixed markers.")
  }
  return value as Data
}

function id(value: unknown): string {
  if (typeof value !== "string" || !/^[a-zA-Z][a-zA-Z0-9_-]{0,31}$/.test(value) || Object.hasOwn(Object.prototype, value)) invalid("Expected an ASCII identifier of 1 to 32 characters.")
  return value
}

export function integer(value: unknown, min = 0, max = 1000000): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < min || value > max) invalid(`Expected an integer between ${min} and ${max}.`)
  return value
}

export function rate(value: unknown) {
  if (typeof value !== "string" || !rates.includes(value)) invalid("Select a supported editing rate.")
  return value
}

export function cut(input: Data, output: string) {
  if (!Array.isArray(input.clips) || input.clips.length < 1 || input.clips.length > 16) invalid("Provide 1 to 16 clips.")
  const media: Record<string, string> = {}
  const markers: Record<string, number> = {}
  let at = 0
  const clips = input.clips.map((value, i) => {
    const clip = object(value, ["file", "start", "duration", "marker"])
    const file = relative(dirname(output), local(clip.file, VIDEO))
    const src = Object.keys(media).find(k => media[k] === file) ?? `src${i + 1}`
    media[src] = file
    if (clip.marker !== undefined) {
      const marker = id(clip.marker)
      if (Object.hasOwn(markers, marker)) invalid("Marker names must be unique.")
      markers[marker] = at
    }
    const result = { id: `clip${i + 1}`, src, track: 0, at, in: integer(clip.start ?? 0), duration: integer(clip.duration, 1, 216000) }
    at += result.duration
    return result
  })
  return { version: 1, size: [input.width, input.height], rate: rate(input.rate), media, clips, markers }
}

/** Reconstruct only the supported fields. Never give a caller's JSON directly to the renderer. */
export async function timeline(job: Job, file: string, label: string, generated?: Data) {
  const doc = object(generated ?? JSON.parse(await readFile(join(job.dir, await job.stage(file, [".json"])), "utf8")),
    ["version", "size", "rate", "media", "clips", "markers"])
  if (doc.version !== 1 || !Array.isArray(doc.size) || doc.size.length !== 2 ||
    !Array.isArray(doc.clips) || !doc.clips.length || doc.clips.length > 16) invalid("Expected a version 1 video cut with size and 1 to 16 clips.")
  const size = [integer(doc.size[0], 16, 3840), integer(doc.size[1], 16, 2160)]
  if (size.some(n => n % 2 !== 0)) invalid("Width and height must be even.")
  const media: Record<string, string> = {}
  const refs = Object.entries(object(doc.media))
  if (!refs.length || refs.length > 16) invalid("Use 1 to 16 media sources.")
  for (const [key, name] of refs) media[id(key)] = await job.stage(job.mediaPath(file, name), VIDEO)
  let length = 0
  const ids = new Set<string>()
  const clips = doc.clips.map(value => {
    const c = object(value, ["id", "src", "track", "at", "in", "duration"])
    const name = id(c.id)
    const src = id(c.src)
    if (ids.has(name) || !Object.hasOwn(media, src) || c.track !== 0 || c.at !== length) invalid("Use distinct clip IDs and a continuous track 0 starting at frame 0.")
    ids.add(name)
    const clip = { id: name, src, track: 0, at: length, in: integer(c.in), duration: integer(c.duration, 1, 216000) }
    length += clip.duration
    return clip
  })
  if (length > 216000) invalid("Timeline exceeds 216000 frames.")
  const markers: Record<string, number> = {}
  for (const [key, frame] of Object.entries(object(doc.markers ?? {}))) markers[id(key)] = integer(frame, 0, length - 1)
  const staged = `${label}.json`
  await writeFile(join(job.dir, staged), JSON.stringify({ version: 1, size, rate: rate(doc.rate), media, clips, markers }), { flag: "wx" })
  return { staged, length, size }
}
