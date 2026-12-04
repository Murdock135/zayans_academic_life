"use strict";

let eventNote = null;
let eventChecklistEditor = null;
let visibleEventId = null;
let noteSearchTimer;
let noteSearchRequest = 0;
let noteView = "preview";
let notePreviewRequest = 0;
let notePreviewTimer;

function eventPageId() {
  return /^#\/event\/([0-9a-f-]{36})$/i.exec(location.hash)?.[1]?.toLowerCase() || null;
}

function currentEvent() {
  const id = eventPageId();
  return state?.plan.events.find((event) => event.id === id);
}

function showEventPage(event) {
  location.hash = `/event/${event.id}`;
}

function hasNoteDraft() {
  return eventNote?.revision && byId("note-editor").value !== eventNote.baseline;
}

function canDiscardNoteDraft() {
  if (eventNote?.busy && hasNoteDraft()) {
    showStatus("Wait for the note to finish saving.");
    return false;
  }
  return !hasNoteDraft() || window.confirm("Discard unsaved changes to this Markdown note?");
}

function clearNoteEditor() {
  eventNote = null;
  clearTimeout(notePreviewTimer);
  notePreviewRequest += 1;
  byId("note-editor").value = "";
  byId("note-editor").readOnly = false;
  byId("note-preview").replaceChildren();
  byId("note-preview").setAttribute("aria-busy", "false");
  byId("choose-note").disabled = false;
  byId("note-editor-form").hidden = true;
  setNoteView("preview");
  byId("retry-note").hidden = true;
  byId("note-path").textContent = "";
  setNoteStatus("");
}

function setNoteStatus(message, error = false) {
  const status = byId("note-status");
  status.textContent = message;
  status.classList.toggle("form-error", error);
}

function setNoteView(view) {
  clearTimeout(notePreviewTimer);
  notePreviewRequest += 1;
  noteView = view;
  byId("note-preview").hidden = view === "edit";
  byId("note-source").hidden = view === "preview";
  byId("note-panes").classList.toggle("note-split", view === "split");
  byId("preview-note-button").setAttribute("aria-pressed", String(view === "preview"));
  byId("edit-note-button").setAttribute("aria-pressed", String(view === "edit"));
  byId("split-note-button").setAttribute("aria-pressed", String(view === "split"));
  if (view !== "edit") renderNotePreview();
}

async function renderNotePreview() {
  const context = eventNote;
  if (!context?.revision || noteView === "edit") return;
  const requestId = ++notePreviewRequest;
  const panel = byId("note-preview");
  const isCurrent = () => requestId === notePreviewRequest && context === eventNote && noteView !== "edit";
  panel.setAttribute("aria-busy", "true");
  panel.replaceChildren(element("p", "muted", "Rendering Markdown…"));
  try {
    const { html } = await jsonRequest("/api/markdown-preview", "POST", {
      mode: context.mode, event: context.id, path: context.path, content: byId("note-editor").value,
    });
    if (!isCurrent()) return;
    if (html.trim()) panel.innerHTML = html;
    else panel.replaceChildren(element("p", "muted", "This note has no preview content."));
    scheduleIdleCheck();
  } catch (error) {
    if (isCurrent()) panel.replaceChildren(element("p", "form-error", error.message));
  } finally {
    if (isCurrent()) panel.setAttribute("aria-busy", "false");
  }
}

