from csv import Error as CSVError, reader, writer
from datetime import date, datetime
from io import BytesIO, StringIO
from uuid import uuid4
from zipfile import ZipFile

from openpyxl import Workbook, load_workbook
from openpyxl.styles import Font, PatternFill
from openpyxl.utils import get_column_letter
from openpyxl.workbook.properties import CalcProperties

from .plan import MAX_CHECKLIST, MAX_EVENTS, MAX_GOALS, TYPES, clean_date, clean_id, validate_plan


EVENT_COLUMNS = ("Event ID", "Title", "Type", "Start date", "Deadline", "Vault note",
                 "Event URL", "Event start date", "Event end date", "Is deadline")
CHECKLIST_COLUMNS = ("Event ID", "Item", "Done", "Target date")
GOAL_COLUMNS = ("Month", "Goal")
CSV_COLUMNS = ("Title", "Category", "StartDate", "EndDate", "IsDeadline", "ProgressPct",
               "ChecklistSummary", "EventURL", "VaultNote", "EventStartDate", "EventEndDate")


def add_table(sheet, headers, widths, rows):
    sheet.append(headers)
    for cell in sheet[1]:
        cell.font = Font(color="FFFFFF", bold=True)
        cell.fill = PatternFill("solid", fgColor="443570")
    for index, width in enumerate(widths, 1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    for row_number, values in enumerate(rows, 2):
        for column, value in enumerate(values, 1):
            cell = sheet.cell(row_number, column, value)
            if isinstance(value, str):
                cell.data_type = "s"
            if isinstance(value, date):
                cell.number_format = "yyyy-mm-dd"
    sheet.freeze_panes = "A2"
    sheet.auto_filter.ref = sheet.dimensions


def export_workbook(plan):
    workbook = Workbook()
    workbook.calculation = CalcProperties(fullCalcOnLoad=False)
    events = workbook.active
    events.title = "Events"
    add_table(events, EVENT_COLUMNS, (38, 48, 18, 17, 17, 64, 55, 20, 20, 16), (
        (event["id"], event["title"], event["type"],
         date.fromisoformat(event["start"]) if event["start"] else None,
         date.fromisoformat(event["deadline"]), event.get("note"), event.get("url"),
         date.fromisoformat(event["eventStart"]) if event.get("eventStart") else None,
         date.fromisoformat(event["eventEnd"]) if event.get("eventEnd") else None,
         event.get("isDeadline", True))
        for event in plan["events"]
    ))
    add_table(workbook.create_sheet("Checklists"), CHECKLIST_COLUMNS, (38, 62, 12, 17), (
        (event["id"], item["text"], item["done"],
         date.fromisoformat(item["targetDate"]) if item.get("targetDate") else None)
        for event in plan["events"] for item in event["checklist"]
    ))
    add_table(workbook.create_sheet("Monthly goals"), GOAL_COLUMNS, (15, 80), sorted(plan["goals"].items()))
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()


def csv_cell(value):
    # Quoting alone doesn't stop spreadsheet apps from evaluating formulas.
    if isinstance(value, str) and (
            value.startswith(("\t", "\r", "\n")) or value.lstrip()[:1] in
            ("=", "+", "-", "@", "＝", "＋", "－", "＠")):
        return "'" + value
    return value


def export_csv(plan, delimiter=","):
    output = StringIO(newline="")
    table = writer(output, delimiter=delimiter)
    table.writerow(CSV_COLUMNS)
    for event in plan["events"]:
        checklist = event["checklist"]
        completed = sum(item["done"] for item in checklist)
        total = len(checklist)
        progress = round(100 * completed / total) if total else 0
        items = "; ".join(
            ("[x] " if item["done"] else "[ ] ") + item["text"]
            + (f" (target {item['targetDate']})" if item.get("targetDate") else "")
            for item in checklist
        )
        summary = f"{completed}/{total} ({items})" if items else "0/0"
        values = (event["title"], event["type"], event["start"], event["deadline"],
                  "TRUE" if event.get("isDeadline", True) else "FALSE", progress, summary,
                  event.get("url"), event.get("note"), event.get("eventStart"), event.get("eventEnd"))
        table.writerow(csv_cell(value) for value in values)
    return output.getvalue().encode("utf-8-sig")


def spreadsheet_rows(sheet, required, limit):
    sheet.reset_dimensions()
    rows = sheet.iter_rows(max_col=32, max_row=limit + 2)
    header = next(rows, ())
    columns = {}
    for index, cell in enumerate(header):
        if cell.value is not None:
            name = " ".join(str(cell.value).lower().split())
            if name and name in columns:
                raise ValueError(f"Sheet {sheet.title} repeats the column {name}.")
            columns[name] = index
    for name in required:
        if name not in columns:
            raise ValueError(f"Sheet {sheet.title} needs a {name} column.")
    for row_number, row in enumerate(rows, 2):
        values = {name: row[index].value for name, index in columns.items()}
        if not any(value is not None for value in values.values()):
            continue
        if row_number > limit + 1:
            raise ValueError(f"Sheet {sheet.title} has too many rows.")
        if any(row[index].data_type == "f" for index in columns.values()):
            raise ValueError(f"Replace formulas with values in {sheet.title}, row {row_number}.")
        yield row_number, values


def sheet_date(value):
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return value.strip() if isinstance(value, str) else value


def sheet_done(value):
    if value is None or value is False or value == 0:
        return False
    if value is True or value == 1:
        return True
    if isinstance(value, str):
        if value.strip().lower() in {"true", "yes", "1"}:
            return True
        if value.strip().lower() in {"false", "no", "0", ""}:
            return False
    raise ValueError("Done must be true or false.")


def import_workbook(data, plan):
    try:
        with ZipFile(BytesIO(data)) as archive:
            files = archive.infolist()
            if len(files) > 128 or sum(file.file_size for file in files) > 48 * 1024 * 1024:
                raise ValueError("The workbook is too large to import.")
            if any("vbaproject" in file.filename.lower() for file in files):
                raise ValueError("Save the workbook as .xlsx with macros disabled before importing.")
        workbook = load_workbook(BytesIO(data), read_only=True, keep_links=False)
    except ValueError:
        raise
    except Exception as error:
        raise ValueError("Choose a readable Excel .xlsx workbook.") from error

    try:
        return merge_sheets(workbook, plan)
    except ValueError:
        raise
    except Exception as error:
        raise ValueError("The workbook contains unreadable worksheet data.") from error
    finally:
        workbook.close()


def read_event_rows(rows, events, source):
    incoming = {}
    for row_number, row in rows:
        try:
            event_id = clean_id(row["event id"]) if row.get("event id") else str(uuid4())
            if event_id in incoming:
                raise ValueError("Event IDs must be unique.")
            kind = str(row.get("type") or "Other").strip().lower()
            start = sheet_date(row.get("start date"))
            incoming[event_id] = {
                "id": event_id, "title": row["title"],
                "type": next((value for value in TYPES if value.lower() == kind), kind),
                "start": "" if start is None else start, "deadline": sheet_date(row["deadline"]),
                "checklist": events.get(event_id, {}).get("checklist", []),
            }
            note = row.get("vault note", events.get(event_id, {}).get("note"))
            if note is not None:
                incoming[event_id]["note"] = note
            previous = events.get(event_id, {})
            flag = row.get("is deadline")
            incoming[event_id]["isDeadline"] = previous.get("isDeadline", True) if flag is None else sheet_done(flag)
            for column, field in (("event url", "url"), ("event start date", "eventStart"),
                                  ("event end date", "eventEnd")):
                value = row.get(column, previous.get(field))
                if value is not None:
                    incoming[event_id][field] = value if field == "url" else sheet_date(value)
        except ValueError as error:
            raise ValueError(f"{source}, row {row_number}: {error}") from error

    return incoming


def delimited_event_rows(data):
    try:
        contents = data.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise ValueError("Use UTF-8 for CSV or tab-separated text.") from error
    header_line = next((line for line in contents.splitlines() if line.strip()), "")
    delimiter = "\t" if "\t" in header_line else ","
    aliases = {column.lower().replace(" ", ""): column.lower() for column in EVENT_COLUMNS}
    aliases.update({"track": "type", "category": "type", "enddate": "deadline", "duedate": "deadline"})
    rows = reader(StringIO(contents, newline=""), delimiter=delimiter, strict=True)
    try:
        header = next((row for row in rows if any(cell.strip() for cell in row)), [])
        columns = {}
        for index, cell in enumerate(header):
            name = aliases.get("".join(cell.lower().split()))
            if not name:
                continue
            if name in columns:
                raise ValueError(f"The import repeats the {name} column.")
            columns[name] = index
        if not {"title", "deadline"} <= columns.keys():
            raise ValueError("Include Title and Deadline columns, or use EndDate for Deadline.")

        count = 0
        for row in rows:
            if not any(cell.strip() for cell in row):
                continue
            count += 1
            if count > MAX_EVENTS:
                raise ValueError("The delimited file has too many events.")
            if len(row) > len(header):
                raise ValueError(f"Row {rows.line_num} has extra columns. Check the quoted fields.")
            yield rows.line_num, {
                name: row[index] if index < len(row) else None for name, index in columns.items()
            }
    except CSVError as error:
        raise ValueError(f"Row {rows.line_num}: check the CSV or tab-separated formatting.") from error


def import_delimited(data, plan):
    events = {event["id"]: event for event in plan["events"]}
    incoming = read_event_rows(delimited_event_rows(data), events, "Delimited import")
    if not incoming:
        raise ValueError("Include at least one event to import.")
    events.update(incoming)
    merged = validate_plan({**plan, "events": list(events.values())})
    return merged, {
        "events": len(incoming), "checklistItems": 0, "goals": 0,
        "firstDate": min(event["deadline"] for event in incoming.values()),
    }


def merge_sheets(workbook, plan):
    sheets = {sheet.title.strip().lower(): sheet for sheet in workbook.worksheets}
    events = {event["id"]: event for event in plan["events"]}
    goals = dict(plan["goals"])
    incoming = {}
    imported_goals = set()
    event_sheet = sheets.get("events")
    if event_sheet is None and len(sheets) == 1 and "monthly goals" not in sheets and "checklists" not in sheets:
        event_sheet = next(iter(sheets.values()))

    if event_sheet is not None:
        rows = spreadsheet_rows(event_sheet, ("title", "deadline"), MAX_EVENTS)
        incoming = read_event_rows(rows, events, event_sheet.title)

    checklist_rows = 0
    if "checklists" in sheets:
        checklists = {event_id: [] for event_id in incoming}
        for row_number, row in spreadsheet_rows(sheets["checklists"], ("event id", "item", "done"), MAX_EVENTS * MAX_CHECKLIST):
            try:
                event_id = clean_id(row["event id"])
                if event_id not in incoming and event_id not in events:
                    raise ValueError("The event ID must match an event in the workbook or plan.")
                item = {"text": row["item"], "done": sheet_done(row["done"])}
                target_date = sheet_date(row.get("target date"))
                if target_date not in (None, ""):
                    item["targetDate"] = clean_date(target_date, "Checklist target date")
                checklists.setdefault(event_id, []).append(item)
                checklist_rows += 1
            except ValueError as error:
                raise ValueError(f"Checklists, row {row_number}: {error}") from error
        for event_id, items in checklists.items():
            event = incoming.get(event_id, events.get(event_id))
            incoming[event_id] = {**event, "checklist": items}

    if "monthly goals" in sheets:
        for row_number, row in spreadsheet_rows(sheets["monthly goals"], ("month", "goal"), MAX_GOALS):
            month = sheet_date(row["month"])
            if isinstance(row["month"], date):
                month = month[:7]
            if not isinstance(month, str) or month in imported_goals:
                raise ValueError(f"Monthly goals, row {row_number}: Use a unique month in YYYY-MM format.")
            imported_goals.add(month)
            goals[month] = row["goal"]

    if event_sheet is None and "checklists" not in sheets and "monthly goals" not in sheets:
        raise ValueError("Use sheets named Events, Checklists, and Monthly goals, or a single event sheet.")
    events.update(incoming)
    merged = validate_plan({"version": 1, "events": list(events.values()), "goals": goals})
    dates = [event["deadline"] for event in incoming.values()]
    dates.extend(f"{month}-01" for month in imported_goals)
    return merged, {"events": len(incoming), "checklistItems": checklist_rows,
                    "goals": len(imported_goals), "firstDate": min(dates, default=None)}
