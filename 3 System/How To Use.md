# How to use this vault

[[0 Home|Dashboard]] · [[1 Work/Projects|Work]] · [[2 Personal/Home|Personal]] · [[Catalog.base|Library]] · [[Sessions|Sessions]] · [[Cheat Sheet|Cheat Sheet]] · [[Start Here|Setup]]

Start from Home, choose Work or Personal, and resume a project or Library exploration. Record reading when useful. You do not need a general-purpose notes collection or summaries of everything you save.

## Your first ten minutes

1. Follow [[Start Here]] to enable the plugins.
2. Run **QuickAdd: New project** for Work or **QuickAdd: New personal project** for Personal, then define one outcome and task.
3. For Work, create a research log or Scratch note. For Personal, write in the project’s Notes folder. For an open-ended interest, create a Library item with the Exploration template.
4. Add one current book or textbook using the instructions below. When you read a paper or online article, use [[Reading Capture|QuickAdd reading capture]] if you want to record that session.
5. Open Home to see the separate files represented in its views.

## A normal day

### Begin

Open Home and pick an ongoing project. Use **Continue research** to resume a Work log, or open [[2 Personal/Home|Personal]] for active personal projects and their next actions.

### Work

Send a clear action with no project owner directly to [[Tasks Next|Tasks Next]]. Send unclear work captures to [[1 Work/Inbox|Work Inbox]] and personal ideas to [[2 Personal/Inbox|Personal Inbox]], then process them later.

For Work projects, move shared work into the project’s Milestones.md and manuscript-specific work into the paper’s Milestones.md. Check tasks there or in the Projects dashboard's **Active project tasks** view; the query updates the source checkbox. Tasks in the current project or paper’s Scratch notes also appear there when their owners are active. The Active project tasks and Next project tasks sections have no task limit. Tag an unfinished task `#next` to show it in the unlimited Next project tasks section and in Tasks Next’s Tagged next tasks view. The Projects view requires an active project and, for paper tasks, an active paper; Tasks Next includes tagged tasks anywhere else in Work regardless of status. Checkboxes in both views update the original task.

Create timestamped entries in the current project or paper’s Research Log folder using **QuickAdd: New research log**. Put substantial experiments, drafts, derivations, and exploratory ideas into individual Scratch files. Scratch is project exploration, not the global task inbox. Maintain scratch links in 00 Scratch Index.md, aided by Index Checker. See [[Project Structure]] for the full folder layout and rationale.

For personal projects, keep tasks in Milestones or project Notes, then tag your chosen next actions `#next`. Personal Home and Tasks Next’s **Personal projects** callout show these tasks only while their nearest owning project is active. Library exploration checkboxes appear in the separate **Personal explorations** callout without a `#next` tag.

### Read

Click the progress figure on a **Reading** card to change the current page or total pages. You can also edit those properties in the Library note. The bar uses the saved page counts, so you can update it anytime without logging a session.

For papers and online articles, run **QuickAdd: Log reading** to record the session and its takeaway. Add a page or project link when useful.

### Finish

Leave unfinished project tasks with their milestones. Put any new standalone action in [[Tasks Next]] and send unclear captures to the relevant inbox.

## Create and manage a Work project

Run **QuickAdd: New project**, enter a name, and let the command copy the complete blueprint into Work and open the new `Home.md`. Each Work project has its own Research Log folder, scratch index, and Papers folder. Project status and area labels live in the project entry file. Milestones and their tasks live together in Milestones.md. See [[Project Structure]].

The Projects dashboard's **Active project tasks** section shows unfinished tasks only from projects whose status includes `active`. Setting a project to `paused`, `completed`, or `archived` removes its tasks from that section; the tasks stay in their original notes. Home's separate **Next tasks** section is unaffected by project status. Review project tasks when closing a project. A milestone is currently a heading; there is no draggable or calculated milestone bar yet.

## Create and manage a personal project

Open [[2 Personal/Home|Personal]] or run **QuickAdd: New personal project**. Enter a name; the command creates `2 Personal/Project Name/Home.md`, `Milestones.md`, and an empty `Notes/` folder, then opens the project Home. Record why the project matters and a manageable outcome. Keep tasks with their milestones and add notes only when useful.

