import { Particle } from "./entities.js";

export const POWER_TYPES = {
  speed: {
    id: "speed",
    label: "NUT NITRO",
    color: "#4cc9f0",
    duration: 6,
    apply(p) {
      p.buffs.speed = this.duration;
    },
  },
  rapid: {
    id: "rapid",
    label: "GAS LEAK",
    color: "#ffd166",
    duration: 6,
    apply(p) {
      p.buffs.rapid = this.duration;
    },
  },
  shield: {
    id: "shield",
    label: "SHELL ARMOR",
    color: "#90be6d",
    duration: 7,
    apply(p) {
      p.buffs.shield = this.duration;
    },
  },
  mega: {
    id: "mega",
    label: "MEGA TOOT",
    color: "#f72585",
    duration: 0,
    apply(p) {
      p.ammo = p.maxAmmo;
      p.buffs.mega = 8;
    },
  },
  heal: {
    id: "heal",
    label: "PB JELLY",
    color: "#ff8fab",
    duration: 0,
    apply(p) {
      p.hp = Math.min(p.maxHp, p.hp + 40);
    },
  },
};

const TYPE_IDS = Object.keys(POWER_TYPES);

export class Crate {
  constructor(x, y, typeId) {
    this.x = x;
    this.y = y;
    this.type = POWER_TYPES[typeId] || POWER_TYPES.speed;
    this.r = 12;
    this.bob = Math.random() * Math.PI * 2;
    this.alive = true;
    this.age = 0;
  }

  update(dt) {
    this.age += dt;
    this.bob += dt * 3;
  }

  draw(ctx) {
    if (!this.alive) return;
    const y = this.y + Math.sin(this.bob) * 3;
    ctx.save();
    ctx.translate(this.x, y);
    ctx.fillStyle = "rgba(0,0,0,0.2)";
    ctx.beginPath();
    ctx.ellipse(0, 10, 12, 4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#6b4f2a";
    ctx.fillRect(-11, -10, 22, 18);
    ctx.strokeStyle = "#3d2a14";
    ctx.lineWidth = 2;
    ctx.strokeRect(-11, -10, 22, 18);
    ctx.fillStyle = this.type.color;
    ctx.fillRect(-8, -6, 16, 10);
    ctx.fillStyle = "#fff6d6";
    ctx.font = "900 12px Nunito, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("?", 0, 3);
    ctx.restore();
  }
}

export function spawnCrate(island, peanuts, crates) {
  const spots = island.spawnPoints;
  for (let i = 0; i < 20; i++) {
    const s = spots[Math.floor(Math.random() * spots.length)];
    const x = s.x + (Math.random() - 0.5) * 60;
    const y = s.y + (Math.random() - 0.5) * 60;
    if (!island.isWalkable(x, y)) continue;
    const clearPeanuts = peanuts.every((p) => !p.alive || Math.hypot(p.x - x, p.y - y) > 50);
    const clearCrates = crates.every((c) => !c.alive || Math.hypot(c.x - x, c.y - y) > 40);
    if (clearPeanuts && clearCrates) {
      const typeId = TYPE_IDS[Math.floor(Math.random() * TYPE_IDS.length)];
      return new Crate(x, y, typeId);
    }
  }
  return null;
}

export function burstPickup(particles, x, y, color) {
  for (let i = 0; i < 16; i++) {
    const a = Math.random() * Math.PI * 2;
    particles.push(
      new Particle(x, y, Math.cos(a) * 120, Math.sin(a) * 120, 0.45, color, 3 + Math.random() * 3)
    );
  }
}
