# Access and limits

`all` is the default. The person's OpenCode rules apply to each method. `ask-changes` requests permission for each file creation. `read-only` denies `project`, `render` and `sheet` while allowing their previews. Explicit asks and denials still apply. A signed host grant must cover the action and stored plan. A refused save leaves the destination untouched.

Use visible workspace-relative names of up to 220 characters. Parent folders must exist. Avoid symlinks, URLs, absolute paths and dot paths. A project may refer to a sibling folder through a relative media path that stays inside the workspace. Each job accepts up to 1 GiB of unique files. JSON input is limited to 64 KiB. Publication checks a 1 GiB file limit. Keep additional free space for working copies, rendering and staging.

Timeline limits: 16 clips and sources, 216000 frames, even dimensions from 16 by 16 to 3840 by 2160. Video inputs need a leading `ftyp` box. Sheets accept up to 32 tiles, 1 to 8 columns and 64 to 1024 pixels per tile. The number of columns cannot exceed the number of tiles. The child process has a 2 MiB combined report limit and a configurable timeout per invocation.
