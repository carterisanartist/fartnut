import { track } from "./track.js";

const STORAGE_KEY = "fartnut_voter_v1";
/** Must match CHAOS_MIN_VOTES in .github/workflows/chaos.yml */
const MIN_SHIP_VOTES = 3;

function getVoterId() {
  try {
    let id = localStorage.getItem(STORAGE_KEY);
    if (!id) {
      id = crypto.randomUUID?.() || `v_${Math.random().toString(36).slice(2)}_${Date.now()}`;
      localStorage.setItem(STORAGE_KEY, id);
    }
    return id;
  } catch {
    return `ephemeral_${Math.random().toString(36).slice(2)}`;
  }
}

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

async function api(path, options = {}) {
  const headers = {
    "X-Voter": getVoterId(),
    ...(options.headers || {}),
  };
  if (options.body && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }
  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export function initChaosBoard() {
  const form = document.getElementById("chaos-form");
  const input = document.getElementById("chaos-input");
  const count = document.getElementById("chaos-count");
  const status = document.getElementById("chaos-status");
  const ideasEl = document.getElementById("chaos-ideas");
  const dropsEl = document.getElementById("chaos-drops");
  const openBtn = document.getElementById("chaos-open-btn");
  const panel = document.getElementById("chaos-panel");

  if (!ideasEl || !dropsEl) return;
  if (panel?.dataset.chaosReady === "1") {
    refresh();
    return;
  }
  panel.dataset.chaosReady = "1";

  initDropCountdown();

  openBtn?.addEventListener("click", () => {
    panel?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    input?.focus();
  });

  input?.addEventListener("input", () => {
    if (count) count.textContent = `${input.value.length}/280`;
  });

  form?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const text = input?.value.trim() || "";
    if (!text) return;
    if (status) status.textContent = "Sending to the chaos council…";
    try {
      const result = await api("/api/ideas", {
        method: "POST",
        body: JSON.stringify({ text }),
      });
      if (input) input.value = "";
      if (count) count.textContent = "0/280";
      track("chaos_submit");
      if (status) {
        status.textContent = result.deduped
          ? "Already on the board — upvote it instead."
          : "Queued. Bribe the crowd with upvotes.";
      }
      await refresh();
    } catch (err) {
      if (status) status.textContent = err.message || "Failed to submit";
    }
  });

  async function refresh() {
    try {
      const [ideasData, dropsData] = await Promise.all([
        api("/api/ideas?limit=40"),
        api("/api/drops?limit=3"),
      ]);
      const ideas = ideasData.ideas || [];
      const drops = dropsData.drops || [];
      renderIdeas(ideas);
      renderDrops(drops);
      renderAgentStatus(ideas, drops);
    } catch (err) {
      ideasEl.innerHTML = `<p class="chaos-empty">Board offline — try again soon.</p>`;
      dropsEl.innerHTML = `<p class="chaos-empty">No drops yet.</p>`;
      if (status) status.textContent = err.message || "Board offline";
    }
  }

  function isRealDrop(drop) {
    if (!drop) return false;
    const ids = Array.isArray(drop.idea_ids) ? drop.idea_ids : [];
    if (ids.length > 0) return true;
    const summary = String(drop.summary || "").toLowerCase();
    return summary.length > 0 && !summary.includes("bootstrap");
  }

  function renderAgentStatus(ideas, drops) {
    const el = document.getElementById("chaos-agent-status");
    const tag = document.getElementById("chaos-drops-tag");
    const shipped = drops.some(isRealDrop);
    const top = ideas[0];
    const votes = Number(top?.votes || 0);
    const need = MIN_SHIP_VOTES;
    const armed = Boolean(top) && votes >= need;

    if (tag) tag.textContent = shipped ? "Shipped" : "Not shipped yet";
    if (!el) return;

    el.classList.toggle("chaos-agent-hold", !armed);
    el.classList.toggle("chaos-agent-armed", armed);

    if (!top) {
      el.innerHTML = `<strong>Cloud agent: on hold</strong><p>No missions in queue. Submit one, then get it to ${need} votes. The agent has not changed the game yet.</p>`;
      return;
    }

    if (!armed) {
      el.innerHTML = `<strong>Cloud agent: on hold</strong><p>Top idea has ${votes} of ${need} votes, so the Tue/Fri run skips to save cost. The cloud agent has not changed the game yet — upvote “${escapeHtml(top.text)}” to arm the next drop.</p>`;
      return;
    }

    if (!shipped) {
      el.innerHTML = `<strong>Cloud agent: armed</strong><p>Top idea is at ${votes} votes (need ${need}). Next Tue/Fri 16:00 UTC window should launch the cloud agent and open a PR. Nothing has shipped to the island yet.</p>`;
      return;
    }

    el.innerHTML = `<strong>Cloud agent: live</strong><p>Top idea is at ${votes} votes. Majority will keeps shipping on the Tue/Fri window.</p>`;
  }

  function renderIdeas(ideas) {
    if (!ideas.length) {
      ideasEl.innerHTML = `<p class="chaos-empty">Queue clear. File the first mission.</p>`;
      return;
    }
    ideasEl.innerHTML = ideas
      .map(
        (idea, i) => `
      <article class="chaos-idea${i === 0 ? " chaos-idea-lead" : ""}" data-id="${idea.id}">
        <button type="button" class="chaos-vote" data-vote="${idea.id}" aria-label="Upvote idea ${idea.id}">
          <span class="chaos-vote-arrow">▲</span>
          <span class="chaos-vote-count">${idea.votes}</span>
        </button>
        <div class="chaos-idea-body">
          ${i === 0 ? `<span class="chaos-idea-rank">Priority target</span>` : `<span class="chaos-idea-rank">Rank ${i + 1}</span>`}
          <p>${escapeHtml(idea.text)}</p>
        </div>
      </article>`
      )
      .join("");

    ideasEl.querySelectorAll("[data-vote]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-vote");
        btn.disabled = true;
        try {
          const result = await api(`/api/ideas/${id}/vote`, {
            method: "POST",
            body: "{}",
          });
          if (!result.alreadyVoted) track("chaos_vote");
          if (status) {
            status.textContent = result.alreadyVoted
              ? "You already voted that one."
              : "Vote locked in.";
          }
          await refresh();
        } catch (err) {
          if (status) status.textContent = err.message || "Vote failed";
          btn.disabled = false;
        }
      });
    });
  }

  function renderDrops(drops) {
    if (!drops.length) {
      dropsEl.innerHTML = `<p class="chaos-empty">No agent drops yet. First ship lands after a mission hits ${MIN_SHIP_VOTES} votes.</p>`;
      return;
    }
    dropsEl.innerHTML = drops
      .map((drop) => {
        const real = isRealDrop(drop);
        return `
      <article class="chaos-drop${real ? "" : " chaos-drop-bootstrap"}">
        <div class="chaos-drop-meta">
          <time>${escapeHtml(drop.created_at)}</time>
          ${
            real
              ? drop.pr_url
                ? `<a href="${escapeHtml(drop.pr_url)}" target="_blank" rel="noopener">View PR</a>`
                : ""
              : `<span class="chaos-drop-note">Board online — not a gameplay ship</span>`
          }
        </div>
        <p>${escapeHtml(drop.summary)}</p>
      </article>`;
      })
      .join("");
  }

  refresh();
  setInterval(refresh, 45000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
}

