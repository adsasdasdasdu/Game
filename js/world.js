'use strict';
/* ------------------------------------------------------------------
   world.js - terrain, biomes, resource nodes and the spatial grid
------------------------------------------------------------------ */

const BIOME_COLORS = {
  grass:  { base: '#6ab04a', alt: '#5fa242', dark: '#4e8a36' },
  snow:   { base: '#e9eef2', alt: '#dde5ec', dark: '#c6d2dc' },
  desert: { base: '#e3c98a', alt: '#d9bd79', dark: '#c9a962' },
  water:  { base: '#4aa3d8', alt: '#3d90c6', dark: '#2f7cae' }
};

/** uniform grid for the thousands of static nodes */
class Grid {
  constructor(w, h, cell) {
    this.cell = cell;
    this.cols = Math.ceil(w / cell);
    this.rows = Math.ceil(h / cell);
    this.buckets = new Array(this.cols * this.rows);
    for (let i = 0; i < this.buckets.length; i++) this.buckets[i] = [];
  }
  _idx(x, y) {
    const cx = clamp((x / this.cell) | 0, 0, this.cols - 1);
    const cy = clamp((y / this.cell) | 0, 0, this.rows - 1);
    return cy * this.cols + cx;
  }
  insert(o) { this.buckets[this._idx(o.x, o.y)].push(o); }
  remove(o) {
    const b = this.buckets[this._idx(o.x, o.y)];
    const i = b.indexOf(o);
    if (i >= 0) b.splice(i, 1);
  }
  /** collect everything whose bucket overlaps the given circle */
  query(x, y, r, out) {
    out = out || [];
    out.length = 0;
    const c = this.cell;
    const x0 = clamp(((x - r) / c) | 0, 0, this.cols - 1);
    const x1 = clamp(((x + r) / c) | 0, 0, this.cols - 1);
    const y0 = clamp(((y - r) / c) | 0, 0, this.rows - 1);
    const y1 = clamp(((y + r) / c) | 0, 0, this.rows - 1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const b = this.buckets[cy * this.cols + cx];
        for (let i = 0; i < b.length; i++) out.push(b[i]);
      }
    }
    return out;
  }
  /** rectangular query, used by the renderer for the visible area */
  queryRect(x0, y0, x1, y1, out) {
    out = out || [];
    out.length = 0;
    const c = this.cell;
    const a = clamp((x0 / c) | 0, 0, this.cols - 1);
    const b = clamp((x1 / c) | 0, 0, this.cols - 1);
    const d = clamp((y0 / c) | 0, 0, this.rows - 1);
    const e = clamp((y1 / c) | 0, 0, this.rows - 1);
    for (let cy = d; cy <= e; cy++) {
      for (let cx = a; cx <= b; cx++) {
        const bk = this.buckets[cy * this.cols + cx];
        for (let i = 0; i < bk.length; i++) out.push(bk[i]);
      }
    }
    return out;
  }
}

class World {
  constructor() {
    this.w = CFG.worldW;
    this.h = CFG.worldH;
    this.nodes = [];
    this.grid = new Grid(this.w, this.h, 240);
    this.structures = [];
    this.sgrid = new Grid(this.w, this.h, 160);
    this.generate();
  }

  biomeAt(y) {
    if (y < CFG.snowY) return 'snow';
    if (y > CFG.riverY && y < CFG.riverY + CFG.riverH) return 'water';
    if (y > CFG.desertY) return 'desert';
    return 'grass';
  }

  inWater(y) { return y > CFG.riverY && y < CFG.riverY + CFG.riverH; }

  addNode(type, x, y, seed) {
    const d = RESOURCES[type];
    const n = {
      kind: 'node', type, x, y, r: d.r * rand(0.88, 1.12),
      seed: seed === undefined ? (Math.random() * 1e9) | 0 : seed,
      shake: 0, shakeDir: 0, alive: true,
      rot: rand(0, TAU)
    };
    this.nodes.push(n);
    this.grid.insert(n);
    return n;
  }

  /** is the spot clear of existing scenery? */
  spotFree(x, y, r, pad = 10) {
    const near = this.grid.query(x, y, r + 160);
    for (const n of near) {
      if (dist2(x, y, n.x, n.y) < (r + n.r + pad) ** 2) return false;
    }
    return true;
  }

  scatter(type, count, filter) {
    const d = RESOURCES[type];
    let tries = 0;
    let placed = 0;
    while (placed < count && tries < count * 40) {
      tries++;
      const x = rand(120, this.w - 120);
      const y = rand(120, this.h - 120);
      if (this.inWater(y)) continue;
      if (filter && !filter(x, y)) continue;
      if (!this.spotFree(x, y, d.r, 24)) continue;
      this.addNode(type, x, y);
      placed++;
    }
  }

  generate() {
    const isGrass  = (x, y) => this.biomeAt(y) === 'grass';
    const isSnow   = (x, y) => this.biomeAt(y) === 'snow';
    const isDesert = (x, y) => this.biomeAt(y) === 'desert';

    this.scatter('tree', 340, isGrass);
    this.scatter('bush', 210, isGrass);
    this.scatter('stone', 210, isGrass);
    this.scatter('gold', 70, isGrass);

    this.scatter('pine', 150, isSnow);
    this.scatter('stone', 60, isSnow);
    this.scatter('gold', 26, isSnow);

    this.scatter('cactus', 110, isDesert);
    this.scatter('stone', 70, isDesert);
    this.scatter('gold', 34, isDesert);
    this.scatter('bush', 40, isDesert);

    /* decorative scatter - no gameplay effect, pure scenery */
    this.decor = [];
    const rng = mulberry32(1337);
    for (let i = 0; i < 1400; i++) {
      const x = rng() * this.w, y = rng() * this.h;
      if (this.inWater(y)) continue;
      this.decor.push({
        x, y,
        t: rng(),
        s: 0.6 + rng() * 0.9,
        rot: rng() * TAU,
        biome: this.biomeAt(y)
      });
    }
    this.decorGrid = new Grid(this.w, this.h, 480);
    this.decor.forEach(d => this.decorGrid.insert(d));

    /* river stones sit inside the water band */
    this.riverRocks = [];
    for (let i = 0; i < 90; i++) {
      this.riverRocks.push({
        x: rng() * this.w,
        y: CFG.riverY + 40 + rng() * (CFG.riverH - 80),
        r: 12 + rng() * 26,
        seed: (rng() * 1e9) | 0
      });
    }
  }

  addStructure(s) { this.structures.push(s); this.sgrid.insert(s); }
  removeStructure(s) {
    const i = this.structures.indexOf(s);
    if (i >= 0) this.structures.splice(i, 1);
    this.sgrid.remove(s);
  }

  removeNode(n) {
    n.alive = false;
    const i = this.nodes.indexOf(n);
    if (i >= 0) this.nodes.splice(i, 1);
    this.grid.remove(n);
  }

  /** a safe-ish spawn point: on land, away from other people's walls */
  spawnPoint() {
    for (let i = 0; i < 300; i++) {
      const x = rand(400, this.w - 400);
      const y = rand(400, this.h - 400);
      if (this.biomeAt(y) !== 'grass') continue;
      if (!this.spotFree(x, y, 90, 0)) continue;
      const near = this.sgrid.query(x, y, 420);
      if (near.length > 0) continue;
      return { x, y };
    }
    return { x: this.w / 2, y: this.h / 2 + 1400 };
  }
}
