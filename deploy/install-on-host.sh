#!/usr/bin/env bash
# Install or update FartNut on the Contabo host that already serves carterware.net.
# Run as root on that machine, from the synced tree at /opt/fartnut.
set -euo pipefail

APP=/opt/fartnut
DATA=/var/lib/fartnut
MAILCOW=/opt/mailcow-dockerized
CONF="$MAILCOW/data/conf/nginx/fartnut.com.conf"

if [[ "$(id -u)" -ne 0 ]]; then
  echo "install-on-host.sh must run as root" >&2
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "node is not installed on this host" >&2
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [[ "$NODE_MAJOR" -lt 20 ]]; then
  echo "Node 20 or newer is required, found $(node -v)" >&2
  exit 1
fi

if [[ ! -d "$MAILCOW" ]]; then
  echo "mailcow is not installed at $MAILCOW" >&2
  exit 1
fi

mkdir -p "$APP" "$DATA"
chown -R www-data:www-data "$DATA"
chmod 750 "$DATA"

cd "$APP"
if [[ -f package-lock.json ]]; then
  npm ci --omit=dev
else
  npm install --omit=dev
fi
chown -R www-data:www-data "$APP"
# Keep the env file readable only by the service account.
if [[ ! -f "$APP/.env" ]]; then
  SECRET="$(node -e 'process.stdout.write(require("crypto").randomBytes(32).toString("hex"))')"
  DASH="$(node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("hex"))')"
  umask 077
  cat > "$APP/.env" <<EOF
CHAOS_INTERNAL_SECRET=$SECRET
DASHBOARD_TOKEN=$DASH
HOST=172.22.1.1
PORT=8789
DATA_DIR=$DATA
EOF
elif ! grep -q '^DASHBOARD_TOKEN=' "$APP/.env"; then
  DASH="$(node -e 'process.stdout.write(require("crypto").randomBytes(24).toString("hex"))')"
  printf '\nDASHBOARD_TOKEN=%s\n' "$DASH" >> "$APP/.env"
fi
chown www-data:www-data "$APP/.env"
chmod 600 "$APP/.env"

install -m 644 "$APP/deploy/fartnut.service" /etc/systemd/system/fartnut.service
install -m 644 "$APP/deploy/fartnut-firewall.service" /etc/systemd/system/fartnut-firewall.service
chmod 755 "$APP/deploy/"*.sh
install -m 644 "$APP/deploy/fartnut.nginx.conf" "$CONF"

# Optional GitHub auto-pull (keeps Contabo in sync when CI has no SSH key).
if [[ -f "$APP/deploy/fartnut-git-sync.service" && -f "$APP/deploy/fartnut-git-sync.timer" ]]; then
  install -m 644 "$APP/deploy/fartnut-git-sync.service" /etc/systemd/system/fartnut-git-sync.service
  install -m 644 "$APP/deploy/fartnut-git-sync.timer" /etc/systemd/system/fartnut-git-sync.timer
fi

systemctl daemon-reload
systemctl enable --now fartnut-firewall.service
systemctl restart fartnut-firewall.service
systemctl enable fartnut.service
systemctl restart fartnut.service

if [[ "${ENABLE_FARTNUT_GIT_SYNC:-0}" == "1" || -d "$APP/.git" ]]; then
  if [[ -f /etc/systemd/system/fartnut-git-sync.timer ]]; then
    systemctl enable --now fartnut-git-sync.timer
  fi
fi

# Add the domain to mailcow's certificate names, then restart ACME so it issues.
if [[ -f "$MAILCOW/mailcow.conf" ]]; then
  python3 - <<'PY'
from pathlib import Path
p = Path("/opt/mailcow-dockerized/mailcow.conf")
text = p.read_text()
lines = text.splitlines()
wanted = ["fartnut.com", "www.fartnut.com"]
found = False
out = []
for line in lines:
    if line.startswith("ADDITIONAL_SAN="):
        found = True
        current = [part.strip() for part in line.split("=", 1)[1].split(",") if part.strip()]
        for name in wanted:
            if name not in current:
                current.append(name)
        out.append("ADDITIONAL_SAN=" + ",".join(current))
    else:
        out.append(line)
if not found:
    out.append("ADDITIONAL_SAN=" + ",".join(wanted))
p.write_text("\n".join(out) + "\n")
PY
  cd "$MAILCOW"
  if docker compose version >/dev/null 2>&1; then
    DC="docker compose"
  else
    DC="docker-compose"
  fi
  $DC restart acme-mailcow
  $DC exec -T nginx-mailcow nginx -t
  $DC exec -T nginx-mailcow nginx -s reload
else
  echo "mailcow.conf missing; nginx vhost was installed but certificates were not requested" >&2
  exit 1
fi

sleep 2
systemctl is-active --quiet fartnut.service
curl -fsS --max-time 5 http://172.22.1.1:8789/api/health
echo
echo "FartNut is running on this host."
echo "Point fartnut.com A to 89.117.151.233 and AAAA to 2605:a140:2350:3246::1"
echo "Point www.fartnut.com the same way, or CNAME it to fartnut.com"
echo "Certificates issue after those records resolve here. Re-run this script after DNS if HTTPS still shows the mailcow default name."
