

## Tagged next tasks

```tasks
not done
path regex matches /^1 Work\//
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
> FROM "4 Library/Items"
> WHERE kind = "exploration" AND !completed AND status != "-"
> GROUP BY file.link
> ```

> [!abstract]- Personal projects
> ![[2 Personal/Home#Next actions]]

# Archived
