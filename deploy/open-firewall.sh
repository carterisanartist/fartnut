#!/bin/sh
# Lets the mailcow nginx container (docker bridge 172.22.1.0/24) reach FartNut on :8789.
set -eu
PORT="${PORT:-8789}"
if command -v ufw >/dev/null 2>&1; then
  ufw allow from 172.22.1.0/24 to any port "$PORT" proto tcp >/dev/null
fi
