# PhD Planner

A local web app for planning work periods, deadlines, and monthly goals. The first launch starts with an empty plan.

## Run locally

From the vault root, run these commands with [uv](https://docs.astral.sh/uv/):

```sh
cd phd_planner
uv venv --python 3.13
uv pip install -r requirements.txt
.venv/bin/python app.py
```

Open [the planner](http://127.0.0.1:8765) in your browser. Once the dependencies are installed, use `.venv/bin/python app.py` for subsequent launches. Stop it with `Ctrl+C`.

If you already have Python 3.10 or later, you can use `python3 -m venv .venv` and `.venv/bin/python -m pip install -r requirements.txt` in place of the two uv commands.

## Use the planner

- **Table / Sheet View** lists every event in date order, 10 per page. **Gantt Calendar**, **Month**, **Year**, and **Agenda** support track filtering and **Deadlines Only**.
- Choose a date or click **Add Event** to schedule an event. Use **Set Deadline** in the upcoming deadlines card to add a deadline. Select an item’s title, bar, or diamond to open its page, where you can edit details, use its checklist, or open its vault note.
- Edit the monthly goal directly in its card. The card summarizes checklist progress for items ending in the selected month. **Upcoming deadlines** shows the countdown to each future deadline. The top bar has **Import Sheet**, **Export**, and the appearance toggle. Open **More options** for encryption and system appearance.
- **Export as CSV** downloads the full schedule as a UTF-8 CSV with checklist summaries. Use Excel for a workbook that can be imported into the planner.
- **Export Excel** downloads an `.xlsx` with `Events`, `Checklists`, and `Monthly goals` sheets. An empty export doubles as an import template. A single sheet with `Title` and `Deadline` also works. Use Excel dates or `YYYY-MM-DD` text. Optional columns are `Type`, `Start date` (work start), `Event ID`, `Vault note`, `Event URL`, `Event start date`, `Event end date`, and `Is deadline`. Set `Is deadline` to `FALSE` for an ordinary event, and put its end date in the `Deadline` column. Use `YYYY-MM` for goal months.
- **Import Excel** adds events with blank IDs and updates matching event IDs and goal months. The `Checklists` sheet, when present, supplies the checklist for each imported event. Reimporting an exported workbook keeps those event IDs. Excel exports contain readable plan data, so keep personal exports somewhere private.

## Link a vault note

Open an event and choose **Link note**. On a Mac, click **Browse files…** to open the macOS file picker in your vault. You can also search by Markdown filename or folder and see each match’s full vault-relative path. Select the file and click **Link note**. Edit the Markdown on the event page and choose **Save to file**. The planner writes directly to the original vault file. When you return to the browser, it reloads the file if you have no unsaved changes. You can also use **Reload from file**. If the file changed while you were editing it, the planner keeps your draft in the editor and asks you to reload before saving again.

Linked notes open in **Preview**. Choose **Edit** to work on the Markdown source. You can switch back to Preview to see the current draft before saving. Preview supports headings, lists, task lists, tables, code blocks, and raster images with paths relative to the note. Obsidian links and embeds remain available in the source.

The planner stores the vault-relative link in your plan. The Markdown itself stays in the original file and follows the vault’s own sync and sharing settings. Excel includes the relative link. On another device, keep the same folder layout or use **Change note** to point to the file’s new location. You can launch with `--vault-dir` to point the planner at a different vault.

## Carry your personal plan to another device

1. Open **Menu** and click **Set up encryption**. Generate a unique password of at least 16 characters, save it in Apple Passwords, and enter it in the planner. This moves the current plan into `phd_planner/data/personal.enc`.
2. When you want to sync, commit and push `phd_planner/data/personal.enc`. Plain local plans live in `phd_planner/data/local/` and are ignored by Git. The encrypted plan is a binary file, so pull current changes before editing on another device.
3. Clone or pull on your other device, start the planner, and click **Unlock plan**. Retrieve the password from Apple Passwords. Other people who clone see their own empty local plan and receive the encrypted file.

Use **Lock plan** to return to the local plan. The app also locks the encrypted session after 30 minutes without a plan request or when the server stops. Keep your Apple Passwords entry available to recover your plan.
