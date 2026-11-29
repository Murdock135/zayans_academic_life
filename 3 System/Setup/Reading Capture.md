# Reading capture

[[0 Home]] · [[Catalog.base|Library]] · [[Sessions|Sessions]]

The **Log reading** macro creates a timestamped note in `4 Library/Sessions` for a paper or online article and opens it for editing. For ordinary book or textbook reading, update the page on the shared Library resource. Link the relevant project Home when useful.

## Enable and use

1. Enable **QuickAdd** in Settings → Community plugins. The included official release is 2.27.0 and requires Obsidian 1.13.0 or newer, according to its manifest. If your app is older, update Obsidian or install a compatible QuickAdd release and recreate the choice using the settings below.
2. Open the command palette and run **QuickAdd: Log reading**. Alternatively run QuickAdd and select Log reading. You can assign a hotkey in Settings → Hotkeys.
3. In the new event, set `resource` to the paper or article’s wikilink and write a `takeaway`. Add `current_page` and project links when useful.
4. Open Home’s **Paper reading** table to see the session. If the resource has `total_pages`, the table calculates the session percentage from `current_page`. The Reading Progress plugin can update the resource from a newer linked session.

For material without page counts, use the takeaway or note body to record where you stopped.

The name has the form `2026-09-24 143052-123 Reading.md` (local date, time, milliseconds). If the target name already exists, QuickAdd is configured to append a duplicate suffix rather than overwrite it. The event's `logged_at` property includes the timezone offset; Home and [[Sessions|Sessions]] sort by it, with file-creation time as a fallback for older entries.

Keep the latest 200 session notes in `4 Library/Sessions/`. The **Log reading** macro runs `3 System/Scripts/log-reading.js` before creating a new event. If the folder already contains 200 sessions, the script appends the oldest session's properties and body to `4 Library/Reading History.csv`, verifies the saved CSV, and moves the old Markdown file to Obsidian's trash. It then runs the hidden **Create reading event** template choice. The CSV opens directly in Excel and is the long-term archive; the Markdown folder is the useful recent window.

If recording a past session, edit `logged_at` to when you actually read. The filename can keep its creation timestamp. If you accidentally create an empty event, delete that event through Obsidian.

## Choice settings

| Setting | Value |
| --- | --- |
| Name | Create reading event (invoked by the Log reading macro) |
| Type | Template |
| Template path | 3 System/Templates/Capture/Reading Event.md |
| Filename format | `{{DATE:YYYY-MM-DD HHmmss-SSS}} Reading` |
| Destination | 4 Library/Sessions |
| Open created file | On |
| View mode | Live Preview |
| Expose as command | Off |
| Existing file behavior | Create another file → Append duplicate suffix |

Use the QuickAdd command, not core Insert template, for this capture template: QuickAdd expands its date tokens. The old manual fallback is retained under 3 System/Reference/Legacy Templates; QuickAdd is the normal creation path.

The workflow test suite exercises the real QuickAdd Template choice with a temporary destination, checks two unique events and their timestamps, and verifies Home and History. See [[README|Workflow tests]]. See [QuickAdd Template choices](https://quickadd.obsidian.guide/docs/Choices/TemplateChoice/) and [format syntax](https://quickadd.obsidian.guide/docs/FormatSyntax/).

## If metadata appears as plain text

The lines between `---` are stored properties. They should appear as editable fields in Live Preview. Set Settings → Editor → Default editing mode to **Live Preview** and Properties in document to **Visible**. For an already-open note, use its three-dot menu to turn off **Source mode**. QuickAdd is configured to open new reading events in Live Preview. If configuration was changed while Obsidian was running, reload the app; if an old in-memory setting was saved back over it, choose these settings in the UI. The reading-event body remains blank below Properties, which you can collapse while writing.
