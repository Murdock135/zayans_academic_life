const calendar = input.container;
calendar.classList.add("reading-calendar");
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
const month = now.getMonth();
const firstDate = new Date(Date.UTC(year, month - 1, 1));
const endDate = new Date(Date.UTC(year, month + 1, 1));
const firstDay = firstDate.toISOString().slice(0, 10);
const endDay = endDate.toISOString().slice(0, 10);

const titlesByDay = new Map();
for (const session of sessions) {
    const date = dv.date(session.logged_at)?.toISODate();
    if (!date || date < firstDay || date >= endDay) continue;

    let resource = session.resource;
    if (typeof resource === "string" && resource.startsWith("[[") && resource.endsWith("]]")) {
        resource = dv.parse(resource);
    }
    const title = typeof resource === "string"
        ? resource
        : resource?.path && (dv.page(resource.path)?.title ?? resource.display ?? resource.path);
    if (!titlesByDay.has(date)) titlesByDay.set(date, []);
    titlesByDay.get(date).push(title || "Untitled reading");
}

const monthFormat = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const weekdayShort = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const weekdayLong = new Intl.DateTimeFormat(undefined, { weekday: "long", timeZone: "UTC" });
const months = calendar.createDiv({ cls: "reading-calendar-months" });
let expandedDay;

for (const monthIndex of [month - 1, month]) {
    const startDate = new Date(Date.UTC(year, monthIndex, 1));
    const leadingDays = (startDate.getUTCDay() + 6) % 7;
    const monthLength = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    const card = months.createDiv({ cls: "reading-calendar-month" });
    const table = card.createEl("table", { cls: "reading-calendar-grid" });
    table.createEl("caption", { text: monthFormat.format(startDate) });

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
            const titles = titlesByDay.get(date) ?? [];
            const count = titles.length;
            const level = Math.min(count, maxLevel);
            const tile = cell.createEl(count ? "button" : "span", {
                cls: "reading-calendar-day",
                text: String(day),
                attr: { "data-date": date, ...levelAttributes(level) }
            });
            if (!count) continue;

            tile.type = "button";
            tile.setAttribute("aria-expanded", "false");
            tile.createEl("sup", { text: "•".repeat(Math.min(count, 2)), attr: { "aria-hidden": "true" } });
            const distinctTitles = [...new Set(titles)];
            tile.createSpan({
                cls: "reading-calendar-sr-only",
                text: ". " + count + (count === 1 ? " session. " : " sessions. ") + distinctTitles.join(". ")
            });
            const list = cell.createEl("ul", { cls: "reading-calendar-titles", attr: { "aria-hidden": "true" } });
            for (const title of distinctTitles) list.createEl("li", { text: title });

            tile.addEventListener("click", () => {
                expandedDay?.setAttribute("aria-expanded", "false");
                expandedDay = expandedDay === tile ? undefined : tile;
                expandedDay?.setAttribute("aria-expanded", "true");
            });
            tile.addEventListener("blur", () => {
                if (expandedDay === tile) {
                    tile.setAttribute("aria-expanded", "false");
                    expandedDay = undefined;
                }
            });
            tile.addEventListener("keydown", event => {
                if (event.key === "Escape" && expandedDay === tile) {
                    tile.setAttribute("aria-expanded", "false");
                    expandedDay = undefined;
                    event.stopPropagation();
                }
            });
        }
    }
}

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
