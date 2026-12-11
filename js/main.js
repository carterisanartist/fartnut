import { Game, SKINS, SKIN_ORDER } from "./game.js";
import { initChaosBoard } from "./chaos.js";
import { track } from "./track.js";

const canvas = document.getElementById("game");
const menu = document.getElementById("menu");
const pause = document.getElementById("pause");
const end = document.getElementById("end");
const hud = document.getElementById("hud");
const killFeed = document.getElementById("kill-feed");
const scoreboard = document.getElementById("scoreboard");
const roundTimer = document.getElementById("round-timer");
const ammo = document.getElementById("ammo");
const weaponEl = document.getElementById("weapon");
const abilityEl = document.getElementById("ability");
const seedInput = document.getElementById("seed-input");
const botsSelect = document.getElementById("bots-select");
const labMode = document.getElementById("lab-mode");
const muteBtn = document.getElementById("mute-btn");
const skinPicker = document.getElementById("skin-picker");

let selectedSkin = "classic";

for (const id of SKIN_ORDER) {
  const skin = SKINS[id];
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = `skin-btn${id === selectedSkin ? " active" : ""}`;
  btn.dataset.skin = id;
  btn.innerHTML = `<span class="swatch" style="background:${skin.body}"></span>${skin.name}`;
  btn.addEventListener("click", () => {
    selectedSkin = id;
    skinPicker.querySelectorAll(".skin-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
  });
  skinPicker.appendChild(btn);
}

initChaosBoard();

const ui = {
  showMenu(v) {
    menu.classList.toggle("hidden", !v);
  },
  showPause(v) {
    pause.classList.toggle("hidden", !v);
  },
  showHud(v) {
    hud.classList.toggle("hidden", !v);
  },
  showEnd(v, data) {
    end.classList.toggle("hidden", !v);
    if (v && data) {
      document.getElementById("end-title").textContent = data.title;
      document.getElementById("end-sub").textContent = data.sub;
      document.getElementById("end-scores").innerHTML = data.scores
        .map(
          (s) =>
            `<div class="row"><span>${s.you ? "★ " : ""}${escapeHtml(
              s.name
            )}</span><span>${s.kills}K / ${s.deaths}D · ${s.score}</span></div>`
        )
        .join("");
    }
  },
  updateMute(muted) {
    muteBtn.textContent = muted ? "MUTED" : "SOUND ON";
    muteBtn.classList.toggle("muted", muted);
  },
  updateHud(game) {
    const now = performance.now();
    game.killFeed = game.killFeed.filter((f) => now - f.t < 4000);
    killFeed.innerHTML = game.killFeed
      .map((f) => `<div class="feed-line">${escapeHtml(f.text)}</div>`)
      .join("");

    const ranked = [...game.peanuts].sort((a, b) => b.kills - a.kills || b.score - a.score);
    scoreboard.innerHTML = ranked
      .slice(0, 6)
      .map(
        (p, i) =>
          `<div>${i + 1}. ${escapeHtml(p.name)}${p.isPlayer ? " (you)" : ""} — ${p.kills}${
            p.streak >= 3 ? ` · ${p.streak}x` : ""
          }</div>`
      )
      .join("");

    const m = Math.floor(Math.max(0, game.timeLeft) / 60);
    const s = Math.floor(Math.max(0, game.timeLeft) % 60)
      .toString()
      .padStart(2, "0");
    roundTimer.textContent = `${m}:${s} · first to 10`;

    if (!game.player) return;
    const w = game.player.weapon;
    weaponEl.textContent = w.name.toUpperCase();
    weaponEl.style.color = w.hot;

    if (game.player.reloadTime > 0) {
      ammo.textContent = `CHARGING… ${Math.ceil(game.player.reloadTime * 10) / 10}s`;
    } else {
      ammo.textContent = `FARTS ${game.player.ammo}/${game.player.maxAmmo}`;
    }

    const dashReady = game.player.dashCooldown <= 0;
    const buffs = [];
    if (game.player.buffs.speed > 0) buffs.push("NITRO");
    if (game.player.buffs.rapid > 0) buffs.push("LEAK");
    if (game.player.buffs.shield > 0) buffs.push("ARMOR");
    if (game.player.buffs.mega > 0) buffs.push("MEGA");
    abilityEl.textContent = dashReady
      ? `DASH READY${buffs.length ? " · " + buffs.join(" ") : ""}`
      : `DASH ${game.player.dashCooldown.toFixed(1)}s${buffs.length ? " · " + buffs.join(" ") : ""}`;
  },
};

function escapeHtml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const game = new Game(canvas, ui);

function begin() {
  track("drop_in");
  game.audio.resume();
  game.start({
    seed: seedInput.value.trim(),
    bots: Number(botsSelect.value),
    skin: selectedSkin,
    labMode: labMode.checked,
    aimAssist: labMode.checked,
  });
  ui.updateMute(game.audio.muted);
}

document.getElementById("start-btn").addEventListener("click", begin);
document.getElementById("resume-btn").addEventListener("click", () => game.resume());
document.getElementById("quit-btn").addEventListener("click", () => game.quitToMenu());
document.getElementById("again-btn").addEventListener("click", begin);
document.getElementById("menu-btn").addEventListener("click", () => game.quitToMenu());
muteBtn.addEventListener("click", () => {
  ui.updateMute(game.audio.toggleMute());
});

(function idle() {
  if (game.state === "menu") {
    const ctx = canvas.getContext("2d");
    const t = performance.now() * 0.001;
    const g = ctx.createLinearGradient(0, 0, 0, canvas.height);
    g.addColorStop(0, "#57d2e0");
    g.addColorStop(0.5, "#1488a8");
    g.addColorStop(1, "#0a4d6e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "rgba(255,179,71,0.9)";
    ctx.beginPath();
    ctx.arc(canvas.width - 140, 90 + Math.sin(t) * 4, 42, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 6; i++) {
      const x = ((t * 40 + i * 210) % (canvas.width + 80)) - 40;
      const y = 260 + Math.sin(t * 1.5 + i) * 36 + i * 48;
      const skin = SKINS[SKIN_ORDER[i % SKIN_ORDER.length]];
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(t + i) * 0.2);
      ctx.fillStyle = skin.body;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18, 24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  requestAnimationFrame(idle);
})();
