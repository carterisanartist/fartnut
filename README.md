# FartNut

Browser deathmatch: peanut fighters with fart loadouts on randomly generated tropical islands.

**You control the AI. The AI controls the game.** Players submit + upvote ideas on the Chaos Board. A Cursor Cloud Agent ships the majority will every Tuesday and Friday.

## Live

- https://fartnut.com
- https://www.fartnut.com
- https://fartnut.fly.dev

## Local

```bash
npm install
DATA_DIR=./data CHAOS_INTERNAL_SECRET=devsecret npm start
# open http://localhost:8080
```

## Deploy

```bash
fly deploy --ha=false
```

CI deploys `main` to Fly automatically.

## Chaos Agent

Scheduled GitHub Action (`Chaos Agent` workflow) runs Tue/Fri, launches a Cursor Cloud Agent via `@cursor/sdk`, opens a PR, auto-merges, and deploys.

Required GitHub secrets:

| Secret | Purpose |
|--------|---------|
| `FLY_API_TOKEN` | CI deploy |
| `CURSOR_API_KEY` | Cloud agent launcher |
| `CHAOS_INTERNAL_SECRET` | Mark ideas shipped after drop |

Also: connect the GitHub repo to Cursor Cloud Agents (Cursor dashboard).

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
