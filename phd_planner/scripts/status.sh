#!/bin/sh
set -eu

cd -- "$(dirname -- "$0")/.."
python=.venv/bin/python
[ -x "$python" ] || python=python3
exec "$python" -m scripts.app_control status "$@"
