# PhD Planner

A local web app for planning work periods, deadlines, and monthly goals. The first launch starts with an empty plan.

## Run locally

From the vault root, run these commands with [uv](https://docs.astral.sh/uv/) and Node.js 22.12 or later.

```sh
cd phd_planner
uv venv --python 3.13
uv pip install -r requirements.txt
npm ci
npm run build
./scripts/start.sh
```

Open [the planner](http://127.0.0.1:8765) in your browser. The server runs in the background, so you can close the terminal after starting it. Use `./scripts/status.sh` to check it and `./scripts/stop.sh` to stop it. The status command exits with `0` when the planner responds and `1` otherwise.

Each script accepts `--port PORT`. Pass the same port to all three commands to manage a server on a different port. Logs are written to `.runtime/<port>/app.log`.

For a foreground session, use `.venv/bin/python app.py` and stop it with `Ctrl+C` in that terminal.

If you already have Python 3.10 or later, you can use `python3 -m venv .venv` and `.venv/bin/python -m pip install -r requirements.txt` in place of the two uv commands.

Run `npm run build` after changing the frontend. The Python server serves the compiled page and styles from `dist/`.

## Project layout

- `app.py` launches the server in the foreground.
- `planner/` contains the server, plan validation, storage, vault note handling, and spreadsheet import and export.
- `src/` contains the Astro page and Tailwind styles. `static/` contains the browser JavaScript and bundled fonts.
- `scripts/` contains the background start, stop, and status commands.
- `data/` stores the planner data. `.runtime/` holds local process state and logs.

## Use the planner

- **Gantt**, **Sheet**, **Month**, **Year**, and **Agenda** support search by title or track, track filtering, and **Deadlines Only**. The **Sheet** lists matching events in date order, 10 per page.
- Choose a date or click **Add Event** to schedule an event. Use **Set Deadline** in the upcoming deadlines card to add a deadline. On the Gantt, drag a bar to move its work period or drag an edge to adjust the start or end. Checklist changes save as you make them. Add an item with **Add** or Enter. Optional target dates appear as circles on the event’s Gantt track, including in months outside its work period. A numbered circle groups items that share a date. Hover over or focus a circle to see its checklist items.
- Edit the monthly goal directly in its card. Press Enter or leave the field to save. The card summarizes checklist progress for items ending in the selected month. **Upcoming deadlines** shows the countdown to each future deadline. The top bar has **Import Sheet**, **Export**, and the appearance toggle. Open **More options** for encryption and system appearance.
- **Download CSV** downloads the schedule as UTF-8 CSV with checklist summaries. **Copy TSV** copies the same columns as tab-separated text. An Excel workbook also includes the individual checklist items, target dates, and monthly goals.
- **Export Excel** downloads an `.xlsx` with `Events`, `Checklists`, and `Monthly goals` sheets. An empty export doubles as an import template. A single sheet with `Title` and `Deadline` also works. Use Excel dates or `YYYY-MM-DD` text. Optional columns are `Type`, `Start date` (work start), `Event ID`, `Vault note`, `Event URL`, `Event start date`, `Event end date`, and `Is deadline`. Set `Is deadline` to `FALSE` for an ordinary event, and put its end date in the `Deadline` column. Use `YYYY-MM` for goal months.
- **Import Excel** adds events with blank IDs and updates matching event IDs and goal months. The `Checklists` sheet, when present, supplies the checklist for each imported event and accepts an optional `Target date` column. Reimporting an exported workbook keeps those event IDs. Excel exports contain readable plan data, so keep personal exports somewhere private.
- **Import Sheet** accepts Excel files, CSV files, and pasted CSV or spreadsheet rows. Delimited rows contain event details and need `Title` and `Deadline` or `EndDate` columns.

## Link a vault note

Open an event and choose **Link note**. On a Mac, click **Browse files…** to open the macOS file picker in your vault. You can also search by Markdown filename or folder and see each match’s full vault-relative path. Select the file and click **Link note**. Markdown changes save to the original vault file when you leave the editor. You can also use **Save to file** and **Reload from file**. If the file changed while you were editing it, the planner keeps your draft in the editor and asks you to reload before saving again.

Linked notes open in **Preview**. Choose **Edit** to work on the Markdown source or **Split** to edit with a live preview. Preview supports headings, lists, task lists, tables, code blocks, and raster images with paths relative to the note. Obsidian links and embeds remain available in the source.

The planner stores the vault-relative link in your plan. The Markdown itself stays in the original file and follows the vault’s own sync and sharing settings. Excel includes the relative link. On another device, keep the same folder layout or use **Change note** to point to the file’s new location. You can launch with `--vault-dir` to point the planner at a different vault.

## Carry your personal plan to another device

1. Open **Menu** and click **Set up encryption**. Generate a unique password of at least 16 characters, save it in Apple Passwords, and enter it in the planner. This moves the current plan into `phd_planner/data/personal.enc`.
2. When you want to sync, commit and push `phd_planner/data/personal.enc`. Plain local plans live in `phd_planner/data/local/` and are ignored by Git. The encrypted plan is a binary file, so pull current changes before editing on another device.
3. Clone or pull on your other device, start the planner, and click **Unlock plan**. Retrieve the password from Apple Passwords. Other people who clone see their own empty local plan and receive the encrypted file.

Use **Lock plan** to return to the local plan. The app also locks the encrypted session after 30 minutes without a plan request or when the server stops. Keep your Apple Passwords entry available to recover your plan.
