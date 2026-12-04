"use strict";

const calendarViews = new Set(["timeline", "table", "month", "year", "agenda"]);
const sheetPageSize = 10;
let activeTrack = "";
let sheetPage = 1;

function isDeadline(event) {
  return event.isDeadline !== false;
}

function filteredEvents() {
  const onlyDeadlines = byId("deadlines-only").checked;
  const query = byId("calendar-search").value.trim().toLocaleLowerCase();
  return chronologicalEvents().filter((event) =>
    (!activeTrack || event.type === activeTrack) && (!onlyDeadlines || isDeadline(event)) &&
    (!query || event.title.toLocaleLowerCase().includes(query) || event.type.toLocaleLowerCase().includes(query)));
}

function chronologicalEvents() {
  return [...(state?.plan.events || [])].sort((a, b) =>
    a.deadline.localeCompare(b.deadline) || a.title.localeCompare(b.title));
}

function eventsByDate(events) {
  const days = new Map();
  for (const event of events) {
    if (!days.has(event.deadline)) days.set(event.deadline, []);
    days.get(event.deadline).push(event);
  }
  return days;
}

function scheduledCount(count) {
  return `${dateNumber.format(count)} scheduled ${count === 1 ? "item" : "items"}`;
}

function deadlineStatus(deadline, today) {
  if (deadline === today) return element("span", "deadline-status due-today", "Due today");
  if (deadline < today) return element("span", "deadline-status deadline-passed", "Deadline passed");
  return null;
}

function checklistProgress(event, compact = false) {
  const total = event.checklist.length;
  if (!total) return null;
  const done = event.checklist.filter((item) => item.done).length;
  const fraction = `${done}/${total}`;
  const progress = element("span", done === total ? "checklist-complete" : "", compact ? fraction : `${fraction} complete`);
  if (compact) progress.append(element("span", "visually-hidden", " complete"));
  return progress;
}

function renderDashboard() {
  const metrics = byId("goal-metrics");
  const radar = byId("radar-list");
  metrics.hidden = !state;
  radar.replaceChildren();
  if (!state) {
    radar.append(element("li", "muted", planLoadFailed ? "Couldn’t open your plan." : "Loading deadlines…"));
    return;
  }

  const events = chronologicalEvents();
  const thisMonth = events.filter((event) => event.deadline.startsWith(monthKey(month)));
  const tasks = thisMonth.flatMap((event) => event.checklist);
  const percent = tasks.length ? Math.round(tasks.filter((task) => task.done).length * 100 / tasks.length) : 0;
  byId("goal-progress-bar").value = percent;
  byId("goal-progress-value").textContent = `${percent}%`;
  byId("goal-event-count").textContent = dateNumber.format(thisMonth.length);
  byId("goal-deadline-count").textContent = dateNumber.format(thisMonth.filter(isDeadline).length);

  const today = dateKey(new Date());
  const upcoming = events.filter((event) => isDeadline(event) && event.deadline >= today);
  if (!upcoming.length) radar.append(element("li", "muted", "No upcoming deadlines."));
  for (const event of upcoming) {
    const row = element("li", `radar-item event-${event.type.toLowerCase()}`);
    const link = eventLink(event, "radar-link", "");
    const details = element("span", "radar-details");
    const progress = checklistProgress(event);
    const summary = [event.type, shortDate.format(fromDateKey(event.deadline)), progress?.textContent].filter(Boolean);
    link.setAttribute("aria-description", summary.join(" · "));
    details.append(element("bdi", "radar-name", event.title));
    const days = (Date.parse(event.deadline) - Date.parse(today)) / 86400000;
    const countdown = element("span", "radar-countdown", days ? `${dateNumber.format(days)}d left` : "Today");
    if (days) countdown.setAttribute("aria-label", `${days} ${days === 1 ? "day" : "days"} left`);
    link.append(details, countdown);
    row.append(link);
    radar.append(row);
  }
}

function eventLink(event, className = "", title = event.title) {
  const link = element("a", className, title);
  link.href = `#/event/${event.id}`;
  link.dir = "auto";
  link.title = event.title;
  return link;
}

