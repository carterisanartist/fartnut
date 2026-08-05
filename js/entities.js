import { WEAPONS } from "./weapons.js";

const NAMES = [
  "Chunk", "Shellz", "Tootz", "Skippy", "Boof", "Nutmeg", "Pooter",
  "Crunch", "Gasman", "Roasty", "Salty", "Blart", "Wheezy", "Kernel",
];

export const SKINS = {
  classic: { id: "classic", name: "Classic", body: "#d4a017", hat: null },
  flaming: { id: "flaming", name: "Flaming", body: "#e85d04", hat: "fire" },
  icy: { id: "icy", name: "Frosted", body: "#90e0ef", hat: "crown" },
  void: { id: "void", name: "Void Nut", body: "#5a189a", hat: "horn" },
  camo: { id: "camo", name: "Lab Camo", body: "#606c38", hat: "cap" },
  gold: { id: "gold", name: "Baller", body: "#ffd60a", hat: "shades" },
};

export const SKIN_ORDER = Object.keys(SKINS);

let nameCursor = 0;

export function nextName() {
  const name = NAMES[nameCursor % NAMES.length];
  nameCursor++;
  return name;
}

export function resetNames() {
  nameCursor = 0;
}

export class Particle {
  constructor(x, y, vx, vy, life, color, size = 3) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.life = life;
    this.maxLife = life;
    this.color = color;
    this.size = size;
    this.dead = false;
  }

  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= 0.98;
    this.vy *= 0.98;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }

  draw(ctx) {
    const a = Math.max(0, this.life / this.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = this.color;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size * (0.5 + a * 0.5), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

export class FloatText {
  constructor(x, y, text, color = "#fff6d6") {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.life = 0.85;
    this.dead = false;
  }

  update(dt) {
    this.y -= 38 * dt;
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
  }

  draw(ctx) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, this.life / 0.85);
    ctx.font = "900 16px Bangers, cursive";
    ctx.textAlign = "center";
    ctx.strokeStyle = "#1a2a22";
    ctx.lineWidth = 3;
    ctx.strokeText(this.text, this.x, this.y);
    ctx.fillStyle = this.color;
    ctx.fillText(this.text, this.x, this.y);
    ctx.restore();
  }
}

export class FartBolt {
  constructor(owner, x, y, angle, weapon) {
    this.owner = owner;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.weapon = weapon;
    this.speed = weapon.speed * (owner.buffs?.mega > 0 ? 1.15 : 1);
    this.vx = Math.cos(angle) * this.speed;
    this.vy = Math.sin(angle) * this.speed;
    this.radius = weapon.radius * (owner.buffs?.mega > 0 ? 1.35 : 1);
    this.life = weapon.life;
    this.damage = weapon.damage * (owner.buffs?.mega > 0 ? 1.35 : 1);
    this.dead = false;
    this.trail = 0;
    this.homing = weapon.homing || 0;
    this.splash = weapon.splash || 0;
  }

