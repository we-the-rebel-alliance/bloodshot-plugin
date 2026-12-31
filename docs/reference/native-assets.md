# Native assets

[Bloodshot 0.1.1](https://github.com/anomalyco/bloodshot/releases/tag/v0.1.1) is MIT licensed. Its [source](https://github.com/anomalyco/bloodshot/tree/ff7732d4d40683674059ffa9d87e336167136947) and [third-party notices](https://github.com/anomalyco/bloodshot/blob/v0.1.1/THIRD-PARTY-NOTICES.md) describe the separate runtime. Compare the archives with the [stable feed](https://anoma.ly/release/bloodshot/cli/stable.json) for the corresponding version.

| Platform | Archive SHA-256 | Executable SHA-256 |
|---|---|---|
| Linux x64 | `81e318b5fcd81b150e132d4a982801979933cabb27cb2b17d537fe5045decb1f` | `bf886265e9b30ecf06be595255aa6683e18d55e8ca657ff958ae44ed60d9cf23` |
| macOS arm64 | `e75da3d380bf8b440f13800d7ad7148d3d218822aa512d0309d42650c94c9486` | `3250a1f38eb01009b66dc2d6be167a544de388a1670e5cf6b496070673ff96f4` |

The [Linux installer](https://github.com/we-the-rebel-alliance/bloodshot-plugin/blob/master/scripts/install-linux.py) verifies the upstream Ed25519 signature and pins the [FFmpeg 8.1 GPL shared build](https://github.com/BtbN/FFmpeg-Builds/releases/tag/autobuild-2026-11-30-12-45) and Ubuntu Noble GLU and GLVND package digests. These programs and libraries remain separate installations. Consult [FFmpeg licensing](https://ffmpeg.org/legal.html) and the [Ubuntu packages](https://packages.ubuntu.com/noble/) before redistributing them. The plugin release includes no native binary.

Check `status` after changing the runtime. An upstream change needs fresh checks of both digests, real command syntax, output fields, codecs and media tests.
