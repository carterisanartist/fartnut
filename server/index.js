import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { createHash } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
import { openDb, seedBoardIfEmpty } from "./db.js";
import {
  dashboardAuthorized,
  dashboardSummary,
  recordEvent,
  recordPageView,
} from "./stats.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const PORT = Number(process.env.PORT || 8080);
const HOST = process.env.HOST || "0.0.0.0";
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, "data");
const INTERNAL_SECRET = process.env.CHAOS_INTERNAL_SECRET || "";
const DASHBOARD_TOKEN = process.env.DASHBOARD_TOKEN || "";
const PIXEL_GIF = Buffer.from(
  "R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==",
  "base64"
);
const MAX_IDEA_LEN = 280;
const MIN_IDEA_LEN = 3;
const SUBMIT_LIMIT = 5;
const VOTE_LIMIT = 40;
const WINDOW_MS = 60 * 60 * 1000;

const BLOCKLIST = [
  /child\s*porn/i,
  /\bcsam\b/i,
  /rape\s+porn/i,
];

const db = openDb(DATA_DIR);
seedBoardIfEmpty(db);
const app = new Hono();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "OPTIONS"],
    allowHeaders: ["Content-Type", "X-Chaos-Secret", "X-Voter"],
  })
);

app.get("/api/health", (c) => c.json({ ok: true, service: "fartnut-chaos" }));

function requestIp(c) {
  return (
    c.req.header("fly-client-ip") ||
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    c.req.header("x-real-ip") ||
    "unknown"
  );
}

app.get("/pixel.gif", (c) => {
  const url = new URL(c.req.url);
  recordEvent(db, {
    name: "pixel",
    path: url.searchParams.get("p") || "/",
    ip: requestIp(c),
    ua: c.req.header("user-agent") || "",
    secret: INTERNAL_SECRET,
  });
  return c.body(PIXEL_GIF, 200, {
    "Content-Type": "image/gif",
    "Cache-Control": "no-store",
  });
});

app.post("/api/track", async (c) => {
  const ip = requestIp(c);
  if (!allowRate(`track:${ip}`, 120)) {
    return c.json({ error: "Too many events" }, 429);
  }
  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Bad JSON" }, 400);
  }
  const ok = recordEvent(db, {
    name: String(body?.name || ""),
    path: String(body?.path || "/"),
    ip,
    ua: c.req.header("user-agent") || "",
    secret: INTERNAL_SECRET,
  });
  if (!ok) return c.json({ error: "Unknown event" }, 400);
  return c.json({ ok: true });
});

function dashboardToken(c) {
  return c.req.header("X-Dashboard-Token") || c.req.query("token") || "";
}

app.get("/dashboard", (c) => {
  if (!dashboardAuthorized(dashboardToken(c), DASHBOARD_TOKEN)) {
    return c.text("Not found", 404);
  }
  const html = readFileSync(path.join(ROOT, "dashboard.html"), "utf8");
  return c.html(html);
});

app.get("/api/dashboard", (c) => {
  if (!dashboardAuthorized(dashboardToken(c), DASHBOARD_TOKEN)) {
    return c.json({ error: "Not found" }, 404);
  }
  return c.json(dashboardSummary(db));
});

app.get("/favicon.ico", (c) => c.redirect("/favicon.svg", 302));

app.use("/js/*", async (c, next) => {
  await next();
  c.res.headers.set("Cache-Control", "no-cache");
});
app.use("/styles.css", async (c, next) => {
  await next();
  c.res.headers.set("Cache-Control", "no-cache");
});
app.use("/index.html", async (c, next) => {
  await next();
  c.res.headers.set("Cache-Control", "no-cache");
});

app.get("/api/ideas", (c) => {
  const status = c.req.query("status") || "open";
  const limit = Math.min(100, Math.max(1, Number(c.req.query("limit") || 50)));
  const rows = db
    .prepare(
      `SELECT id, text, votes, status, created_at, shipped_at
       FROM ideas
       WHERE status = ?
       ORDER BY votes DESC, created_at ASC
       LIMIT ?`
    )
    .all(status, limit);
  return c.json({ ideas: rows });
});

app.post("/api/ideas", async (c) => {
  const ip = clientIp(c);
  if (!allowRate(`submit:${ip}`, SUBMIT_LIMIT)) {
    return c.json({ error: "Too many ideas. Cool your beans." }, 429);
  }

  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Bad JSON" }, 400);
  }

  const text = String(body?.text || "").trim().replace(/\s+/g, " ");
  if (text.length < MIN_IDEA_LEN || text.length > MAX_IDEA_LEN) {
    return c.json({ error: `Idea must be ${MIN_IDEA_LEN}-${MAX_IDEA_LEN} chars` }, 400);
  }
  if (BLOCKLIST.some((re) => re.test(text))) {
    return c.json({ error: "That one's a hard no." }, 400);
  }

  const dup = db
    .prepare(
      `SELECT id, votes FROM ideas
       WHERE status = 'open' AND lower(text) = lower(?)
       LIMIT 1`
    )
    .get(text);
  if (dup) {
    return c.json({ idea: getIdea(dup.id), deduped: true });
  }

  const info = db
    .prepare(`INSERT INTO ideas (text, votes) VALUES (?, 1)`)
    .run(text);
  const voter = voterHash(c, ip);
  db.prepare(`INSERT OR IGNORE INTO votes (idea_id, voter_hash) VALUES (?, ?)`).run(
    info.lastInsertRowid,
    voter
  );

  return c.json({ idea: getIdea(info.lastInsertRowid), deduped: false }, 201);
});

