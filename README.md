# Bloodshot

<!-- header:start -->
<!-- header:meta {"title":"Bloodshot","tagline_1":"Cut footage by frame.","tagline_2":"Check the picture and sound before export.","strip":"Editable cuts \u00b7 H.264 \u00b7 contact sheets \u00b7 quality checks","licence":"MIT","lang":"TypeScript","has_release":true} -->

<div align="center">

[![ci](https://github.com/we-the-rebel-alliance/bloodshot-plugin/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/we-the-rebel-alliance/bloodshot-plugin/actions/workflows/ci.yml)
[![docs](https://img.shields.io/badge/docs-mkdocs%20material-blue.svg)](https://we-the-rebel-alliance.github.io/bloodshot-plugin/)
[![release](https://img.shields.io/github/v/release/we-the-rebel-alliance/bloodshot-plugin?include_prereleases&label=release&logo=github)](https://github.com/we-the-rebel-alliance/bloodshot-plugin/releases)
[![licence](https://img.shields.io/badge/licence-MIT-yellow.svg)](LICENSE)
[![runtime](https://img.shields.io/badge/runtime-TypeScript-orange.svg)](#development)

</div>

```text
 ____  _                 _     _           _
| __ )| | ___   ___   __| |___| |__   ___ | |_
|  _ \| |/ _ \ / _ \ / _` / __| '_ \ / _ \| __|
| |_) | | (_) | (_) | (_| \__ \ | | | (_) | |_
|____/|_|\___/ \___/ \__,_|___/_| |_|\___/ \__|

   Cut footage by frame.
   Check the picture and sound before export.
```

<div align="center">

**Cut footage by frame. Check the picture and sound before export.**
Editable cuts · H.264 · contact sheets · quality checks

[Docs](https://we-the-rebel-alliance.github.io/bloodshot-plugin/) · [Quickstart](#30-second-start) · [Contract](docs/reference/contract.md) · [Development](#development) · [Security](https://github.com/we-the-rebel-alliance/bloodshot-plugin/security/policy)

</div>

<!-- header:end -->

Bloodshot brings the [Anomaly film studio](https://github.com/anomalyco/bloodshot/releases/tag/v0.1.1) to OpenCode. Start with local footage, choose exact source frames and save an editable cut. Inspect the join before spending time on a full render.

## What it does

- Inspect clips, locate cuts and silence, and track a rectangle through a shot.
- Combine up to 16 trims into an editable JSON timeline with named markers.
- Compare two cuts and find the frame ranges affected by a change.
- Export a PNG still or an H.264 MP4. Make a labelled sheet from a movie or a list of pictures.
- Measure image differences and screen a sequence for flashes, frozen frames and loop seams. Check WAV audio and pre-encode loudness.

## Contract

- **For:** editing local MP4 and MOV footage in OpenCode, producing a review movie, and checking frames and audio.
- **Not for:** executing Blood programs, operating the native viewer, generating footage, live capture, GPU compositing or remote storage.
- **Publishes:** a GitHub Release with a plugin tarball, `conformance.json` and `SHA256SUMS`. The package contains the server bundle, manifest, skill, presentation and artwork.
- **Consumes:** `plugin-contract` v0.8.4, Bloodshot 0.1.1 and FFmpeg 8 with ffprobe and libx264. The operator supplies the native runtime separately.
- **Run by:** OpenCode, targeting `2.6.7`. The manifest keeps `tested` empty. The plugin checks host APIs at startup and reports compatibility in `status`.

## Highlights

- A preview lists the destination and settings. The commit checks the input bytes again, then creates one fresh file.
- Read back the movie codec, size and frame count before publication. A mismatch leaves the destination empty.
- No sign-in or hosted rendering service. Media reports are untrusted data.

## 30-second start

[Install the native runtime](docs/getting-started/installation.md) first. Then add the plugin:

```sh
opencode plugin add github:we-the-rebel-alliance/bloodshot-plugin#v0.0.1
```

Open a folder with `take.mp4` and ask: “Check Bloodshot, inspect take.mp4 and make a six-frame contact sheet called picks.png.”

## Documentation

- [Getting started](docs/getting-started/quick-start.md) and [installation](docs/getting-started/installation.md)
- Guides: [edit a cut](docs/guides/editing.md) and [check delivery](docs/guides/quality.md)
- Reference: [contract](docs/reference/contract.md), [configuration](docs/configuration.md), [access](docs/reference/access.md), [security](docs/security.md) and [errors](docs/reference/errors.md)
- Development: [architecture](docs/architecture.md), [testing](docs/development/testing.md) and [CI](docs/development/ci.md)

## Capabilities

<!-- generated:capabilities -->
### Methods

| Method | Class | Accounts | Operations |
|---|---|---|---|
| `status` | read | none | `bloodshot.status` |
| `media` | read | none | `bloodshot.read`, `file.read` |
| `landmarks` | read | none | `bloodshot.read`, `file.read` |
| `track` | read | none | `bloodshot.read`, `file.read` |
| `inspect` | read | none | `bloodshot.read`, `file.read` |
| `diff` | read | none | `bloodshot.read`, `file.read` |
| `qa` | read | none | `bloodshot.read`, `file.read` |
| `image_stats` | read | none | `bloodshot.read`, `file.read` |
| `compare` | read | none | `bloodshot.read`, `file.read` |
| `plan_project` | read | none | `bloodshot.read`, `file.read` |
| `project` | write | none | `bloodshot.project`, `file.read`, `file.write` |
| `plan_render` | read | none | `bloodshot.read`, `file.read` |
| `render` | write | none | `bloodshot.render`, `file.read`, `file.write` |
| `plan_sheet` | read | none | `bloodshot.read`, `file.read` |
| `sheet` | write | none | `bloodshot.sheet`, `file.read`, `file.write` |

### Sources

| Source | Kind | Reads or output | Method | Category | Private | Operations | Cost |
|---|---|---|---|---|---|---|---|

### Actions

| Action | Effects | Preview | Commit |
|---|---|---|---|
| `bloodshot.project` | local | `plan_project` | `project` |
| `bloodshot.render` | local | `plan_render` | `render` |
| `bloodshot.sheet` | local | `plan_sheet` | `sheet` |

### Bus events

None.
<!-- /generated:capabilities -->

## Errors

<!-- generated:errors -->
| Code | Meaning |
|---|---|
| `NEEDS_SIGN_IN` | the account is not signed in |
| `SCOPE_MISSING` | the call needs a scope the person has not confirmed |
| `ACCOUNT_REQUIRED` | the plugin serves several accounts and the call names none |
| `ACCOUNT_UNKNOWN` | the call names an alias the plugin does not serve |
| `ACCOUNT_MISMATCH` | the item belongs to another account |
| `CURSOR_INVALID` | the cursor is malformed, or belongs to another source, account or scope |
| `CURSOR_EXPIRED` | the provider no longer keeps the history the cursor names |
| `RATE_LIMITED` | the provider asked the plugin to slow down |
| `BUDGET_EXCEEDED` | the read would cost more than the person allows |
| `SOURCE_DISABLED` | the person turned this source or action off |
| `TOO_LARGE` | the answer is larger than the source's maxBytes |
| `INPUT_INVALID` | the input does not match the method's schema |
| `SOURCE_UNKNOWN` | the plugin declares no such source |
| `NOT_FOUND` | the requested item does not exist |
| `SCHEMA_VIOLATION` | an answer does not keep the contract's shape |
| `PERMISSION_DENIED` | the person's grant does not cover the call, or the person declined the change |
| `PLAN_INVALID` | the plan is missing, or belongs to another method |
| `PLAN_USED` | the plan is already in flight or failed after starting |
| `GRANT_INVALID` | the action grant did not verify, or was already spent |
| `HOST_UNTESTED` | OpenCode is outside the plugin's tested range |
| `OPTIONS_INVALID` | the plugin's options do not match their schema |
| `UNAVAILABLE` | the provider could not be reached |
<!-- /generated:errors -->

## Development

Use Node 24. See [Contributing](CONTRIBUTING.md) for native tests and release checks.

```sh
npm ci --ignore-scripts
npm run check
```

## Release

An approved annotated `v<version>` tag on a green `master` commit publishes a [GitHub Release](https://github.com/we-the-rebel-alliance/bloodshot-plugin/releases). See the [release procedure](docs/development/release.md).

## Licence

[MIT](LICENSE). See [NOTICE](NOTICE) for bundled packages and [native assets](docs/reference/native-assets.md) for separate tools.
