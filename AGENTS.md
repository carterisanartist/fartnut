# Chaos Agent Notes

When implementing player chaos drops:

- Prefer playable Chromebook-friendly changes over total rewrites
- Update `CHANGELOG_CHAOS.md`
- Include in the PR body:
  - `CHAOS_SHIPPED_IDS:`
  - `CHAOS_SUMMARY:`
  - `CHAOS_QA_PASS: yes`
  - `CHAOS_SECURITY_PASS: yes`
  - `CHAOS_AUDIT_NOTES:`
- Run a **bug check round** and a **security check round** after implementing, before opening the PR
- Never touch secrets, tokens, or credential exfiltration paths
- Keep `/api/*` chaos endpoints and the Command the Nut board working
- Escape all player idea text rendered in HTML; never eval player input
