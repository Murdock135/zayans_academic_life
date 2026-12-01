const calendar = input.container;
const maxLevel = 10;

function levelAttributes(level) {
    return {
        "data-level": String(level),
        style: "--reading-calendar-level: " + level
    };
}

const sessions = dv.pages('"4 Library/Sessions"')
    .where(session => session.type === "reading-event")
    .sort(session => session.logged_at)
    .array();
const historyPath = "4 Library/Reading History.csv";
if (dv.app.vault.getAbstractFileByPath(historyPath)) {
    try {
        const liveNames = new Set(sessions.map(session => session.file.name + ".md"));
        const archived = await dv.io.csv(historyPath);
        sessions.push(...archived.where(session => !liveNames.has(session.filename)));
    } catch {
        calendar.createEl("p", { text: "Could not load the reading archive." });
    }
}

const now = new Date();
const year = now.getFullYear();

const sessionsByDay = new Map();
for (const session of sessions) {
    const date = dv.date(session.logged_at)?.toISODate();
    if (!date) continue;

    let resource = session.resource;
    if (typeof resource === "string" && resource.startsWith("[[") && resource.endsWith("]]")) {
        resource = dv.parse(resource);
    }
    const title = typeof resource === "string"
        ? resource
        : resource?.path && (dv.page(resource.path)?.title ?? resource.display ?? resource.path);
    if (!sessionsByDay.has(date)) sessionsByDay.set(date, []);
    sessionsByDay.get(date).push({
        title: title || "Untitled reading",
        path: session.file?.path,
        takeaway: session.takeaway,
        notes: session.notes
    });
}

let rightMonthIndex = now.getMonth();

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });
const navigation = calendar.createDiv({
    cls: "reading-calendar-navigation", attr: { role: "group", "aria-label": "Reading calendar navigation" }
});
const today = navigation.createEl("button", { text: "Today", attr: { type: "button" } });
const previousMonth = navigation.createEl("button", {
    cls: "reading-calendar-month-arrow", text: "‹", attr: { type: "button", "aria-label": "Previous month" }
});
const nextMonth = navigation.createEl("button", {
    cls: "reading-calendar-month-arrow", text: "›", attr: { type: "button", "aria-label": "Next month" }
});
const displayedMonths = navigation.createSpan({ cls: "reading-calendar-sr-only", attr: { role: "status" } });
const months = calendar.createDiv({ cls: "reading-calendar-months" });
const viewWindow = calendar.ownerDocument.defaultView;
let openDay;
let hoverCloseTimer;

function positionOpenList() {
    if (!openDay?.list.hasAttribute("popover")) return;
    const { tile, list, preferAbove } = openDay;
    const { left, top, bottom, width } = tile.getBoundingClientRect();
    const margin = 8;
    const viewportWidth = viewWindow.innerWidth;
    const viewportHeight = viewWindow.innerHeight;
    if (!tile.isConnected || bottom < 0 || top > viewportHeight) {
        closeList();
        return;
    }

    list.style.minWidth = Math.min(width, viewportWidth - 2 * margin) + "px";
    const popup = list.getBoundingClientRect();
    const spaceAbove = top - margin;
    const spaceBelow = viewportHeight - bottom - margin;
    const above = (preferAbove && spaceAbove >= popup.height) ||
        (spaceBelow < popup.height && spaceAbove > spaceBelow);
    list.style.left = Math.max(margin, Math.min(left, viewportWidth - popup.width - margin)) + "px";
    const anchor = above ? top - popup.height + 1 : bottom - 1;
    list.style.top = Math.max(margin, Math.min(anchor, viewportHeight - popup.height - margin)) + "px";
}

function closeList() {
    clearTimeout(hoverCloseTimer);
    if (!openDay) return;
    const { tile, list } = openDay;
    openDay.pinned = false;
    openDay = undefined;
    tile.setAttribute("aria-expanded", "false");
    if (list.hasAttribute("popover")) {
        viewWindow.removeEventListener("scroll", positionOpenList, true);
        viewWindow.removeEventListener("resize", positionOpenList);
        if (list.matches(":popover-open")) list.hidePopover();
    }
    list.hidden = true;
}

function showList(day) {
    clearTimeout(hoverCloseTimer);
    if (openDay === day) return;
    closeList();
    openDay = day;
    day.tile.setAttribute("aria-expanded", "true");
    day.list.hidden = false;
    if (day.list.hasAttribute("popover")) {
        day.list.showPopover();
        viewWindow.addEventListener("scroll", positionOpenList, true);
        viewWindow.addEventListener("resize", positionOpenList);
        positionOpenList();
    }
}

dv.component.register(closeList);

