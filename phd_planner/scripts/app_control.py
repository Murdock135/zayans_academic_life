import argparse
import fcntl
import os
import signal
import socket
import subprocess
import sys
import time
from http.client import HTTPConnection, HTTPException

from planner.config import APP_ROOT, DEFAULT_PORT, HOST

WAIT_SECONDS = 5


def instance_running(lock):
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        return True
    fcntl.flock(lock, fcntl.LOCK_UN)
    return False


def port_in_use(port):
    try:
        with socket.create_connection((HOST, port), timeout=0.5):
            return True
    except ConnectionRefusedError:
        return False


def planner_responds(port):
    connection = HTTPConnection(HOST, port, timeout=0.5)
    try:
        connection.request("GET", "/")
        with connection.getresponse() as response:
            return response.status == 200 and b"<title>PhD Planner</title>" in response.read(8192)
    except (HTTPException, OSError):
        return False
    finally:
        connection.close()


def start(port, url, runtime, lock):
    if instance_running(lock) or port_in_use(port):
        return status(port, url, runtime, lock)

    if not (APP_ROOT / "dist" / "index.html").is_file():
        print("Build the planner frontend with npm ci and npm run build.")
        return 1

    python = APP_ROOT / ".venv" / "bin" / "python"
    if not os.access(python, os.X_OK):
        print("Set up the planner's virtual environment using README.md, then run scripts/start.sh again.")
        return 1

    log_path = runtime / "app.log"
    (runtime / "app.pid").unlink(missing_ok=True)
    fcntl.flock(lock, fcntl.LOCK_EX)
    process = None
    ready = False
    try:
        with log_path.open("w") as log:
            # The server inherits this lock and releases it automatically when it exits.
            process = subprocess.Popen(
                [python, "-m", "scripts.app_control", "_serve", str(port)],
                cwd=APP_ROOT,
                stdin=subprocess.DEVNULL,
                stdout=log,
                stderr=subprocess.STDOUT,
                start_new_session=True,
                pass_fds=(lock.fileno(),),
            )
        with log_path.open() as log:
            deadline = time.monotonic() + WAIT_SECONDS
            listening = False
            while time.monotonic() < deadline and process.poll() is None:
                listening = listening or log.readline().rstrip() == f"PhD Planner is running at {url}"
                if listening and planner_responds(port):
                    ready = True
                    print(f"PhD Planner is running at {url} (PID {process.pid}).")
                    return 0
                time.sleep(0.1)
        print(f"PhD Planner did not start. See {log_path}.")
        return 1
    finally:
        if not ready and process is not None and process.poll() is None:
            process.terminate()
            process.wait(timeout=WAIT_SECONDS)


def status(port, url, runtime, lock):
    if instance_running(lock):
        pid = (runtime / "app.pid").read_text().strip()
        if planner_responds(port):
            print(f"PhD Planner is running at {url} (PID {pid}).")
            return 0
        print(f"PhD Planner (PID {pid}) is unresponsive. See {runtime / 'app.log'}.")
        return 1
    if planner_responds(port):
        print(f"PhD Planner is running at {url} (started outside these scripts).")
        return 0
    if port_in_use(port):
        print(f"Port {port} is in use. The PhD Planner could not be verified at {url}.")
        return 1
    print("PhD Planner is stopped.")
    return 1


def stop(port, url, runtime, lock):
    if not instance_running(lock):
        if planner_responds(port):
            print(f"PhD Planner at {url} was started outside these scripts. Stop it from its original terminal.")
            return 1
        print("PhD Planner is stopped.")
        return 0

    pid_path = runtime / "app.pid"
    pid = int(pid_path.read_text())
    if pid < 2:
        raise ValueError("The planner's PID file is invalid.")
    try:
        os.kill(pid, signal.SIGTERM)
    except ProcessLookupError:
        pass

    deadline = time.monotonic() + WAIT_SECONDS
    while instance_running(lock):
        if time.monotonic() >= deadline:
            print(f"PhD Planner (PID {pid}) is still running.")
            return 1
        time.sleep(0.1)

    pid_path.unlink(missing_ok=True)
    print("PhD Planner is stopped.")
    return 0


def runtime_dir(port):
    return APP_ROOT / ".runtime" / str(port)


def serve(port):
    pid_path = runtime_dir(port) / "app.pid"
    pid_path.write_text(f"{os.getpid()}\n")

    from planner.server import main as run_app

    run_app(["--port", str(port)])


def main():
    parser = argparse.ArgumentParser(description="Manage the local PhD Planner.")
    parser.add_argument("action", choices=("start", "stop", "status"))
    parser.add_argument("--port", type=int, default=DEFAULT_PORT)
    args = parser.parse_args()
    if not 1 <= args.port <= 65535:
        parser.error("--port must be between 1 and 65535")

    url = f"http://{HOST}:{args.port}"
    runtime = runtime_dir(args.port)
    action = {"start": start, "stop": stop, "status": status}[args.action]
    try:
        runtime.mkdir(parents=True, exist_ok=True, mode=0o700)
        # Serialize commands, including concurrent starts and stop/start pairs.
        with (runtime / "control.lock").open("a") as control, (runtime / "instance.lock").open("a") as lock:
            fcntl.flock(control, fcntl.LOCK_EX)
            return action(args.port, url, runtime, lock)
    except (OSError, ValueError, subprocess.SubprocessError) as error:
        parser.exit(1, f"PhD Planner: {error}\n")


if __name__ == "__main__":
    if len(sys.argv) == 3 and sys.argv[1] == "_serve":
        raise SystemExit(serve(int(sys.argv[2])))
    raise SystemExit(main())
