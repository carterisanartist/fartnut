const STORAGE_KEY = "fartnut_voter_v1";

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
      renderIdeas(ideasData.ideas || []);
      renderDrops(dropsData.drops || []);
    } catch (err) {
      ideasEl.innerHTML = `<p class="chaos-empty">Board offline — try again soon.</p>`;
      dropsEl.innerHTML = `<p class="chaos-empty">No drops yet.</p>`;
      if (status) status.textContent = err.message || "Board offline";
    }
  }

  function renderIdeas(ideas) {
    if (!ideas.length) {
      ideasEl.innerHTML = `<p class="chaos-empty">Empty backlog. Be the first chaos goblin.</p>`;
      return;
    }
    ideasEl.innerHTML = ideas
      .map(
        (idea) => `
      <article class="chaos-idea" data-id="${idea.id}">
        <button type="button" class="chaos-vote" data-vote="${idea.id}" aria-label="Upvote">
          ▲ ${idea.votes}
        </button>
        <p>${escapeHtml(idea.text)}</p>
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
      dropsEl.innerHTML = `<p class="chaos-empty">No AI drops yet. First ship lands after the crowd votes.</p>`;
      return;
    }
    dropsEl.innerHTML = drops
      .map(
        (drop) => `
      <article class="chaos-drop">
        <time>${escapeHtml(drop.created_at)}</time>
        <p>${escapeHtml(drop.summary)}</p>
        ${
          drop.pr_url
            ? `<a href="${escapeHtml(drop.pr_url)}" target="_blank" rel="noopener">PR</a>`
            : ""
        }
      </article>`
      )
      .join("");
  }

  refresh();
  setInterval(refresh, 45000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") refresh();
  });
}