function renderEventPage(id) {
  const event = currentEvent();
  byId("event-title").textContent = event?.title || "Deadline";
  byId("event-page-message").hidden = Boolean(event);
  byId("event-summary").hidden = !event;
  byId("event-page-content").hidden = !event;

  if (!event) {
    clearNoteEditor();
    clearEventChecklist();
    byId("event-page-message").textContent = !state ?
      (planLoadFailed ? "Couldn’t open the plan. Return to the calendar to retry." : "Loading your plan…") :
      state.mode === "local" && state.hasPersonal ? "This deadline isn’t in the local plan. To see encrypted deadlines, unlock the plan from Menu." :
      "This deadline couldn’t be found in the current plan.";
    return;
  }

  const facts = byId("event-facts");
  const dueStatus = isDeadline(event) ? deadlineStatus(event.deadline, dateKey(new Date())) : null;
  const items = [
    [isDeadline(event) ? "Due" : "Ends", event.deadline, true], ["Work start", event.start, true],
    [event.eventEnd ? "Event start" : "Event date", event.eventStart, true],
    ["Event end", event.eventEnd, true], ["Type", event.type, false],
  ];
  facts.replaceChildren(...items.filter(([, value]) => value).map(([label, value, isDate]) => {
    const item = element("div", "detail-chip");
    if (label === "Due") item.classList.add("detail-due");
    if (label === "Type") item.classList.add("detail-type", `event-${event.type.toLowerCase()}`);
    if (label.startsWith("Event")) item.classList.add("detail-event-date");
    const content = element("dd", "");
    if (isDate) {
      const date = fromDateKey(value);
      const time = element("time", "", eventFactDate.format(date));
      time.dateTime = value;
      time.title = dayFormat.format(date);
      content.append(time);
      if (label === "Due" && dueStatus) content.append(dueStatus);
    } else content.textContent = value;
    item.append(element("dt", "", label), content);
    return item;
  }));
  if (event.url) {
    const item = element("div", "detail-chip");
    const content = element("dd", "");
    const link = element("a", "event-website", "Open website ↗");
    link.href = event.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    content.append(link);
    item.append(element("dt", "", "Event URL"), content);
    facts.append(item);
  }
  renderEventChecklist(event);
  byId("choose-note").textContent = event.note ? "Change note" : "Link note";
  if (eventNote?.id === id && eventNote.path === event.note && eventNote.mode === state.mode) return;
  clearNoteEditor();
  if (!event.note) {
    byId("note-path").textContent = "Link a Markdown file from your vault to read and edit it here.";
    return;
  }
  byId("note-path").textContent = event.note;
  eventNote = { id, path: event.note, mode: state.mode, revision: null, baseline: "", busy: false };
  loadEventNote(eventNote);
}

function renderEventChecklist(event) {
  const baseline = JSON.stringify(event.checklist);
  const editor = eventChecklistEditor;
  if (editor?.id === event.id && editor.mode === state.mode &&
      (editor.baseline === baseline || editor.saving || hasChecklistDraft())) return;
  eventChecklistEditor = { id: event.id, mode: state.mode, baseline, pending: null, saving: false };
  byId("event-checklist-input").value = "";
  byId("event-page-checklist").replaceChildren(...event.checklist.map(eventChecklistRow));
  setError("event-checklist-error");
  byId("event-checklist-retry").hidden = true;
  byId("event-checklist-save-status").textContent = "Saved";
  updateChecklistControls();
}

function clearEventChecklist() {
  eventChecklistEditor = null;
  byId("event-page-checklist").replaceChildren();
  byId("event-checklist-input").value = "";
  byId("event-checklist-save-status").textContent = "";
  setError("event-checklist-error");
}

function eventChecklistRow(item) {
  const row = checklistRow(item, (neighbor) => {
    (neighbor?.querySelector(".item-text") || byId("event-checklist-input")).focus({ preventScroll: true });
    commitChecklist();
  }, "li");
  const text = row.querySelector(".item-text");
  let lastText = item.text;
  const commitText = () => {
    text.value = text.value.trim() || lastText;
    text.dispatchEvent(new Event("input"));
    lastText = text.value;
    commitChecklist();
  };
  text.addEventListener("change", commitText);
  text.addEventListener("keydown", (event) => {
    if (event.isComposing) return;
    if (event.key === "Enter") {
      event.preventDefault();
      commitText();
    } else if (event.key === "Escape") {
      text.value = lastText;
      text.dispatchEvent(new Event("input"));
    }
  });
  row.querySelector(".item-done").addEventListener("change", commitChecklist);
  const date = row.querySelector(".item-target-date");
  date.addEventListener("change", () => {
    if (date.reportValidity()) commitChecklist();
  });
  return row;
}

function hasChecklistDraft() {
  return Boolean(eventChecklistEditor) &&
    JSON.stringify(readChecklist(byId("event-page-checklist"))) !== eventChecklistEditor.baseline;
}

