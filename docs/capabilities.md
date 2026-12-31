# Capabilities

The fifteen methods include three preview and commit pairs. See [editing](guides/editing.md) and [quality checks](guides/quality.md).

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
