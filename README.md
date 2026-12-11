# FartNut

Browser deathmatch: peanut fighters with fart loadouts on randomly generated tropical islands.

**You control the AI. The AI controls the game.** Players submit + upvote ideas on the Chaos Board. A Cursor Cloud Agent ships the majority will every Tuesday and Friday.

## Live

- https://fartnut.com
- https://www.fartnut.com

Hosted on Contabo (`89.117.151.233`) behind mailcow nginx. App listens on `172.22.1.1:8789`.

## Local

```bash
npm install
DATA_DIR=./data CHAOS_INTERNAL_SECRET=devsecret DASHBOARD_TOKEN=devdash npm start
# open http://localhost:8789
```

A first-party pixel at `/pixel.gif` plus page views feed the owner dashboard at `/dashboard?token=...`.

## Deploy (Contabo)

From a machine that can SSH to the host (alias `contabo` by default):

```bash
npm run deploy
# or: bash deploy/push.sh
```

### Auto-update on Contabo

After the first laptop deploy, turn on GitHub pull-sync so chaos merges land without CI SSH:

```bash
ssh contabo 'sudo ENABLE_FARTNUT_GIT_SYNC=1 bash /opt/fartnut/deploy/fartnut-git-sync.sh'
```

That installs `fartnut-git-sync.timer` (every 15 minutes).

### GitHub Actions deploy

`Deploy` on `main` rsyncs to Contabo when `CONTABO_SSH_KEY` is set. Optional secrets: `CONTABO_HOST`, `CONTABO_USER`, `CONTABO_PORT`.

Always smokes `https://fartnut.com/api/health` and records chaos drops when commit markers are present.

## Chaos Agent

Scheduled GitHub Action (`Chaos Agent`) runs Tue/Fri ~16:01 UTC, launches a Cursor Cloud Agent via `@cursor/sdk`, opens a PR, and (after merge) Contabo picks up the ship.

Required GitHub secrets:

| Secret | Purpose |
|--------|---------|
| `CURSOR_API_KEY` | Cloud agent launcher |
| `CHAOS_INTERNAL_SECRET` | Mark ideas shipped after drop (must match Contabo `/opt/fartnut/.env`) |
| `CONTABO_SSH_KEY` | Optional CI rsync deploy; host git-sync works without it |

Also: connect the GitHub repo to Cursor Cloud Agents (Cursor dashboard).

If the schedule shows `disabled_inactivity`, change the cron in `.github/workflows/chaos.yml` and push, or run `gh workflow enable chaos.yml`.

## Controls

| Action | Key |
|--------|-----|
| Move | WASD / arrows |
| Aim | Mouse / trackpad |
| Fire | Click or Space |
| Swap weapon | Q / E or scroll |
| Dash | Shift or right-click |
| Reload | R |
| Mute (lab stealth) | M |
| Pause | Esc |
