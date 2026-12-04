"use strict";

const byId = (id) => document.getElementById(id);
const calendarDateFormat = (options) => new Intl.DateTimeFormat(undefined, { calendar: "gregory", ...options });
const monthFormat = calendarDateFormat({ month: "long", year: "numeric" });
const shortMonthFormat = calendarDateFormat({ month: "short", year: "numeric" });
const yearFormat = calendarDateFormat({ year: "numeric" });
const dayFormat = calendarDateFormat({ dateStyle: "full" });
const shortDate = calendarDateFormat({ month: "short", day: "numeric" });
const eventFactDate = calendarDateFormat({ month: "short", day: "numeric", year: "numeric" });
const agendaDate = calendarDateFormat({ weekday: "short", month: "short", day: "numeric" });
const weekday = calendarDateFormat({ weekday: "short" });
const dateNumber = new Intl.NumberFormat(undefined, { numberingSystem: dayFormat.resolvedOptions().numberingSystem });
const calendar = byId("calendar");
const calendarScroll = byId("calendar-scroll");
const eventDialog = byId("event-dialog");
const eventForm = byId("event-form");
const eventFields = eventForm.elements;
const goalForm = byId("goal-form");
const goalInput = byId("goal-input");
const goalDrafts = new Map();
const goalSaves = new Map();
const storageDialog = byId("storage-dialog");
const storageForm = byId("storage-form");
const importDialog = byId("import-dialog");
const importForm = byId("import-form");
const exportDialog = byId("export-dialog");
let exportRequest = 0;
let exportRows = "";
const monthStart = (date) => new Date(date.getFullYear(), date.getMonth(), 1, 12);
const pad = (number) => String(number).padStart(2, "0");
const monthKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
const dateKey = (date) => `${monthKey(date)}-${pad(date.getDate())}`;
const fromDateKey = (value) => new Date(`${value}T12:00:00`);
const securityChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("phd-planner-lock") : null;

let month = monthStart(new Date());
let state;
let editing;
let planWrites = Promise.resolve();
let lockTimer;
let planLoadFailed = false;
let calendarView = "timeline";
try {
  const savedView = localStorage.getItem("phd-planner-view");
  if (calendarViews.has(savedView)) calendarView = savedView;
} catch { /* Use the timeline for this session. */ }

function element(tag, className, contents) {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (contents !== undefined) item.textContent = contents;
  return item;
}

function button(className, label, action) {
  const item = element("button", className, label);
  item.type = "button";
  item.addEventListener("click", action);
  return item;
}

async function request(url, options) {
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    throw new Error("The planner server isn’t responding. Start it and try again.", { cause: error });
  }
  if (!response.ok) {
    const payload = await response.json().catch(() => ({}));
    throw new Error(payload.error || "The planner could not complete that request.");
  }
  return response;
}

async function jsonRequest(url, method = "GET", data) {
  const options = { method };
  if (method !== "GET") {
    options.headers = { "Content-Type": "application/json" };
    options.body = JSON.stringify(data);
  }
  return (await request(url, options)).json();
}

function showStatus(message, isError = false) {
  const status = byId("plan-status");
  status.textContent = message;
  status.classList.toggle("error", isError);
}

function setError(id, message = "") {
  const error = byId(id);
  error.hidden = !message;
  error.textContent = message;
}

async function inForm(form, errorId, action) {
  if (form.getAttribute("aria-busy") === "true") return;
  setError(errorId);
  form.setAttribute("aria-busy", "true");
  const controls = [...form.querySelectorAll("button")].filter((control) => !control.disabled);
  controls.forEach((control) => { control.disabled = true; });
  try {
    await action();
  } catch (error) {
    setError(errorId, error.message);
  } finally {
    form.removeAttribute("aria-busy");
    controls.forEach((control) => { control.disabled = false; });
  }
}

function monthEnd(date) {
  return new Date(date.getFullYear(), date.getMonth() + 1, 0, 12);
}

function workOverlaps(event, first, last) {
  return (event.start || event.deadline) <= last && event.deadline >= first;
}

function visibleInMonth(event, date) {
  const prefix = `${monthKey(date)}-`;
  return workOverlaps(event, dateKey(date), dateKey(monthEnd(date))) ||
    event.checklist.some((item) => item.targetDate?.startsWith(prefix));
}

function dayClasses(day, todayKey) {
  const classes = [];
  if (day.getDay() === 0 || day.getDay() === 6) classes.push("weekend");
  if (day.getDay() === 1 && day.getDate() !== 1) classes.push("week-start");
  if (dateKey(day) === todayKey) classes.push("current-day");
  return classes.join(" ");
}

