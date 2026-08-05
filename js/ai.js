import { WEAPON_ORDER } from "./weapons.js";

export class BotBrain {
  constructor(peanut, personality = {}) {
    this.peanut = peanut;
    this.target = null;
    this.strafeDir = Math.random() > 0.5 ? 1 : -1;
    this.strafeTimer = 0;
    this.repathTimer = 0;
    this.wanderAngle = Math.random() * Math.PI * 2;
    this.aggression = personality.aggression ?? 0.55 + Math.random() * 0.4;
    this.aimSkill = personality.aimSkill ?? 0.55 + Math.random() * 0.4;
    this.dashiness = personality.dashiness ?? 0.3 + Math.random() * 0.5;
    this.crateLove = personality.crateLove ?? 0.4 + Math.random() * 0.5;
    this.weaponTimer = 2 + Math.random() * 4;
  }

  update(dt, others, island, bolts, particles, audio, crates) {
    const me = this.peanut;
    if (!me.alive) return { x: 0, y: 0 };

    this.strafeTimer -= dt;
    this.repathTimer -= dt;
    this.weaponTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafeDir *= -1;
      this.strafeTimer = 0.55 + Math.random() * 1.1;
    }
    if (this.weaponTimer <= 0) {
      me.weaponId = WEAPON_ORDER[Math.floor(Math.random() * WEAPON_ORDER.length)];
      this.weaponTimer = 3 + Math.random() * 5;
    }

    if (this.repathTimer <= 0 || !this.target?.alive) {
      this.target = this.pickTarget(others, crates);
      this.repathTimer = 0.3 + Math.random() * 0.35;
    }

    let mx = 0;
    let my = 0;
    const chasingCrate = this.target && this.target._isCrate;

    if (this.target) {
      const dx = this.target.x - me.x;
      const dy = this.target.y - me.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = dx / dist;
      const ny = dy / dist;

      const lead = chasingCrate ? 0 : (1.1 - this.aimSkill) * 0.05 + this.aimSkill * 0.18;
      me.aimX = this.target.x + (this.target.vx || 0) * lead;
      me.aimY = this.target.y + (this.target.vy || 0) * lead;

      if (chasingCrate) {
        mx += nx;
        my += ny;
      } else {
        const ideal = 130 + (1 - this.aggression) * 90;
        if (dist > ideal + 25) {
          mx += nx;
          my += ny;
        } else if (dist < ideal - 35) {
          mx -= nx;
          my -= ny;
        }
        mx += -ny * this.strafeDir * 0.9;
        my += nx * this.strafeDir * 0.9;

        const aimDot = Math.cos(me.angle) * nx + Math.sin(me.angle) * ny;
        const need = 0.88 + (1 - this.aimSkill) * 0.08;
        if (dist < 340 && aimDot > need && Math.random() < this.aggression * 0.1) {
          me.tryFire(bolts, particles, audio);
        }
        if (dist < 90 && Math.random() < this.dashiness * 0.04) {
          me.tryDash(particles, audio);
        }
        if (me.hp < 35 && dist < 160 && Math.random() < 0.03) {
          me.tryDash(particles, audio);
        }
      }
    } else {
      this.wanderAngle += (Math.random() - 0.5) * dt * 2;
      mx = Math.cos(this.wanderAngle);
      my = Math.sin(this.wanderAngle);
      me.aimX = me.x + mx * 40;
      me.aimY = me.y + my * 40;
    }

    const look = 28;
    for (const [px, py] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
      [0.7, 0.7],
      [-0.7, 0.7],
    ]) {
      if (!island.isWalkable(me.x + px * look, me.y + py * look)) {
        mx -= px * 1.5;
        my -= py * 1.5;
      }
    }

    for (const o of others) {
      if (o === me || !o.alive) continue;
      const dx = me.x - o.x;
      const dy = me.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < 42) {
        mx += (dx / d) * 0.85;
        my += (dy / d) * 0.85;
      }
    }

    if (me.ammo <= 2 && me.reloadTime <= 0 && Math.random() < 0.025) {
      me.startReload(audio);
    }

    return { x: mx, y: my };
  }

  pickTarget(others, crates = []) {
    const me = this.peanut;
    if (crates?.length && Math.random() < this.crateLove * 0.35) {
      let bestC = null;
      let bestCd = 220;
      for (const c of crates) {
        if (!c.alive) continue;
        const d = Math.hypot(c.x - me.x, c.y - me.y);
        if (d < bestCd) {
          bestCd = d;
          bestC = c;
        }
      }
      if (bestC) {
        bestC._isCrate = true;
        return bestC;
      }
    }

    let best = null;
    let bestScore = Infinity;
    for (const o of others) {
      if (o === me || !o.alive) continue;
      const d = Math.hypot(o.x - me.x, o.y - me.y);
      const preferPlayer = o.isPlayer ? 0.72 : 1;
      const lowHp = o.hp < 40 ? 0.85 : 1;
      const score = d * preferPlayer * lowHp;
      if (score < bestScore) {
        bestScore = score;
        best = o;
      }
    }
    return best;
  }
}
