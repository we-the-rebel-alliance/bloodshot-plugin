# Cut and review a sequence

`media` reads the width, height, codecs, sample rate, cadence and duration. For motion, use `track` with a source-pixel rectangle `[x,y,width,height]` and a span of up to 240 frames. Inspect confidence and lost frames. `landmarks` finds candidate edits, silences and peaks at the chosen editing rate.

## Place two trims

```js
const cut = await tools.bloodshot.plan_project({
  clips: [
    { file: "take.mp4", start: 5, duration: 12 },
    { file: "second.mov", start: 4, duration: 12, marker: "join" }
  ],
  width: 320, height: 180, rate: "24", output: "cut.json"
})
```

Review the listed clips and save with `project({planId:cut.planId})`. The cut lasts one second. Frame 11 is the first clip's last picture. Frame 12 is the second clip's first picture. Source offsets and durations are measured at the editing rate. Supported strings are `24`, `25`, `30`, `48`, `50`, `60`, `24000/1001`, `30000/1001` and `60000/1001`. Markers begin with a letter, contain up to 32 ASCII letters, digits, underscores or hyphens and must be unique.

## Check the edit

Use `inspect` with `file:"cut.json"` and `mode:"validate"` to check source bounds. Omit mode and pass `frame:12` to see the active clip. To revise a cut, change the clip list and save under a fresh name. `diff` takes `before` and `after` JSON paths and reports dirty ranges.

`plan_render` accepts `file`, `output` and a frame selection. Set `frame:12` for `join.png`, or `from:6,to:18` for `review.mp4`. The latter exports 12 frames. Omit both endpoints for all 24. Pass the reviewed ID to `render`. Check the returned dimensions and frame count, then inspect the movie with `media` and `plan_sheet`.

The portable document uses version 1, an even `size`, a `rate`, a map of local `media`, fixed `markers` and a contiguous array of `clips` on track 0. Clip fields are `id`, `src`, `track`, `at`, `in` and `duration`. The plugin rejects additional fields. Preserve relative media paths when moving a cut. Revision IDs in reports describe the staged document; use the save receipt for the published file digest.
