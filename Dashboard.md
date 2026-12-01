## Next tasks

```tasks
not done
heading regex does not match /^Archived$/i
(path regex matches /^Tasks Next\.md$/) OR ((path regex matches /^1 Work\//) AND (tags regex matches /^#next$/)) OR ((path regex matches /^2 Personal\//) AND (tags regex matches /^#next$/))
hide toolbar
```

[[Tasks Next|Open task list]]

## Reading calendar

```dataviewjs
await dv.view("3 System/Scripts/reading-calendar", {
    container: dv.container.createDiv({ cls: "reading-calendar" })
});
```
