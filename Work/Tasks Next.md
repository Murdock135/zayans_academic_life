# Tasks Next

[[Home| Home]] · [[Work/Inbox|Inbox]] · [[Work/Projects|Projects]]



## Tagged next tasks

Unfinished tasks tagged `#next` elsewhere in Work. Checkboxes update the original note; this view has no task limit.

```tasks
not done
path regex matches /^Work\//
path regex does not match /^Work\/Tasks Next\.md$/
tags regex matches /^#next$/
group by folder
group by filename
group by heading
```

> [!abstract]- Personal explorations
> Unfinished tasks from Library explorations, grouped by note. Checkboxes update the original item; no `#next` tag is needed.
>
> ```dataview
> TASK
> FROM "Library/Items"
> WHERE kind = "exploration" AND !completed AND status != "-"
> GROUP BY file.link
> ```

> [!abstract]- Personal projects
> ![[Personal/Home#Next actions]]

# Archived

- [x] #task Organize outlook email  [completion:: 2026-10-18] 🔒 [[2026-11-19]] 🕸️ Tasks Next
- [x] #task Send Dr. Anderson 2 project questions  [completion:: 2026-10-29] 🔒 [[2026-11-19]] 🕸️ Tasks Next
