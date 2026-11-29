# AI Agent Guidelines for `academic_life` Vault

This repository is an Obsidian vault designed for academic research (AI / Multi-Agent Systems / Epidemiology), personal life management (structured for ADHD-friendly clarity), and structured knowledge capture.

Agents operating in this repository must adhere to the structural conventions, metadata schemas, and workflows outlined below.

---

## 1. Vault Topology & Where Things Belong

The vault root contains `0 Home.md`, `Tasks Next.md`, and four numbered directories. **Never create other top-level directories or loose root notes.**

| Location | Purpose | Rules & Conventions |
| :--- | :--- | :--- |
| `0 Home.md` | Starting dashboard | Shows ongoing projects, reading, recent research entries, and standalone next tasks. |
| `Tasks Next.md` | Standalone tasks and next-action views | Holds standalone tasks and shows tagged Work tasks, active personal-project next actions, and exploration tasks. |
| `1 Work/` | Academic & professional research | Self-contained projects, papers, research logs, scratchpads, and project task rollups. |
| `2 Personal/` | Learning, life, and personal projects | Lightweight projects (`Notes/`, `Home.md`, `Milestones.md`), areas, routines, and personal inbox. |
| `3 System/` | Infrastructure & configuration | Templates, QuickAdd scripts, documentation, and the automated test suite. |
| `4 Library/` | Shared knowledge & reading sessions | Reading catalog, books, textbooks, open-ended explorations, session notes, and CSV history archive. |

---

## 2. Directory Layouts & Blueprints

### A. Work Projects & Nested Papers
Work projects house academic research (e.g. `Agentic System For epidemiology` [SPARQ], `Combination of Evidence in MASs`).
```text
1 Work/
  Project Name/
    Home.md                   # type: project, status: [active], areas: []
    Milestones.md             # Outcome headings and task lists
    Research Log/             # Timestamped research entries (YYYY-MM-DD HHmmss-SSS.md)
      Research Log Index.md   # Automatic Dataview index of project research logs
    Scratch/                  # Explorations, derivations, drafts, prompts
      00 Scratch Index.md     # Curated links checked by Index Checker
      Attachments/            # Project-local attachments
    Attachments/              # Direct project attachments
    Papers/                   # Authored manuscripts and publications
      Paper Name/             # e.g. SPARQ v1 JAMIA
        Home.md               # type: paper, parent project link, stage, venue, manuscript link
        Milestones.md         # Paper-specific tasks and submission milestones
        Research Log/         # Manuscript-specific research logs and index
        Scratch/              # Paper-specific drafts, notes, and scratch index
        Attachments/
```

- **Shared vs. Paper Work**: General architecture, shared evaluations, and infrastructure live at project level. Manuscript drafts, submission tasks, target venues, and reviewer notes live in `Papers/Paper Name/`.
- **Status Filtering**: Tasks appear in `1 Work/Projects.md` only when the owning project is `active`. For paper tasks, **both** the parent project and the paper must be `status: [active]`.

### B. Personal Projects
Personal projects are lightweight, with no research log or scratch index needed.
```text
2 Personal/
  Home.md                     # Active projects, next actions, and project directory
  Inbox.md                    # Unsorted personal ideas and thoughts
  Routines/                   # Reusable checklists and recurring habits
  Project Name/
    Home.md                   # type: project, status: [active], areas: [learning, career]
    Milestones.md             # Milestones and tasks
    Notes/                    # Project notes, learning logs, designs, and reflections
```

- **Areas**: Assigned via `areas: [...]` in the project `Home.md` frontmatter (e.g., `learning`, `wellbeing`, `organization`, `career`). Do not create folder trees for areas.

### C. Library & Reading Management
Shared across Work and Personal. Never copy a resource into individual project folders.
```text
4 Library/
  Catalog.base                # Bases catalog: All, Explorations, Reading, Watching, and Finished views
  Sessions.md                 # Live view of the 200 most recent reading sessions
  Reading History.csv         # Long-term Excel-compatible archive for sessions > 200
  Items/                      # Resource records and Exploration notes
  Sessions/                   # Timestamped reading events (YYYY-MM-DD HHmmss-SSS Reading.md)
```

- **Books & Textbooks**: Set `status: [reading]` and update `current_page` and `total_pages` on the resource note in `4 Library/Items/`. Individual session notes are unnecessary for everyday book reading.
- **Papers & Articles**: Tracked via `4 Library/Sessions/` notes created via QuickAdd.
- **Overflow Archiving**: The folder `4 Library/Sessions/` retains only the latest 200 sessions. `3 System/Scripts/log-reading.js` automatically archives older sessions into `Reading History.csv` and trashes the markdown session note. Do not manually delete or corrupt the CSV header.
- **Explorations (`kind: exploration`)**: Open-ended interests (e.g., *DIY personal agents*). Use status `curious`, `exploring`, or `resting`. Tasks in explorations automatically appear in `Tasks Next.md` under the *Personal explorations* callout without requiring `#next`.

