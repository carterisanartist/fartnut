#!/usr/bin/env bash
# One-shot from Carter's Mac (needs gh + ssh contabo).
# Re-dispatches Chaos and installs Contabo git pull-sync.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SSH_HOST="${CARTERWARE_SSH:-${CARTERS_TWEAKS_SSH:-contabo}}"

echo "== Chaos workflow =="
gh api repos/carterisanartist/fartnut/actions/workflows/chaos.yml --jq .state
gh workflow run chaos.yml -R carterisanartist/fartnut
sleep 3
gh run list -R carterisanartist/fartnut --workflow=chaos.yml --limit 1

echo "== Push current tree to Contabo =="
bash "$ROOT/deploy/push.sh"

echo "== Enable Contabo git sync timer =="
ssh -o BatchMode=yes "$SSH_HOST" \
  'sudo ENABLE_FARTNUT_GIT_SYNC=1 bash /opt/fartnut/deploy/fartnut-git-sync.sh'

echo "== Verify =="
ssh -o BatchMode=yes "$SSH_HOST" \
  'systemctl is-active fartnut; systemctl is-active fartnut-git-sync.timer; curl -fsS http://172.22.1.1:8789/api/health; echo'

# Keep Actions drop-recording in sync with the live host secret (value never printed).
if command -v gh >/dev/null 2>&1; then
  echo "== Sync CHAOS_INTERNAL_SECRET to GitHub Actions (value hidden) =="
  ssh -o BatchMode=yes "$SSH_HOST" \
    "sudo sed -n 's/^CHAOS_INTERNAL_SECRET=//p' /opt/fartnut/.env" \
    | gh secret set CHAOS_INTERNAL_SECRET -R carterisanartist/fartnut
fi

echo "Done. Next scheduled Chaos window: Tue/Fri 16:01 UTC."
