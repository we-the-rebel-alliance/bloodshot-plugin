# Check picture and sound

- To check clipping, pass `file` to `image_stats`. Add `rect:[0,0,80,40]` for the top left patch. Use a PNG reference when exact pixels matter. JPEG pictures are decoded into temporary PNGs with FFmpeg.
- Use `compare` with `reference` and `candidate`. Start with the resize flag, then look at mean absolute error, structural similarity, colour error and edge alignment. Large background areas can hide small local differences.
- Use `plan_sheet` with one movie and selected `frames` or `count`. For ordered stills pass just `files` and layout options. Review and save with `sheet`. A sparse contact sheet can miss defects between samples.
- For a loop or a suspected freeze, pass 2 to 240 consecutive PNG or JPEG `frames` to `qa` with their real `fps`. Optional `seam`, `strictHealth` and `flicker` flags add checks. A failed screening returns `report.passed: false` and evidence. Record the coverage, warnings and spans. Screening cannot certify photosensitivity safety.
- Check a PCM WAV with `qa({audio:"mix.wav"})`. For a project, use `inspect({file:"cut.json",mode:"loudness"})`. Loudness and true peak are pre-encode values. Silence can produce null readings. Check the delivered sound separately.
