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
const storageDialog = byId("storage-dialog");
const storageForm = byId("storage-form");
const importDialog = byId("import-dialog");
const importForm = byId("import-form");
const monthStart = (date) => new Date(date.getFullYear(), date.getMonth(), 1, 12);
const pad = (number) => String(number).padStart(2, "0");
const monthKey = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
const dateKey = (date) => `${monthKey(date)}-${pad(date.getDate())}`;
const fromDateKey = (value) => new Date(`${value}T12:00:00`);
const securityChannel = typeof BroadcastChannel === "function" ? new BroadcastChannel("phd-planner-lock") : null;

let month = monthStart(new Date());
let state;
let editing;
let editingDeadline = false;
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

function visibleInMonth(event, date) {
  return (event.start || event.deadline) <= dateKey(monthEnd(date)) && event.deadline >= dateKey(date);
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
  const progress = checklistProgress(event);
  if (progress) meta.append(progress);
  const status = hardDeadline ? deadlineStatus(event.deadline, today) : null;
  if (status) meta.append(status);
  label.append(meta);

  const track = element("div", "day-track event-track");
  const first = `${currentMonth}-01`;
  const last = `${currentMonth}-${pad(lastDay)}`;
  if (start < event.deadline || !hardDeadline) {
    const bar = button("work-bar", "", () => showEventPage(event));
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
    track.append(bar);
  }
  if (hardDeadline && event.deadline <= last) {
    const marker = button("deadline-marker", "", () => showEventPage(event));
    marker.tabIndex = -1;
    marker.style.gridColumn = String(Number(event.deadline.slice(-2)));
    marker.title = `${event.title} · ${dayFormat.format(dueDate)}`;
    marker.setAttribute("aria-label", `Open deadline for ${event.title}, ${dayFormat.format(dueDate)}`);
    track.append(marker);
  }
  row.append(label, track);
  return row;
}

function renderCalendar() {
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
  byId("timeline-footer").hidden = calendarScroll.hidden || calendarScroll.scrollWidth <= calendarScroll.clientWidth + 1;
}