function updateChecklistControls() {
  const list = byId("event-page-checklist");
  const total = list.children.length;
  const complete = list.querySelectorAll(".item-done:checked").length;
  const status = byId("event-checklist-status");
  status.textContent = total ? complete + " of " + total + " complete" : "No checklist items yet.";
  status.classList.toggle("checklist-complete", total > 0 && complete === total);
  byId("event-checklist-progress").value = total ? complete / total : 0;
  byId("event-checklist-input").disabled = total >= 100;
  byId("event-checklist-add").disabled = total >= 100;
}

async function commitChecklist() {
  const editor = eventChecklistEditor;
  if (!editor) return;
  updateChecklistControls();
  const list = byId("event-page-checklist");
  if (list.querySelector("input:invalid")) return;
  const checklist = readChecklist(list);
  if (checklist.some((item) => !item.text)) return;
  editor.pending = checklist;
  if (editor.saving) return;

  const status = byId("event-checklist-save-status");
  const retry = byId("event-checklist-retry");
  setError("event-checklist-error");
  retry.hidden = true;
  editor.saving = true;
  try {
    while (editor.pending && editor === eventChecklistEditor) {
      const pending = editor.pending;
      editor.pending = null;
      if (JSON.stringify(pending) === editor.baseline) continue;
      status.textContent = "Saving…";
      const result = await updateEvent(editor.id, (event) => {
        if (JSON.stringify(event.checklist) !== editor.baseline) {
          throw new Error("The saved checklist changed elsewhere. Reload the event before editing it again.");
        }
        return { ...event, checklist: pending };
      });
      const saved = result.plan.events.find((event) => event.id === editor.id);
      editor.baseline = JSON.stringify(saved.checklist);
    }
    if (editor === eventChecklistEditor) status.textContent = "Saved";
  } catch (error) {
    if (editor === eventChecklistEditor) {
      status.textContent = "Unsaved";
      setError("event-checklist-error", error.message);
      retry.hidden = false;
    }
  } finally {
    editor.saving = false;
  }
}

function setupEventChecklist() {
  const form = byId("event-checklist-form");
  const input = byId("event-checklist-input");
  const list = byId("event-page-checklist");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || !eventChecklistEditor || list.children.length >= 100) return;
    list.append(eventChecklistRow({ text, done: false }));
    input.value = "";
    input.focus({ preventScroll: true });
    commitChecklist();
  });
  byId("event-checklist-retry").addEventListener("click", commitChecklist);
}

function updateEvent(id, update, message) {
  return savePlan((plan) => {
    if (!plan.events.some((event) => event.id === id)) throw new Error("This event could not be found.");
    return { ...plan, events: plan.events.map((event) => event.id === id ? update(event) : event) };
  }, message);
}

function setNoteBusy(context, busy, readOnly = busy) {
  context.busy = busy;
  byId("note-editor").readOnly = readOnly;
  for (const id of ["reload-note", "retry-note", "choose-note"]) byId(id).disabled = busy;
  byId("save-note").disabled = busy || !hasNoteDraft();
}

async function loadEventNote(context) {
  if (!context || context.busy) return;
  setNoteBusy(context, true);
  setNoteStatus("Reading the vault note…");
  try {
    const query = new URLSearchParams({ mode: context.mode, event: context.id });
    const note = await jsonRequest(`/api/event-note?${query}`);
    if (context !== eventNote) return;
    if (note.path !== context.path) throw new Error("The linked note changed. Refresh the event to see it.");
    context.revision = note.revision;
    context.baseline = note.content;
    byId("note-editor").value = note.content;
    byId("note-editor-form").hidden = false;
    byId("retry-note").hidden = true;
    setNoteStatus("Loaded from the vault.");
    renderNotePreview();
    scheduleIdleCheck();
  } catch (error) {
    if (context !== eventNote) return;
    byId("retry-note").hidden = Boolean(context.revision);
    setNoteStatus(error.message, true);
  } finally {
    if (context === eventNote) setNoteBusy(context, false);
  }
}

