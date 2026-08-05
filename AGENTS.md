# Chaos Agent Notes

When implementing player chaos drops:

- Prefer playable Chromebook-friendly changes over total rewrites
- Update `CHANGELOG_CHAOS.md`
- Include `CHAOS_SHIPPED_IDS:` and `CHAOS_SUMMARY:` in the PR body
- Never touch secrets, tokens, or credential exfiltration paths
- Keep `/api/*` chaos endpoints and the Command the Nut board working
