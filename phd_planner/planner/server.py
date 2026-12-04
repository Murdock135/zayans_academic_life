import argparse
import json
import re
import sys
from http import cookies
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from .config import APP_ROOT, DEFAULT_PORT, HOST
from .markdown_preview import render_markdown
from .notes import VaultNotes
from .plan import MAX_FILE
from .storage import PlanError, PlanStore
from .workbook import export_csv, export_workbook


COOKIE = "phd_planner_session"
EXCEL = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/app.js": ("app.js", "text/javascript; charset=utf-8"),
    "/calendar-views.js": ("calendar-views.js", "text/javascript; charset=utf-8"),
    "/event-page.js": ("event-page.js", "text/javascript; charset=utf-8"),
    "/fonts/InterVariable.woff2": ("fonts/InterVariable.woff2", "font/woff2"),
    "/fonts/JetBrainsMono.ttf": ("fonts/JetBrainsMono.ttf", "font/ttf"),
}
FRONTEND = APP_ROOT / "dist"
FRONTEND_ASSET = re.compile(r"/_astro/[A-Za-z0-9_.-]+\.css")


class PlannerServer(ThreadingHTTPServer):
    def __init__(self, port, data_dir, vault_dir=APP_ROOT.parent):
        super().__init__((HOST, port), PlannerHandler)
        port = self.server_address[1]
        self.hosts = {f"{HOST}:{port}", f"localhost:{port}"}
        if port == 80:
            self.hosts.update({HOST, "localhost"})
        self.store = PlanStore(data_dir)
        self.notes = VaultNotes(vault_dir)

    def service_actions(self):
        self.store.prune_sessions()


