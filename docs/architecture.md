# Architecture

`src/index.ts` checks the OpenCode APIs, registers handlers through the contract and exposes the packaged guide through the skill transform. No process starts at activation. The host owns session identity, permission checks, plan IDs and replay state. The grant verifier uses the host public key and durable receipt storage when available.

`src/handlers/` owns read schemas and binds actions from `package.json`. `src/workspace.ts` confines paths, takes snapshots, stages private copies and installs complete files. `src/provider/timeline.ts` reconstructs a small JSON grammar. `film.ts` selects Bloodshot commands, forces the CPU FFmpeg renderer and verifies output. `runner.ts` checks the executable digest, supplies a limited environment and stops a process group on timeout, cancellation or excessive output.

The released CLI supports media work without the Blood compiler. The wider source tree contains renderer and authoring workflows outside this integration. The plugin never invokes project scripts. Baku remains useful for creating Blender assets and PsychoEngine for interactive scenes. Bloodshot can cut the encoded output from either.