function renderEvent(event, lastDay, currentMonth, today) {
  const row = element("div", `calendar-row event-row event-${event.type.toLowerCase()}`);
  const label = eventLink(event, "row-label event-label", "");
  label.removeAttribute("dir");
  label.id = `event-${event.id}`;
  const hardDeadline = isDeadline(event);
  const title = element("span", "track-title");
  const symbol = element("i", hardDeadline ? "track-symbol hard-deadline" : "track-symbol");
  symbol.setAttribute("aria-hidden", "true");
  title.append(symbol, element("bdi", "event-title", event.title));
  label.append(title);
  const dueDate = fromDateKey(event.deadline);
  const meta = element("span", "event-meta");
  meta.append(element("span", "event-type", event.type));
  const start = event.start || event.deadline;
  const startText = shortDate.format(fromDateKey(start));
  const endText = shortDate.format(dueDate);
  const dateText = start === event.deadline ? endText : `${startText} → ${endText}`;
  const dates = element("time", "event-due", dateText);
  dates.dateTime = event.deadline;
  dates.setAttribute("aria-label", `${hardDeadline ? "Due" : "Ends"} ${dayFormat.format(dueDate)}`);
  meta.append(dates);
  const progress = checklistProgress(event, true);
  if (progress) meta.append(progress);
  const status = hardDeadline ? deadlineStatus(event.deadline, today) : null;
  if (status) title.append(status);
  label.append(meta);

  const track = element("div", "day-track event-track");
  const first = `${currentMonth}-01`;
  const last = `${currentMonth}-${pad(lastDay)}`;
  if (workOverlaps(event, first, last) && (start < event.deadline || !hardDeadline)) {
    const bar = element("button", "work-bar");
    bar.type = "button";
    bar.tabIndex = -1;
    const startDay = start < first ? 1 : Number(start.slice(-2));
    const endDay = event.deadline > last ? lastDay : Number(event.deadline.slice(-2));
    bar.style.gridColumn = `${startDay} / ${endDay + 1}`;
    bar.classList.toggle("single-day-bar", startDay === endDay);
    bar.classList.toggle("continues-before", start < first);
    bar.classList.toggle("continues-after", event.deadline > last);
    const barLabel = element("bdi", "bar-title", event.title);
    bar.append(barLabel);
    const total = event.checklist.length;
    if (total) {
      const percent = Math.round(event.checklist.filter((item) => item.done).length * 100 / total);
      bar.classList.add("has-progress");
      bar.style.setProperty("--progress", `${percent}%`);
      if (endDay > startDay) bar.append(element("span", "bar-percent", `${percent}%`));
    }
    bar.classList.toggle("bar-ends-with-deadline", hardDeadline && event.deadline <= last);
    bar.title = `${event.title} · ${dateText}`;
    bar.setAttribute("aria-label", `Open ${event.title}, ${dateText}`);
    for (const [edge, visible] of [["start", start >= first], ["end", event.deadline <= last]]) {
      if (!visible) continue;
      const handle = element("span", `timeline-resize-edge ${edge}`);
      handle.dataset.resize = edge;
      handle.setAttribute("aria-hidden", "true");
      bar.append(handle);
    }
    track.append(bar);
    setupTimelineDrag(bar, track, event, first, last);
  }
  if (hardDeadline && event.deadline >= first && event.deadline <= last) {
    const marker = element("button", "deadline-marker");
    marker.type = "button";
    marker.tabIndex = -1;
    marker.style.gridColumn = String(Number(event.deadline.slice(-2)));
    marker.title = `${event.title} · ${dayFormat.format(dueDate)}`;
    marker.setAttribute("aria-label", `Open deadline for ${event.title}, ${dayFormat.format(dueDate)}`);
    track.append(marker);
    const resize = Boolean(track.querySelector(".work-bar"));
    marker.classList.toggle("resize-deadline", resize);
    setupTimelineDrag(marker, track, event, first, last, resize ? "end" : "");
  }
  renderChecklistTargets(event, currentMonth, track);
  row.append(label, track);
  return row;
}

function shiftDate(key, days) {
  const date = fromDateKey(key);
  date.setDate(date.getDate() + days);
  return dateKey(date);
}

function setupTimelineDrag(control, track, event, first, last, edge = "") {
  const start = event.start || event.deadline;
  const end = event.deadline;
  const dates = byId("timeline-drag-dates");
  let drag;
  let suppressClick = false;
  control.classList.add("draggable-schedule");
  control.addEventListener("click", (click) => {
    if (!suppressClick || !click.detail) showEventPage(event);
    suppressClick = false;
  });
  control.addEventListener("pointerdown", (pointer) => {
    if (pointer.button !== 0 || !pointer.isPrimary || pointer.pointerType === "touch") return;
    const bar = track.querySelector(".work-bar");
    const deadline = track.querySelector(".deadline-marker");
    drag = {
      pointerId: pointer.pointerId, from: pointer.clientX,
      mode: edge || pointer.target.closest("[data-resize]")?.dataset.resize || "move",
      bar, deadline, barColumn: bar?.style.gridColumn, deadlineColumn: deadline?.style.gridColumn,
      dayWidth: track.getBoundingClientRect().width / Number(last.slice(-2)),
      scrollLeft: calendarScroll.scrollLeft,
    };
    suppressClick = false;
    control.setPointerCapture(pointer.pointerId);
  });
  control.addEventListener("pointermove", (pointer) => {
    if (!drag || pointer.pointerId !== drag.pointerId) return;
    const offset = pointer.clientX - drag.from + calendarScroll.scrollLeft - drag.scrollLeft;
    if (!suppressClick && Math.abs(offset) < 5) return;
    suppressClick = true;
    const delta = Math.round(offset / drag.dayWidth);
    const nextStart = drag.mode === "end" ? start : shiftDate(start, delta);
    const nextEnd = drag.mode === "start" ? end : shiftDate(end, delta);
    if (nextStart < "1901-01-01" || nextEnd > "9998-12-31" || nextStart > nextEnd) return;
    drag.nextStart = nextStart;
    drag.nextEnd = nextEnd;
    const inView = nextStart <= last && nextEnd >= first;
    drag.bar?.classList.toggle("schedule-outside", !inView);
    if (drag.bar && inView) {
      drag.bar.style.gridColumn = `${nextStart < first ? 1 : Number(nextStart.slice(-2))} / ${Number((nextEnd > last ? last : nextEnd).slice(-2)) + 1}`;
    }
    const deadlineInView = nextEnd >= first && nextEnd <= last;
    drag.deadline?.classList.toggle("schedule-outside", !deadlineInView);
    if (drag.deadline && deadlineInView) drag.deadline.style.gridColumn = String(Number(nextEnd.slice(-2)));
    control.classList.add("dragging-schedule");
    const bounds = control.getBoundingClientRect();
    dates.style.left = `${Math.max(8, Math.min(pointer.clientX, document.documentElement.clientWidth - 192))}px`;
    dates.style.top = `${Math.max(8, bounds.top - 35)}px`;
    dates.textContent = nextStart === nextEnd ? eventFactDate.format(fromDateKey(nextEnd)) :
      `${shortDate.format(fromDateKey(nextStart))} → ${shortDate.format(fromDateKey(nextEnd))}`;
    dates.hidden = false;
  });
  function finish(pointer, commit) {
    if (!drag || pointer.pointerId !== drag.pointerId) return;
    const completed = drag;
    drag = null;
    dates.hidden = true;
    if (completed.bar) completed.bar.style.gridColumn = completed.barColumn;
    if (completed.deadline) completed.deadline.style.gridColumn = completed.deadlineColumn;
    completed.bar?.classList.remove("schedule-outside");
    completed.deadline?.classList.remove("schedule-outside");
    control.classList.remove("dragging-schedule");
    const { nextStart, nextEnd, mode } = completed;
    if (!commit || !control.isConnected || !nextEnd || (nextStart === start && nextEnd === end)) return;
    const updatedStart = !event.start && mode === "move" ? "" : nextStart;
    updateEvent(event.id, (latest) => ({ ...latest, start: updatedStart, deadline: nextEnd }), "Schedule updated.")
      .catch((error) => showStatus(error.message, true));
  }
  control.addEventListener("pointerup", (pointer) => finish(pointer, true));
  control.addEventListener("pointercancel", (pointer) => finish(pointer, false));
  control.addEventListener("lostpointercapture", (pointer) => finish(pointer, false));
}