app.post("/api/ideas/:id/vote", async (c) => {
  const id = Number(c.req.param("id"));
  if (!Number.isFinite(id)) return c.json({ error: "Bad id" }, 400);

  const ip = clientIp(c);
  if (!allowRate(`vote:${ip}`, VOTE_LIMIT)) {
    return c.json({ error: "Vote storm detected. Chill." }, 429);
  }

  const idea = getIdea(id);
  if (!idea || idea.status !== "open") {
    return c.json({ error: "Idea not found" }, 404);
  }

  const voter = voterHash(c, ip);
  const inserted = db
    .prepare(`INSERT OR IGNORE INTO votes (idea_id, voter_hash) VALUES (?, ?)`)
    .run(id, voter);
  if (inserted.changes === 0) {
    return c.json({ idea, alreadyVoted: true });
  }

  db.prepare(`UPDATE ideas SET votes = votes + 1 WHERE id = ?`).run(id);
  return c.json({ idea: getIdea(id), alreadyVoted: false });
});

app.get("/api/drops", (c) => {
  const limit = Math.min(20, Math.max(1, Number(c.req.query("limit") || 5)));
  const rows = db
    .prepare(
      `SELECT id, summary, idea_ids, pr_url, created_at
       FROM drops
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(limit)
    .map((row) => ({
      ...row,
      idea_ids: safeJsonParse(row.idea_ids, []),
    }));
  return c.json({ drops: rows });
});

app.post("/api/internal/drops", async (c) => {
  if (!INTERNAL_SECRET || c.req.header("X-Chaos-Secret") !== INTERNAL_SECRET) {
    return c.json({ error: "Unauthorized" }, 401);
  }

  let body;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Bad JSON" }, 400);
  }

  const summary = String(body?.summary || "").trim().slice(0, 2000);
  if (!summary) return c.json({ error: "summary required" }, 400);

  const ideaIds = Array.isArray(body?.ideaIds)
    ? body.ideaIds.map(Number).filter((n) => Number.isFinite(n))
    : [];
  const prUrl = body?.prUrl ? String(body.prUrl).slice(0, 500) : null;

  const tx = db.transaction(() => {
    const info = db
      .prepare(`INSERT INTO drops (summary, idea_ids, pr_url) VALUES (?, ?, ?)`)
      .run(summary, JSON.stringify(ideaIds), prUrl);
    if (ideaIds.length) {
      const ship = db.prepare(
        `UPDATE ideas SET status = 'shipped', shipped_at = datetime('now') WHERE id = ? AND status = 'open'`
      );
      for (const id of ideaIds) ship.run(id);
    }
    return info.lastInsertRowid;
  });

  const dropId = tx();
  return c.json({ ok: true, dropId });
});

app.use("/*", async (c, next) => {
  await next();
  if (c.req.method !== "GET" || c.res.status !== 200) return;
  const url = new URL(c.req.url);
  recordPageView(db, {
    path: url.pathname,
    ip: requestIp(c),
    ua: c.req.header("user-agent") || "",
    referer: c.req.header("referer") || "",
    search: url.search,
    purpose: `${c.req.header("sec-purpose") || ""} ${c.req.header("purpose") || ""}`,
    secret: INTERNAL_SECRET,
  });
});

app.use("/*", serveStatic({ root: "." }));

app.notFound((c) => {
  if (c.req.path.startsWith("/api/")) {
    return c.json({ error: "Not found" }, 404);
  }
  return c.html(
    `<!doctype html><meta charset="utf-8"><title>FartNut</title><p><a href="/">Back to FartNut</a></p>`,
    404
  );
});

function getIdea(id) {
  return db
    .prepare(
      `SELECT id, text, votes, status, created_at, shipped_at FROM ideas WHERE id = ?`
    )
    .get(id);
}

function clientIp(c) {
  return (
    c.req.header("fly-client-ip") ||
    c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

function voterHash(c, ip) {
  const client = String(c.req.header("X-Voter") || "").slice(0, 128);
  return createHash("sha256").update(`${ip}|${client}`).digest("hex");
}

function allowRate(key, limit) {
  const now = Date.now();
  const row = db.prepare(`SELECT count, window_start FROM rate_limits WHERE key = ?`).get(key);
  if (!row || now - row.window_start > WINDOW_MS) {
    db.prepare(
      `INSERT INTO rate_limits (key, count, window_start) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start`
    ).run(key, now);
    return true;
  }
  if (row.count >= limit) return false;
  db.prepare(`UPDATE rate_limits SET count = count + 1 WHERE key = ?`).run(key);
  return true;
}

function safeJsonParse(value, fallback) {
  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
}

console.log(`FartNut chaos server on ${HOST}:${PORT} (data: ${DATA_DIR})`);
serve({ fetch: app.fetch, port: PORT, hostname: HOST });
