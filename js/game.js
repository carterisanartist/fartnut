import { Island } from "./island.js";
import { Peanut, FloatText, nextName, resetNames, SKINS, SKIN_ORDER } from "./entities.js";
import { BotBrain } from "./ai.js";
import { AudioBus } from "./audio.js";
import { nextWeapon, WEAPONS } from "./weapons.js";
import { spawnCrate, burstPickup } from "./powerups.js";

const ROUND_SECONDS = 120;
const KILL_LIMIT = 10;
const STREAK_LINES = {
  3: "IS ON A ROLL",
  5: "IS UNSTOPPABLE",
  7: "IS LEGENDARY",
};

const BOT_PERSONAS = [
  { aggression: 0.9, aimSkill: 0.85, dashiness: 0.7, crateLove: 0.3 },
  { aggression: 0.5, aimSkill: 0.45, dashiness: 0.2, crateLove: 0.8 },
  { aggression: 0.75, aimSkill: 0.65, dashiness: 0.55, crateLove: 0.5 },
  { aggression: 0.35, aimSkill: 0.9, dashiness: 0.4, crateLove: 0.4 },
  { aggression: 0.95, aimSkill: 0.4, dashiness: 0.85, crateLove: 0.2 },
  { aggression: 0.6, aimSkill: 0.7, dashiness: 0.35, crateLove: 0.9 },
  { aggression: 0.8, aimSkill: 0.55, dashiness: 0.6, crateLove: 0.45 },
];

