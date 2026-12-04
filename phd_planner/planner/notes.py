import codecs
import hashlib
import os
import stat
import subprocess
import sys
from pathlib import Path
from threading import Lock
from urllib.parse import unquote, urlsplit

from .plan import clean_note_path
from .storage import PlanError, atomic_write


MAX_NOTE_BYTES = 1024 * 1024
PREVIEW_IMAGES = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".gif": "image/gif", ".webp": "image/webp"}
OSASCRIPT = Path("/usr/bin/osascript")
CHOOSE_MARKDOWN = """
on run arguments
    set vaultFolder to (POSIX file (item 1 of arguments)) as alias
    try
        activate
        set pickedFile to choose file with prompt "Choose a Markdown note from your vault" default location vaultFolder of type {"md"}
        return POSIX path of pickedFile
    on error number -128
        return ""
    end try
end run
"""


class VaultNotes:
    def __init__(self, root):
        self.root = root.resolve()
        self._picker_lock = Lock()

    @property
    def native_picker_available(self):
        return sys.platform == "darwin" and OSASCRIPT.is_file()

    def browse(self):
        if not self.native_picker_available:
            raise PlanError(501, "The Mac file browser is unavailable. Use vault search instead.")
        if not self._picker_lock.acquire(blocking=False):
            raise PlanError(409, "The Mac file browser is already open.")
        try:
            result = subprocess.run([str(OSASCRIPT), "-", str(self.root)], input=CHOOSE_MARKDOWN,
                                    capture_output=True, encoding="utf-8", check=True, timeout=300)
        except subprocess.TimeoutExpired as error:
            raise PlanError(408, "The file browser timed out. Open it again to choose a note.") from error
        except (OSError, subprocess.CalledProcessError) as error:
            raise PlanError(503, "The Mac file browser couldn’t open. Use vault search instead.") from error
        finally:
            self._picker_lock.release()

        selection = result.stdout.removesuffix("\n")
        if not selection:
            return None
        try:
            relative = Path(selection).resolve(strict=True).relative_to(self.root).as_posix()
        except (ValueError, FileNotFoundError) as error:
            raise PlanError(422, "Choose a Markdown file inside this vault.") from error
        self._resolve(relative)
        return relative

    def search(self, query):
        query = query.strip().casefold()[:300]
        notes = []
        for current, folders, files in os.walk(self.root):
            directory = Path(current)
            folders[:] = [folder for folder in folders if not folder.startswith(".")
                          and (directory != self.root or folder.casefold() != "phd_planner")
                          and not (directory / folder).is_symlink()]
            for name in files:
                if not name.startswith(".") and name.lower().endswith(".md"):
                    path = directory / name
                    relative = path.relative_to(self.root).as_posix()
                    if query in relative.casefold() and not path.is_symlink() and path.is_file():
                        try:
                            notes.append(clean_note_path(relative))
                        except ValueError:
                            continue
        return sorted(notes, key=lambda note: (not note.rsplit("/", 1)[-1].casefold().startswith(query), note.casefold()))[:100]

    def _resolve(self, relative):
        candidate = self.root.joinpath(*clean_note_path(relative).split("/"))
        try:
            resolved = candidate.resolve(strict=True)
        except FileNotFoundError as error:
            raise PlanError(404, "This note is missing from the vault. Choose its new location.") from error
        except RuntimeError as error:
            raise PlanError(403, "Choose a regular Markdown file in the vault.") from error
        if resolved != candidate or not resolved.is_relative_to(self.root) or not resolved.is_file():
            raise PlanError(403, "Choose a regular Markdown file in the vault.")
        return resolved

    def _read(self, path):
        try:
            with path.open("rb") as source:
                data = source.read(MAX_NOTE_BYTES + 1)
        except FileNotFoundError as error:
            raise PlanError(404, "This note is missing from the vault. Choose its new location.") from error
        if len(data) > MAX_NOTE_BYTES:
            raise PlanError(413, "Choose a Markdown note smaller than 1 MB.")
        try:
            text = data.decode("utf-8-sig")
        except UnicodeDecodeError as error:
            raise PlanError(422, "Save this note as UTF-8 in your editor and try again.") from error
        return data, text

    def _snapshot(self, relative, data, text):
        return {"path": relative, "content": text.replace("\r\n", "\n").replace("\r", "\n"),
                "revision": hashlib.sha256(data).hexdigest()}

    def read(self, relative):
        return self._snapshot(relative, *self._read(self._resolve(relative)))

    def preview_image(self, note, reference, limit):
        try:
            url = urlsplit(reference)
            source = unquote(url.path)
            if url.scheme or url.netloc or not source or source.startswith("/") or "\\" in source:
                return None
            folder = (self.root / clean_note_path(note)).parent
            asset = (folder / source).resolve(strict=True)
            parts = asset.relative_to(self.root).parts
            mime = PREVIEW_IMAGES.get(asset.suffix.lower())
            if (not mime or any(part.startswith(".") for part in parts)
                    or parts[0].casefold() == "phd_planner" or not asset.is_file()):
                return None
            with asset.open("rb") as file:
                data = file.read(limit + 1)
            if 0 < len(data) <= limit:
                return mime, data
        except (OSError, RuntimeError, ValueError):
            return None
        return None

    def save(self, relative, expected_path, revision, content):
        if relative != expected_path:
            raise PlanError(409, "The event’s linked note changed. Reload the event before editing it.")
        if not isinstance(content, str):
            raise ValueError("Markdown content must be text.")
        path = self._resolve(relative)
        data, text = self._read(path)
        snapshot = self._snapshot(relative, data, text)
        conflict = "The note changed on disk. Reload the file before saving, or copy your edits first."
        if snapshot["revision"] != revision:
            raise PlanError(409, conflict)
        if content == snapshot["content"]:
            return snapshot
        if not os.access(path, os.W_OK):
            raise PlanError(403, "This vault note is read-only.")

        edited = content.replace("\r\n", "\n").replace("\r", "\n")
        if "\r\n" in text and "\n" not in text.replace("\r\n", ""):
            edited = edited.replace("\n", "\r\n")
        encoded = edited.encode("utf-8-sig" if data.startswith(codecs.BOM_UTF8) else "utf-8")
        if len(encoded) > MAX_NOTE_BYTES:
            raise PlanError(413, "The edited note exceeds 1 MB.")

        def verify_source():
            if self._read(self._resolve(relative))[0] != data:
                raise PlanError(409, conflict)

        atomic_write(path, encoded, mode=stat.S_IMODE(path.stat().st_mode), before_replace=verify_source)
        return self._snapshot(relative, encoded, edited)