function showTargetTooltip(marker, date, names) {
  const tooltip = byId("target-tooltip");
  if (!tooltip.showPopover) return;
  tooltip.replaceChildren(element("strong", "", eventFactDate.format(fromDateKey(date))));
  const list = element("ul", "");
  for (const name of names) list.append(element("li", "", name));
  tooltip.append(list);
  tooltip.showPopover();
  const bounds = marker.getBoundingClientRect();
  const left = bounds.left + bounds.width / 2 - tooltip.offsetWidth / 2;
  tooltip.style.left = `${Math.max(8, Math.min(left, document.documentElement.clientWidth - tooltip.offsetWidth - 8))}px`;
  tooltip.style.top = `${bounds.top - tooltip.offsetHeight - 6 > 56 ? bounds.top - tooltip.offsetHeight - 6 : bounds.bottom + 6}px`;
}

function renderChecklistTargets(event, currentMonth, track) {
  const targets = new Map();
  for (const item of event.checklist) {
    if (!item.targetDate?.startsWith(`${currentMonth}-`)) continue;
    if (!targets.has(item.targetDate)) targets.set(item.targetDate, []);
    targets.get(item.targetDate).push(item);
  }
  for (const date of [...targets.keys()].sort()) {
    const items = targets.get(date);
    const complete = items.every((item) => item.done);
    const marker = eventLink(event, "checklist-target-marker", "");
    marker.style.gridColumn = String(Number(date.slice(-2)));
    marker.classList.toggle("target-complete", complete);
    const names = items.map((item) => item.done ? `${item.text} (complete)` : item.text);
    const description = `${event.title} · ${dayFormat.format(fromDateKey(date))} · ${names.join("; ")}`;
    marker.setAttribute("aria-label", `Checklist ${items.length === 1 ? "target" : "targets"} · ${description}`);
    if (byId("target-tooltip").showPopover) marker.removeAttribute("title");
    else marker.title = description;
    const symbol = element("span", "", items.length > 1 ? dateNumber.format(items.length) : complete ? "✓" : "");
    symbol.setAttribute("aria-hidden", "true");
    marker.append(symbol);
    const tooltip = byId("target-tooltip");
    marker.addEventListener("mouseenter", () => showTargetTooltip(marker, date, names));
    marker.addEventListener("mouseleave", () => { if (document.activeElement !== marker) tooltip.hidePopover?.(); });
    marker.addEventListener("focus", () => {
      revealDate(marker);
      showTargetTooltip(marker, date, names);
    });
    marker.addEventListener("blur", () => tooltip.hidePopover?.());
    marker.addEventListener("keydown", (key) => { if (key.key === "Escape") tooltip.hidePopover?.(); });
    track.append(marker);
  }
}

