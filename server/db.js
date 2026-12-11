import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function openDb(dataDir) {
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "chaos.db");
  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");

  db.exec(`
    CREATE TABLE IF NOT EXISTS ideas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      text TEXT NOT NULL,
      votes INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'open',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      shipped_at TEXT
    );

    CREATE TABLE IF NOT EXISTS votes (
      idea_id INTEGER NOT NULL,
      voter_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (idea_id, voter_hash),
      FOREIGN KEY (idea_id) REFERENCES ideas(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS drops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      summary TEXT NOT NULL,
      idea_ids TEXT NOT NULL DEFAULT '[]',
      pr_url TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rate_limits (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0,
      window_start INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_ideas_status_votes ON ideas(status, votes DESC);

    CREATE TABLE IF NOT EXISTS page_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      path TEXT NOT NULL,
      visitor_key TEXT NOT NULL,
      source TEXT NOT NULL,
      ref_host TEXT,
      device TEXT NOT NULL,
      day TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_page_views_day ON page_views(day);
    CREATE INDEX IF NOT EXISTS idx_page_views_visitor ON page_views(visitor_key, path, created_at);

    CREATE TABLE IF NOT EXISTS track_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      path TEXT,
      visitor_key TEXT NOT NULL,
      day TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_track_events_day ON track_events(day, name);
  `);

  return db;
}

export function seedBoardIfEmpty(db) {
  const count = db.prepare(`SELECT COUNT(*) AS n FROM ideas`).get().n;
  if (count > 0) return false;

  const seedPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "board-seed.json");
  if (!fs.existsSync(seedPath)) return false;

  const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
  const insertIdea = db.prepare(
    `INSERT INTO ideas (id, text, votes, status, created_at, shipped_at)
     VALUES (@id, @text, @votes, @status, @created_at, @shipped_at)`
  );
  const insertDrop = db.prepare(
    `INSERT INTO drops (id, summary, idea_ids, pr_url, created_at)
     VALUES (@id, @summary, @idea_ids, @pr_url, @created_at)`
  );

  const tx = db.transaction(() => {
    for (const idea of seed.ideas || []) {
      insertIdea.run({
        id: idea.id,
        text: idea.text,
        votes: idea.votes,
        status: idea.status || "open",
        created_at: idea.created_at,
        shipped_at: idea.shipped_at ?? null,
      });
    }
    for (const drop of seed.drops || []) {
      insertDrop.run({
        id: drop.id,
        summary: drop.summary,
        idea_ids: JSON.stringify(drop.idea_ids || []),
        pr_url: drop.pr_url ?? null,
        created_at: drop.created_at,
      });
    }
  });
  tx();
  return true;
}
