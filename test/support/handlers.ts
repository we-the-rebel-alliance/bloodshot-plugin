import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { Bus, BusEmitResult } from "@we-the-rebel-alliance/plugin-contract/bus"
import { createHostExecution, openExecutionJournal } from "@we-the-rebel-alliance/plugin-contract/execution"
import { createHostRegistration, type HostRegistration, type MethodCall } from "@we-the-rebel-alliance/plugin-contract/register"
import { handlersFor } from "../../src/handlers/index.ts"
import type { Studio } from "../../src/provider/runner.ts"

export const scenarios = [
  { id: "bloodshot.project", plan: "plan_project", commit: "project", input: { clips: [{ file: "sample.mp4", duration: 12 }], width: 320, height: 180, rate: "24", output: "cut.json" } },
  { id: "bloodshot.render", plan: "plan_render", commit: "render", input: { file: "cut.json", output: "review.mp4" } },
  { id: "bloodshot.sheet", plan: "plan_sheet", commit: "sheet", input: { files: ["review.mp4"], count: 2, output: "review.png" } },
]

export const movie = Buffer.from("000000206674797069736f6d0000020069736f6d", "hex")
export const picture = Buffer.from("89504e470d0a1a0a0000000d4948445200000140000000b4", "hex")
export function createTempWorkspace(prefix = "bloodshot-test-") {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  writeFileSync(join(dir, "sample.mp4"), movie)
  return { dir, workspace: dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) }
}

export const fake: Studio = {
  async ready() {},
  async decodeJpeg() { throw new Error("Unexpected JPEG in fixture") },
  async run(args, cwd) {
    const [cmd, verb] = args
    if (cmd === "project" && verb === "validate") return { ok: true, frames: 12 }
    if (cmd === "project" && verb === "render") {
      writeFileSync(join(cwd, "out.mp4"), movie)
      return { ok: true }
    }
    if (cmd === "project" && verb === "probe") return { sources: [{ width: 320, height: 180, frames: 12, video_codec: "h264", audio: false }] }
    if (cmd === "sheet") {
      writeFileSync(join(cwd, "out.png"), picture)
      return { tiles: 2, width: 320, height: 180, labels: ["f0", "f11"] }
    }
    if (cmd === "image" && verb === "probe") return { width: 320, height: 180 }
    throw new Error("Unsupported fixture")
  },
}

export function runtimeFor(workspace: string) {
  return { handlers: handlersFor(workspace, fake, "2.6.7") }
}

/** A trusted-loader registrar with a disposable host execution capability, for tests only. */
export function createHostRegistrar(): {
  readonly register: HostRegistration["register"]
  readonly cleanup: () => void
} {
  const dir = mkdtempSync(join(tmpdir(), "bloodshot-plugin-host-"))
  const journal = openExecutionJournal({ path: join(dir, "execution.sqlite") })
  const execution = createHostExecution({
    journal,
    authorize(request) {
      return {
        operationId: `op:test-host:${request.method}:${request.planId ?? "call"}`,
        package: request.package,
        principal: { actor: { kind: "person", id: "person:test" } },
        credential: `credential:${request.account}`,
        policyVersion: "policy:test:1",
        authority: { access: "all", grantRev: 1 },
        authorityExpiresAt: 4_102_444_800_000,
        targets: { account: request.account, resource: request.action ?? "plugin" },
      }
    },
  })
  const registrar = createHostRegistration({
    execution,
    authenticateInvocation(request) {
      return {
        sessionID: request.claimedSessionID,
        agent: "build",
        consumer: request.claimedConsumer ?? "build",
        messageID: "msg_rpc",
      }
    },
  })
  return {
    register: registrar.register,
    cleanup() {
      journal.close()
      rmSync(dir, { recursive: true, force: true })
    },
  }
}

/** Point telemetry at a disposable data root so tests never touch an active host's plugin store. */
export function isolateTelemetry(): () => void {
  const dir = mkdtempSync(join(tmpdir(), "bloodshot-plugin-telemetry-"))
  const previous = process.env.XDG_DATA_HOME
  process.env.XDG_DATA_HOME = dir
  return () => {
    if (previous === undefined) delete process.env.XDG_DATA_HOME
    else process.env.XDG_DATA_HOME = previous
    rmSync(dir, { recursive: true, force: true })
  }
}

export function recordingBus(): { readonly bus: Bus; readonly emitted: Array<{ readonly event: string; readonly data: unknown }> } {
  const emitted: Array<{ readonly event: string; readonly data: unknown }> = []
  const bus: Bus = {
    name: "bloodshot",
    async emit(event, data): Promise<BusEmitResult> {
      emitted.push({ event, data })
      return { ok: true }
    },
  }
  return { bus, emitted }
}

export function callFor(options: { readonly bus?: Bus; readonly plan?: unknown; readonly signal?: AbortSignal } = {}): MethodCall {
  return {
    sessionID: "ses_test",
    agent: "build",
    messageID: "msg_test",
    id: "call_test",
    signal: options.signal ?? new AbortController().signal,
    progress: async () => undefined,
    account: "default",
    bus: options.bus ?? recordingBus().bus,
    unguardedAgents: async () => ({ ok: true, agents: [] }),
    door: "codemode",
    traceparent: "00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01",
    ...(options.plan === undefined ? {} : { plan: options.plan }),
  }
}

export function run(
  handlers: ReturnType<typeof handlersFor>,
  method: string,
  input: Readonly<Record<string, unknown>>,
  options: { readonly bus?: Bus; readonly plan?: unknown; readonly signal?: AbortSignal } = {},
): Promise<unknown> {
  const handler = handlers[method]
  if (handler === undefined) throw new Error(`missing handler ${method}`)
  return handler.run(input, callFor(options))
}