Set `areas` in each project's Home frontmatter, for example `areas: [learning, health]` for Microbiology Foundations or `areas: [organization, wellbeing]` for Organizing Myself. Use areas to describe the parts of your life the project supports; they do not need separate folders. Personal Home reads these properties to show active projects and the complete directory.

Tag an unfinished personal project task `#next` to show it on Personal Home and in the collapsed **Personal projects** callout on [[Tasks Next|Tasks Next]]. These views show only tasks whose nearest owning project has `status: [active]`; `paused`, `completed`, or `archived` hides its tasks without moving them. Completed and cancelled tasks are hidden. Checkboxes update the original notes. Untagged tasks stay in the project. Work dashboards continue to show Work projects only.

Capture personal ideas in [[2 Personal/Inbox|Personal Inbox]]. Keep recurring practices and reusable checklists in `2 Personal/Routines/`. Open-ended interests belong in Library explorations; a chosen outcome belongs in a personal project. Link the exploration and project when one leads to the other. Shared books, articles, and courses stay in Library. **New research log** and **New paper** remain Work commands; use personal project Notes for your learning, designs, and reflections.

## Create and manage a paper

Open a note in its Work project and run **QuickAdd: New paper**. Enter a stable short name; the command creates Home, Milestones, Research Log, and Scratch under that project’s Papers folder. From outside a project, select the parent when necessary.

Paper Home holds `type: paper`, a parent-project link, status, publication stage, target venue, optional deadline and manuscript link. Project Home lists its papers. Keep shared infrastructure and broad ideas at project level; put manuscript-specific experiments, drafts, tasks and reviewer responses inside the paper. Store each note/task once and cross-link it.

Paper tasks appear on Projects only when both paper and parent project are active. Stage records publication progress independently of status. Index Checker checks each paper’s Scratch index separately; [[Project Structure|Project structure]] includes a Dataview fallback.

## Create a research log entry

From a Work project or paper note, run **QuickAdd: New research log**. QuickAdd creates a date-and-time-named entry in that workspace’s Research Log folder and opens a blank body. From outside a workspace, choose a project or paper destination when more than one exists.

Each Research Log Index.md lists entries in its own log folder. Home lists recent entries across projects and papers with both owner identities. Use `related_projects` to link other projects involved in an entry. See [[Research Capture]].

## Add a reading resource

Create and open a new note such as `4 Library/Items/Analysis I.md`. With that new note active, run **Templates: Insert template** and choose Resource. This creates a metadata record, not a requirement to write a prose note.

| Field             | Use                                                                  |
| ----------------- | -------------------------------------------------------------------- |
| title / authors   | Bibliographic title and author list; use a recognizable filename too |
| publication_date  | Actual date if known; otherwise blank                                |
| kind              | book, textbook, paper, article, video, or course                     |
| status            | saved, reading, finished, or stopped                                 |
| current_page      | Page where you stopped                                                |
| total_pages       | Total page count                                                      |
| progress          | Percentage calculated by Reading Progress                             |
| url / doi         | Source location and identifier if available                          |
| topics / projects | Optional topic labels and project links                              |
| finished_on       | Completion date when you mark the item finished                      |
| source_ids        | Leave empty for manual records; reserved for importers               |

Set a book or textbook’s `status` list to `reading` to show it under **Reading** on Home. Keep one record per resource. Markdown notes in `4 Library/Items` appear automatically in the [[Catalog.base|Library catalog]]. Use `3 System/Templates/Resource.md` as the blank form.

## Track a show

In `4 Library/Items`, create a note and insert the **TV Show** template. Give it the show’s title and set its current season and episode count. Home’s **Watching** section displays progress as `3/8 (Season 1)`. Click that figure to update the episode count or start a new season. Shows with `status: [watching]` also appear in the Library’s **Watching** view.

## Explore a personal interest

Create a note in `4 Library/Items`, then run **Templates: Insert template** and choose **Exploration**. Use it for a rabbit hole, hobby, or personal experiment such as personal agents or organizing yourself. The Library's **Explorations** view lists items with `kind: exploration`.

Use `curious`, `exploring`, or `resting` in the status list. Record your interest, questions, things to try, linked resources and discoveries in Trail, and a short Resume here reminder. No progress percentage or milestones are needed. Link books, articles, and courses to their own Library records.

