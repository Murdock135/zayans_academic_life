import re
from datetime import date
from urllib.parse import urlsplit
from uuid import UUID


TYPES = ("Conference", "Journal", "Talk", "Milestone", "Other")
MAX_EVENTS = 2000
MAX_CHECKLIST = 100
MAX_GOALS = 1200
MAX_FILE = 8 * 1024 * 1024


def empty_plan():
    return {"version": 1, "events": [], "goals": {}}


def clean_text(value, field, length, required=True):
    if not isinstance(value, str):
        raise ValueError(f"{field} must be text.")
    value = value.strip()
    if required and not value:
        raise ValueError(f"{field} is required.")
    if len(value) > length:
        raise ValueError(f"{field} must be at most {length} characters.")
    if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff\ufffe\uffff]", value):
        raise ValueError(f"{field} contains unsupported characters.")
    return value


def clean_date(value, field):
    try:
        day = date.fromisoformat(value)
        if day.isoformat() == value and 1901 <= day.year <= 9998:
            return value
    except (TypeError, ValueError):
        pass
    raise ValueError(f"{field} must be a date in YYYY-MM-DD format (1901–9998).")


def clean_id(value):
    try:
        if isinstance(value, str):
            return str(UUID(value))
    except ValueError:
        pass
    raise ValueError("Event ID must be a UUID. Leave it blank to create a new event.")


def clean_note_path(value):
    path = clean_text(value, "Vault note path", 1000)
    parts = path.split("/")
    if (not path.lower().endswith(".md") or "\\" in path or ":" in path
            or any(not part or part.startswith(".") for part in parts)
            or parts[0].casefold() == "phd_planner"
            or any(ord(character) < 32 for character in path)):
        raise ValueError("Choose a Markdown note inside the vault.")
    return path


def clean_event_url(value):
    url = clean_text(value, "Event URL", 2048, required=False)
    if not url:
        return ""
    try:
        if re.search(r"[\s\x00-\x1f\x7f\\]", url):
            raise ValueError
        parts = urlsplit(url)
        if parts.scheme in ("http", "https") and parts.hostname and parts.username is None:
            _ = parts.port
            return url
    except ValueError:
        pass
    raise ValueError("Enter an event URL starting with https:// or http://.")


def validate_plan(plan):
    if not isinstance(plan, dict) or plan.get("version") != 1:
        raise ValueError("This plan format is unsupported.")
    events, goals = plan.get("events"), plan.get("goals")
    if not isinstance(events, list) or len(events) > MAX_EVENTS:
        raise ValueError(f"A plan can hold up to {MAX_EVENTS} events.")
    if not isinstance(goals, dict) or len(goals) > MAX_GOALS:
        raise ValueError(f"A plan can hold up to {MAX_GOALS} monthly goals.")

    cleaned = empty_plan()
    seen = set()
    for event in events:
        if not isinstance(event, dict):
            raise ValueError("Each event must contain its details.")
        event_id = clean_id(event.get("id"))
        if event_id in seen:
            raise ValueError("The plan contains duplicate event IDs.")
        seen.add(event_id)
        title = clean_text(event.get("title"), "Title", 160)
        kind = event.get("type")
        if kind not in TYPES:
            raise ValueError(f"Choose an event type for {title}.")
        deadline = clean_date(event.get("deadline"), "Deadline")
        is_deadline = event.get("isDeadline", True)
        if not isinstance(is_deadline, bool):
            raise ValueError("Choose whether the item has a deadline.")
        start = event.get("start", "")
        if start != "" and clean_date(start, "Start date") > deadline:
            raise ValueError(f"The start date for {title} must be on or before its deadline.")
        checklist = event.get("checklist", [])
        if not isinstance(checklist, list) or len(checklist) > MAX_CHECKLIST:
            raise ValueError(f"An event can hold up to {MAX_CHECKLIST} checklist items.")
        items = []
        for item in checklist:
            if not isinstance(item, dict) or not isinstance(item.get("done"), bool):
                raise ValueError("Each checklist item needs text and a completion status.")
            step = {"text": clean_text(item.get("text"), "Checklist item", 240), "done": item["done"]}
            target_date = item.get("targetDate", "")
            if target_date != "":
                step["targetDate"] = clean_date(target_date, "Checklist target date")
            items.append(step)
        clean_event = {
            "id": event_id, "title": title, "type": kind, "start": start,
            "deadline": deadline, "checklist": items,
        }
        if not is_deadline:
            clean_event["isDeadline"] = False
        note = event.get("note", "")
        if note != "":
            clean_event["note"] = clean_note_path(note)
        url = clean_event_url(event.get("url", ""))
        if url:
            clean_event["url"] = url
        event_start = event.get("eventStart", "")
        event_end = event.get("eventEnd", "")
        if event_start != "":
            clean_event["eventStart"] = clean_date(event_start, "Event start date")
        if event_end != "":
            if not event_start or clean_date(event_end, "Event end date") < event_start:
                raise ValueError("Enter an event start date on or before the event end date.")
            clean_event["eventEnd"] = event_end
        cleaned["events"].append(clean_event)

    for month, goal in goals.items():
        clean_date(f"{month}-01", "Goal month")
        cleaned["goals"][month] = clean_text(goal, "Monthly goal", 320)
    return cleaned
