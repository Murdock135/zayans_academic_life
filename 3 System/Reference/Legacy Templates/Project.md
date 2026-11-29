---
type: project
status: active
areas: []
---
# {{title}}

Describe the intended outcome here if useful.

## Project files

```dataview
LIST
FROM "1 Work"
WHERE file.folder = this.file.folder AND file.path != this.file.path
SORT file.name ASC
```

## Scratch index

```dataview
LIST
FROM "1 Work"
WHERE file.path = this.file.folder + "/Scratch/00 Scratch Index.md"
```
