
[[Work/Projects|Work]] · [[Personal/Home|Personal]] · [[Library/Catalog.base|Library]] · [[Library/Sessions|Sessions]] · [[System/Cheat Sheet|Cheat Sheet]] · [[System/How To Use|Guide]]

## Start

- [ ] Get settled. Get Water. Put phone out of sight
- [ ] your capacity
	- low
	- medium
	- high
- [ ] Check Calendar and Emails. Reply urgent or quick ones.
- [ ] Sync mentally with your [goal-calendar](https://docs.google.com/spreadsheets/d/1Q2_pZfxfxRwTP0ZcygrcS9VHABFGuA0vQcgA8maIX40/edit?usp=drive_link).
- [ ] Choose one work priority. Today I will: **Code up the **
- [ ] Begin before you feel ready. Begin by writing your thoughts freely about the project you're about to work on for a **max of 10m**.

> [!tip] Rules of Thumb
> Capture distractions. Keep a scratchpad for questions, errands and ideas to revisit.

> [!quote] Remember
> He who has a *why* to live for can bear with any *how* - Nietzsche

## Ongoing Projects

```dataviewjs
const workPages = dv.pages('"Work"')
    .filter(p => p.type === "project" && dv.array(p.status).array().includes("active"))
    .sort(p => p.file.name, "asc");

const personalPages = dv.pages('"Personal"')
    .filter(p => p.type === "project" && dv.array(p.status).array().includes("active"))
    .sort(p => p.file.name, "asc");

const allPages = [...workPages, ...personalPages];

const rows = [];
for (const p of allPages) {
    const isWork = p.file.path.startsWith("Work/");
    const type = isWork ? "Work" : "Personal";
    const name = p.file.folder.split("/").pop();
    const link = dv.fileLink(p.file.path, false, name);
    const status = dv.array(p.status).join(", ") || "active";
    
    let details = "—";
    if (isWork) {
        const papers = dv.pages('"Work"')
            .filter(paper => paper.type === "paper" && paper.file.path.startsWith(p.file.folder + "/Papers/"))
            .map(paper => dv.fileLink(paper.file.path, false, paper.file.folder.split("/").pop()));
        if (papers.length > 0) {
            details = papers;
        } else if (dv.array(p.areas).length > 0) {
            details = dv.array(p.areas).join(", ");
        }
    } else {
        if (dv.array(p.areas).length > 0) {
            details = dv.array(p.areas).join(", ");
        }
    }
    
    rows.push([link, type, status, details]);
}

const container = dv.el("div", "", { cls: "ongoing-projects-dashboard" });

// Filter bar UI with synced pill buttons and dropdown
const filterBar = container.createEl("div");
filterBar.style.display = "flex";
filterBar.style.alignItems = "center";
filterBar.style.justifyContent = "space-between";
filterBar.style.flexWrap = "wrap";
filterBar.style.gap = "8px";
filterBar.style.marginBottom = "10px";

const btnGroup = filterBar.createEl("div");
btnGroup.style.display = "flex";
btnGroup.style.alignItems = "center";
btnGroup.style.gap = "6px";

const selectGroup = filterBar.createEl("div");
selectGroup.style.display = "flex";
selectGroup.style.alignItems = "center";
selectGroup.style.gap = "6px";

const selectLabel = selectGroup.createEl("span", { text: "Filter:" });
selectLabel.style.fontSize = "var(--font-ui-smaller, 0.85em)";
selectLabel.style.color = "var(--text-muted)";

const select = selectGroup.createEl("select", { cls: "dropdown" });
select.style.fontSize = "var(--font-ui-smaller, 0.85em)";
select.style.padding = "2px 8px";

const filterOptions = [
    { id: "all", label: "All", count: allPages.length },
    { id: "work", label: "Work", count: workPages.length },
    { id: "personal", label: "Personal", count: personalPages.length }
];

const buttons = [];
filterOptions.forEach(opt => {
    select.createEl("option", {
        value: opt.id,
        text: `${opt.label} (${opt.count})`
    });
    
    const btn = btnGroup.createEl("button", {
        text: `${opt.label} (${opt.count})`
    });
    buttons.push({ id: opt.id, el: btn });
});

const tableContainer = container.createEl("div", { cls: "projects-table-wrap" });
await dv.api.table(["Project", "Domain", "Status", "Areas / Papers"], rows, tableContainer, dv.component, dv.currentFilePath);

const emptyMsg = tableContainer.createEl("div", { text: "No projects match the selected filter." });
emptyMsg.style.display = "none";
emptyMsg.style.padding = "8px 0";
emptyMsg.style.color = "var(--text-muted)";
emptyMsg.style.fontStyle = "italic";

function applyFilter(selectedId) {
    buttons.forEach(({ id, el }) => {
        const isActive = (id === selectedId);
        el.style.padding = "3px 10px";
        el.style.borderRadius = "var(--radius-s, 4px)";
        el.style.fontSize = "var(--font-ui-smaller, 0.85em)";
        el.style.cursor = "pointer";
        el.style.border = "1px solid var(--background-modifier-border)";
        el.style.transition = "all 0.15s ease";
        if (isActive) {
            el.style.backgroundColor = "var(--interactive-accent)";
            el.style.color = "var(--text-on-accent, white)";
            el.style.fontWeight = "600";
        } else {
            el.style.backgroundColor = "var(--background-secondary)";
            el.style.color = "var(--text-muted)";
            el.style.fontWeight = "400";
        }
    });
    
    if (select.value !== selectedId) {
        select.value = selectedId;
    }
    
    const trs = tableContainer.querySelectorAll("tbody tr");
    let visibleCount = 0;
    trs.forEach(tr => {
        const domain = tr.children[1]?.textContent?.trim().toLowerCase();
        if (selectedId === "all" || domain === selectedId) {
            tr.style.display = "";
            visibleCount++;
        } else {
            tr.style.display = "none";
        }
    });
    
    emptyMsg.style.display = visibleCount === 0 ? "block" : "none";
}

buttons.forEach(({ id, el }) => {
    el.addEventListener("click", () => applyFilter(id));
});

select.addEventListener("change", (e) => {
    applyFilter(e.target.value);
});

applyFilter("all");
```

> [!note]- Athletics & Habits
> - Basic workout (3 d/w)
> - Football (2 d/w)

## Currently Reading and watching (courses/playlists)

Books and textbooks you are working through. Update `current_page`; percentages are calculated from `total_pages`. Newer linked reading sessions update the resource automatically. A dash means page counts are missing.

```dataview
TABLE WITHOUT ID file.link AS "Resource", authors AS "Authors", choice(progress = null, "—", "<span class='reading-progress-wrap'><progress class='reading-progress' max='100' value='" + progress + "'></progress><span>" + progress + "%</span></span>") AS "Progress", current_page AS "Current page", total_pages AS "Total pages"
FROM "Library/Items"
WHERE econtains(flat(list(status)), "reading") AND (kind = "book" OR kind = "textbook")
SORT file.mtime DESC
LIMIT 5
```

---

## Continue research

```dataview
TABLE WITHOUT ID file.link AS "Entry", link(project_folder + "/Home.md", regexreplace(project_folder, "^.*/", "")) AS "Project", choice(contains(owner_folder, "/Papers/"), link(owner_folder + "/Home.md", regexreplace(owner_folder, "^.*/", "")), "") AS "Paper", file.mtime AS "Time"
FROM "Work"
WHERE type = "research-log"
FLATTEN regexreplace(file.folder, "/Research Log(/.*)?$", "") AS owner_folder
FLATTEN regexreplace(owner_folder, "/Papers/.*$", "") AS project_folder
SORT file.mtime DESC
LIMIT 6
```

---

## Recent reading sessions

Recorded sessions for books, papers, and articles. Percentages are calculated from each session’s `current_page` and the linked resource’s `total_pages`. A dash means page counts or a resource link are missing.

```dataview
TABLE WITHOUT ID resource AS "Resource", logged_at AS "When", current_page AS "Page", choice(typeof(current_page) = "number" AND current_page >= 0 AND typeof(resource.total_pages) = "number" AND resource.total_pages > 0, string(round(min(list(100, current_page / resource.total_pages * 100)), 1)) + "%", "—") AS "Progress", takeaway AS "Takeaway", file.link AS "Session"
FROM "Library/Sessions"
WHERE type = "reading-event"
SORT default(date(logged_at), file.ctime) DESC
LIMIT 6
```

## Next tasks

Clear standalone actions that do not belong to a project appear here. [[Work/Tasks Next|Open the complete list]].

```tasks
not done
path regex matches /^Work\/Tasks Next\.md$/
limit 12
hide toolbar
```
