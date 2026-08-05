import { SeededRandom, fbm } from "./noise.js";

export const TILE = {
  DEEP: 0,
  WATER: 1,
  SHORE: 2,
  SAND: 3,
  GRASS: 4,
  JUNGLE: 5,
  ROCK: 6,
};

const TILE_COLORS = {
  [TILE.DEEP]: ["#07506b", "#06445c"],
  [TILE.WATER]: ["#1490b0", "#18a0c0"],
  [TILE.SHORE]: ["#3bb8c9", "#4ec9d4"],
  [TILE.SAND]: ["#e8c97a", "#d9b864"],
  [TILE.GRASS]: ["#3fa84f", "#2f9440"],
  [TILE.JUNGLE]: ["#1f7a45", "#176538"],
  [TILE.ROCK]: ["#6d7a6a", "#5a6658"],
};

export class Island {
  constructor(seedText = "") {
    const seedNum = hashSeed(seedText || String(Date.now()));
    this.seedText = seedText || String(seedNum);
    this.seed = seedNum;
    this.rng = new SeededRandom(seedNum);
    this.tileSize = 16;
    this.width = 96;
    this.height = 54;
    this.tiles = new Uint8Array(this.width * this.height);
    this.palms = [];
    this.rocks = [];
    this.spawnPoints = [];
    this.generate();
  }

  idx(x, y) {
    return y * this.width + x;
  }

  inBounds(x, y) {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  get(x, y) {
    if (!this.inBounds(x, y)) return TILE.DEEP;
    return this.tiles[this.idx(x, y)];
  }

  set(x, y, v) {
    if (this.inBounds(x, y)) this.tiles[this.idx(x, y)] = v;
  }

  isWalkable(x, y) {
    const t = this.get(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize));
    return t >= TILE.SAND && t <= TILE.ROCK;
  }

  blocksProjectile(x, y) {
    const t = this.get(Math.floor(x / this.tileSize), Math.floor(y / this.tileSize));
    if (t < TILE.SAND) return true;
    for (const rock of this.rocks) {
      if (Math.hypot(rock.x - x, rock.y - y) < rock.r * 0.85) return true;
    }
    return false;
  }

  worldWidth() {
    return this.width * this.tileSize;
  }

  worldHeight() {
    return this.height * this.tileSize;
  }