function renderCalendar() {
  byId("target-tooltip").hidePopover?.();
  byId("timeline-drag-dates").hidden = true;
  const key = monthKey(month);
  const lastDay = monthEnd(month).getDate();
  const todayKey = dateKey(new Date());
  const events = filteredEvents().filter((event) => visibleInMonth(event, month));
  calendar.style.setProperty("--days", lastDay);

  const header = element("div", "calendar-row calendar-dates");
  const title = element("div", "row-label date-label", "Deliverable / Track");
  if (state) title.append(element("span", "timeline-count", `${dateNumber.format(events.length)} ${events.length === 1 ? "item" : "items"}`));
  const dayTrack = element("div", "day-track dates-track");
  dayTrack.setAttribute("role", "toolbar");
  dayTrack.setAttribute("aria-label", "Calendar dates");
  dayTrack.setAttribute("aria-describedby", "calendar-keyboard-help");
  const body = element("div", "calendar-body");
  const shading = element("div", "day-track calendar-shading");
  shading.setAttribute("aria-hidden", "true");
  const entryDay = todayKey.startsWith(`${key}-`) ? Number(todayKey.slice(-2)) : 1;
  for (let index = 1; index <= lastDay; index += 1) {
    const day = fromDateKey(`${key}-${pad(index)}`);
    const classes = dayClasses(day, todayKey);
    const dayButton = button(`date-button ${classes}`, "", () => openEvent(null, dateKey(day)));
    const description = `Add event on ${dayFormat.format(day)}`;
    dayButton.title = description;
    dayButton.setAttribute("aria-label", description);
    dayButton.disabled = !state;
    dayButton.tabIndex = index === entryDay ? 0 : -1;
    if (dateKey(day) === todayKey) dayButton.setAttribute("aria-current", "date");
    dayButton.append(element("span", "date-weekday", weekday.format(day)), element("span", "date-number", dateNumber.format(index)));
    dayTrack.append(dayButton);
    shading.append(element("div", classes));
  }
  dayTrack.addEventListener("focusin", ({ target }) => {
    dayTrack.querySelector('[tabindex="0"]').tabIndex = -1;
    target.tabIndex = 0;
    revealDate(target);
  });
  dayTrack.addEventListener("keydown", (event) => {
    const index = Array.prototype.indexOf.call(dayTrack.children, event.target);
    const next = {
      ArrowLeft: Math.max(0, index - 1), ArrowRight: Math.min(lastDay - 1, index + 1),
      Home: 0, End: lastDay - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    dayTrack.children[next].focus({ preventScroll: true });
  });
  header.append(title, dayTrack);
  body.append(shading);
  if (events.length) {
    for (const event of events) body.append(renderEvent(event, lastDay, key, todayKey));
  } else {
    const empty = element("div", "empty-state");
    const message = element("div", "empty-message");
    if (state) {
      message.append(element("strong", "", "No scheduled items in this view"));
      message.append(element("p", "muted", "Choose a date to add an event."));
    } else if (planLoadFailed) {
      message.append(element("strong", "", "Couldn’t open your plan"));
      message.append(button("quiet", "Try again", refreshState));
    } else {
      message.append(element("strong", "", "Loading your plan…"));
    }
    empty.append(message);
    body.append(empty);
  }
  calendar.replaceChildren(header, body);
  updateTimelineOverflow();
  byId("deadline-count").textContent = state ? scheduledCount(events.length) : "";
}

function updateTimelineOverflow() {
  byId("timeline-overflow").hidden = calendarScroll.hidden || calendarScroll.scrollWidth <= calendarScroll.clientWidth + 1;
}

function render() {
  const page = eventPageId();
  visibleEventId = page;
  byId("planner-page").hidden = Boolean(page);
  byId("event-page").hidden = !page;
  byId("skip-link").textContent = page ? "Skip to event" : "Skip to calendar";
  const sheet = calendarView === "table";
  const agenda = calendarView === "agenda";
  const year = calendarView === "year";
  const title = sheet ? "All events" : agenda ? "Agenda" : year ? yearFormat.format(month) : monthFormat.format(month);
  if (byId("month-title").textContent !== title) byId("month-title").textContent = title;
  const previous = byId("previous-month");
  const next = byId("next-month");
  previous.hidden = next.hidden = sheet || agenda;
  byId("today").hidden = sheet;
  byId("sheet-pagination").hidden = !sheet || !state;
  previous.setAttribute("aria-label", year ? "Previous year" : "Previous month");
  next.setAttribute("aria-label", year ? "Next year" : "Next month");
  previous.disabled = year ? month.getFullYear() === 1901 : monthKey(month) === "1901-01";
  next.disabled = year ? month.getFullYear() === 9998 : monthKey(month) === "9998-12";
  byId("goal-month").textContent = shortMonthFormat.format(month);
  renderGoalEditor();
  ["add-event", "radar-add", "import-button", "open-export", "export-button", "export-csv", "storage-button"].forEach((id) => {
    byId(id).disabled = !state;
  });
  const personal = state?.mode === "personal";
  byId("storage-label").textContent = personal ? "Encrypted plan" : state?.hasPersonal ? "Local plan · encrypted plan locked" : "Local plan";
  byId("storage-button").textContent = personal ? "Lock plan" : state?.hasPersonal ? "Unlock plan" : "Set up encryption";
  byId("export-note").hidden = !personal;
  for (const control of exportDialog.querySelectorAll("[data-export], #copy-tsv")) {
    if (personal) control.setAttribute("aria-describedby", "export-note");
    else control.removeAttribute("aria-describedby");
  }
  if (page) {
    byId("target-tooltip").hidePopover?.();
    renderEventPage(page);
  } else {
    if (eventNote) clearNoteEditor();
    if (eventChecklistEditor) clearEventChecklist();
    renderDashboard();
    const timeline = calendarView === "timeline";
    const mainViews = byId("calendar-view").querySelectorAll("input");
    for (const input of mainViews) input.checked = input.value === calendarView;
    byId("more-views").value = year || agenda ? calendarView : "";
    calendarScroll.hidden = byId("timeline-footer").hidden = !timeline;
    byId("calendar-alternate").hidden = timeline;
    if (timeline) renderCalendar();
    else {
      updateTimelineOverflow();
      renderAlternateCalendar(calendarView);
    }
  }
}

function chooseCalendarView(view) {
  if (!calendarViews.has(view)) return;
  byId("target-tooltip").hidePopover?.();
  calendarView = view;
  try { localStorage.setItem("phd-planner-view", view); } catch { /* Use the view for this session. */ }
  showMonth(month);
}

function defaultDeadline() {
  const today = new Date();
  return monthKey(today) === monthKey(month) ? dateKey(today) : dateKey(month);
}

function revealDate(date) {
  const gridStart = calendar.querySelector(".date-label").getBoundingClientRect().right;
  const gridEnd = calendarScroll.getBoundingClientRect().right;
  const cell = date.getBoundingClientRect();
  if (cell.left < gridStart) calendarScroll.scrollLeft += cell.left - gridStart;
  else if (cell.right > gridEnd) calendarScroll.scrollLeft += cell.right - gridEnd;
}

function showMonth(next, revealToday = false) {
  month = monthStart(next);
  render();
  calendarScroll.scrollLeft = 0;
  if (revealToday && calendarView === "timeline") {
    const current = calendar.querySelector('[aria-current="date"]');
    if (current) revealDate(current);
  }
}

function movePeriod(step) {
  const year = calendarView === "year" ? step : 0;
  const offset = calendarView === "year" ? 0 : step;
  showMonth(new Date(month.getFullYear() + year, month.getMonth() + offset, 1, 12));
}

function scheduleIdleCheck() {
  clearTimeout(lockTimer);
  if (state?.mode === "personal") lockTimer = setTimeout(refreshState, 30 * 60 * 1000 + 1000);
}

function applyState(next, message) {
  if (state && state.mode !== next.mode) {
    goalDrafts.clear();
    goalSaves.clear();
  }
  if (state?.mode === "personal" && next.mode === "local") {
    document.querySelector("dialog[open]")?.close();
    eventForm.reset();
    byId("checklist-items").replaceChildren();
    clearNoteEditor();
    editing = null;
  }
  state = next;
  scheduleIdleCheck();
  render();
  if (message) showStatus(message);
}

async function refreshState() {
  const retry = planLoadFailed;
  try {
    const next = await jsonRequest("/api/state");
    const locked = state?.mode === "personal" && next.mode === "local";
    if (!locked && state && document.querySelector("dialog[open]")) {
      scheduleIdleCheck();
      return;
    }
    planLoadFailed = false;
    applyState(next, locked ? "Encrypted plan locked." : retry ? "Plan loaded." : "");
    if (retry) byId("add-event").focus();
  } catch (error) {
    showStatus(error.message, true);
    if (state?.mode === "personal") lockTimer = setTimeout(refreshState, 30_000);
    if (!state) {
      planLoadFailed = true;
      if (!retry) render();
    }
  }
}

function savePlan(update, message) {
  const mode = state.mode;
  const checkMode = () => {
    if (state.mode !== mode) throw new Error("The active plan changed. Reopen the plan and try again.");
  };
  const save = planWrites.then(async () => {
    checkMode();
    const plan = update(state.plan);
    const next = await jsonRequest("/api/plan", "PUT", { mode, revision: state.revision, plan });
    checkMode();
    applyState(next, message);
    return next;
  });
  planWrites = save.catch(() => {});
  return save;
}

function checklistRow(item, onRemove, tag = "div") {
  const row = element(tag, "checklist-row");
  const inline = tag === "li";
  const checkTarget = element("label", "checklist-toggle");
  const done = element("input", "item-done");
  done.type = "checkbox";
  done.checked = item.done;
  const text = element("input", "item-text editable-text");
  text.type = "text";
  text.dir = "auto";
  text.value = item.text;
  text.maxLength = 240;
  text.placeholder = "Checklist item";
  text.setAttribute("aria-label", "Checklist item");
  const dateLabel = element("label", "checklist-target-date");
  const targetDate = element("input", "item-target-date");
  targetDate.type = "date";
  targetDate.min = "1901-01-01";
  targetDate.max = "9998-12-31";
  targetDate.value = item.targetDate || "";
  const dateCaption = element("span", "", "Target date");
  if (inline) {
    dateLabel.classList.add("checklist-date-chip");
    dateCaption.setAttribute("aria-hidden", "true");
    const displayDate = () => {
      dateCaption.textContent = targetDate.value ? shortDate.format(fromDateKey(targetDate.value)) : "+ Date";
    };
    displayDate();
    targetDate.addEventListener("change", displayDate);
  }
  dateLabel.append(dateCaption, targetDate);
  const remove = button("remove-item quiet", "×", () => {
    const neighbor = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    onRemove(neighbor);
  });
  const updateLabels = () => {
    const name = text.value.trim();
    done.setAttribute("aria-label", name ? `Mark ${name} complete` : "Mark checklist item complete");
    targetDate.setAttribute("aria-label", name ? `Target date for ${name}` : "Target date");
    remove.setAttribute("aria-label", name ? `Remove ${name}` : "Remove checklist item");
    text.setCustomValidity("");
  };
  updateLabels();
  text.addEventListener("input", updateLabels);
  checkTarget.append(done);
  row.append(checkTarget, text, dateLabel, remove);
  return row;
}

function readChecklist(list) {
  return [...list.children].map((row) => {
    const item = { text: row.querySelector(".item-text").value.trim(), done: row.querySelector(".item-done").checked };
    const targetDate = row.querySelector(".item-target-date").value;
    if (targetDate) item.targetDate = targetDate;
    return item;
  });
}

function addEventFormChecklistItem() {
  const add = byId("add-checklist-item");
  const list = byId("checklist-items");
  const row = checklistRow({ text: "", done: false }, () => {
    add.disabled = false;
    add.focus();
  });
  list.append(row);
  add.disabled = list.children.length >= 100;
  row.querySelector(".item-text").focus();
}

function openEvent(event, date, deadline = false) {
  editing = event?.id;
  eventForm.reset();
  eventFields.start.setCustomValidity("");
  setError("event-error");
  eventFields.isDeadline.checked = event ? isDeadline(event) : deadline;
  renderEventDrawerHeading();
  byId("delete-event").hidden = !event;
  byId("new-event-checklist").hidden = Boolean(event);
  eventFields.title.value = event?.title || "";
  eventFields.type.value = event?.type || "Other";
  eventFields.start.value = event?.start || "";
  eventFields.deadline.value = event?.deadline || date;
  eventFields.url.value = event?.url || "";
  eventFields.eventStart.value = event?.eventStart || "";
  eventFields.eventEnd.value = event?.eventEnd || "";
  eventFields.eventEnd.setCustomValidity("");
  byId("checklist-items").replaceChildren();
  byId("add-checklist-item").disabled = false;
  eventDialog.showModal();
}

function renderEventDrawerHeading() {
  const deadline = eventFields.isDeadline.checked;
  byId("event-heading").textContent = `${editing ? "Edit" : "New"} ${deadline ? "deadline" : "event"}`;
  byId("finish-date-label").textContent = deadline ? "Deadline" : "End date";
}

eventFields.isDeadline.addEventListener("change", renderEventDrawerHeading);

eventForm.addEventListener("submit", (submit) => {
  submit.preventDefault();
  if (eventFields.start.value && eventFields.start.value > eventFields.deadline.value) {
    eventFields.start.setCustomValidity("The start date must be on or before the end date.");
    eventFields.start.reportValidity();
    return;
  }
  if (eventFields.eventEnd.value && (!eventFields.eventStart.value ||
      eventFields.eventEnd.value < eventFields.eventStart.value)) {
    eventFields.eventEnd.setCustomValidity("Enter an event start date on or before the event end date.");
    eventFields.eventEnd.reportValidity();
    return;
  }
  inForm(eventForm, "event-error", async () => {
    const id = editing;
    const event = {
      id: id || crypto.randomUUID(), title: eventFields.title.value.trim(), type: eventFields.type.value,
      start: eventFields.start.value, deadline: eventFields.deadline.value,
      isDeadline: eventFields.isDeadline.checked,
      url: eventFields.url.value.trim(), eventStart: eventFields.eventStart.value, eventEnd: eventFields.eventEnd.value,
    };
    const message = isDeadline(event) ? "Deadline saved." : "Event saved.";
    if (id) await updateEvent(id, (original) => ({ ...original, ...event }), message);
    else {
      event.checklist = readChecklist(byId("checklist-items")).filter((item) => item.text);
      await savePlan((plan) => ({ ...plan, events: [...plan.events, event] }), message);
    }
    eventDialog.close();
    if (!id && !eventPageId()) showMonth(fromDateKey(event.deadline));
  });
});

byId("delete-event").addEventListener("click", () => {
  const event = state.plan.events.find((item) => item.id === editing);
  if (!event || !canDiscardNoteDraft() || !window.confirm(`Delete “${event.title}” and its checklist?`)) return;
  inForm(eventForm, "event-error", async () => {
    await savePlan((plan) => ({ ...plan, events: plan.events.filter((item) => item.id !== event.id) }), "Event deleted.");
    eventDialog.close();
    location.hash = "/calendar";
  });
});

for (const field of [eventFields.start, eventFields.deadline]) {
  field.addEventListener("input", () => eventFields.start.setCustomValidity(""));
}
for (const field of [eventFields.eventStart, eventFields.eventEnd]) {
  field.addEventListener("input", () => eventFields.eventEnd.setCustomValidity(""));
}
byId("add-checklist-item").addEventListener("click", addEventFormChecklistItem);

function renderGoalEditor() {
  const key = monthKey(month);
  const value = goalDrafts.get(key) ?? state?.plan.goals[key] ?? "";
  if (goalInput.value !== value) goalInput.value = value;
  if (goalForm.dataset.month !== key) setError("goal-error");
  goalForm.dataset.month = key;
  goalInput.disabled = !state;
  byId("goal-month-label").textContent = "Monthly goal for " + monthFormat.format(month);
}

goalInput.addEventListener("input", () => goalDrafts.set(goalForm.dataset.month, goalInput.value));
goalInput.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  if (event.key === "Escape") {
    event.preventDefault();
    goalDrafts.delete(goalForm.dataset.month);
    renderGoalEditor();
    setError("goal-error");
  } else if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    saveGoal();
  }
});