function daysOfMonth(date) {
  const first = monthStart(date);
  const days = Array((first.getDay() + 6) % 7).fill(null);
  for (let day = 1; day <= monthEnd(first).getDate(); day += 1) {
    days.push(new Date(first.getFullYear(), first.getMonth(), day, 12));
  }
  return days;
}

function weekdayHeaders(className) {
  const days = element("div", className);
  days.setAttribute("aria-hidden", "true");
  for (let index = 0; index < 7; index += 1) {
    days.append(element("span", "", weekday.format(new Date(2026, 0, 5 + index, 12))));
  }
  return days;
}

function renderMonthView(events) {
  const wrapper = element("div", "month-view");
  const dates = element("ol", "month-grid");
  dates.setAttribute("aria-label", monthFormat.format(month));
  const today = dateKey(new Date());
  const buckets = eventsByDate(events);

  for (const date of daysOfMonth(month)) {
    const cell = element("li", date ? "month-cell" : "month-cell month-spacer");
    dates.append(cell);
    if (!date) {
      cell.setAttribute("aria-hidden", "true");
      continue;
    }
    const key = dateKey(date);
    if (key === today) cell.classList.add("month-current");
    const items = buckets.get(key) || [];
    const add = button("month-day", dateNumber.format(date.getDate()), () => openEvent(null, key));
    add.disabled = !state;
    add.setAttribute("aria-label", `Add event on ${dayFormat.format(date)}`);
    if (key === today) add.setAttribute("aria-current", "date");
    cell.append(add);
    if (!items.length) continue;

    const list = element("ul", "month-items");
    for (const item of items.slice(0, 3)) {
      const entry = element("li", "");
      const link = eventLink(item, `month-event event-row event-${item.type.toLowerCase()}`);
      link.id = `event-${item.id}`;
      link.title = `${item.title} · ${item.type}`;
      link.setAttribute("aria-description", item.type);
      entry.append(link);
      list.append(entry);
    }
    cell.append(list);
    const count = button("month-compact-count", dateNumber.format(items.length), () => showAgendaFrom(key));
    count.setAttribute("aria-label", `View ${scheduledCount(items.length)} on ${dayFormat.format(date)}`);
    cell.append(count);
    if (items.length > 3) {
      const more = button("month-more", `+${items.length - 3} more`, () => showAgendaFrom(key));
      more.setAttribute("aria-label", `View all ${scheduledCount(items.length)} on ${dayFormat.format(date)}`);
      cell.append(more);
    }
  }
  wrapper.append(weekdayHeaders("month-weekdays"), dates);
  return wrapper;
}