function render() {
  const page = eventPageId();
  visibleEventId = page;
  byId("planner-page").hidden = Boolean(page);
  byId("event-page").hidden = !page;
  byId("skip-link").textContent = page ? "Skip to event" : "Skip to calendar";
  const goal = state?.plan.goals[monthKey(month)];
  const sheet = calendarView === "table";
  const agenda = calendarView === "agenda";
  const year = calendarView === "year";
  const title = sheet ? "All events" : agenda ? "Agenda" : year ? yearFormat.format(month) : monthFormat.format(month);
  if (byId("month-title").textContent !== title) byId("month-title").textContent = title;
  const previous = byId("previous-month");
  const next = byId("next-month");
  previous.hidden = next.hidden = sheet || agenda;
  byId("today").hidden = sheet;
  byId("calendar-filters").hidden = sheet;
  byId("sheet-pagination").hidden = !sheet || !state;
  previous.setAttribute("aria-label", year ? "Previous year" : "Previous month");
  next.setAttribute("aria-label", year ? "Next year" : "Next month");
  previous.disabled = year ? month.getFullYear() === 1901 : monthKey(month) === "1901-01";
  next.disabled = year ? month.getFullYear() === 9998 : monthKey(month) === "9998-12";
  byId("goal-text").textContent = goal || "Set one priority for the month.";
  byId("goal-month").textContent = shortMonthFormat.format(month);
  byId("goal-text").classList.toggle("has-goal", Boolean(goal));
  const goalAction = goal ? "Edit monthly goal" : "Set monthly goal";
  byId("edit-goal").setAttribute("aria-label", goalAction);
  byId("edit-goal").title = goalAction;
  renderGoalEditor();
  ["add-event", "radar-add", "edit-goal", "import-button", "export-button", "export-csv", "storage-button"].forEach((id) => {
    byId(id).disabled = !state;
  });
  const personal = state?.mode === "personal";
  byId("storage-label").textContent = personal ? "Encrypted plan" : state?.hasPersonal ? "Local plan · encrypted plan locked" : "Local plan";
  byId("storage-button").textContent = personal ? "Lock plan" : state?.hasPersonal ? "Unlock plan" : "Set up encryption";
  byId("export-note").hidden = !personal;
  for (const control of byId("export-menu").querySelectorAll("[data-export]")) {
    if (personal) control.setAttribute("aria-describedby", "export-note");
    else control.removeAttribute("aria-describedby");
  }
  if (page) {
    renderEventPage(page);
  } else {
    if (eventNote) clearNoteEditor();
    renderDashboard();
    const timeline = calendarView === "timeline";
    const mainViews = byId("calendar-view").querySelectorAll("input");
    for (const input of mainViews) input.checked = input.value === calendarView;
    byId("more-views").value = calendarView === "timeline" || calendarView === "table" ? "" : calendarView;
    calendarScroll.hidden = byId("timeline-legend").hidden = !timeline;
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
  if (state && state.mode !== next.mode) goalDrafts.clear();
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

async function savePlan(plan, message) {
  const mode = state.mode;
  const next = await jsonRequest("/api/plan", "PUT", { mode, revision: state.revision, plan });
  if (state.mode !== mode) throw new Error("The active plan changed. Reopen the plan and try again.");
  applyState(next, message);
}

function checklistRow(item = { text: "", done: false }, focus = false) {
  const row = element("div", "checklist-row");
  const checkTarget = element("label", "checklist-toggle");
  const done = element("input", "item-done");
  done.type = "checkbox";
  done.checked = item.done;
  done.setAttribute("aria-label", item.text ? `Mark ${item.text} complete` : "Mark checklist item complete");
  const text = element("input", "item-text");
  text.type = "text";
  text.dir = "auto";
  text.value = item.text;
  text.maxLength = 240;
  text.placeholder = "Checklist item";
  text.setAttribute("aria-label", "Checklist item");
  text.addEventListener("input", () => {
    done.setAttribute("aria-label", text.value ? `Mark ${text.value} complete` : "Mark checklist item complete");
  });
  const remove = button("remove-item", "×", () => {
    row.remove();
    byId("add-checklist-item").disabled = false;
    byId("add-checklist-item").focus();
  });
  remove.setAttribute("aria-label", "Remove checklist item");
  checkTarget.append(done);
  row.append(checkTarget, text, remove);
  byId("checklist-items").append(row);
  byId("add-checklist-item").disabled = byId("checklist-items").children.length >= 100;
  if (focus) text.focus();
}

function openEvent(event, date, deadline = false) {
  editing = event?.id;
  editingDeadline = event ? isDeadline(event) : deadline;
  eventDialog.classList.toggle("editing-event", Boolean(event));
  eventForm.reset();
  eventFields.start.setCustomValidity("");
  setError("event-error");
  const kind = editingDeadline ? "deadline" : "event";
  byId("event-heading").textContent = `${editing ? "Edit" : "Add"} ${kind}`;
  byId("finish-date-label").textContent = editingDeadline ? "Deadline" : "End date";
  byId("save-event").textContent = editing ? `Save ${kind}` : "Add to Calendar";
  byId("delete-event").hidden = !event;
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
  for (const item of event?.checklist || []) checklistRow(item);
  eventDialog.showModal();
}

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
    const checklist = [...byId("checklist-items").children].map((row) => ({
      text: row.querySelector(".item-text").value.trim(), done: row.querySelector(".item-done").checked,
    })).filter((item) => item.text);
    const event = {
      id: editing || crypto.randomUUID(), title: eventFields.title.value.trim(), type: eventFields.type.value,
      start: eventFields.start.value, deadline: eventFields.deadline.value, checklist,
      isDeadline: editingDeadline,
      url: eventFields.url.value.trim(), eventStart: eventFields.eventStart.value, eventEnd: eventFields.eventEnd.value,
    };
    const original = state.plan.events.find((item) => item.id === editing);
    if (original?.note) event.note = original.note;
    const events = state.plan.events.filter((item) => item.id !== editing);
    events.push(event);
    await savePlan({ ...state.plan, events }, isDeadline(event) ? "Deadline saved." : "Event saved.");
    eventDialog.close();
    if (!original) {
      month = monthStart(fromDateKey(event.deadline));
      showEventPage(event);
    }
  });
});

