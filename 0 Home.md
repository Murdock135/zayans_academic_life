## Ongoing Projects

```dataviewjs
const projectGroups = [
    ["Work", dv.pages('"1 Work"')],
    ["Personal", dv.pages('"2 Personal"')],
];
const rows = [];

for (const [type, pages] of projectGroups) {
    const projects = pages
        .filter(p => p.type === "project" && dv.array(p.status).array().includes("active"))
        .sort(p => p.file.folder, "asc");

    for (const project of projects) {
        const name = project.file.folder.split("/").pop();
        rows.push([dv.fileLink(project.file.path, false, name), type]);
    }
}

dv.table(["Project", "Type"], rows);
```

> [!note]- Athletics & Habits
> - Basic workout (3 d/w)
> - Football (2 d/w)

## Reading

```dataviewjs
const container = dv.container.createEl("div");
await dv.view("3 System/Scripts/media-progress", { folder: "4 Library/Items", mode: "reading", container });
```

## Watching

```dataviewjs
const container = dv.container.createEl("div");
await dv.view("3 System/Scripts/media-progress", { folder: "4 Library/Items", mode: "watching", container });
```

## Paper reading

```dataview
TABLE WITHOUT ID resource AS "Resource", logged_at AS "When", current_page AS "Page", choice(valid_progress, string(round(min(list(100, choice(valid_progress, current_page, 0) / choice(valid_progress, resource.total_pages, 1) * 100)), 1)) + "%", "—") AS "Progress", takeaway AS "Takeaway", file.link AS "Session"
FROM "4 Library/Sessions"
WHERE type = "reading-event"
FLATTEN typeof(current_page) = "number" AND current_page >= 0 AND typeof(resource.total_pages) = "number" AND resource.total_pages > 0 AS valid_progress
SORT default(date(logged_at), file.ctime) DESC
LIMIT 6
```

## Research logs

```dataview
TABLE WITHOUT ID file.link AS "Entry", link(project_folder + "/Home.md", regexreplace(project_folder, "^.*/", "")) AS "Project", choice(contains(owner_folder, "/Papers/"), link(owner_folder + "/Home.md", regexreplace(owner_folder, "^.*/", "")), "") AS "Paper", file.mtime AS "Time"
FROM "1 Work"
WHERE type = "research-log"
FLATTEN regexreplace(file.folder, "/Research Log(/.*)?$", "") AS owner_folder
FLATTEN regexreplace(owner_folder, "/Papers/.*$", "") AS project_folder
SORT file.mtime DESC
LIMIT 6
```

## Next tasks

Clear standalone actions that do not belong to a project appear here. [[Tasks Next|Open the complete list]].

```tasks
not done
path regex matches /^Tasks Next\.md$/
limit 12
hide toolbar
```
