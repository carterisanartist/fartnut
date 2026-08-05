/**
 * After main deploys, if the triggering commit message / recent PR contains
 * CHAOS_SHIPPED_IDS + CHAOS_SUMMARY, mark those ideas shipped via internal API.
 */
const API_BASE = "https://fartnut.com";
const secret = process.env.CHAOS_INTERNAL_SECRET;

if (!secret) {
  console.log("CHAOS_INTERNAL_SECRET missing — skip drop record");
  process.exit(0);
}

const message = process.env.GITHUB_COMMIT_MESSAGE || "";
const body = [
  message,
  process.env.CHAOS_PR_BODY || "",
].join("\n");

const idsMatch = body.match(/CHAOS_SHIPPED_IDS:\s*([^\n]+)/i);
const summaryMatch = body.match(/CHAOS_SUMMARY:\s*([^\n]+)/i);

if (!idsMatch || !summaryMatch) {
  console.log("No chaos markers in commit/PR — skip");
  process.exit(0);
}

const rawIds = idsMatch[1].trim();
const ideaIds =
  rawIds.toLowerCase() === "none"
    ? []
    : rawIds
        .split(/[,\s]+/)
        .map((x) => Number(x))
        .filter((n) => Number.isFinite(n));

const summary = summaryMatch[1].trim().slice(0, 2000);

const res = await fetch(`${API_BASE}/api/internal/drops`, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "X-Chaos-Secret": secret,
  },
  body: JSON.stringify({
    summary,
    ideaIds,
    prUrl: process.env.CHAOS_PR_URL || null,
  }),
});

const text = await res.text();
console.log(res.status, text);
if (!res.ok) process.exit(1);
