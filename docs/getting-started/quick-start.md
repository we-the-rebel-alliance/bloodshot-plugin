# Quick start

Open a workspace containing `take.mp4`. Ask: “Inspect take.mp4 and make a contact sheet with six labelled frames in picks.png.” The agent should first call `status` and `media`. Check that the input really is video and has at least six pictures.

```js
await tools.bloodshot.status({})
await tools.bloodshot.media({ files: ["take.mp4"] })
const plan = await tools.bloodshot.plan_sheet({
  files: ["take.mp4"], count: 6, columns: 3, output: "picks.png"
})
```

Read `plan.changes`. When the request and permissions allow the save, pass `plan.planId` to `tools.bloodshot.sheet({planId: plan.planId})` in the same session. Open the saved PNG. A second export needs another path.

Continue with [an editable cut](../guides/editing.md).