async function saveGoal() {
  const key = goalForm.dataset.month;
  const draft = goalDrafts.get(key);
  if (draft === undefined || !state) return;
  const text = draft.trim();
  const pending = goalSaves.get(key);
  if (pending?.text === text) return;
  if (!pending && text === (state.plan.goals[key] || "")) {
    goalDrafts.delete(key);
    renderGoalEditor();
    return;
  }
  const commit = { text };
  goalSaves.set(key, commit);
  setError("goal-error");
  try {
    await savePlan((plan) => {
      const goals = { ...plan.goals };
      if (text) goals[key] = text;
      else delete goals[key];
      return { ...plan, goals };
    }, text ? "Monthly goal saved." : "Monthly goal cleared.");
    if (goalSaves.get(key) === commit && goalDrafts.get(key) === draft) goalDrafts.delete(key);
    renderGoalEditor();
  } catch (error) {
    if (goalSaves.get(key) === commit) {
      if (goalForm.dataset.month === key) setError("goal-error", error.message);
      else showStatus(error.message, true);
    }
  } finally {
    if (goalSaves.get(key) === commit) goalSaves.delete(key);
  }
}

goalForm.addEventListener("submit", (submit) => {
  submit.preventDefault();
  saveGoal();
});
goalInput.addEventListener("blur", saveGoal);

