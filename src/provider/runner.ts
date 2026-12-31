import { spawn } from "node:child_process"
import { createHash } from "node:crypto"
import { accessSync, constants, existsSync, readFileSync, realpathSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { dirname, isAbsolute, join, resolve } from "node:path"
import { RegisterError, refusal } from "@we-the-rebel-alliance/plugin-contract/register"

export type Data = Record<string, unknown>
export interface Studio {
  ready(signal: AbortSignal): Promise<void>
  run(args: string[], cwd: string, signal: AbortSignal): Promise<Data>
  decodeJpeg(input: string, output: string, cwd: string, signal: AbortSignal): Promise<void>
}

export function invalid(message: string, next = "Check the workspace paths, media formats and frame bounds."): never {
  throw new RegisterError(refusal("INPUT_INVALID", message, next))
}

export function unavailable(message: string, next = "Check Bloodshot 0.1.1 and FFmpeg 8 with ffprobe and libx264, then run status."): never {
  throw new RegisterError(refusal("UNAVAILABLE", message, next))
}

const digests: Record<string, string> = {
  "linux-x64": "bf886265e9b30ecf06be595255aa6683e18d55e8ca657ff958ae44ed60d9cf23",
  "darwin-arm64": "3250a1f38eb01009b66dc2d6be167a544de388a1670e5cf6b496070673ff96f4",
}

function directory(value: unknown): string | undefined {
  if (value === undefined) return undefined
  if (typeof value !== "string" || !isAbsolute(value) || /[:\r\n\0]/.test(value)) invalid("Runtime paths must be absolute and contain no colons or control characters.")
  return resolve(value)
}

function executable(path: string): boolean {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

function tools(options: Data) {
  const digest = digests[`${process.platform}-${process.arch}`]
  if (!digest) unavailable("No pinned standalone build on this platform.", "Use Linux x64 or Apple silicon macOS.")
  const standard = [join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin"]
  const managed = join(homedir(), ".local/share/opencode/runtimes/bloodshot/0.1.1/bin")
  const path = directory(options.binaryPath ?? process.env.BLOODSHOT_BIN)
    ?? [managed, ...standard].map(dir => join(dir, "bloodshot")).find(executable)
  if (!path || !executable(path)) unavailable("Bloodshot 0.1.1 executable missing.", "Install the local runtime or set binaryPath to the released executable.")
  const binary = realpathSync(path)
  const file = statSync(binary)
  if (file.size > 64 * 1024 ** 2 || createHash("sha256").update(readFileSync(binary)).digest("hex") !== digest) {
    unavailable("Bloodshot executable differs from the stable 0.1.1 release.", "Use the official standalone binary for this platform.")
  }
  const hasPair = (dir: string) => ["ffmpeg", "ffprobe"].every(name => executable(join(dir, name)))
  const media = directory(options.mediaBinDir) ?? [dirname(binary), ...standard].find(hasPair)
  if (!media || !hasPair(media)) unavailable("The FFmpeg and ffprobe pair is missing.", "Set mediaBinDir to their installation directory.")
  const libs = resolve(dirname(binary), "../lib")
  const env = {
    PATH: `${media}:/usr/bin:/bin`, LANG: "C", LC_ALL: "C",
    ...(process.platform === "linux" && existsSync(join(libs, ".bloodshot-runtime")) ? { LD_LIBRARY_PATH: libs } : {}),
  }
  const timeout = Number(options.timeoutMs ?? 120000)
  if (!Number.isInteger(timeout) || timeout < 1000 || timeout > 600000) invalid("timeoutMs must be between 1000 and 600000.")
  return { binary, media, env, timeout }
}

/** Use a private working directory. No shell, inherited credentials, project scripts or caller-supplied flags. */
export function execute(file: string, args: string[], cwd: string, env: NodeJS.ProcessEnv, timeout: number, signal: AbortSignal) {
  return new Promise<{ stdout: string; code: number | null }>((ok, fail) => {
    if (signal.aborted) return fail(new RegisterError(refusal("UNAVAILABLE", "The operation was cancelled", "Run it again when ready.")))
    const child = spawn(file, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"], detached: true })
    const chunks: Buffer[] = []
    let bytes = 0
    let stopped = false
    const stop = () => {
      if (stopped) return
      stopped = true
      if (child.pid) {
        try { process.kill(-child.pid, "SIGKILL") } catch { child.kill("SIGKILL") }
      }
    }
    const timer = setTimeout(stop, timeout)
    signal.addEventListener("abort", stop, { once: true })
    function collect(data: Buffer, keep: boolean) {
      bytes += data.length
      if (bytes > 2 * 1024 ** 2) stop()
      else if (keep) chunks.push(data)
    }
    child.stdout.on("data", chunk => collect(chunk, true))
    child.stderr.on("data", chunk => collect(chunk, false))
    child.on("error", stop)
    child.once("close", code => {
      clearTimeout(timer)
      signal.removeEventListener("abort", stop)
      if (stopped || code === null) {
        fail(new RegisterError(refusal("UNAVAILABLE", "The local process stopped or exceeded its time or output limit", "Check status and try a shorter range.")))
      } else ok({ stdout: Buffer.concat(chunks).toString("utf8"), code })
    })
  })
}

export function studio(options: Data): Studio {
  return {
    // The standalone Linux image reader in 0.1.1 tries to parse JPEG data as PNG.
    async decodeJpeg(input, output, cwd, signal) {
      const { media, env, timeout } = tools(options)
      const args = ["-nostdin", "-v", "error", "-n", "-protocol_whitelist", "file", "-f", "mjpeg", "-i", input, "-frames:v", "1", output]
      const { code } = await execute(join(media, "ffmpeg"), args, cwd, { ...env, HOME: cwd, TMPDIR: cwd }, timeout, signal)
      if (code !== 0) invalid("Cannot decode the JPEG picture.")
    },
    async ready(signal) {
      const { binary, media, env, timeout } = tools(options)
      for (const [file, args, pattern] of [
        [binary, ["--version"], /^bloodshot 0\.1\.1\s*$/],
        [join(media, "ffprobe"), ["-version"], /^ffprobe version n?8\./],
        [join(media, "ffmpeg"), ["-version"], /^ffmpeg version n?8\./],
        [join(media, "ffmpeg"), ["-hide_banner", "-encoders"], /\blibx264\b/],
      ] as const) {
        const result = await execute(file, [...args], "/", env, Math.min(timeout, 10000), signal)
        if (result.code !== 0 || !pattern.test(result.stdout)) unavailable("Missing Bloodshot shared libraries or incompatible FFmpeg tools.")
      }
    },
    async run(args, cwd, signal) {
      const { binary, env, timeout } = tools(options)
      const { stdout, code } = await execute(binary, args, cwd, { ...env, HOME: cwd, TMPDIR: cwd }, timeout, signal)
      let data: Data
      try {
        data = JSON.parse(stdout)
        if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error()
      } catch {
        unavailable("Bloodshot returned no usable report.", "Check status, the media type and frame range. Use smaller inputs.")
      }
      // Quality findings are useful results even when the CLI sets a failing exit status.
      if (args[0] === "qa" && code === 1 && data.passed === false && (data.picture || data.audio)) return data
      if (code !== 0 || data.ok === false) {
        if (data.code === "source_bounds") invalid("A trim exceeds its source.", "Reduce the clip start or duration at the selected editing rate.")
        if (data.code === "invalid") invalid("Bloodshot rejected the media or frame range.")
        unavailable("Bloodshot could not complete this operation.", "Check status, source codecs and frame bounds. Use a simple video cut.")
      }
      return data
    },
  }
}
