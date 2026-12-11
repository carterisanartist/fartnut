#!/usr/bin/env bash
# Copy this tree to the Contabo host and install it.
# Uses the same SSH alias as the CarterWare deploys.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SSH_HOST="${CARTERWARE_SSH:-${CARTERS_TWEAKS_SSH:-contabo}}"
REMOTE=/opt/fartnut

export RSYNC_RSH="${RSYNC_RSH:-ssh -o IPQoS=none -o ServerAliveInterval=10 -o ServerAliveCountMax=6}"

ssh -o BatchMode=yes "$SSH_HOST" "sudo mkdir -p '$REMOTE' && sudo chown \"\$(id -u):\$(id -g)\" '$REMOTE'"

rsync -a --delete \
  --exclude node_modules \
  --exclude .git \
  --exclude data \
  --exclude .env \
  --exclude '*.db' \
  "$ROOT/" "$SSH_HOST:$REMOTE/"

ssh -o BatchMode=yes "$SSH_HOST" "sudo bash '$REMOTE/deploy/install-on-host.sh'"

echo "Deployed. Check https://fartnut.com/api/health after DNS points at this host."
echo "Until DNS moves, verify with:"
echo "  curl --resolve fartnut.com:443:89.117.151.233 https://fartnut.com/api/health"