const plannerMenu = byId("planner-menu");

function closePlannerMenu(restoreFocus = false) {
  plannerMenu.open = false;
  if (restoreFocus) plannerMenu.querySelector("summary").focus();
}

document.addEventListener("click", (event) => {
  if (plannerMenu.open && !plannerMenu.contains(event.target)) plannerMenu.open = false;
});
plannerMenu.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && plannerMenu.open) {
    event.preventDefault();
    closePlannerMenu(true);
  }
});

byId("storage-button").addEventListener("click", async () => {
  if (!canDiscardNoteDraft()) return;
  closePlannerMenu(true);
  if (state.mode === "personal") {
    byId("storage-button").disabled = true;
    try {
      applyState(await jsonRequest("/api/lock", "POST", {}), "Encrypted plan locked.");
      securityChannel?.postMessage("lock");
    } catch (error) {
      showStatus(error.message, true);
      byId("storage-button").disabled = false;
    }
    return;
  }
  const setup = !state.hasPersonal;
  storageForm.reset();
  setError("storage-error");
  byId("storage-heading").textContent = setup ? "Set up encryption" : "Unlock encrypted plan";
  byId("storage-help").textContent = setup
    ? "Save a generated password of at least 16 characters in Apple Passwords. This moves your local plan into encrypted storage. Use the same password to unlock it on another device."
    : "The calendar is showing your local plan. Enter the password from Apple Passwords to open your encrypted plan.";
  byId("storage-submit").textContent = setup ? "Encrypt plan" : "Unlock";
  byId("confirm-label").hidden = !setup;
  storageForm.elements.password.autocomplete = setup ? "new-password" : "current-password";
  storageForm.elements.password.minLength = setup ? 16 : 1;
  storageForm.elements.confirmation.required = setup;
  storageDialog.showModal();
});