Use ordinary bullets for possibilities. Turn an activity into a checkbox when you intend to do it. All unfinished exploration checkboxes appear in the collapsed **Personal explorations** callout on [[Tasks Next|Tasks Next]], grouped by source note; no `#next` tag is required. Completed and cancelled tasks are hidden. Exploration status does not hide unfinished tasks. Checking a task there updates the original Library item.

## Record a paper or article reading session

Run **QuickAdd: Log reading** for a paper or article session. Set `resource` to the catalog item’s wikilink and record the takeaway. Project links and `current_page` are optional. See [[Reading Capture]] for the capture settings.

Home shows six recent events under **Paper reading**. If a session has `current_page` and its linked resource has `total_pages`, Home displays the percentage. Reading Progress can carry the page number from a newer linked session to its resource. [[Sessions]] shows the latest 200 events, ordered by `logged_at` with a fallback to file creation time. When a new capture would exceed 200 files, **Log reading** appends the oldest session to `4 Library/Reading History.csv`, verifies the write, and moves the session note to Obsidian’s trash before creating the new session.

## Finish a library item

Set `status` to `finished` and fill in `finished_on`. For a paginated resource, update `current_page` to where you stopped. A final reading event is optional.

The record stays in the library, disappears from Home's active-reading list, and retains all links and history. To reread it, set status back to reading and keep the previous events. Use stopped for something you set aside. Finishing does not move or delete files.

## Where things belong

The vault root holds two notes alongside the four numbered folders.

| Location | Purpose |
| --- | --- |
| `0 Home.md` | Daily starting point |
| 2 Personal/ | Personal projects, ideas, and reusable routines |
| 1 Work/ | Projects directory and self-contained projects, with authored papers under each project’s Papers folder |
| Tasks Next.md | Standalone actions, tagged Work tasks, and separate personal-project and exploration callouts |
| 1 Work/Inbox.md | Unprocessed ideas, notes, and ambiguous items |
| 4 Library/ | Catalog.base, resource records in Items, and reading events in Sessions |
| 3 System/ | This guide, setup instructions, reusable templates, and reference material |

Open [[Vault Map]] for the full layout. Process Inbox entries manually into Tasks Next, a project milestone, a project Scratch note, or deletion. Work logs and Scratch notes stay inside their project or paper. Personal project Notes stay inside their personal project; reusable practices belong in 2 Personal/Routines. A resource belongs to the shared Library even when several projects use it; each reading session points to that resource.

## Which tasks appear where?

| View | Included tasks | Status and tag rules |
| --- | --- | --- |
| Root Home → Next tasks | Standalone checkboxes written directly in Tasks Next | First 12 unfinished tasks; project status does not apply |
| Work Projects → Active project tasks | Tasks owned by Work projects and papers | Project must be active; papers must also be active; no task limit |
| Work Projects → Next project tasks | Work project and paper tasks tagged `#next` | Same active-owner rules; no task limit |
| Tasks Next → Tagged next tasks | `#next` tasks elsewhere in Work | Independent of project and paper status; no task limit |
| Personal Home → Next actions; Tasks Next → Personal projects | Personal project tasks tagged `#next` | Nearest owning project must be active; completed and cancelled tasks hidden; no task limit |
| Tasks Next → Personal explorations | Tasks in Library items with `kind: exploration` | No tag required; item status does not filter tasks; completed and cancelled tasks hidden |

The personal sections in Tasks Next are collapsed callouts. Expand their titles to see tasks. All task views edit the original checkboxes. Tasks in Personal Inbox and Routines are not included in the personal-project callout because they have no owning project.

## What is still manual

Resource creation and page updates, choosing project and paper names, customizing blueprints, inbox processing, and index review are manual. QuickAdd generates reading-event and research-entry filenames and timestamps. Index Checker detects missing scratch links.

Source synchronization, deduplication, semantic clusters, learning-level recommendations, AI greetings, sliders, and external PDF-window capture remain future work. See [[Plugin Plan]]. If views show raw code, enable their plugins and use Reading view. Empty views are expected before adding records in the correct folders with the required type/status properties.
