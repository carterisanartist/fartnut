#!/usr/bin/env bash
# Pull latest main from GitHub into /opt/fartnut and reinstall.
# Installed on Contabo as fartnut-git-sync.timer.
set -euo pipefail

APP=/opt/fartnut
REPO_URL="${FARTNUT_GIT_URL:-https://github.com/carterisanartist/fartnut.git}"
BRANCH="${FARTNUT_GIT_BRANCH:-main}"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "fartnut-git-sync.sh must run as root" >&2
  exit 1
fi

mkdir -p "$APP"
cd "$APP"

if [[ ! -d .git ]]; then
  echo "Initializing git tracking for $APP from $REPO_URL ($BRANCH)"
  env_backup=""
  if [[ -f .env ]]; then
    env_backup=$(mktemp)
    cp -a .env "$env_backup"
  fi
  clone_dir=$(mktemp -d /opt/fartnut-clone.XXXXXX)
  git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$clone_dir"
  # Move clone contents into APP without deleting .env until after copy.
  shopt -s dotglob nullglob
  for item in "$clone_dir"/*; do
    name=$(basename "$item")
    if [[ "$name" == ".env" ]]; then
      continue
    fi
    rm -rf "$APP/$name"
    mv "$item" "$APP/$name"
  done
  shopt -u dotglob nullglob
  if [[ -n "$env_backup" && -f "$env_backup" ]]; then
    cp -a "$env_backup" "$APP/.env"
    rm -f "$env_backup"
  fi
  rm -rf "$clone_dir"
else
  before=$(git rev-parse HEAD)
  git remote set-url origin "$REPO_URL" 2>/dev/null || git remote add origin "$REPO_URL"
  git fetch --depth 1 origin "$BRANCH"
  git checkout -B "$BRANCH" "origin/$BRANCH"
  git reset --hard "origin/$BRANCH"
  git clean -fd -e .env -e node_modules -e data
  after=$(git rev-parse HEAD)
  if [[ "$before" == "$after" ]]; then
    echo "Already up to date at $(git rev-parse --short HEAD)"
    # Still ensure service is healthy.
    systemctl is-active --quiet fartnut.service || bash "$APP/deploy/install-on-host.sh"
    curl -fsS --max-time 5 http://172.22.1.1:8789/api/health
    echo
    exit 0
  fi
fi

chmod 755 "$APP/deploy/"*.sh || true
bash "$APP/deploy/install-on-host.sh"

# Keep the sync timer installed across updates.
if [[ -f "$APP/deploy/fartnut-git-sync.service" && -f "$APP/deploy/fartnut-git-sync.timer" ]]; then
  install -m 644 "$APP/deploy/fartnut-git-sync.service" /etc/systemd/system/fartnut-git-sync.service
  install -m 644 "$APP/deploy/fartnut-git-sync.timer" /etc/systemd/system/fartnut-git-sync.timer
  systemctl daemon-reload
  systemctl enable --now fartnut-git-sync.timer
fi

echo "git sync complete: $(git -C "$APP" rev-parse --short HEAD)"