byId("delete-event").addEventListener("click", () => {
  const event = state.plan.events.find((item) => item.id === editing);
  if (!event || !canDiscardNoteDraft() || !window.confirm(`Delete “${event.title}” and its checklist?`)) return;
  inForm(eventForm, "event-error", async () => {
    await savePlan({ ...state.plan, events: state.plan.events.filter((item) => item.id !== editing) }, "Event deleted.");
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
byId("add-checklist-item").addEventListener("click", () => checklistRow(undefined, true));

function renderGoalEditor() {
  const key = monthKey(month);
  const draft = goalDrafts.get(key);
  const editingGoal = draft !== undefined;
  if (goalForm.dataset.month !== key || goalForm.hidden !== !editingGoal) {
    goalInput.value = draft ?? "";
    setError("goal-error");
  }
  goalForm.dataset.month = key;
  goalForm.hidden = !editingGoal;
  byId("goal-display").hidden = editingGoal;
  byId("goal-month-label").textContent = `Monthly goal for ${monthFormat.format(month)}`;
  byId("clear-goal").hidden = !state?.plan.goals[key];
}

byId("edit-goal").addEventListener("click", () => {
  const key = monthKey(month);
  goalDrafts.set(key, state.plan.goals[key] || "");
  renderGoalEditor();
  goalInput.focus();
});

goalInput.addEventListener("input", () => goalDrafts.set(goalForm.dataset.month, goalInput.value));

function finishGoalEditing(key) {
  goalDrafts.delete(key);
  renderGoalEditor();
  if (monthKey(month) === key && !eventPageId()) byId("edit-goal").focus();
}

byId("cancel-goal").addEventListener("click", () => finishGoalEditing(goalForm.dataset.month));
goalForm.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && goalForm.getAttribute("aria-busy") !== "true") {
    event.preventDefault();
    finishGoalEditing(goalForm.dataset.month);
  }
});

function saveGoal(text) {
  const key = goalForm.dataset.month;
  inForm(goalForm, "goal-error", async () => {
    const goals = { ...state.plan.goals };
    if (text) goals[key] = text;
    else delete goals[key];
    goalInput.readOnly = true;
    try {
      await savePlan({ ...state.plan, goals }, text ? "Monthly goal saved." : "Monthly goal cleared.");
      finishGoalEditing(key);
    } finally {
      goalInput.readOnly = false;
    }
  });
}

goalForm.addEventListener("submit", (submit) => {
  submit.preventDefault();
  saveGoal(goalInput.value.trim());
});
byId("clear-goal").addEventListener("click", () => saveGoal(""));

const plannerMenu = byId("planner-menu");
const exportMenu = byId("export-menu");

function closePlannerMenu(restoreFocus = false) {
  plannerMenu.open = false;
  if (restoreFocus) plannerMenu.querySelector("summary").focus();
}

for (const menu of [plannerMenu, exportMenu]) {
  document.addEventListener("click", (event) => {
    if (menu.open && !menu.contains(event.target)) menu.open = false;
  });
  menu.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menu.open) {
      event.preventDefault();
      menu.open = false;
      menu.querySelector("summary").focus();
    }
  });
}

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

byId("import-button").addEventListener("click", () => {
  if (!canDiscardNoteDraft()) return;
  importForm.reset();
  setError("import-error");
  importDialog.showModal();
});

importForm.addEventListener("submit", (submit) => {
  submit.preventDefault();
  inForm(importForm, "import-error", async () => {
    const workbook = importForm.elements.workbook.files[0];
    if (!workbook || !workbook.name.toLowerCase().endsWith(".xlsx")) throw new Error("Choose an Excel .xlsx workbook.");
    const result = await request("/api/import", {
      method: "POST", body: workbook,
      headers: { "X-Plan-Mode": state.mode, "X-Plan-Revision": state.revision },
    });
    const next = await result.json();
    const { events, goals, checklistItems, firstDate } = next.imported;
    const summary = `${events} ${events === 1 ? "event" : "events"}, ${goals} ${goals === 1 ? "goal" : "goals"}, ` +
      `${checklistItems} checklist ${checklistItems === 1 ? "item" : "items"} imported.`;
    applyState(next, summary);
    importDialog.close();
    if (firstDate && !next.plan.goals[monthKey(month)] && !next.plan.events.some((event) => visibleInMonth(event, month))) {
      showMonth(fromDateKey(firstDate));
    }
  });
});

async function exportPlan(event) {
  const control = event.target.closest("[data-export]");
  if (!control || control.disabled) return;
  const format = control.dataset.export;
  exportMenu.open = false;
  exportMenu.querySelector("summary").focus();
  control.disabled = true;
  try {
    const response = await request(`/api/export?mode=${state.mode}&format=${format}`);
    const url = URL.createObjectURL(await response.blob());
    const link = element("a");
    link.href = url;
    link.download = `phd-plan.${format}`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    scheduleIdleCheck();
    showStatus(format === "csv" ? "Schedule exported as CSV." : "Workbook exported.");
  } catch (error) {
    showStatus(error.message, true);
  } finally {
    control.disabled = !state;
  }
}
exportMenu.addEventListener("click", exportPlan);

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