async function saveEventNote(event) {
  event?.preventDefault();
  const context = eventNote;
  if (!context || !hasNoteDraft()) return;
  if (context.busy) {
    if (byId("note-editor").value !== context.savingContent) context.saveAgain = true;
    return;
  }
  const editor = byId("note-editor");
  const content = editor.value;
  context.savingContent = content;
  setNoteBusy(context, true, false);
  setNoteStatus("Saving to the vault…");
  try {
    const note = await jsonRequest("/api/event-note", "PUT", {
      mode: context.mode, event: context.id, path: context.path,
      revision: context.revision, content,
    });
    if (context !== eventNote) return;
    context.revision = note.revision;
    context.baseline = note.content;
    if (editor.value === content && content !== note.content) editor.value = note.content;
    setNoteStatus(hasNoteDraft() ? "Unsaved changes" : "Saved to the vault file.");
    renderNotePreview();
    scheduleIdleCheck();
  } catch (error) {
    context.saveAgain = false;
    if (context === eventNote) setNoteStatus(error.message, true);
  } finally {
    if (context === eventNote) {
      context.savingContent = null;
      setNoteBusy(context, false);
      if (context.saveAgain) {
        context.saveAgain = false;
        saveEventNote();
      }
    }
  }
}

function selectedVaultNote() {
  return byId("note-matches").querySelector('input[name="note-choice"]:checked');
}

function showNoteMatches(paths, preferred) {
  const selected = paths.includes(preferred) ? preferred : paths[0];
  const options = paths.map((path) => {
    const label = element("label", "");
    const choice = element("input", "");
    choice.type = "radio";
    choice.name = "note-choice";
    choice.value = path;
    choice.checked = path === selected;
    label.append(choice, element("bdi", "", path));
    return label;
  });
  byId("note-matches").replaceChildren(...options);
  byId("note-matches-group").hidden = !paths.length;
  byId("link-note").disabled = !selected;
}

async function searchVaultNotes() {
  const requestId = ++noteSearchRequest;
  const picker = byId("note-picker");
  const status = byId("note-search-status");
  const mode = state.mode;
  const query = new URLSearchParams({ mode, q: byId("note-search").value });
  showNoteMatches([]);
  status.textContent = "Searching the vault…";
  try {
    const { notes, nativePicker } = await jsonRequest(`/api/vault-notes?${query}`);
    if (!picker.open || requestId !== noteSearchRequest) return;
    byId("browse-notes").hidden = !nativePicker;
    showNoteMatches(notes, currentEvent()?.note);
    status.textContent = notes.length ? (notes.length === 100 ? "Showing the first 100 matches. Refine your search for more." : "") :
      "No Markdown notes match this search.";
    scheduleIdleCheck();
  } catch (error) {
    if (picker.open && requestId === noteSearchRequest) status.textContent = error.message;
  }
}

async function browseVaultNotes() {
  const picker = byId("note-picker");
  const form = byId("note-picker-form");
  const search = byId("note-search");
  const matches = byId("note-matches-group");
  const status = byId("note-search-status");
  const browseButton = byId("browse-notes");
  const mode = state.mode;
  const eventId = currentEvent()?.id;
  clearTimeout(noteSearchTimer);
  noteSearchRequest += 1;
  let selected = false;

  await inForm(form, "note-picker-error", async () => {
    search.disabled = matches.disabled = true;
    status.textContent = "Choose a note in the Mac file browser.";
    try {
      const { note } = await jsonRequest("/api/vault-notes/browse", "POST", { mode });
      if (!picker.open || currentEvent()?.id !== eventId || state.mode !== mode) return;
      if (!note) {
        status.textContent = "File browser canceled.";
        return;
      }
      search.value = note;
      showNoteMatches([note], note);
      selected = true;
      status.textContent = "File selected.";
      scheduleIdleCheck();
    } catch (error) {
      status.textContent = "";
      throw error;
    } finally {
      search.disabled = matches.disabled = false;
    }
  });

  if (picker.open) {
    byId("link-note").disabled = !selectedVaultNote();
    (selected ? selectedVaultNote() : browseButton)?.focus();
    if (!selectedVaultNote()) searchVaultNotes();
  }
}