---

## 3. Metadata & Frontmatter Standards

Frontmatter must follow exact schema definitions so Dataview and Bases queries function correctly:

### Work Project `Home.md`
```yaml
---
type: project
status:
  - active    # active, paused, completed, or archived (always a YAML list)
areas: []
---
```

### Paper `Home.md`
```yaml
---
type: paper
project: "[[1 Work/Project Name/Home|Project Name]]"
status:
  - active    # active, paused, completed, archived (controls task visibility)
stage: idea   # idea, experiments, drafting, submitted, revision, published (publication progress)
target_venue: "JAMIA"
deadline: 2026-12-01
manuscript: "https://docs.google.com/..."
---
```

### Personal Project `Home.md`
```yaml
---
type: project
status:
  - active
areas:
  - organization
  - wellbeing
---
```

### Library Resource (`4 Library/Items/*.md`)
```yaml
---
title: "Book or Paper Title"
authors:
  - "Author Name"
kind: book      # book, textbook, paper, article, video, course
status:
  - reading     # saved, reading, finished, stopped
current_page: 45
total_pages: 320
progress: 14    # Numeric 0-100 without % sign
url: "https://..."
finished_on:
---
```

### Library Exploration (`4 Library/Items/*.md`)
```yaml
---
kind: exploration
status:
  - exploring   # curious, exploring, resting
topics:
  - agents
  - personal-systems
---
```

### Research Log (`1 Work/.../Research Log/*.md`)
```yaml
---
type: research-log
logged_at: 2026-11-19T12:00:00-06:00
project: "[[1 Work/Project Name/Home|Project Name]]"
paper: "[[1 Work/Project Name/Papers/Paper Name/Home|Paper Name]]"  # omitted if project-level
related_projects: []
---
```

### Reading Session (`4 Library/Sessions/*.md`)
```yaml
---
type: reading-event
logged_at: 2026-11-19T12:00:00-06:00
resource: "[[4 Library/Items/Resource Name|Resource Name]]"
projects: []
current_page: 120
takeaway: "Core summary or insight from the sitting"
---
```

---

## 4. Task Management & Tagging Rules

Tasks live directly inside their source notes—never copy tasks into secondary notes manually. DataviewJS and Obsidian Tasks aggregate them dynamically.

| Task Type | Primary Location | How to Surface on Dashboards |
| :--- | :--- | :--- |
| **Standalone work action** | `Tasks Next.md` | Automatically appears on `0 Home.md` (capped at 12). |
| **Unprocessed work capture** | `1 Work/Inbox.md` | Triage manually into a project milestone, `Tasks Next`, or scratchpad. |
| **Unprocessed personal idea** | `2 Personal/Inbox.md` | Triage manually into a personal project or exploration. |
| **Work project / paper task** | Project or paper `Milestones.md` | Appears in `1 Work/Projects.md` when project is `active`. |
| **Work immediate next action** | Project or paper `Milestones.md` | Add tag `#next`. Appears in `1 Work/Projects.md` and `Tasks Next.md`. |
| **Personal next action** | Personal `Milestones.md` or `Notes/*.md` | Add tag `#next`. Appears on `2 Personal/Home.md` and `Tasks Next.md` (Personal callout). |
| **Exploration task** | `4 Library/Items/*.md` (`kind: exploration`) | Any unfinished `- [ ]` checkbox appears under `Personal explorations` in `Tasks Next.md`. No `#next` needed. |

### Task Formatting
Use standard Obsidian Tasks format with completion metadata:
```markdown
- [ ] #task Write evaluation pipeline #next
- [x] #task Review background literature [completion:: 2026-11-19]
```
When archiving tasks in Milestones notes, move them under the `# Archived` heading.

---

## 5. Automated Tests & Quality Assurance

The vault contains automated test suites verifying query execution, link resolution, regex boundaries, and blueprint generation:

```bash
# Run fast Node.js test suite (does not require Obsidian running)
node --test "3 System/Tests/workflows.test.cjs" "3 System/Tests/personal.test.cjs"

# Full integration test suite (requires Obsidian running with CLI enabled)
python3 "3 System/Tests/run.py"
```

### Agent Rules Before Making Structural Changes:
1. **Run fast tests** to verify that property schemas or query regexes haven't broken.
2. **Dataview queries**: Do not alter Dataview property names (such as `current_page`, `total_pages`, `logged_at`, `status`) without checking `3 System/Tests/check-dataview.cjs` and dashboard queries.
3. **No stray paths**: When creating files or writing scripts, always resolve paths relative to the vault root. Never create absolute path fragments (e.g., `Users/...`) inside the vault.
4. **Preserve single sources of truth**: Cross-link with wikilinks (`[[Note Name]]`) instead of duplicating content across project boundaries.