/** Matches GitHub Action cron: Tue & Fri 16:01 UTC */
function nextChaosDrop(from = new Date()) {
  const utc = new Date(from.getTime());
  const candidates = [];
  for (let dayOffset = 0; dayOffset <= 8; dayOffset++) {
    const d = new Date(Date.UTC(
      utc.getUTCFullYear(),
      utc.getUTCMonth(),
      utc.getUTCDate() + dayOffset,
      16,
      1,
      0,
      0
    ));
    const dow = d.getUTCDay(); // 2 Tue, 5 Fri
    if (dow === 2 || dow === 5) {
      if (d.getTime() > from.getTime() + 1000) candidates.push(d);
    }
  }
  return candidates[0] || new Date(from.getTime() + 86400000);
}

function formatCountdown(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(total / 86400);
  const h = Math.floor((total % 86400) / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, "0");
  if (d > 0) return `${d}d ${pad(h)}h ${pad(m)}m ${pad(s)}s`;
  return `${pad(h)}h ${pad(m)}m ${pad(s)}s`;
}

function initDropCountdown() {
  const el = document.getElementById("chaos-countdown");
  const whenEl = document.getElementById("chaos-countdown-when");
  if (!el) return;

  const tick = () => {
    const target = nextChaosDrop();
    el.textContent = formatCountdown(target.getTime() - Date.now());
    if (whenEl) {
      whenEl.textContent = target.toLocaleString(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        timeZoneName: "short",
      });
    }
  };

  tick();
  setInterval(tick, 1000);
}
