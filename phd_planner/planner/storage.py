import hashlib
import json
import os
import secrets
import tempfile
import threading
import time

from cryptography.exceptions import InvalidTag
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.argon2 import Argon2id

from .plan import MAX_FILE, clean_id, empty_plan, validate_plan
from .workbook import import_delimited, import_workbook


MAGIC = b"PHD-PLAN\x01"
SALT_SIZE = 16
NONCE_SIZE = 12
HEADER_SIZE = len(MAGIC) + SALT_SIZE
IDLE_SECONDS = 30 * 60


class PlanError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def derive_key(password, salt):
    return Argon2id(salt=salt, length=32, iterations=3, lanes=4, memory_cost=64 * 1024).derive(
        password.encode("utf-8")
    )


def encode_plan(plan):
    return json.dumps(plan, ensure_ascii=False, separators=(",", ":")).encode("utf-8")


def encrypt(plan, salt, key):
    header = MAGIC + salt
    nonce = secrets.token_bytes(NONCE_SIZE)
    return header + nonce + AESGCM(key).encrypt(nonce, encode_plan(plan), header)


def encrypted_salt(data):
    if not data.startswith(MAGIC) or len(data) < HEADER_SIZE + NONCE_SIZE + 16:
        raise PlanError(422, "The encrypted plan file is incomplete or uses an unsupported format.")
    return data[len(MAGIC):HEADER_SIZE]


def decrypt(data, salt, key):
    if encrypted_salt(data) != salt:
        raise PlanError(423, "The encrypted plan changed. Unlock it again.")
    try:
        return AESGCM(key).decrypt(data[HEADER_SIZE:HEADER_SIZE + NONCE_SIZE],
                                   data[HEADER_SIZE + NONCE_SIZE:], data[:HEADER_SIZE])
    except InvalidTag as error:
        raise PlanError(423, "The password is incorrect or the encrypted plan file is damaged.") from error


def atomic_write(path, data, *, mode=None, before_replace=None):
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".plan-", delete=False) as output:
        try:
            output.write(data)
            output.flush()
            if mode is not None:
                os.chmod(output.name, mode)
            os.fsync(output.fileno())
            output.close()
            if before_replace is not None:
                before_replace()
            os.replace(output.name, path)
        finally:
            if os.path.exists(output.name):
                os.unlink(output.name)


class PlanStore:
    def __init__(self, data_dir):
        self.local = data_dir / "local" / "plan.json"
        self.personal = data_dir / "personal.enc"
        self._sessions = {}
        self._mutex = threading.RLock()

    def prune_sessions(self):
        with self._mutex:
            now = time.monotonic()
            for token, session in list(self._sessions.items()):
                if session[2] <= now:
                    del self._sessions[token]

    def _session(self, token):
        session = self._sessions.get(token)
        now = time.monotonic()
        if session and session[2] > now:
            self._sessions[token] = (*session[:2], now + IDLE_SECONDS)
            return session[:2]
        self._sessions.pop(token, None)
        return None

    def lock(self, token):
        with self._mutex:
            self._sessions.pop(token, None)
            return self._snapshot("local", None)

    def _unlock_session(self, token, salt, key):
        self._sessions.pop(token, None)
        token = secrets.token_urlsafe(32)
        self._sessions[token] = (salt, key, time.monotonic() + IDLE_SECONDS)
        return token

    def _read(self, path):
        try:
            with path.open("rb") as source:
                contents = source.read(MAX_FILE + 1)
        except FileNotFoundError:
            return b""
        if len(contents) > MAX_FILE:
            raise PlanError(422, "The saved plan is too large to open.")
        if not contents:
            raise PlanError(422, "The saved plan file is empty.")
        return contents

    def _snapshot(self, mode, session):
        if mode == "personal":
            if session is None:
                raise PlanError(423, "Unlock the personal plan before continuing.")
            contents = self._read(self.personal)
            if not contents:
                raise PlanError(423, "The encrypted plan file is missing.")
            decoded = decrypt(contents, *session)
        elif mode == "local":
            contents = decoded = self._read(self.local)
        else:
            raise PlanError(400, "Choose a plan to open.")
        try:
            plan = validate_plan(json.loads(decoded)) if decoded else empty_plan()
        except (UnicodeError, ValueError) as error:
            raise PlanError(422, "The saved plan contains invalid data.") from error
        return {"plan": plan, "mode": mode, "hasPersonal": self.personal.exists(),
                "revision": hashlib.sha256(contents).hexdigest()}

    def state(self, token):
        with self._mutex:
            session = self._session(token)
            if session:
                try:
                    return self._snapshot("personal", session)
                except PlanError as error:
                    if error.status != 423:
                        raise
                    self._sessions.pop(token, None)
            return self._snapshot("local", None)

    def snapshot(self, mode, token):
        with self._mutex:
            return self._snapshot(mode, self._session(token))

    def with_event_note(self, mode, token, event_id, action):
        event_id = clean_id(event_id)
        with self._mutex:
            plan = self._snapshot(mode, self._session(token))["plan"]
            note = next((event.get("note") for event in plan["events"] if event["id"] == event_id), None)
            if not note:
                raise PlanError(404, "This event has no linked vault note.")
            return action(note)

    def _save(self, mode, plan, session):
        plan = validate_plan(plan)
        if mode == "personal":
            path, contents = self.personal, encrypt(plan, *session)
        else:
            path, contents = self.local, encode_plan(plan)
        if len(contents) > MAX_FILE:
            raise PlanError(413, "The plan is too large to save.")
        atomic_write(path, contents)
        return {"plan": plan, "mode": mode, "hasPersonal": self.personal.exists(),
                "revision": hashlib.sha256(contents).hexdigest()}

    def _current(self, mode, session, revision):
        snapshot = self._snapshot(mode, session)
        if snapshot["revision"] != revision:
            raise PlanError(409, "The plan changed elsewhere. Reload the page before saving again.")
        return snapshot

    def save(self, mode, token, revision, plan):
        with self._mutex:
            session = self._session(token)
            self._current(mode, session, revision)
            return self._save(mode, plan, session)

    def import_plan(self, mode, token, revision, data, delimited=False):
        current = self.snapshot(mode, token)
        if current["revision"] != revision:
            raise PlanError(409, "The plan changed elsewhere. Reload the page before importing again.")
        importer = import_delimited if delimited else import_workbook
        plan, imported = importer(data, current["plan"])
        return {**self.save(mode, token, revision, plan), "imported": imported}

    def create_personal(self, token, password, revision):
        with self._mutex:
            if self.personal.exists():
                raise PlanError(409, "An encrypted plan already exists. Reload to unlock it.")
            current = self._current("local", None, revision)
            salt = secrets.token_bytes(SALT_SIZE)
            key = derive_key(password, salt)
            state = self._save("personal", current["plan"], (salt, key))
            self.local.unlink(missing_ok=True)
            return state, self._unlock_session(token, salt, key)

    def unlock(self, token, password):
        with self._mutex:
            contents = self._read(self.personal)
            if not contents:
                raise PlanError(404, "This checkout has no encrypted plan yet.")
            salt = encrypted_salt(contents)
            key = derive_key(password, salt)
            return self._snapshot("personal", (salt, key)), self._unlock_session(token, salt, key)