storageForm.addEventListener("submit", (submit) => {
  submit.preventDefault();
  inForm(storageForm, "storage-error", async () => {
    const setup = !state.hasPersonal;
    const password = storageForm.elements.password.value;
    if (setup && password !== storageForm.elements.confirmation.value) throw new Error("Enter the same password in both fields.");
    const next = await jsonRequest(setup ? "/api/personal" : "/api/unlock", "POST", { password, revision: state.revision });
    storageForm.reset();
    storageDialog.close();
    applyState(next, setup ? "Encrypted plan created." : "Encrypted plan unlocked.");
  });
});
storageDialog.addEventListener("close", () => storageForm.reset());
securityChannel?.addEventListener("message", (message) => {
  if (message.data === "lock" && state?.mode === "personal") refreshState();
});

function openImport() {
  if (!canDiscardNoteDraft()) return;
  if (exportDialog.open) exportDialog.close();
  importForm.reset();
  setError("import-error");
  importDialog.showModal();
}

byId("import-button").addEventListener("click", openImport);
byId("export-to-import").addEventListener("click", openImport);
byId("import-rows").addEventListener("input", () => {
  if (importForm.elements.rows.value.trim()) importForm.elements.workbook.value = "";
});
importForm.elements.workbook.addEventListener("change", () => {
  if (importForm.elements.workbook.files.length) importForm.elements.rows.value = "";
});
byId("insert-import-sample").addEventListener("click", () => {
  importForm.elements.workbook.value = "";
  const rows = importForm.elements.rows;
  rows.value = [
    "Title,Track,StartDate,EndDate,IsDeadline",
    ["Submit revised abstract", "Conference", defaultDeadline(), defaultDeadline(), "true"].join(","),
  ].join("\n");
  rows.focus({ preventScroll: true });
});

importForm.addEventListener("submit", (submit) => {
  submit.preventDefault();
  const file = importForm.elements.workbook.files[0];
  const rows = importForm.elements.rows.value.trim();
  inForm(importForm, "import-error", async () => {
    if (!file && !rows) throw new Error("Choose a spreadsheet or paste rows to import.");
    const isWorkbook = Boolean(file?.name.toLowerCase().endsWith(".xlsx"));
    if (file && !isWorkbook && !/\.(csv|tsv|txt)$/i.test(file.name)) {
      throw new Error("Choose an Excel workbook, CSV, or TSV file.");
    }
    await planWrites;
    const result = await request("/api/import?format=" + (isWorkbook ? "xlsx" : "csv"), {
      method: "POST", body: file || rows,
      headers: { "X-Plan-Mode": state.mode, "X-Plan-Revision": state.revision },
    });
    const next = await result.json();
    const { events, goals, checklistItems, firstDate } = next.imported;
    const summary = events + " " + (events === 1 ? "event" : "events") + ", " +
      goals + " " + (goals === 1 ? "goal" : "goals") + ", " +
      checklistItems + " checklist " + (checklistItems === 1 ? "item" : "items") + " imported.";
    applyState(next, summary);
    importDialog.close();
    if (firstDate && !next.plan.goals[monthKey(month)] && !next.plan.events.some((event) => visibleInMonth(event, month))) {
      showMonth(fromDateKey(firstDate));
    }
  });
});

