# Testing

Run `npm ci --ignore-scripts` and `npm run check` with Node 24. `npm run fixtures` records synthetic action previews, commits and grant cases. The generic checker may leave replay or confirmation unproven in a workspace without the fixture media. The host suite exercises signed actions and denied permissions.

Run `BLOODSHOT_BIN=/absolute/path/to/bin/bloodshot npm run test:native` to exercise all methods against generated local media with the pinned CLI. Set `FFMPEG_DIR` if the media tools live elsewhere. The native suite in `test/native/film.ts` checks reopen, cut boundaries, audio findings, an independent frame count, source integrity and failure cleanup.

## Suites

- `test/conformance/fixture.test.ts`
- `test/host/act.test.ts`
- `test/host/host.test.ts`
- `test/host/skills.test.ts`
- `test/unit/docs-drift.test.ts`
- `test/unit/film.test.ts`
- `test/unit/grants.test.ts`
- `test/unit/lockfile.test.ts`
- `test/unit/notice.test.ts`
- `test/unit/presentation.test.ts`
- `test/unit/skills.test.ts`
- `test/native/stock.mjs` packs the plugin and loads it into an isolated OpenCode 2.6.7 server with its public `@opencode/plugin` module. It checks all 15 methods including six save and replay cases. This embedded test is separate from the CLI installation job.