function renderMonth(monthIndex) {
    const startDate = new Date(Date.UTC(year, monthIndex, 1));
    const label = monthFormat.format(startDate);
    const leadingDays = (startDate.getUTCDay() + 6) % 7;
    const monthLength = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const card = months.createDiv({ cls: "reading-calendar-month" });
    const table = card.createEl("table", { cls: "reading-calendar-grid" });
    table.createEl("caption", { text: label });

    const weekdays = table.createEl("thead").createEl("tr");
    for (let weekday = 0; weekday < 7; weekday++) {
        const date = new Date(Date.UTC(year, monthIndex, 1 - leadingDays + weekday));
        weekdays.createEl("th", {
            text: weekdayShort.format(date),
            attr: { scope: "col", "aria-label": weekdayLong.format(date) }
        });
    }

    const weeks = table.createEl("tbody");
    for (let week = 1 - leadingDays; week <= monthLength; week += 7) {
        const row = weeks.createEl("tr");
        for (let day = week; day < week + 7; day++) {
            const cell = row.createEl("td");
            if (day < 1 || day > monthLength) continue;

            const date = new Date(Date.UTC(year, monthIndex, day)).toISOString().slice(0, 10);
            const entries = sessionsByDay.get(date) ?? [];
            const count = entries.length;
            const level = Math.min(count, maxLevel);
            const entry = count ? cell.createDiv({ cls: "reading-calendar-entry-day" }) : cell;
            const tile = entry.createEl(count ? "button" : "span", {
                cls: "reading-calendar-day",
                text: String(day),
                attr: { "data-date": date, ...levelAttributes(level) }
            });
            if (!count) continue;

            tile.type = "button";
            tile.setAttribute("aria-expanded", "false");
            tile.createEl("sup", { text: "•".repeat(Math.min(count, 2)), attr: { "aria-hidden": "true" } });
            tile.createSpan({
                cls: "reading-calendar-sr-only",
                text: ". " + count + (count === 1 ? " session" : " sessions")
            });
            const list = entry.createEl("ul", { cls: "reading-calendar-titles", attr: { hidden: "" } });
            if (typeof list.showPopover === "function") list.setAttribute("popover", "manual");
            const disclosure = { tile, list, preferAbove: week + 7 > monthLength, pinned: false };
            for (const { title, path, takeaway, notes } of entries) {
                const item = list.createEl("li");
                if (path) {
                    const link = item.createEl("a", {
                        cls: "internal-link",
                        text: title,
                        attr: { href: path, "data-href": path }
                    });
                    link.addEventListener("click", event => {
                        event.preventDefault();
                        event.stopPropagation();
                        void dv.app.workspace.openLinkText(path, dv.currentFilePath, event.metaKey || event.ctrlKey);
                    });
                } else {
                    const details = item.createEl("details");
                    details.createEl("summary", { text: title });
                    details.createDiv({
                        cls: "reading-calendar-archived-notes",
                        text: [takeaway, notes].filter(Boolean).join("\n\n") || "No notes saved for this session."
                    });
                }
            }

            let hoverDismissed = false;
            function showHover(event) {
                if (event.pointerType !== "touch" && !hoverDismissed) showList(disclosure);
            }

            entry.addEventListener("pointerenter", showHover);
            entry.addEventListener("pointermove", showHover);
            entry.addEventListener("pointerleave", event => {
                if (entry.contains(event.relatedTarget)) return;
                hoverDismissed = false;
                if (openDay !== disclosure || disclosure.pinned || list.contains(calendar.ownerDocument.activeElement)) return;
                hoverCloseTimer = setTimeout(closeList, 250);
            });
            tile.addEventListener("click", () => {
                if (openDay === disclosure && disclosure.pinned) {
                    hoverDismissed = true;
                    closeList();
                    return;
                }
                showList(disclosure);
                disclosure.pinned = true;
            });
            entry.addEventListener("focusout", event => {
                if (openDay === disclosure && !entry.contains(event.relatedTarget)) closeList();
            });
            entry.addEventListener("keydown", event => {
                if (event.key !== "Escape" || openDay !== disclosure) return;
                hoverDismissed = true;
                closeList();
                tile.focus();
                event.stopPropagation();
            });
        }
    }

    return label;
}

function renderMonths() {
    closeList();
    months.replaceChildren();
    const first = renderMonth(rightMonthIndex - 1);
    const last = renderMonth(rightMonthIndex);
    displayedMonths.textContent = first + " to " + last;
}

previousMonth.addEventListener("click", () => {
    rightMonthIndex--;
    renderMonths();
});
nextMonth.addEventListener("click", () => {
    rightMonthIndex++;
    renderMonths();
});
today.addEventListener("click", () => {
    const currentDate = new Date();
    rightMonthIndex = (currentDate.getFullYear() - year) * 12 + currentDate.getMonth();
    renderMonths();
});
renderMonths();

const legend = calendar.createDiv({ cls: "reading-calendar-legend" });
legend.createSpan({ text: "Sessions per day" });

const zero = legend.createSpan({ cls: "reading-calendar-legend-key" });
zero.createSpan({ cls: "reading-calendar-swatch", attr: { ...levelAttributes(0), "aria-hidden": "true" } });
zero.createSpan({ text: "0" });

const scale = legend.createSpan({ cls: "reading-calendar-legend-key" });
scale.createSpan({ text: "1" });
const ramp = scale.createSpan({ cls: "reading-calendar-ramp", attr: { "aria-hidden": "true" } });
for (let level = 1; level <= maxLevel; level++) {
    const label = level === maxLevel ? level + "+" : String(level);
    ramp.createSpan({ cls: "reading-calendar-swatch", attr: { ...levelAttributes(level), title: label } });
}
scale.createSpan({ text: maxLevel + "+" });