async function openExport() {
  if (!state) return;
  if (importDialog.open) importDialog.close();
  const mode = state.mode;
  const requestId = ++exportRequest;
  byId("export-preview").value = "";
  byId("copy-tsv").disabled = true;
  setError("export-error");
  byId("export-status").textContent = "Loading spreadsheet preview…";
  exportDialog.showModal();
  try {
    await planWrites;
    if (state.mode !== mode || !exportDialog.open || requestId !== exportRequest) return;
    const response = await request("/api/export?mode=" + mode + "&format=tsv");
    const contents = await response.text();
    if (requestId !== exportRequest || !exportDialog.open || state.mode !== mode) return;
    exportRows = contents;
    byId("export-preview").value = contents;
    byId("copy-tsv").disabled = !navigator.clipboard;
    byId("export-status").textContent = "";
    scheduleIdleCheck();
  } catch (error) {
    if (requestId === exportRequest && exportDialog.open) {
      byId("export-status").textContent = "";
      setError("export-error", error.message);
    }
  }
}

byId("open-export").addEventListener("click", openExport);
byId("import-to-export").addEventListener("click", openExport);
exportDialog.addEventListener("close", () => {
  exportRequest += 1;
  exportRows = "";
  byId("export-preview").value = "";
});
byId("copy-tsv").addEventListener("click", async () => {
  if (!exportRows) return;
  setError("export-error");
  try {
    await navigator.clipboard.writeText(exportRows);
    byId("export-status").textContent = "Copied tab-separated rows.";
  } catch (error) {
    setError("export-error", "Couldn’t copy the spreadsheet rows. Select the preview to copy them manually.");
  }
});

async function exportPlan(event) {
  const control = event.target.closest("[data-export]");
  if (!control || control.disabled) return;
  const mode = state.mode;
  const format = control.dataset.export;
  setError("export-error");
  control.disabled = true;
  try {
    await planWrites;
    if (state.mode !== mode || !exportDialog.open) return;
    const response = await request("/api/export?mode=" + mode + "&format=" + format);
    const blob = await response.blob();
    if (state.mode !== mode || !exportDialog.open) return;
    const url = URL.createObjectURL(blob);
    const link = element("a");
    link.href = url;
    link.download = "phd-plan." + format;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    scheduleIdleCheck();
    byId("export-status").textContent = format === "csv" ? "Schedule exported as CSV." : "Workbook exported.";
  } catch (error) {
    setError("export-error", error.message);
  } finally {
    control.disabled = !state;
  }
}
exportDialog.addEventListener("click", exportPlan);

const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const appearance = byId("appearance-select");
let themePreference = "system";
try { themePreference = localStorage.getItem("phd-planner-theme"); } catch { /* Use the system theme. */ }
appearance.value = themePreference === "light" || themePreference === "dark" ? themePreference : "system";

function applyTheme() {
  const system = systemTheme.matches ? "dark" : "light";
  document.documentElement.dataset.theme = appearance.value === "system" ? system : appearance.value;
  const next = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  const toggle = byId("theme-toggle");
  toggle.setAttribute("aria-label", `Switch to ${next} mode`);
  toggle.title = `Switch to ${next} mode`;
}

systemTheme.addEventListener("change", applyTheme);
appearance.addEventListener("change", () => {
  applyTheme();
  try { localStorage.setItem("phd-planner-theme", appearance.value); } catch { /* Use the theme for this session. */ }
});
byId("theme-toggle").addEventListener("click", () => {
  appearance.value = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  appearance.dispatchEvent(new Event("change"));
});

for (const dialog of document.querySelectorAll("dialog")) {
  for (const close of dialog.querySelectorAll("[data-close]")) close.addEventListener("click", () => dialog.close());
  dialog.addEventListener("cancel", (event) => {
    if (dialog.querySelector("[aria-busy=true]")) event.preventDefault();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target !== dialog || dialog.querySelector("[aria-busy=true]")) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right ||
        event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
  });
}

byId("calendar-view").addEventListener("change", ({ target }) => chooseCalendarView(target.value));
byId("more-views").addEventListener("change", ({ target }) => chooseCalendarView(target.value || "timeline"));
byId("sheet-previous").addEventListener("click", ({ currentTarget }) => moveSheetPage(-1, currentTarget));
byId("sheet-next").addEventListener("click", ({ currentTarget }) => moveSheetPage(1, currentTarget));
byId("track-filters").addEventListener("click", (event) => {
  const track = event.target.closest("[data-track]");
  if (!track) return;
  activeTrack = track.dataset.track === activeTrack ? "" : track.dataset.track;
  for (const control of byId("track-filters").querySelectorAll("[data-track]")) {
    control.setAttribute("aria-pressed", String(control.dataset.track === activeTrack));
  }
  render();
});
byId("deadlines-only").addEventListener("change", render);
byId("calendar-search").addEventListener("input", () => {
  sheetPage = 1;
  render();
});
calendarScroll.addEventListener("scroll", () => byId("target-tooltip").hidePopover?.());
byId("previous-month").addEventListener("click", () => movePeriod(-1));
byId("next-month").addEventListener("click", () => movePeriod(1));
byId("today").addEventListener("click", () => {
  const now = new Date();
  showMonth(now, true);
  if (calendarView === "agenda") jumpToAgendaDate(dateKey(now));
});
byId("add-event").addEventListener("click", () => openEvent(null, defaultDeadline()));
byId("radar-add").addEventListener("click", () => openEvent(null, defaultDeadline(), true));
window.addEventListener("resize", updateTimelineOverflow);

applyTheme();
setupEventPage();
render();
refreshState();
