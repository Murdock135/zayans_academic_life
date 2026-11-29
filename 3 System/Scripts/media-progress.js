const watching = input.mode === "watching";
const fields = watching
    ? [["episodes_watched", "Episodes watched", 0], ["total_episodes", "Episodes in season", 1], ["season", "Season", 0]]
    : [["current_page", "Current page", 0], ["total_pages", "Total pages", 1]];
const [[countKey], [totalKey]] = fields;

const items = dv.pages(JSON.stringify(input.folder))
    .filter(item => dv.array(item.status).includes(input.mode) &&
        (watching ? item.kind === "show" : ["book", "textbook"].includes(item.kind)))
    .sort(item => item.file.mtime, "desc");
const visibleItems = watching ? items : items.limit(5);
// Use the container created before dv.view loads so overlapping refreshes render separately.
const list = input.container;
list.classList.add("media-progress-list");
list.setAttribute("data-mode", input.mode);

if (!visibleItems.length) {
    list.createEl("p", {
        text: watching ? "Use the TV Show template in 4 Library/Items to add a show." : "No books or textbooks marked as reading.",
        cls: "media-progress-empty"
    });
}

for (const item of visibleItems) {
    const title = item.title || item.file.name;
    const authors = watching ? "" : dv.array(item.authors ?? []).join(", ");
    const card = list.createEl("article", { cls: "media-progress-card" });
    const header = card.createEl("div", { cls: "media-progress-header" });
    header.createEl("a", {
        cls: "internal-link",
        text: authors ? title + " (" + authors + ")" : title,
        attr: { href: item.file.path, "data-href": item.file.path }
    });
    const edit = header.createEl("button", {
        cls: "media-progress-edit",
        attr: { type: "button", "aria-expanded": "false", "aria-label": "Edit progress for " + title }
    });
    const track = card.createEl("div", {
        cls: watching ? "media-progress-track" : "media-progress-track media-progress-track-reading",
        attr: { role: "progressbar", "aria-label": title }
    });

    const form = card.createEl("form", { cls: "media-progress-form" });
    form.hidden = true;
    const controls = fields.map(([key, name, min]) => {
        const label = form.createEl("label", { text: name });
        return label.createEl("input", { attr: { name: key, type: "number", min, step: 1, required: "" } });
    });
    const save = form.createEl("button", { text: "Save", attr: { type: "submit" } });
    const cancel = form.createEl("button", { text: "Cancel", attr: { type: "button" } });
    const error = form.createEl("span", { cls: "media-progress-error", attr: { role: "alert" } });

    let values = fields.map(([key]) => item[key]);
    function updateCard() {
        const [count, total, season] = values;
        const known = Number.isFinite(count) && count >= 0 && Number.isFinite(total) && total > 0;
        const pct = known ? Math.min(100, count / total * 100) : 0;
        const fraction = known ? count + "/" + total : "";
        edit.textContent = watching
            ? (known && Number.isInteger(season) ? fraction + " (Season " + season + ")" : fraction || "Set progress")
            : (known ? Math.round(pct) + "% (" + fraction + ")" : "Set progress");
        track.style.setProperty("--media-fill", pct + "%");
        if (known) track.setAttribute("aria-valuenow", String(Math.round(pct)));
        else track.removeAttribute("aria-valuenow");
        track.setAttribute("aria-valuetext", known ? edit.textContent : "Progress unset");
    }
    updateCard();

    function toggleEditor(open) {
        form.hidden = !open;
        edit.setAttribute("aria-expanded", String(open));
        error.textContent = "";
        if (open) {
            controls.forEach((control, index) => { control.value = values[index] ?? ""; });
            controls[0].focus();
        } else {
            edit.focus();
        }
    }

    edit.addEventListener("click", () => toggleEditor(form.hidden));
    cancel.addEventListener("click", () => toggleEditor(false));
    form.addEventListener("submit", async event => {
        event.preventDefault();
        if (save.disabled || !form.reportValidity()) return;
        const updated = controls.map(control => control.valueAsNumber);
        if (updated[0] > updated[1]) {
            error.textContent = watching ? "Episodes watched cannot exceed the season total." : "Current page cannot exceed total pages.";
            return;
        }

        edit.disabled = save.disabled = cancel.disabled = true;
        error.textContent = "";
        try {
            const file = dv.app.vault.getFileByPath(item.file.path);
            if (!file) throw new Error("The Library note has moved or been deleted.");
            await dv.app.fileManager.processFrontMatter(file, frontmatter => {
                fields.forEach(([key], index) => { frontmatter[key] = updated[index]; });
            });
            values = updated;
            updateCard();
            toggleEditor(false);
        } catch (failure) {
            error.textContent = failure.message || "Could not save progress.";
        } finally {
            edit.disabled = save.disabled = cancel.disabled = false;
            if (form.hidden) edit.focus();
        }
    });
}