  update(dt, island, particles, peanuts) {
    if (this.homing > 0 && peanuts) {
      let best = null;
      let bestD = 220;
      for (const p of peanuts) {
        if (!p.alive || p === this.owner) continue;
        const d = Math.hypot(p.x - this.x, p.y - this.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        const desired = Math.atan2(best.y - this.y, best.x - this.x);
        let diff = desired - this.angle;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.angle += Math.max(-this.homing * dt, Math.min(this.homing * dt, diff));
        this.vx = Math.cos(this.angle) * this.speed;
        this.vy = Math.sin(this.angle) * this.speed;
      }
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    this.trail += dt;
    if (this.trail > 0.018) {
      this.trail = 0;
      particles.push(
        new Particle(
          this.x - Math.cos(this.angle) * 8,
          this.y - Math.sin(this.angle) * 8,
          (Math.random() - 0.5) * 40,
          (Math.random() - 0.5) * 40 - 20,
          0.35,
          Math.random() > 0.5 ? this.weapon.color : this.weapon.hot,
          4 + Math.random() * 3
        )
      );
    }
    if (this.life <= 0 || island.blocksProjectile(this.x, this.y)) {
      this.explode(particles);
    }
  }

  explode(particles) {
    if (this.dead) return;
    this.dead = true;
    for (let i = 0; i < 10; i++) {
      const a = Math.random() * Math.PI * 2;
      particles.push(
        new Particle(
          this.x,
          this.y,
          Math.cos(a) * 90,
          Math.sin(a) * 90,
          0.3,
          this.weapon.color,
          3
        )
      );
    }
  }

  draw(ctx) {
    ctx.save();
    ctx.translate(this.x, this.y);
    ctx.rotate(this.angle);
    const g = ctx.createRadialGradient(0, 0, 1, 0, 0, this.radius + 4);
    g.addColorStop(0, this.weapon.hot);
    g.addColorStop(0.55, this.weapon.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, this.radius + 5, this.radius, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

export class Peanut {
  constructor({ x, y, name, color, isPlayer = false, skinId = "classic" }) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = 0;
    this.radius = 14;
    this.baseSpeed = isPlayer ? 225 : 185;
    this.name = name;
    this.skinId = skinId;
    this.skin = SKINS[skinId] || SKINS.classic;
    this.color = color || this.skin.body;
    this.isPlayer = isPlayer;
    this.hp = 100;
    this.maxHp = 100;
    this.ammo = 10;
    this.maxAmmo = 10;
    this.reloadTime = 0;
    this.fireCooldown = 0;
    this.invuln = 0;
    this.kills = 0;
    this.deaths = 0;
    this.streak = 0;
    this.alive = true;
    this.respawnAt = 0;
    this.walkPhase = 0;
    this.hurtFlash = 0;
    this.aimX = x;
    this.aimY = y;
    this.score = 0;
    this.weaponId = "toot";
    this.dashCooldown = 0;
    this.dashTime = 0;
    this.buffs = { speed: 0, rapid: 0, shield: 0, mega: 0 };
  }

  get speed() {
    let s = this.baseSpeed;
    if (this.buffs.speed > 0) s *= 1.45;
    if (this.dashTime > 0) s *= 2.4;
    return s;
  }

  get weapon() {
    return WEAPONS[this.weaponId] || WEAPONS.toot;
  }

  tryDash(particles, audio) {
    if (!this.alive || this.dashCooldown > 0 || this.dashTime > 0) return false;
    const moving = Math.hypot(this.vx, this.vy) > 10;
    const dx = moving ? this.vx : Math.cos(this.angle);
    const dy = moving ? this.vy : Math.sin(this.angle);
    const mag = Math.hypot(dx, dy) || 1;
    this.vx = (dx / mag) * this.baseSpeed * 2.6;
    this.vy = (dy / mag) * this.baseSpeed * 2.6;
    this.dashTime = 0.16;
    this.dashCooldown = 2.2;
    audio?.dash();
    for (let i = 0; i < 12; i++) {
      particles.push(
        new Particle(
          this.x,
          this.y,
          -dx * 0.3 + (Math.random() - 0.5) * 60,
          -dy * 0.3 + (Math.random() - 0.5) * 60,
          0.3,
          "#fff6d6",
          3
        )
      );
    }
    return true;
  }

  tryFire(bolts, particles, audio) {
    if (!this.alive || this.fireCooldown > 0 || this.reloadTime > 0) return false;
    const w = this.weapon;
    const cost = w.ammoCost;
    if (this.ammo < cost) {
      this.startReload(audio);
      return false;
    }
    this.ammo -= cost;
    let cd = w.cooldown;
    if (this.buffs.rapid > 0) cd *= 0.55;
    this.fireCooldown = cd;

    const muzzle = 24;
    for (let i = 0; i < w.count; i++) {
      const t = w.count === 1 ? 0 : (i / (w.count - 1) - 0.5);
      const ang = this.angle + t * w.spread * 2 + (Math.random() - 0.5) * w.spread * 0.4;
      const bx = this.x + Math.cos(this.angle) * muzzle;
      const by = this.y + Math.sin(this.angle) * muzzle;
      bolts.push(new FartBolt(this, bx, by, ang, w));
    }

    if (this.weaponId === "silent") audio?.silentFart();
    else if (this.weaponId === "chili") audio?.chiliFart();
    else audio?.fart();

    for (let i = 0; i < 12; i++) {
      const spread = this.angle + (Math.random() - 0.5) * 0.9;
      particles.push(
        new Particle(
          this.x + Math.cos(this.angle) * muzzle,
          this.y + Math.sin(this.angle) * muzzle,
          Math.cos(spread) * (50 + Math.random() * 90),
          Math.sin(spread) * (50 + Math.random() * 90),
          0.28,
          Math.random() > 0.4 ? w.color : w.hot,
          3 + Math.random() * 4
        )
      );
    }
    this.vx -= Math.cos(this.angle) * w.knockback;
    this.vy -= Math.sin(this.angle) * w.knockback;
    if (this.ammo < cost) this.startReload(audio);
    return true;
  }

  startReload(audio) {
    if (this.reloadTime > 0 || this.ammo === this.maxAmmo || !this.alive) return;
    this.reloadTime = 1.2;
    audio?.reload();
  }

  takeDamage(amount, from, particles, audio, floats, onKill) {
    if (!this.alive || this.invuln > 0 || this.dashTime > 0) return;
    if (this.buffs.shield > 0) {
      amount *= 0.45;
      this.buffs.shield = Math.max(0, this.buffs.shield - 0.4);
    }
    this.hp -= amount;
    this.hurtFlash = 0.12;
    audio?.hit();
    floats?.push(new FloatText(this.x, this.y - 20, `-${Math.round(amount)}`, "#ff8fab"));
    for (let i = 0; i < 6; i++) {
      particles.push(
        new Particle(
          this.x,
          this.y,
          (Math.random() - 0.5) * 160,
          (Math.random() - 0.5) * 160,
          0.35,
          this.color,
          3
        )
      );
    }
    if (this.hp <= 0) this.die(from, particles, audio, floats, onKill);
  }

  die(killer, particles, audio, floats, onKill) {
    this.alive = false;
    this.hp = 0;
    this.deaths++;
    this.streak = 0;
    this.respawnAt = performance.now() + 2200;
    audio?.death();
    for (let i = 0; i < 32; i++) {
      const a = Math.random() * Math.PI * 2;
      particles.push(
        new Particle(
          this.x,
          this.y,
          Math.cos(a) * (60 + Math.random() * 200),
          Math.sin(a) * (60 + Math.random() * 200),
          0.55,
          Math.random() > 0.5 ? this.color : "#c8a45a",
          2 + Math.random() * 4
        )
      );
    }
    if (killer && killer !== this) {
      killer.kills++;
      killer.streak++;
      killer.score += 100 + Math.min(50, killer.streak * 10);
      floats?.push(new FloatText(killer.x, killer.y - 30, `+${100 + Math.min(50, killer.streak * 10)}`, "#ffd36a"));
      onKill?.(killer, this);
    }
  }

  respawn(spawn) {
    this.x = spawn.x;
    this.y = spawn.y;
    this.vx = 0;
    this.vy = 0;
    this.hp = this.maxHp;
    this.ammo = this.maxAmmo;
    this.reloadTime = 0;
    this.fireCooldown = 0;
    this.alive = true;
    this.invuln = 1.6;
    this.buffs = { speed: 0, rapid: 0, shield: 0, mega: 0 };
    this.dashCooldown = 0.4;
  }

  tickBuffs(dt) {
    for (const k of Object.keys(this.buffs)) {
      if (this.buffs[k] > 0) this.buffs[k] = Math.max(0, this.buffs[k] - dt);
    }
  }

  update(dt, island, inputMove) {
    if (!this.alive) return;

    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.hurtFlash > 0) this.hurtFlash -= dt;
    if (this.dashCooldown > 0) this.dashCooldown -= dt;
    if (this.dashTime > 0) this.dashTime -= dt;
    this.tickBuffs(dt);

    if (this.reloadTime > 0) {
      this.reloadTime -= dt;
      if (this.reloadTime <= 0) {
        this.reloadTime = 0;
        this.ammo = this.maxAmmo;
      }
    }

    let mx = inputMove?.x || 0;
    let my = inputMove?.y || 0;
    const mag = Math.hypot(mx, my);
    if (mag > 1) {
      mx /= mag;
      my /= mag;
    }

    if (this.dashTime > 0) {
      // keep dash velocity
    } else if (mx !== 0 || my !== 0) {
      this.vx = mx * this.speed;
      this.vy = my * this.speed;
    } else {
      this.vx *= Math.pow(0.02, dt);
      this.vy *= Math.pow(0.02, dt);
    }

    const speed = Math.hypot(this.vx, this.vy);
    this.moveWithCollision(island, this.vx * dt, this.vy * dt);
    this.walkPhase += speed * dt * 0.08;
    this.angle = Math.atan2(this.aimY - this.y, this.aimX - this.x);
  }

  moveWithCollision(island, dx, dy) {
    const r = this.radius * 0.7;
    const tryX = this.x + dx;
    if (
      island.isWalkable(tryX - r, this.y) &&
      island.isWalkable(tryX + r, this.y) &&
      island.isWalkable(tryX, this.y - r) &&
      island.isWalkable(tryX, this.y + r)
    ) {
      this.x = tryX;
    } else {
      this.vx *= -0.15;
    }

    const tryY = this.y + dy;
    if (
      island.isWalkable(this.x - r, tryY) &&
      island.isWalkable(this.x + r, tryY) &&
      island.isWalkable(this.x, tryY - r) &&
      island.isWalkable(this.x, tryY + r)
    ) {
      this.y = tryY;
    } else {
      this.vy *= -0.15;
    }

    this.x = Math.max(r, Math.min(island.worldWidth() - r, this.x));
    this.y = Math.max(r, Math.min(island.worldHeight() - r, this.y));
  }

  draw(ctx) {
    if (!this.alive) return;
    ctx.save();
    ctx.translate(this.x, this.y);

    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.beginPath();
    ctx.ellipse(3, 10, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();

    const bob = Math.sin(this.walkPhase) * 1.5;
    ctx.translate(0, bob);

    if (this.invuln > 0 && Math.floor(this.invuln * 12) % 2 === 0) {
      ctx.globalAlpha = 0.45;
    }

    if (this.buffs.shield > 0) {
      ctx.strokeStyle = "rgba(144,190,109,0.7)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    const bodyGrad = ctx.createRadialGradient(-4, -6, 2, 0, 0, 18);
    bodyGrad.addColorStop(0, shade(this.color, 40));
    bodyGrad.addColorStop(0.55, this.color);
    bodyGrad.addColorStop(1, shade(this.color, -35));
    ctx.fillStyle = this.hurtFlash > 0 ? "#fff0c8" : bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15, 18, 0, 0, Math.PI * 2);
    ctx.fill();

    if (this.isPlayer) {
      ctx.strokeStyle = "rgba(255, 179, 71, 0.9)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 17, 20, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = "rgba(80,50,20,0.35)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-6, -12);
    ctx.quadraticCurveTo(-2, 0, -6, 12);
    ctx.moveTo(6, -12);
    ctx.quadraticCurveTo(2, 0, 6, 12);
    ctx.stroke();

    drawHat(ctx, this.skin.hat);

    const faceX = Math.cos(this.angle) * 3;
    ctx.fillStyle = "#1a2a22";
    ctx.beginPath();
    ctx.arc(-3 + faceX, -4, 2.2, 0, Math.PI * 2);
    ctx.arc(5 + faceX, -4, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(-2.4 + faceX, -4.6, 0.7, 0, Math.PI * 2);
    ctx.arc(5.6 + faceX, -4.6, 0.7, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#1a2a22";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(1 + faceX, 2, 3.5, 0.15, Math.PI - 0.15);
    ctx.stroke();

    ctx.save();
    ctx.rotate(this.angle);
    const w = this.weapon;
    ctx.fillStyle = "#3d4a3f";
    ctx.fillRect(6, -3, 20, 6);
    ctx.fillStyle = w.color;
    ctx.fillRect(10, -2, 7, 4);
    ctx.fillStyle = "#2a332c";
    ctx.beginPath();
    ctx.moveTo(26, -4);
    ctx.lineTo(36, 0);
    ctx.lineTo(26, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();

    ctx.save();
    ctx.font = "700 11px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = "rgba(0,0,0,0.45)";
    ctx.fillText(this.name, this.x + 1, this.y - 30 + 1);
    ctx.fillStyle = this.isPlayer ? "#ffd36a" : "#fff6d6";
    ctx.fillText(this.name, this.x, this.y - 30);

    const bw = 28;
    const bh = 4;
    ctx.fillStyle = "rgba(0,0,0,0.4)";
    ctx.fillRect(this.x - bw / 2, this.y - 26, bw, bh);
    ctx.fillStyle = this.hp > 35 ? "#3fa84f" : "#c45c26";
    ctx.fillRect(this.x - bw / 2, this.y - 26, bw * (this.hp / this.maxHp), bh);

    if (this.streak >= 3) {
      ctx.fillStyle = "#ff6b35";
      ctx.font = "900 10px Bangers, cursive";
      ctx.fillText(`${this.streak} STREAK`, this.x, this.y - 38);
    }
    ctx.restore();
  }
}

function drawHat(ctx, hat) {
  if (!hat) return;
  if (hat === "fire") {
    ctx.fillStyle = "#ff6b35";
    ctx.beginPath();
    ctx.moveTo(-8, -14);
    ctx.lineTo(-4, -24);
    ctx.lineTo(0, -16);
    ctx.lineTo(4, -26);
    ctx.lineTo(8, -14);
    ctx.closePath();
    ctx.fill();
  } else if (hat === "crown") {
    ctx.fillStyle = "#ffd60a";
    ctx.beginPath();
    ctx.moveTo(-9, -12);
    ctx.lineTo(-9, -20);
    ctx.lineTo(-4, -15);
    ctx.lineTo(0, -22);
    ctx.lineTo(4, -15);
    ctx.lineTo(9, -20);
    ctx.lineTo(9, -12);
    ctx.closePath();
    ctx.fill();
  } else if (hat === "horn") {
    ctx.fillStyle = "#240046";
    ctx.beginPath();
    ctx.moveTo(-8, -12);
    ctx.lineTo(-12, -24);
    ctx.lineTo(-2, -14);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -12);
    ctx.lineTo(12, -24);
    ctx.lineTo(2, -14);
    ctx.closePath();
    ctx.fill();
  } else if (hat === "cap") {
    ctx.fillStyle = "#2d6a4f";
    ctx.fillRect(-10, -16, 20, 5);
    ctx.fillRect(-2, -16, 14, 3);
  } else if (hat === "shades") {
    ctx.fillStyle = "#111";
    ctx.fillRect(-8, -6, 7, 4);
    ctx.fillRect(2, -6, 7, 4);
    ctx.fillRect(-1, -5, 3, 1);
  }
}

function shade(hex, amt) {
  const c = hex.replace("#", "");
  const num = parseInt(c.length === 3 ? c.split("").map((ch) => ch + ch).join("") : c, 16);
  let r = (num >> 16) + amt;
  let g = ((num >> 8) & 0xff) + amt;
  let b = (num & 0xff) + amt;
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, "0")}`;
}