function setupEventPage() {
  setupEventChecklist();
  const picker = byId("note-picker");
  const pickerForm = byId("note-picker-form");
  const search = byId("note-search");
  const reload = () => { if (canDiscardNoteDraft()) loadEventNote(eventNote); };

  byId("edit-event-page").addEventListener("click", () => {
    const event = currentEvent();
    if (event) openEvent(event);
  });
  byId("choose-note").addEventListener("click", () => {
    const event = currentEvent();
    if (!event || !canDiscardNoteDraft()) return;
    pickerForm.reset();
    setError("note-picker-error");
    byId("unlink-note").hidden = !event.note;
    picker.showModal();
    searchVaultNotes();
  });
  byId("browse-notes").addEventListener("click", browseVaultNotes);
  search.addEventListener("input", () => {
    noteSearchRequest += 1;
    setError("note-picker-error");
    showNoteMatches([]);
    clearTimeout(noteSearchTimer);
    noteSearchTimer = setTimeout(searchVaultNotes, 150);
  });
  search.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      selectedVaultNote()?.focus();
    }
  });
  picker.addEventListener("close", () => {
    clearTimeout(noteSearchTimer);
    noteSearchRequest += 1;
  });
  pickerForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const active = currentEvent();
    const path = selectedVaultNote()?.value;
    if (!active || !path || byId("link-note").disabled) return;
    inForm(pickerForm, "note-picker-error", async () => {
      await updateEvent(active.id, (event) => ({ ...event, note: path }), "Vault note linked.");
      picker.close();
    });
  });
  byId("unlink-note").addEventListener("click", () => {
    const event = currentEvent();
    if (!event?.note) return;
    inForm(pickerForm, "note-picker-error", async () => {
      await updateEvent(event.id, (latest) => ({ ...latest, note: "" }), "Vault note unlinked.");
      picker.close();
    });
  });

  byId("note-editor-form").addEventListener("submit", saveEventNote);
  byId("note-editor").addEventListener("blur", saveEventNote);
  byId("preview-note-button").addEventListener("click", () => {
    saveEventNote();
    setNoteView("preview");
  });
  for (const view of ["edit", "split"]) {
    byId(view + "-note-button").addEventListener("click", () => {
      setNoteView(view);
      byId("note-editor").focus({ preventScroll: true });
    });
  }
  byId("note-editor").addEventListener("input", () => {
    byId("save-note").disabled = eventNote?.busy || !hasNoteDraft();
    if (noteView === "split") {
      notePreviewRequest += 1;
      clearTimeout(notePreviewTimer);
      notePreviewTimer = setTimeout(renderNotePreview, 220);
    }
    if (!byId("note-status").classList.contains("form-error")) {
      setNoteStatus(hasNoteDraft() ? "Unsaved changes" : "");
    }
  });
  byId("retry-note").addEventListener("click", reload);
  byId("reload-note").addEventListener("click", reload);
  byId("note-editor").addEventListener("keydown", (event) => {
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "s") saveEventNote(event);
  });

  byId("skip-link").addEventListener("click", (event) => {
    event.preventDefault();
    byId(eventPageId() ? "event-title" : "month-title").focus();
  });
  window.addEventListener("hashchange", () => {
    const previous = visibleEventId;
    const next = eventPageId();
    if (previous && previous !== next) {
      const saving = eventChecklistEditor?.saving;
      if (saving) showStatus("Wait for the checklist to finish saving.");
      if (saving || (hasChecklistDraft() && !window.confirm("Discard unsaved checklist changes?")) ||
          !canDiscardNoteDraft()) {
        history.replaceState(null, "", `#/event/${previous}`);
        return;
      }
    }
    if (previous === next) return;
    render();
    const destination = next ? byId("event-title") : byId(`event-${previous}`) || byId("month-title");
    window.scrollTo(0, 0);
    destination.focus();
  });
  window.addEventListener("beforeunload", (event) => {
    if (!hasNoteDraft() && !hasChecklistDraft() && !goalDrafts.size) return;
    event.preventDefault();
    event.returnValue = true;
  });
  window.addEventListener("focus", () => {
    if (!picker.open && eventNote?.revision && !hasNoteDraft()) loadEventNote(eventNote);
  });
}
