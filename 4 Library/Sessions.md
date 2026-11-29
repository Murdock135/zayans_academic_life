# Reading sessions

[[0 Home|Dashboard]] · [[Catalog.base|Library catalog]] · [[Reading Capture|Capture instructions]]

The 200 most recent reading sessions are kept in Obsidian. Progress is calculated from `current_page` and the linked resource’s `total_pages`; a dash means page counts or the resource link are missing. Changing a resource’s total recalculates the session percentages. When **QuickAdd: Log reading** would create session 201, the oldest completed session is appended to [[Reading History.csv]] and moved to Obsidian's trash first.

```dataview
TABLE logged_at AS "When", resource AS "Resource", projects AS "Projects", current_page AS "Page", choice(valid_progress, string(round(min(list(100, choice(valid_progress, current_page, 0) / choice(valid_progress, resource.total_pages, 1) * 100)), 1)) + "%", "—") AS "Progress", takeaway AS "Takeaway"
FROM "4 Library/Sessions"
WHERE type = "reading-event"
FLATTEN typeof(current_page) = "number" AND current_page >= 0 AND typeof(resource.total_pages) = "number" AND resource.total_pages > 0 AS valid_progress
SORT default(date(logged_at), file.ctime) DESC
LIMIT 200
```