  generate() {
    const cx = this.width * 0.5;
    const cy = this.height * 0.5;
    const rx = this.width * this.rng.range(0.28, 0.36);
    const ry = this.height * this.rng.range(0.30, 0.38);
    const warp = this.rng.range(0.15, 0.35);

    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const nx = (x - cx) / rx;
        const ny = (y - cy) / ry;
        const n = fbm(x * 0.07, y * 0.07, this.seed, 5);
        const ridge = fbm(x * 0.03 + 40, y * 0.03 - 20, this.seed + 3, 3);
        const dist = Math.sqrt(nx * nx + ny * ny) - (n - 0.5) * warp * 2 - (ridge - 0.5) * 0.25;
        let tile = TILE.DEEP;
        if (dist < 1.05) tile = TILE.WATER;
        if (dist < 0.95) tile = TILE.SHORE;
        if (dist < 0.82) tile = TILE.SAND;
        if (dist < 0.62) tile = TILE.GRASS;
        if (dist < 0.38 && n > 0.48) tile = TILE.JUNGLE;
        if (dist < 0.28 && ridge > 0.62 && n > 0.55) tile = TILE.ROCK;
        this.set(x, y, tile);
      }
    }

    this.carveLagoons();
    this.placeDecor();
    this.findSpawns();
  }

  carveLagoons() {
    const lagoons = this.rng.int(1, 3);
    for (let i = 0; i < lagoons; i++) {
      const lx = this.rng.int(Math.floor(this.width * 0.25), Math.floor(this.width * 0.75));
      const ly = this.rng.int(Math.floor(this.height * 0.25), Math.floor(this.height * 0.75));
      const r = this.rng.range(2.5, 5.5);
      for (let y = Math.floor(ly - r - 2); y <= Math.ceil(ly + r + 2); y++) {
        for (let x = Math.floor(lx - r - 2); x <= Math.ceil(lx + r + 2); x++) {
          if (!this.inBounds(x, y)) continue;
          const d = Math.hypot(x - lx, y - ly);
          const t = this.get(x, y);
          if (t < TILE.SAND) continue;
          if (d < r * 0.55) this.set(x, y, TILE.WATER);
          else if (d < r * 0.85) this.set(x, y, TILE.SHORE);
          else if (d < r) this.set(x, y, TILE.SAND);
        }
      }
    }
  }

  placeDecor() {
    this.palms = [];
    this.rocks = [];
    for (let y = 2; y < this.height - 2; y++) {
      for (let x = 2; x < this.width - 2; x++) {
        const t = this.get(x, y);
        const roll = this.rng.next();
        if ((t === TILE.SAND || t === TILE.GRASS) && roll < 0.045) {
          this.palms.push({
            x: (x + 0.5) * this.tileSize,
            y: (y + 0.5) * this.tileSize,
            lean: this.rng.range(-0.35, 0.35),
            scale: this.rng.range(0.85, 1.25),
          });
        }
        if (t === TILE.ROCK && roll < 0.35) {
          this.rocks.push({
            x: (x + 0.5) * this.tileSize + this.rng.range(-3, 3),
            y: (y + 0.5) * this.tileSize + this.rng.range(-3, 3),
            r: this.rng.range(5, 11),
          });
        }
      }
    }
  }

  findSpawns() {
    this.spawnPoints = [];
    const candidates = [];
    for (let y = 3; y < this.height - 3; y++) {
      for (let x = 3; x < this.width - 3; x++) {
        const t = this.get(x, y);
        if (t === TILE.SAND || t === TILE.GRASS) {
          candidates.push({
            x: (x + 0.5) * this.tileSize,
            y: (y + 0.5) * this.tileSize,
          });
        }
      }
    }
    this.rng.shuffle = (arr) => {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = this.rng.int(0, i);
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      return arr;
    };
    this.rng.shuffle(candidates);

    const minDist = 80;
    for (const c of candidates) {
      if (this.spawnPoints.every((s) => Math.hypot(s.x - c.x, s.y - c.y) >= minDist)) {
        this.spawnPoints.push(c);
        if (this.spawnPoints.length >= 12) break;
      }
    }
    if (this.spawnPoints.length === 0) {
      this.spawnPoints.push({
        x: this.worldWidth() / 2,
        y: this.worldHeight() / 2,
      });
    }
  }

  draw(ctx, cam) {
    const ts = this.tileSize;
    const x0 = Math.max(0, Math.floor(cam.x / ts) - 1);
    const y0 = Math.max(0, Math.floor(cam.y / ts) - 1);
    const x1 = Math.min(this.width - 1, Math.ceil((cam.x + cam.w) / ts) + 1);
    const y1 = Math.min(this.height - 1, Math.ceil((cam.y + cam.h) / ts) + 1);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = this.get(x, y);
        const colors = TILE_COLORS[t];
        const checker = (x + y) & 1;
        ctx.fillStyle = colors[checker];
        ctx.fillRect(x * ts, y * ts, ts + 0.5, ts + 0.5);

        if (t === TILE.WATER || t === TILE.SHORE) {
          const wave = Math.sin((x + y) * 0.7 + performance.now() * 0.003) * 0.5 + 0.5;
          ctx.fillStyle = `rgba(255,255,255,${0.04 + wave * 0.06})`;
          ctx.fillRect(x * ts, y * ts + ts * 0.55, ts, 2);
        }
        if (t === TILE.GRASS && ((x * 13 + y * 7) % 5 === 0)) {
          ctx.strokeStyle = "rgba(20,80,40,0.35)";
          ctx.beginPath();
          ctx.moveTo(x * ts + 4, y * ts + 12);
          ctx.lineTo(x * ts + 6, y * ts + 4);
          ctx.stroke();
        }
      }
    }

    for (const rock of this.rocks) {
      if (rock.x < cam.x - 20 || rock.x > cam.x + cam.w + 20) continue;
      if (rock.y < cam.y - 20 || rock.y > cam.y + cam.h + 20) continue;
      ctx.fillStyle = "#5a6658";
      ctx.beginPath();
      ctx.ellipse(rock.x, rock.y, rock.r, rock.r * 0.7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.ellipse(rock.x - rock.r * 0.25, rock.y - rock.r * 0.2, rock.r * 0.35, rock.r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    for (const palm of this.palms) {
      if (palm.x < cam.x - 40 || palm.x > cam.x + cam.w + 40) continue;
      if (palm.y < cam.y - 80 || palm.y > cam.y + cam.h + 20) continue;
      drawPalm(ctx, palm, performance.now());
    }
  }

  drawShadows(ctx) {
    for (const palm of this.palms) {
      ctx.fillStyle = "rgba(0,0,0,0.18)";
      ctx.beginPath();
      ctx.ellipse(palm.x + 10, palm.y + 4, 14 * palm.scale, 5 * palm.scale, 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawPalm(ctx, palm, time) {
  const sway = Math.sin(time * 0.002 + palm.x * 0.01) * 0.08;
  const lean = palm.lean + sway;
  const s = palm.scale;
  ctx.save();
  ctx.translate(palm.x, palm.y);
  ctx.scale(s, s);

  ctx.strokeStyle = "#8b5a2b";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(lean * 20, -28, lean * 40, -52);
  ctx.stroke();

  ctx.translate(lean * 40, -52);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + lean;
    ctx.fillStyle = i % 2 ? "#1f7a45" : "#2a9454";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * 18, Math.sin(a) * 10 - 4, Math.cos(a) * 28, Math.sin(a) * 16);
    ctx.quadraticCurveTo(Math.cos(a) * 12, Math.sin(a) * 4, 0, 0);
    ctx.fill();
  }

  ctx.fillStyle = "#c45c26";
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.arc(-4 + i * 4, 6, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function hashSeed(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}
