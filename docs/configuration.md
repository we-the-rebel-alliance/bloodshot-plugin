# Configuration

Set `binaryPath` and `mediaBinDir` only to trusted absolute paths. The executable lookup uses `binaryPath`, `BLOODSHOT_BIN`, the managed runtime, `~/.local/bin`, `/opt/homebrew/bin`, `/usr/local/bin` and `/usr/bin`, in order. The media pair defaults to the directory beside the selected CLI, then the standard locations. See [access](reference/access.md).

<!-- generated:configuration -->
| Option | Type | Default | Description |
|---|---|---|---|
| `access` | `all` \| `ask-changes` \| `read-only` | `"all"` | How much the plugin methods may do: under all every non-denied method runs under your rules, ask-changes asks before changes, and read-only allows reads only. |
| `allowUntestedHost` | boolean | `false` | Accepted and has no effect. The plugin starts on other OpenCode versions, and status reports them as untested. |
| `binaryPath` | string | none | Absolute path to the stable Bloodshot 0.1.1 executable. Defaults to BLOODSHOT_BIN, the local runtime, or a standard installation. |
| `timeoutMs` | integer | `120000` | Time limit in milliseconds for each local child process. |
| `mediaBinDir` | string | none | Absolute directory containing FFmpeg 8 and ffprobe with libx264. Defaults to the local runtime or a standard installation. |
<!-- /generated:configuration -->