function renderYearView(events) {
  const year = month.getFullYear();
  const today = dateKey(new Date());
  const buckets = eventsByDate(events);
  const yearGrid = element("div", "year-grid");

  for (let index = 0; index < 12; index += 1) {
    const date = new Date(year, index, 1, 12);
    const card = element("section", "mini-month");
    const count = events.filter((event) => event.deadline.startsWith(monthKey(date))).length;
    const heading = element("h2", "mini-heading");
    const name = calendarDateFormat({ month: "long" }).format(date);
    const open = button("mini-month-button", name, () => {
      month = date;
      chooseCalendarView("month");
      byId("month-title").focus();
    });
    open.setAttribute("aria-label", `${monthFormat.format(date)}, ${scheduledCount(count)}`);
    heading.append(open);
    card.append(heading, element("p", "mini-count", scheduledCount(count)));

    const dates = element("div", "mini-days");
    dates.setAttribute("role", "toolbar");
    dates.setAttribute("aria-label", `Dates in ${monthFormat.format(date)}`);
    dates.setAttribute("aria-describedby", "year-keyboard-help");
    const dayButtons = [];
    for (const day of daysOfMonth(date)) {
      if (!day) {
        const spacer = element("span", "");
        spacer.setAttribute("aria-hidden", "true");
        dates.append(spacer);
        continue;
      }
      const key = dateKey(day);
      const scheduled = buckets.get(key);
      const number = button("mini-day", dateNumber.format(day.getDate()),
        () => scheduled ? showAgendaFrom(key) : openEvent(null, key));
      const action = scheduled ? `View ${scheduledCount(scheduled.length)} on` : "Add event on";
      number.setAttribute("aria-label", `${action} ${dayFormat.format(day)}`);
      number.title = number.getAttribute("aria-label");
      number.tabIndex = -1;
      if (scheduled) {
        const types = [...new Set(scheduled.map((event) => event.type))].sort();
        const dots = element("span", "mini-date-dots");
        dots.setAttribute("aria-hidden", "true");
        for (const type of types) dots.append(element("span", `mini-date-dot event-${type.toLowerCase()}`));
        number.setAttribute("aria-description", types.join(", "));
        number.title += ` · ${types.join(", ")}`;
        number.append(dots);
      }
      if (key === today) number.setAttribute("aria-current", "date");
      dayButtons.push(number);
      dates.append(number);
    }
    let active = dates.querySelector('[aria-current="date"]') || dayButtons[0];
    active.tabIndex = 0;
    dates.addEventListener("focusin", ({ target }) => {
      active.tabIndex = -1;
      active = target;
      active.tabIndex = 0;
    });
    dates.addEventListener("keydown", (event) => {
      const index = dayButtons.indexOf(event.target);
      const next = { ArrowLeft: index - 1, ArrowRight: index + 1, ArrowUp: index - 7,
        ArrowDown: index + 7, Home: 0, End: dayButtons.length - 1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      dayButtons[next]?.focus();
    });
    card.append(dates);
    yearGrid.append(card);
  }
  return yearGrid;
}

function renderAgendaView(events) {
  const agenda = element("div", "agenda-view");
  if (!events.length) {
    agenda.append(element("p", "muted agenda-empty", "No scheduled items match this view."));
    return agenda;
  }
  const today = dateKey(new Date());
  let group;
  let list;
  let previousMonth;
  for (const [day, items] of eventsByDate(events)) {
    const date = fromDateKey(day);
    const key = monthKey(date);
    if (key !== previousMonth) {
      group = element("section", "agenda-month");
      group.append(element("h2", "", monthFormat.format(date)));
      list = element("ol", "agenda-days");
      group.append(list);
      agenda.append(group);
      previousMonth = key;
    }
    const row = element("li", "agenda-day");
    row.dataset.date = day;
    const heading = element("h3", "agenda-date", agendaDate.format(date));
    heading.setAttribute("aria-label", dayFormat.format(date));
    heading.tabIndex = -1;
    if (day === today) heading.setAttribute("aria-current", "date");
    const deadlines = element("ol", "agenda-events");
    for (const event of items) {
      const entry = element("li", `agenda-event event-row event-${event.type.toLowerCase()}`);
      const link = eventLink(event, "agenda-event-link");
      link.id = `event-${event.id}`;
      const meta = element("span", "agenda-meta");
      meta.append(element("span", "event-type", event.type));
      const progress = checklistProgress(event);
      if (progress) meta.append(progress);
      entry.append(link, meta);
      deadlines.append(entry);
    }
    const dayHeader = element("div", "agenda-day-heading");
    const add = button("quiet agenda-add", "+ Add", () => openEvent(null, day));
    add.setAttribute("aria-label", `Add event on ${dayFormat.format(date)}`);
    dayHeader.append(heading, add);
    const status = items.some(isDeadline) ? deadlineStatus(day, today) : null;
    if (status) dayHeader.append(status);
    row.append(dayHeader, deadlines);
    list.append(row);
  }
  return agenda;
}

function jumpToAgendaDate(date, focus = false) {
  const rows = [...byId("calendar-alternate").querySelectorAll(".agenda-day")];
  const row = rows.find((item) => item.dataset.date >= date) || rows.at(-1);
  if (!row) return;
  row.scrollIntoView({ block: "start" });
  if (focus) row.querySelector("h3").focus({ preventScroll: true });
}

function showAgendaFrom(date) {
  month = monthStart(fromDateKey(date));
  chooseCalendarView("agenda");
  jumpToAgendaDate(date, true);
}

function renderTableView(events) {
  const wrapper = element("div", "sheet-scroll");
  wrapper.tabIndex = 0;
  wrapper.setAttribute("role", "region");
  wrapper.setAttribute("aria-label", "Scrollable event sheet");
  const table = element("table", "schedule-sheet");
  const head = table.createTHead().insertRow();
  for (const label of ["Deliverable", "Track", "Work start", "Due / End", "Checklist", "Vault note"]) {
    const cell = element("th", "", label);
    cell.scope = "col";
    head.append(cell);
  }
  const body = table.createTBody();
  if (!events.length) {
    const empty = body.insertRow().insertCell();
    empty.colSpan = head.cells.length;
    empty.textContent = "No events match this view.";
  }
  for (const event of events) {
    const row = body.insertRow();
    row.className = `event-${event.type.toLowerCase()}`;
    const title = eventLink(event, "sheet-title");
    title.id = `event-${event.id}`;
    row.insertCell().append(title);
    row.insertCell().append(element("span", "event-type", event.type));
    for (const date of [event.start, event.deadline]) {
      const cell = row.insertCell();
      if (date) {
        const time = element("time", "", eventFactDate.format(fromDateKey(date)));
        time.dateTime = date;
        cell.append(time);
      } else cell.textContent = "—";
    }
    if (isDeadline(event)) row.cells[3].append(element("i", "sheet-deadline", "Deadline"));
    row.insertCell().append(checklistProgress(event) || "—");
    const note = row.insertCell();
    if (event.note) note.append(eventLink(event, "sheet-note", event.note.split("/").at(-1)));
    else note.textContent = "—";
  }
  wrapper.append(table);
  return wrapper;
}

function renderEventSheet(host) {
  const events = filteredEvents();
  const lastPage = Math.max(1, Math.ceil(events.length / sheetPageSize));
  sheetPage = Math.min(sheetPage, lastPage);
  const start = (sheetPage - 1) * sheetPageSize;
  const end = Math.min(start + sheetPageSize, events.length);
  host.replaceChildren(renderTableView(events.slice(start, end)));
  const range = events.length ?
    `${dateNumber.format(start + 1)}–${dateNumber.format(end)} of ${dateNumber.format(events.length)} events` :
    "0 events";
  byId("sheet-range").textContent = range;
  byId("sheet-page").textContent = `Page ${dateNumber.format(sheetPage)} of ${dateNumber.format(lastPage)}`;
  byId("sheet-previous").disabled = sheetPage === 1;
  byId("sheet-next").disabled = sheetPage === lastPage;
}

function moveSheetPage(direction, button) {
  sheetPage += direction;
  renderEventSheet(byId("calendar-alternate"));
  if (button.disabled) byId(direction < 0 ? "sheet-next" : "sheet-previous").focus({ preventScroll: true });
}

function renderAlternateCalendar(view) {
  const host = byId("calendar-alternate");
  if (!state) {
    const message = element("div", "alternate-loading", planLoadFailed ? "Couldn’t open your plan" : "Loading your plan…");
    if (planLoadFailed) message.append(button("quiet", "Try again", refreshState));
    host.replaceChildren(message);
    return;
  }
  if (view === "table") {
    byId("deadline-count").textContent = "";
    renderEventSheet(host);
    return;
  }
  const events = filteredEvents();
  const monthEvents = events.filter((event) => event.deadline.startsWith(monthKey(month)));
  const yearEvents = events.filter((event) => event.deadline.startsWith(`${month.getFullYear()}-`));
  if (view === "agenda") {
    host.replaceChildren(renderAgendaView(events));
    byId("deadline-count").textContent = scheduledCount(events.length);
  } else if (view === "year") {
    host.replaceChildren(renderYearView(yearEvents));
    byId("deadline-count").textContent = scheduledCount(yearEvents.length);
  } else {
    host.replaceChildren(renderMonthView(monthEvents));
    byId("deadline-count").textContent = scheduledCount(monthEvents.length);
  }
}
