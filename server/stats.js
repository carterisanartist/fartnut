import { createHash } from "node:crypto";

const BOT_UA =
  /bot\b|bot\/|crawl|spider|slurp|scrap|preview|fetcher|monitor|uptime|curl|wget|python|httpie|headless|lighthouse|facebookexternalhit|discordbot|slackbot|googlebot|bingbot|applebot/i;

const SOURCE_RULES = [
  [/(^|\.)reddit\.com$|(^|\.)redd\.it$|^reddit$/, "Reddit"],
  [/(^|\.)google\.[a-z.]+$|^google$|android-app:\/\/com\.google/, "Google"],
  [/(^|\.)bing\.com$|^bing$/, "Bing"],
  [/(^|\.)duckduckgo\.com$/, "DuckDuckGo"],
  [/(^|\.)yahoo\.[a-z.]+$/, "Yahoo"],
  [/(^|\.)(t\.co|twitter\.com|x\.com)$/, "X / Twitter"],
  [/(^|\.)tiktok\.com$|^tiktok$/, "TikTok"],
  [/(^|\.)instagram\.com$/, "Instagram"],
  [/(^|\.)(facebook\.com|fb\.com)$/, "Meta"],
  [/(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/(^|\.)github\.com$/, "GitHub"],
  [/(^|\.)(discord\.com|discordapp\.com)$/, "Discord"],
];

const EVENT_NAMES = new Set([
  "drop_in",
  "chaos_submit",
  "chaos_vote",
  "match_end",
  "pixel",
]);

export function localDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function visitorKey(ip, ua, secret) {
  return createHash("sha256")
    .update(`${secret || "fartnut"}|${ip}|${ua}`)
    .digest("hex")
    .slice(0, 24);
}

function deviceFrom(ua) {
  const s = String(ua || "");
  if (/iPad/.test(s)) return "iPad";
  if (/iPhone|iPod/.test(s)) return "iPhone";
  if (/Android/.test(s)) return "Android";
  if (/Macintosh/.test(s)) return "Mac";
  if (/Windows/.test(s)) return "Windows";
  if (/Linux|CrOS/.test(s)) return "Linux";
  return "Other";
}

function hostOf(url) {
  try {
    return new URL(url).hostname.toLowerCase();
  } catch {
    return "";
  }
}

function sourceFrom(referer, search) {
  const host = hostOf(referer);
  if (host === "fartnut.com" || host === "www.fartnut.com") {
    return { source: "internal", host };
  }
  let tag = "";
  try {
    const params = new URLSearchParams(search || "");
    tag = String(params.get("utm_source") || params.get("ref") || "")
      .toLowerCase()
      .slice(0, 40);
  } catch {
    tag = "";
  }
  const probe = host || tag;
  if (!probe) return { source: "Direct", host: null };
  for (const [re, label] of SOURCE_RULES) {
    if (re.test(probe)) return { source: label, host: host || null };
  }
  return { source: host ? host.replace(/^www\./, "") : tag, host: host || null };
}

function isBrowserPage(headers) {
  const ua = String(headers.ua || "");
  if (!/^Mozilla\//.test(ua) || BOT_UA.test(ua)) return false;
  if (/prefetch|prerender/i.test(String(headers.purpose || ""))) return false;
  return true;
}

function pagePath(pathname) {
  if (pathname === "/" || pathname === "/index.html") return "/";
  return null;
}

export function recordPageView(db, { path, ip, ua, referer, search, purpose, secret }) {
  const page = pagePath(path);
  if (!page || !isBrowserPage({ ua, purpose })) return false;
  const visitor = visitorKey(ip, ua, secret);
  const dupe = db
    .prepare(
      `SELECT 1 FROM page_views
       WHERE path = ? AND visitor_key = ? AND created_at >= datetime('now', '-3 seconds')
       LIMIT 1`
    )
    .get(page, visitor);
  if (dupe) return false;
  const { source, host } = sourceFrom(referer, search);
  db.prepare(
    `INSERT INTO page_views (path, visitor_key, source, ref_host, device, day)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(page, visitor, source, host, deviceFrom(ua), localDay());
  return true;
}

export function recordEvent(db, { name, path, ip, ua, secret }) {
  if (!EVENT_NAMES.has(name)) return false;
  if (!isBrowserPage({ ua, purpose: "" }) && name !== "pixel") return false;
  const visitor = visitorKey(ip, ua, secret);
  db.prepare(
    `INSERT INTO track_events (name, path, visitor_key, day) VALUES (?, ?, ?, ?)`
  ).run(name, String(path || "/").slice(0, 200), visitor, localDay());
  return true;
}

function daysBack(n) {
  const out = [];
  const now = Date.now();
  for (let i = n - 1; i >= 0; i -= 1) out.push(localDay(new Date(now - i * 86400000)));
  return [...new Set(out)];
}

function countSince(db, day) {
  return db
    .prepare(
      `SELECT COUNT(*) AS views, COUNT(DISTINCT visitor_key) AS visitors
       FROM page_views WHERE day >= ?`
    )
    .get(day);
}

export function dashboardSummary(db) {
  const today = localDay();
  const last7 = daysBack(7);
  const last30 = daysBack(30);
  const byDay = new Map(
    db
      .prepare(
        `SELECT day, COUNT(*) AS views, COUNT(DISTINCT visitor_key) AS visitors
         FROM page_views WHERE day >= ? GROUP BY day`
      )
      .all(last30[0])
      .map((row) => [row.day, row])
  );
  const events = db
    .prepare(
      `SELECT name, COUNT(*) AS n, COUNT(DISTINCT visitor_key) AS visitors
       FROM track_events WHERE day >= ? GROUP BY name ORDER BY n DESC`
    )
    .all(last30[0]);
  return {
    generatedAt: new Date().toISOString(),
    timeZone: "America/New_York",
    today: db
      .prepare(
        `SELECT COUNT(*) AS views, COUNT(DISTINCT visitor_key) AS visitors
         FROM page_views WHERE day = ?`
      )
      .get(today),
    week: countSince(db, last7[0]),
    month: countSince(db, last30[0]),
    total: db
      .prepare(
        `SELECT COUNT(*) AS views, COUNT(DISTINCT visitor_key) AS visitors FROM page_views`
      )
      .get(),
    daily: last30.map((day) => ({
      day,
      visitors: byDay.get(day)?.visitors || 0,
      views: byDay.get(day)?.views || 0,
    })),
    pages: db
      .prepare(
        `SELECT path, COUNT(*) AS views, COUNT(DISTINCT visitor_key) AS visitors
         FROM page_views WHERE day >= ?
         GROUP BY path ORDER BY visitors DESC, views DESC LIMIT 12`
      )
      .all(last30[0]),
    sources: db
      .prepare(
        `SELECT source, COUNT(DISTINCT visitor_key) AS visitors, COUNT(*) AS views
         FROM page_views WHERE day >= ? AND source != 'internal'
         GROUP BY source ORDER BY visitors DESC LIMIT 12`
      )
      .all(last30[0]),
    devices: db
      .prepare(
        `SELECT device, COUNT(DISTINCT visitor_key) AS visitors
         FROM page_views WHERE day >= ?
         GROUP BY device ORDER BY visitors DESC`
      )
      .all(last30[0]),
    events,
    ideas: db.prepare(`SELECT COUNT(*) AS n FROM ideas WHERE status = 'open'`).get().n,
    votes: db.prepare(`SELECT COALESCE(SUM(votes), 0) AS n FROM ideas`).get().n,
  };
}

export function dashboardAuthorized(provided, expected) {
  if (!expected || !provided) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function timingSafeEqual(a, b) {
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}