export class Game {
  constructor(canvas, ui) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.ui = ui;
    this.audio = new AudioBus();
    this.island = null;
    this.player = null;
    this.peanuts = [];
    this.bots = [];
    this.bolts = [];
    this.particles = [];
    this.floats = [];
    this.crates = [];
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, worldX: 0, worldY: 0 };
    this.cam = { x: 0, y: 0, w: canvas.width, h: canvas.height };
    this.shake = 0;
    this.banner = null;
    this.state = "menu";
    this.timeLeft = ROUND_SECONDS;
    this.killFeed = [];
    this.lastTs = 0;
    this.raf = 0;
    this.crateTimer = 0;
    this.aimAssist = true;
    this.config = { bots: 4, seed: "", skin: "classic", labMode: true };
    this.bindInput();
  }

  bindInput() {
    window.addEventListener("keydown", (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      const typing =
        tag === "input" ||
        tag === "textarea" ||
        tag === "select" ||
        e.target?.isContentEditable;
      if (typing) return;

      const k = e.key.toLowerCase();
      this.keys.add(k);
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) {
        e.preventDefault();
      }
      if (k === "m") {
        const muted = this.audio.toggleMute();
        this.pushFeed(muted ? "Muted (lab stealth)" : "Unmuted");
        this.ui.updateMute?.(muted);
      }
      if (this.state === "playing") {
        if (k === "r") this.player?.startReload(this.audio);
        if (k === " ") this.player?.tryFire(this.bolts, this.particles, this.audio);
        if (k === "shift") this.player?.tryDash(this.particles, this.audio);
        if (k === "q" || k === "e") {
          if (this.player) {
            this.player.weaponId = nextWeapon(this.player.weaponId);
            this.pushFeed(`Weapon: ${this.player.weapon.name}`);
          }
        }
        if (k === "escape") this.pause();
      } else if (this.state === "paused" && k === "escape") {
        this.resume();
      }
    });
    window.addEventListener("keyup", (e) => {
      const tag = (e.target?.tagName || "").toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      this.keys.delete(e.key.toLowerCase());
    });

    this.canvas.addEventListener("mousemove", (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const sx = this.canvas.width / rect.width;
      const sy = this.canvas.height / rect.height;
      this.mouse.x = (e.clientX - rect.left) * sx;
      this.mouse.y = (e.clientY - rect.top) * sy;
    });
    this.canvas.addEventListener("mousedown", (e) => {
      if (e.button === 0) {
        this.mouse.down = true;
        if (this.state === "playing") {
          this.audio.resume();
          this.player?.tryFire(this.bolts, this.particles, this.audio);
        }
      }
      if (e.button === 2 && this.state === "playing") {
        e.preventDefault();
        this.player?.tryDash(this.particles, this.audio);
      }
    });
    this.canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    this.canvas.addEventListener("wheel", (e) => {
      if (this.state !== "playing" || !this.player) return;
      e.preventDefault();
      this.player.weaponId = nextWeapon(this.player.weaponId);
    }, { passive: false });
    window.addEventListener("mouseup", () => {
      this.mouse.down = false;
    });
    window.addEventListener("blur", () => this.keys.clear());

    // Chromebook touch: tap fire, two-finger rough dash via touchend swipe ignored — use on-screen later
    this.canvas.addEventListener(
      "touchstart",
      (e) => {
        if (this.state !== "playing") return;
        e.preventDefault();
        const t = e.changedTouches[0];
        const rect = this.canvas.getBoundingClientRect();
        this.mouse.x = ((t.clientX - rect.left) / rect.width) * this.canvas.width;
        this.mouse.y = ((t.clientY - rect.top) / rect.height) * this.canvas.height;
        this.mouse.down = true;
        this.player?.tryFire(this.bolts, this.particles, this.audio);
      },
      { passive: false }
    );
    this.canvas.addEventListener("touchend", () => {
      this.mouse.down = false;
    });
  }

  start(config = {}) {
    this.config = { ...this.config, ...config };
    this.audio.setLabMode(!!this.config.labMode);
    this.aimAssist = this.config.aimAssist !== false;
    resetNames();
    this.island = new Island(this.config.seed);
    this.bolts = [];
    this.particles = [];
    this.floats = [];
    this.crates = [];
    this.killFeed = [];
    this.banner = null;
    this.shake = 0;
    this.timeLeft = ROUND_SECONDS;
    this.crateTimer = 4;
    this.peanuts = [];
    this.bots = [];

    const spawns = [...this.island.spawnPoints];
    const playerSpawn = spawns.shift() || { x: 200, y: 200 };
    const skinId = this.config.skin || "classic";
    this.player = new Peanut({
      x: playerSpawn.x,
      y: playerSpawn.y,
      name: "You",
      skinId,
      isPlayer: true,
    });
    this.peanuts.push(this.player);

    const botCount = Number(this.config.bots) || 4;
    for (let i = 0; i < botCount; i++) {
      let x = 0;
      let y = 0;
      for (let attempt = 0; attempt < 10; attempt++) {
        const spawn = spawns[(i + attempt) % Math.max(1, spawns.length)] || playerSpawn;
        x = spawn.x + (Math.random() - 0.5) * 50;
        y = spawn.y + (Math.random() - 0.5) * 50;
        if (this.peanuts.every((p) => Math.hypot(p.x - x, p.y - y) > 70) && this.island.isWalkable(x, y)) {
          break;
        }
      }
      const skin = SKIN_ORDER[(i + 1) % SKIN_ORDER.length];
      const bot = new Peanut({
        x,
        y,
        name: nextName(),
        skinId: skin,
      });
      this.peanuts.push(bot);
      this.bots.push(new BotBrain(bot, BOT_PERSONAS[i % BOT_PERSONAS.length]));
    }

    for (let i = 0; i < 3; i++) {
      const c = spawnCrate(this.island, this.peanuts, this.crates);
      if (c) this.crates.push(c);
    }

    this.state = "playing";
    this.ui.showHud(true);
    this.ui.showMenu(false);
    this.ui.showPause(false);
    this.ui.showEnd(false);
    this.lastTs = performance.now();
    cancelAnimationFrame(this.raf);
    this.loop(this.lastTs);
    this.pushFeed(`Island ${this.island.seedText} · Lab Mode ${this.config.labMode ? "ON" : "OFF"}`);
    this.showBanner("GAS THE ISLAND", 1.6);
  }

  showBanner(text, life = 1.4) {
    this.banner = { text, life };
  }

  pause() {
    if (this.state !== "playing") return;
    this.state = "paused";
    this.ui.showPause(true);
  }

  resume() {
    if (this.state !== "paused") return;
    this.state = "playing";
    this.ui.showPause(false);
    this.lastTs = performance.now();
  }

  quitToMenu() {
    this.state = "menu";
    cancelAnimationFrame(this.raf);
    this.ui.showHud(false);
    this.ui.showPause(false);
    this.ui.showEnd(false);
    this.ui.showMenu(true);
  }

  endRound(won) {
    this.state = "ended";
    if (won) this.audio.win();
    else this.audio.lose();
    const ranked = [...this.peanuts].sort((a, b) => b.kills - a.kills || b.score - a.score);
    this.ui.showEnd(true, {
      title: won ? "TOP NUT" : "SHELL SHOCKED",
      sub: won
        ? "Computer lab legend. Don't get caught."
        : ranked[0]
          ? `${ranked[0].name} owned the island.`
          : "The island wins.",
      scores: ranked.map((p) => ({
        name: p.name,
        kills: p.kills,
        deaths: p.deaths,
        score: p.score,
        you: p.isPlayer,
      })),
    });
  }

  pushFeed(text) {
    this.killFeed.unshift({ text, t: performance.now() });
    this.killFeed = this.killFeed.slice(0, 6);
  }

  playerMove() {
    let x = 0;
    let y = 0;
    if (this.keys.has("w") || this.keys.has("arrowup")) y -= 1;
    if (this.keys.has("s") || this.keys.has("arrowdown")) y += 1;
    if (this.keys.has("a") || this.keys.has("arrowleft")) x -= 1;
    if (this.keys.has("d") || this.keys.has("arrowright")) x += 1;
    return { x, y };
  }

  applyAimAssist() {
    if (!this.aimAssist || !this.player?.alive) return;
    let best = null;
    let bestScore = Infinity;
    for (const p of this.peanuts) {
      if (p === this.player || !p.alive) continue;
      const dx = p.x - this.player.x;
      const dy = p.y - this.player.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 280) continue;
      const ang = Math.atan2(dy, dx);
      let diff = ang - Math.atan2(this.mouse.worldY - this.player.y, this.mouse.worldX - this.player.x);
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) > 0.35) continue;
      const score = dist * (0.5 + Math.abs(diff));
      if (score < bestScore) {
        bestScore = score;
        best = p;
      }
    }
    if (best) {
      this.player.aimX = best.x * 0.35 + this.mouse.worldX * 0.65;
      this.player.aimY = best.y * 0.35 + this.mouse.worldY * 0.65;
    } else {
      this.player.aimX = this.mouse.worldX;
      this.player.aimY = this.mouse.worldY;
    }
  }

  update(dt) {
    if (this.state !== "playing") return;

    this.timeLeft -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 8);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }

    if (this.timeLeft <= 0) {
      const best = [...this.peanuts].sort((a, b) => b.kills - a.kills || b.score - a.score)[0];
      this.endRound(!!best?.isPlayer && best.kills > 0);
      return;
    }

    this.mouse.worldX = this.mouse.x + this.cam.x;
    this.mouse.worldY = this.mouse.y + this.cam.y;

    if (this.player.alive) {
      this.applyAimAssist();
      this.player.update(dt, this.island, this.playerMove());
      if (this.mouse.down) this.player.tryFire(this.bolts, this.particles, this.audio);
    } else if (performance.now() >= this.player.respawnAt) {
      this.player.respawn(this.randomSpawn(this.player));
    }

    for (const brain of this.bots) {
      const bot = brain.peanut;
      if (!bot.alive) {
        if (performance.now() >= bot.respawnAt) bot.respawn(this.randomSpawn(bot));
        continue;
      }
      const move = brain.update(
        dt,
        this.peanuts,
        this.island,
        this.bolts,
        this.particles,
        this.audio,
        this.crates
      );
      bot.update(dt, this.island, move);
    }

    this.crateTimer -= dt;
    if (this.crateTimer <= 0 && this.crates.filter((c) => c.alive).length < 5) {
      const c = spawnCrate(this.island, this.peanuts, this.crates);
      if (c) this.crates.push(c);
      this.crateTimer = 5 + Math.random() * 4;
    }
    for (const crate of this.crates) {
      if (!crate.alive) continue;
      crate.update(dt);
      for (const p of this.peanuts) {
        if (!p.alive) continue;
        if (Math.hypot(p.x - crate.x, p.y - crate.y) < p.radius + crate.r) {
          crate.alive = false;
          crate.type.apply(p);
          burstPickup(this.particles, crate.x, crate.y, crate.type.color);
          this.audio.pickup();
          this.floats.push(new FloatText(p.x, p.y - 24, crate.type.label, crate.type.color));
          if (p.isPlayer) this.pushFeed(`Grabbed ${crate.type.label}`);
        }
      }
    }
    this.crates = this.crates.filter((c) => c.alive);

    for (const bolt of this.bolts) {
      bolt.update(dt, this.island, this.particles, this.peanuts);
      if (bolt.dead) continue;
      for (const p of this.peanuts) {
        if (!p.alive || p === bolt.owner) continue;
        const d = Math.hypot(p.x - bolt.x, p.y - bolt.y);
        if (d < p.radius + bolt.radius) {
          bolt.explode(this.particles);
          this.hitWithBolt(bolt, p);
          break;
        }
      }
      if (!bolt.dead && bolt.splash) {
        // splash handled on hit
      }
    }
    this.bolts = this.bolts.filter((b) => !b.dead);

    for (const p of this.particles) p.update(dt);
    this.particles = this.particles.filter((p) => !p.dead).slice(-220);
    for (const f of this.floats) f.update(dt);
    this.floats = this.floats.filter((f) => !f.dead);

    this.updateCamera(dt);
    this.ui.updateHud(this);
  }

  hitWithBolt(bolt, primary) {
    const targets = [primary];
    if (bolt.splash) {
      for (const p of this.peanuts) {
        if (!p.alive || p === bolt.owner || p === primary) continue;
        if (Math.hypot(p.x - bolt.x, p.y - bolt.y) < bolt.splash) targets.push(p);
      }
    }
    for (const p of targets) {
      const dmg = p === primary ? bolt.damage : bolt.damage * 0.55;
      p.takeDamage(dmg, bolt.owner, this.particles, this.audio, this.floats, (killer, victim) => {
        this.onKill(killer, victim);
      });
    }
    if (bolt.owner?.isPlayer) this.shake = Math.min(10, this.shake + 3.5);
  }

  onKill(killer, victim) {
    const lines = [
      `${killer.name} gassed ${victim.name}`,
      `${killer.name} beaned ${victim.name}`,
      `${victim.name} got toasted by ${killer.name}`,
      `${killer.name} crop-dusted ${victim.name}`,
    ];
    this.pushFeed(lines[Math.floor(Math.random() * lines.length)]);
    if (STREAK_LINES[killer.streak]) {
      this.showBanner(`${killer.name} ${STREAK_LINES[killer.streak]}`, 1.5);
      this.audio.streak();
    }
    if (killer.isPlayer) this.shake = 8;
    if (killer.isPlayer && killer.kills >= KILL_LIMIT) this.endRound(true);
  }

  randomSpawn(except) {
    const points = this.island.spawnPoints;
    let best = points[0];
    let bestScore = -Infinity;
    for (const s of points) {
      let minD = Infinity;
      for (const p of this.peanuts) {
        if (p === except || !p.alive) continue;
        minD = Math.min(minD, Math.hypot(p.x - s.x, p.y - s.y));
      }
      if (minD > bestScore) {
        bestScore = minD;
        best = s;
      }
    }
    return { x: best.x, y: best.y };
  }

  updateCamera(dt) {
    const target = this.player.alive
      ? this.player
      : this.peanuts.find((p) => p.alive) || this.player;
    const tx = target.x - this.cam.w / 2;
    const ty = target.y - this.cam.h / 2;
    const maxX = Math.max(0, this.island.worldWidth() - this.cam.w);
    const maxY = Math.max(0, this.island.worldHeight() - this.cam.h);
    const cx = Math.max(0, Math.min(maxX, tx));
    const cy = Math.max(0, Math.min(maxY, ty));
    const lerp = 1 - Math.pow(0.001, dt);
    this.cam.x += (cx - this.cam.x) * lerp;
    this.cam.y += (cy - this.cam.y) * lerp;
  }

  drawMinimap(ctx) {
    const w = 168;
    const h = 96;
    const x = this.canvas.width - w - 18;
    const y = this.canvas.height - h - 18;
    const sx = w / this.island.worldWidth();
    const sy = h / this.island.worldHeight();

    ctx.save();
    ctx.globalAlpha = 0.82;
    ctx.fillStyle = "rgba(6, 38, 54, 0.75)";
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = "rgba(255,246,214,0.25)";
    ctx.strokeRect(x, y, w, h);

    // rough land
    ctx.fillStyle = "#2f9440";
    for (const s of this.island.spawnPoints) {
      ctx.fillRect(x + s.x * sx - 1, y + s.y * sy - 1, 2, 2);
    }
    for (const c of this.crates) {
      ctx.fillStyle = c.type.color;
      ctx.fillRect(x + c.x * sx - 2, y + c.y * sy - 2, 4, 4);
    }
    for (const p of this.peanuts) {
      if (!p.alive) continue;
      ctx.fillStyle = p.isPlayer ? "#ffd36a" : "#fff6d6";
      ctx.beginPath();
      ctx.arc(x + p.x * sx, y + p.y * sy, p.isPlayer ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  draw() {
    const ctx = this.ctx;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);

    if (!this.island) {
      ctx.fillStyle = "#0a4d6e";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      return;
    }

    const sky = ctx.createLinearGradient(0, 0, 0, this.canvas.height);
    sky.addColorStop(0, "#57d2e0");
    sky.addColorStop(0.4, "#1488a8");
    sky.addColorStop(1, "#0a4d6e");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.fillStyle = "rgba(255,179,71,0.9)";
    ctx.beginPath();
    ctx.arc(this.canvas.width - 120, 70, 36, 0, Math.PI * 2);
    ctx.fill();

    const shx = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;
    const shy = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 2 : 0;

    ctx.save();
    ctx.translate(-this.cam.x + shx, -this.cam.y + shy);
    this.island.draw(ctx, this.cam);
    this.island.drawShadows(ctx);
    for (const c of this.crates) c.draw(ctx);
    for (const p of this.particles) p.draw(ctx);
    for (const b of this.bolts) b.draw(ctx);
    const sorted = [...this.peanuts].sort((a, b) => a.y - b.y);
    for (const p of sorted) p.draw(ctx);
    for (const f of this.floats) f.draw(ctx);
    ctx.restore();

    this.drawMinimap(ctx);

    if (this.banner) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, this.banner.life * 2);
      ctx.font = "900 42px Bangers, cursive";
      ctx.textAlign = "center";
      ctx.strokeStyle = "#1a2a22";
      ctx.lineWidth = 6;
      ctx.strokeText(this.banner.text, this.canvas.width / 2, 120);
      ctx.fillStyle = "#ffd36a";
      ctx.fillText(this.banner.text, this.canvas.width / 2, 120);
      ctx.restore();
    }

    if (!this.player.alive && this.state === "playing") {
      ctx.fillStyle = "rgba(6,38,54,0.35)";
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.fillStyle = "#fff6d6";
      ctx.font = "700 28px Bangers, cursive";
      ctx.textAlign = "center";
      const left = Math.max(0, (this.player.respawnAt - performance.now()) / 1000);
      ctx.fillText(`RESPAWNING ${left.toFixed(1)}`, this.canvas.width / 2, this.canvas.height / 2);
    }

    const v = ctx.createRadialGradient(
      this.canvas.width / 2,
      this.canvas.height / 2,
      this.canvas.height * 0.35,
      this.canvas.width / 2,
      this.canvas.height / 2,
      this.canvas.height * 0.78
    );
    v.addColorStop(0, "rgba(0,0,0,0)");
    v.addColorStop(1, "rgba(0,20,30,0.32)");
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  loop(ts) {
    if (this.state === "menu") return;
    const dt = Math.min(0.033, (ts - this.lastTs) / 1000);
    this.lastTs = ts;
    if (this.state === "playing") this.update(dt);
    this.draw();
    if (this.state !== "menu") this.raf = requestAnimationFrame((t) => this.loop(t));
  }
}

export { SKINS, SKIN_ORDER, WEAPONS };