class PlannerHandler(BaseHTTPRequestHandler):
    def setup(self):
        self.request.settimeout(15)
        super().setup()

    def log_message(self, *_args):
        pass

    def respond(self, data, content_type, status=200, headers=None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy", "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; "
                         "connect-src 'self'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(data)

    def json_response(self, data, status=200, headers=None):
        self.respond(json.dumps(data, ensure_ascii=False).encode(), "application/json; charset=utf-8", status, headers)

    def body(self):
        try:
            size = int(self.headers.get("Content-Length", "0"))
        except ValueError as error:
            raise PlanError(400, "The request has an invalid size.") from error
        if not 0 < size <= MAX_FILE:
            raise PlanError(413, "Choose a nonempty file or request up to 8 MB.")
        data = self.rfile.read(size)
        if len(data) != size:
            raise PlanError(400, "The request was incomplete.")
        return data

    def json_body(self):
        if self.headers.get_content_type() != "application/json":
            raise PlanError(415, "Send this request as JSON.")
        try:
            data = json.loads(self.body())
        except (UnicodeError, ValueError, RecursionError) as error:
            raise PlanError(400, "The request could not be read.") from error
        if not isinstance(data, dict):
            raise PlanError(400, "The request must contain an object.")
        return data

    def get_session(self):
        jar = cookies.SimpleCookie()
        try:
            jar.load(self.headers.get("Cookie", ""))
        except cookies.CookieError:
            return None
        return jar[COOKIE].value if COOKIE in jar else None

    def send_session(self, state, token):
        cookie = f"{COOKIE}={token or ''}; Path=/; HttpOnly; SameSite=Strict"
        if token is None:
            cookie += "; Max-Age=0"
        self.json_response(state, headers={"Set-Cookie": cookie})

    def handle_request(self):
        host = self.headers.get("Host")
        if host not in self.server.hosts:
            raise PlanError(403, "Open the planner at its local address.")
        if self.command != "GET" and self.headers.get("Origin") != f"http://{host}":
            raise PlanError(403, "Open the planner directly to make changes.")
        url = urlsplit(self.path)
        path = url.path
        if self.command == "GET":
            asset = STATIC.get(path)
            if asset or FRONTEND_ASSET.fullmatch(path):
                filename, content_type = asset or (path[1:], "text/css; charset=utf-8")
                try:
                    contents = (FRONTEND / filename).read_bytes()
                except FileNotFoundError:
                    if path == "/" and not (FRONTEND / "index.html").is_file():
                        raise PlanError(503, "Build the planner frontend with npm ci and npm run build.") from None
                    raise PlanError(404, "That page could not be found.") from None
                self.respond(contents, content_type)
                return

        store = self.server.store
        session = self.get_session()
        query = {name: values[0] for name, values in parse_qs(url.query).items()}
        if self.command == "GET" and path == "/api/state":
            self.json_response(store.state(session))
        elif self.command == "GET" and path == "/api/export":
            state = store.snapshot(query.get("mode"), session)
            export_format = query.get("format", "xlsx")
            if export_format in ("csv", "tsv"):
                tsv = export_format == "tsv"
                mime = "text/tab-separated-values" if tsv else "text/csv"
                self.respond(export_csv(state["plan"], "\t" if tsv else ","), f"{mime}; charset=utf-8", headers={
                    "Content-Disposition": f'attachment; filename="phd-plan.{export_format}"',
                })
            elif export_format == "xlsx":
                self.respond(export_workbook(state["plan"]), EXCEL, headers={
                    "Content-Disposition": 'attachment; filename="phd-plan.xlsx"',
                })
            else:
                raise PlanError(400, "Choose CSV, TSV, or Excel to export the plan.")
        elif self.command == "GET" and path == "/api/vault-notes":
            store.snapshot(query.get("mode"), session)
            self.json_response({"notes": self.server.notes.search(query.get("q", "")),
                                "nativePicker": self.server.notes.native_picker_available})
        elif self.command == "POST" and path == "/api/vault-notes/browse":
            mode = self.json_body().get("mode")
            store.snapshot(mode, session)
            note = self.server.notes.browse()
            store.snapshot(mode, session)
            self.json_response({"note": note})
        elif self.command == "GET" and path == "/api/event-note":
            self.json_response(store.with_event_note(query.get("mode"), session, query.get("event"), self.server.notes.read))
        elif self.command == "POST" and path == "/api/markdown-preview":
            body = self.json_body()
            relative = store.with_event_note(body.get("mode"), session, body.get("event"), lambda note: note)
            if relative != body.get("path"):
                raise PlanError(409, "The event’s linked note changed. Refresh the event to see it.")
            html = render_markdown(body.get("content"), lambda ref, limit: self.server.notes.preview_image(relative, ref, limit))
            self.json_response({"html": html})
        elif self.command == "PUT" and path == "/api/event-note":
            body = self.json_body()
            self.json_response(store.with_event_note(body.get("mode"), session, body.get("event"), lambda relative:
                self.server.notes.save(relative, body.get("path"), body.get("revision"), body.get("content"))))
        elif self.command == "PUT" and path == "/api/plan":
            body = self.json_body()
            self.json_response(store.save(body.get("mode"), session, body.get("revision"), body.get("plan")))
        elif self.command == "POST" and path == "/api/import":
            import_format = query.get("format", "xlsx")
            if import_format not in ("xlsx", "csv"):
                raise PlanError(400, "Choose an Excel workbook, CSV, or tab-separated text.")
            self.json_response(store.import_plan(self.headers.get("X-Plan-Mode"), session,
                                                self.headers.get("X-Plan-Revision"), self.body(),
                                                delimited=import_format == "csv"))
        elif self.command == "POST" and path in {"/api/personal", "/api/unlock"}:
            body = self.json_body()
            password = body.get("password")
            if not isinstance(password, str) or not 1 <= len(password) <= 1024:
                raise PlanError(400, "Enter your planner password.")
            if path == "/api/personal":
                if len(password) < 16:
                    raise PlanError(400, "Use a generated password with at least 16 characters.")
                self.send_session(*store.create_personal(session, password, body.get("revision")))
            else:
                self.send_session(*store.unlock(session, password))
        elif self.command == "POST" and path == "/api/lock":
            self.json_body()
            self.send_session(store.lock(session), None)
        else:
            raise PlanError(404, "That page could not be found.")

    def dispatch(self):
        try:
            self.handle_request()
        except PlanError as error:
            self.json_response({"error": str(error)}, error.status)
        except ValueError as error:
            self.json_response({"error": str(error)}, 422)
        except (BrokenPipeError, ConnectionResetError, TimeoutError):
            self.close_connection = True
        except OSError as error:
            print(f"Planner file operation failed: {error}", file=sys.stderr)
            self.json_response({"error": "The app could not access its files. Check the terminal and retry."}, 500)

    do_GET = do_POST = do_PUT = dispatch


def main(argv=None):
    parser = argparse.ArgumentParser(description="Run the local PhD Planner.")
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    parser.add_argument("--data-dir", type=Path, default=APP_ROOT / "data")
    parser.add_argument("--vault-dir", type=Path, default=APP_ROOT.parent)
    args = parser.parse_args(argv)
    try:
        with PlannerServer(args.port, args.data_dir.resolve(), args.vault_dir) as server:
            print(f"PhD Planner is running at http://{HOST}:{server.server_address[1]}", flush=True)
            server.serve_forever()
    except KeyboardInterrupt:
        pass
    except OSError as error:
        parser.exit(1, f"Could not start the planner: {error}\n")
