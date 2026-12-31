# Contract

- **For:** editing local MP4 and MOV footage in OpenCode, producing a review movie, and checking frames and audio.
- **Not for:** executing Blood programs, operating the native viewer, generating footage, live capture, GPU compositing or remote storage.
- **Publishes:** a GitHub Release with a plugin tarball, `conformance.json` and `SHA256SUMS`. The package contains the server bundle, manifest, skill, presentation and artwork.
- **Consumes:** `plugin-contract` v0.8.4, Bloodshot 0.1.1 and FFmpeg 8 with ffprobe and libx264. The operator supplies the native runtime separately.
- **Run by:** OpenCode, targeting `2.6.7`. The manifest keeps `tested` empty. The plugin checks host APIs at startup and reports compatibility in `status`.

The plugin declares wire version 2. A read returns `report` and `trust: "untrusted"` except for the standard `status`. The three local actions use `plan_project` and `project`, `plan_render` and `render`, `plan_sheet` and `sheet`. A preview returns a `planId`, cost and changes. A commit accepts the ID alone and returns the output path, byte count, SHA-256 and operation details.

All paths start at the open workspace. Media inside a JSON project resolves against that document. See [limits and access](access.md) and [native assets](native-assets.md).
