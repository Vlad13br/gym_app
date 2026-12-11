#!/usr/bin/env bash
# Тести, потім залити код на сервер і перезапустити. База й /etc/gym.env не чіпаються.
set -euo pipefail
HOST=$(cat "$(dirname "$0")/host")  # файл deploy/host: root@адреса, не в git
cd "$(dirname "$0")/.."
uv run pytest -q
node --test app/tests/logic.test.mjs > /dev/null
V=$(mktemp -d); trap 'rm -rf "$V"' EXIT
uv pip install -q --target "$V" --python-version 3.12 --python-platform x86_64-unknown-linux-gnu --only-binary :all: 'aiohttp>=3.10,<4'
rsync -a --delete --exclude tests --exclude __pycache__ --chown=root:root app/ "$HOST:/opt/gym/app/"
rsync -a --delete --chown=root:root --chmod=D755,F644 "$V"/ "$HOST:/opt/gym/vendor/"
ssh "$HOST" 'chmod -R a+rX /opt/gym; systemctl restart gym; sleep 3; systemctl is-active gym'
