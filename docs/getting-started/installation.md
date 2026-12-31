# Installation

Use the official standalone Bloodshot **0.1.1** release. The plugin checks its executable digest. The Linux x64 path was exercised end to end. The Apple silicon archive and executable hashes were checked separately. Windows, Linux ARM and Intel Mac builds have no pinned executable.

## Linux x64

On Ubuntu 24.04 with the desktop media libraries, Python 3, OpenSSL 3, curl and dpkg, run the installer from a checkout. It downloads the pinned archives, verifies them and installs in a new private directory. No root privileges or compiler are needed.

```sh
git clone --branch v0.0.2 --depth 1 https://github.com/we-the-rebel-alliance/bloodshot-plugin
cd bloodshot-plugin
python3 scripts/install-linux.py
```

The default path is `~/.local/share/opencode/runtimes/bloodshot/0.1.1`. To use another new directory, pass it to the script and configure `binaryPath` as its absolute `bin/bloodshot`. The plugin locates the adjacent `bin/ffmpeg`, `bin/ffprobe` and marked `lib` directory.

For a minimal installation check Wayland, xkbcommon, XCB and RandR, Cairo, HarfBuzz, fontconfig, FreeType, FriBidi, EXIF, zlib and libpng. The installer supplies GLU, OpenGL, GLdispatch and FFmpeg 8 libraries. Inspect missing libraries with `LD_LIBRARY_PATH="$runtime/lib" ldd "$runtime/bin/bloodshot"` after setting `runtime` to your install directory.

## Apple silicon

Install the signed [standalone release](https://github.com/anomalyco/bloodshot/releases/tag/v0.1.1) in `~/.local/bin` and FFmpeg 8 with libx264 and ffprobe in a standard location. Verify the signature and notarisation with macOS before use. The CLI must match the [pinned digest](../reference/native-assets.md).

## Add the plugin

```sh
opencode plugin add github:we-the-rebel-alliance/bloodshot-plugin#v0.0.2
```

Reload OpenCode. Ask for Bloodshot status. Confirm `state: "ready"` before the [quick start](quick-start.md). See [configuration](../configuration.md) to use custom paths. No automatic download, update or sign-in runs at activation.
