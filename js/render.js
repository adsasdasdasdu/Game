'use strict';
/* ------------------------------------------------------------------
   render.js - every pixel in this game is drawn with canvas paths.
   No image files, no sprite sheets: shapes, gradients and outlines.
------------------------------------------------------------------ */

const OUTLINE = '#3d3226';
const OUTLINE_SOFT = 'rgba(48,40,30,0.55)';

const Art = {
  patterns: {},

  /* ---- ground texture tiles, generated once into offscreen canvases ---- */
  makeGroundPattern(ctx, biome) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const col = BIOME_COLORS[biome];
    g.fillStyle = col.base;
    g.fillRect(0, 0, 256, 256);

    const rng = mulberry32(biome.length * 9871 + 17);

    if (biome === 'grass') {
      /* soft patches then grass blades */
      for (let i = 0; i < 26; i++) {
        g.fillStyle = rgba(col.alt, 0.5);
        g.beginPath();
        g.ellipse(rng() * 256, rng() * 256, 20 + rng() * 44, 16 + rng() * 34, rng() * TAU, 0, TAU);
        g.fill();
      }
      g.lineCap = 'round';
      for (let i = 0; i < 260; i++) {
        const x = rng() * 256, y = rng() * 256;
        const h = 4 + rng() * 7;
        const lean = (rng() - 0.5) * 5;
        g.strokeStyle = rng() > 0.5 ? rgba(col.dark, 0.5) : rgba(shade(col.base, 0.18), 0.5);
        g.lineWidth = 1.6;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + lean * 0.5, y - h * 0.6, x + lean, y - h);
        g.stroke();
      }
    } else if (biome === 'snow') {
      for (let i = 0; i < 30; i++) {
        g.fillStyle = rgba(col.dark, 0.35);
        g.beginPath();
        g.ellipse(rng() * 256, rng() * 256, 16 + rng() * 40, 12 + rng() * 26, rng() * TAU, 0, TAU);
        g.fill();
      }
      for (let i = 0; i < 150; i++) {
        g.fillStyle = rgba('#ffffff', 0.7);
        g.beginPath();
        g.arc(rng() * 256, rng() * 256, 1 + rng() * 2.2, 0, TAU);
        g.fill();
      }
    } else if (biome === 'desert') {
      for (let i = 0; i < 22; i++) {
        g.fillStyle = rgba(col.alt, 0.6);
        g.beginPath();
        g.ellipse(rng() * 256, rng() * 256, 24 + rng() * 50, 10 + rng() * 20, rng() * 0.6 - 0.3, 0, TAU);
        g.fill();
      }
      /* wind ripples */
      g.strokeStyle = rgba(col.dark, 0.35);
      g.lineWidth = 2;
      for (let i = 0; i < 26; i++) {
        const y = rng() * 256;
        g.beginPath();
        g.moveTo(0, y);
        for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + Math.sin(x * 0.05 + i) * 3);
        g.stroke();
      }
      for (let i = 0; i < 90; i++) {
        g.fillStyle = rgba(col.dark, 0.5);
        g.beginPath();
        g.arc(rng() * 256, rng() * 256, 1 + rng() * 1.6, 0, TAU);
        g.fill();
      }
    }
    return ctx.createPattern(c, 'repeat');
  },

  init(ctx) {
    this.patterns.grass = this.makeGroundPattern(ctx, 'grass');
    this.patterns.snow = this.makeGroundPattern(ctx, 'snow');
    this.patterns.desert = this.makeGroundPattern(ctx, 'desert');
  },

  /* ------------------------------ helpers ------------------------------ */

  outline(ctx, w = 5, color = OUTLINE) {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.lineWidth = w;
    ctx.strokeStyle = color;
    ctx.stroke();
  },

  shadow(ctx, x, y, rx, ry) {
    ctx.fillStyle = 'rgba(30,40,25,0.20)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, TAU);
    ctx.fill();
  },

  /* ------------------------------- trees ------------------------------- */

  tree(ctx, n, t) {
    const rng = mulberry32(n.seed);
    const r = n.r;
    const sway = Math.sin(t * 1.1 + n.seed % 10) * 0.025 + n.shake * Math.sin(t * 40) * 0.09;

    this.shadow(ctx, n.x + 8, n.y + 10, r * 0.86, r * 0.62);

    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot + sway);

    /* three stacked canopy rings give the round, layered look */
    const layers = [
      { s: 1.00, c: '#2f6b2a' },
      { s: 0.78, c: '#3d8433' },
      { s: 0.52, c: '#4d9c3d' }
    ];
    for (let i = 0; i < layers.length; i++) {
      const L = layers[i];
      const pts = circlePts(10, r * L.s, (i * 0.34), 0.30, mulberry32(n.seed + i * 77));
      polyPath(ctx, pts, r * 0.11);
      ctx.fillStyle = L.c;
      ctx.fill();
      if (i === 0) this.outline(ctx, 6);
    }
    /* a couple of highlight leaves */
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.22, -r * 0.26, r * 0.26, r * 0.18, -0.6, 0, TAU);
    ctx.fill();
    ctx.restore();
  },

  pine(ctx, n, t) {
    const r = n.r;
    const sway = Math.sin(t * 1.3 + n.seed % 10) * 0.03 + n.shake * Math.sin(t * 40) * 0.09;
    this.shadow(ctx, n.x + 7, n.y + 9, r * 0.8, r * 0.58);

    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot + sway);

    const tiers = [
      { s: 1.0, c: '#1f5a3d' },
      { s: 0.74, c: '#27704c' },
      { s: 0.48, c: '#2f875b' }
    ];
    for (let i = 0; i < tiers.length; i++) {
      const T = tiers[i];
      const pts = starPts(7, r * T.s, r * T.s * 0.62, i * 0.3, 0.1, mulberry32(n.seed + i * 31));
      polyPath(ctx, pts, r * 0.09);
      ctx.fillStyle = T.c;
      ctx.fill();
      if (i === 0) this.outline(ctx, 6);
    }
    /* snow caps on the tips */
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    const tips = starPts(7, r * 0.5, r * 0.3, 0.3);
    for (let i = 0; i < tips.length; i += 2) {
      ctx.beginPath();
      ctx.arc(tips[i][0], tips[i][1], r * 0.09, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  },

  cactus(ctx, n, t) {
    const r = n.r;
    const sway = n.shake * Math.sin(t * 40) * 0.08;
    this.shadow(ctx, n.x + 6, n.y + 8, r * 0.7, r * 0.5);
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot + sway);

    const body = () => {
      ctx.beginPath();
      ctx.roundRect(-r * 0.3, -r * 0.95, r * 0.6, r * 1.9, r * 0.3);
      ctx.roundRect(-r * 0.92, -r * 0.5, r * 0.55, r * 0.95, r * 0.27);
      ctx.roundRect(r * 0.37, -r * 0.66, r * 0.55, r * 0.95, r * 0.27);
    };
    body();
    ctx.fillStyle = '#4b9152';
    ctx.fill();
    this.outline(ctx, 5.5);

    ctx.strokeStyle = 'rgba(255,255,255,0.20)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.12, -r * 0.8);
    ctx.lineTo(-r * 0.12, r * 0.8);
    ctx.stroke();

    /* needles */
    ctx.strokeStyle = '#e8e2c8';
    ctx.lineWidth = 2;
    const rng = mulberry32(n.seed);
    for (let i = 0; i < 12; i++) {
      const x = -r * 0.28 + rng() * r * 0.56;
      const y = -r * 0.9 + rng() * r * 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rng() - 0.5) * 8, y + (rng() - 0.5) * 8);
      ctx.stroke();
    }
    ctx.restore();
  },

  bush(ctx, n, t) {
    const r = n.r;
    const sway = Math.sin(t * 1.6 + n.seed % 7) * 0.04 + n.shake * Math.sin(t * 40) * 0.1;
    this.shadow(ctx, n.x + 5, n.y + 7, r * 0.8, r * 0.55);
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot + sway);

    const pts = circlePts(8, r, 0, 0.2, mulberry32(n.seed));
    polyPath(ctx, pts, r * 0.34);
    ctx.fillStyle = '#3f7a33';
    ctx.fill();
    this.outline(ctx, 5.5);

    const pts2 = circlePts(7, r * 0.66, 0.4, 0.2, mulberry32(n.seed + 5));
    polyPath(ctx, pts2, r * 0.3);
    ctx.fillStyle = '#4e9440';
    ctx.fill();

    /* berries */
    const rng = mulberry32(n.seed + 99);
    for (let i = 0; i < 5; i++) {
      const a = rng() * TAU, rr = rng() * r * 0.6;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, r * 0.14, 0, TAU);
      ctx.fillStyle = '#d6414a';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(60,20,20,0.5)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rr - r * 0.05, Math.sin(a) * rr - r * 0.05, r * 0.045, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.7)';
      ctx.fill();
    }
    ctx.restore();
  },

  stone(ctx, n, t) {
    const r = n.r;
    const wob = n.shake * Math.sin(t * 40) * 0.05;
    this.shadow(ctx, n.x + 6, n.y + 8, r * 0.85, r * 0.6);
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot + wob);

    const pts = circlePts(7, r, 0, 0.22, mulberry32(n.seed));
    polyPath(ctx, pts, r * 0.16);
    ctx.fillStyle = '#9199a3';
    ctx.fill();
    this.outline(ctx, 5.5);

    /* lit top facet */
    const inner = circlePts(6, r * 0.6, 0.5, 0.2, mulberry32(n.seed + 3));
    ctx.save();
    ctx.translate(-r * 0.12, -r * 0.14);
    polyPath(ctx, inner, r * 0.14);
    ctx.fillStyle = '#aab2bb';
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(60,66,74,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, r * 0.25);
    ctx.lineTo(0, r * 0.05);
    ctx.lineTo(r * 0.36, r * 0.4);
    ctx.stroke();
    ctx.restore();
  },

  gold(ctx, n, t) {
    const r = n.r;
    const wob = n.shake * Math.sin(t * 40) * 0.05;
    this.shadow(ctx, n.x + 6, n.y + 8, r * 0.85, r * 0.6);
    ctx.save();
    ctx.translate(n.x, n.y);
    ctx.rotate(n.rot + wob);

    const pts = circlePts(7, r, 0, 0.2, mulberry32(n.seed));
    polyPath(ctx, pts, r * 0.16);
    ctx.fillStyle = '#8d8478';
    ctx.fill();
    this.outline(ctx, 5.5);

    const rng = mulberry32(n.seed + 11);
    for (let i = 0; i < 4; i++) {
      const a = rng() * TAU, rr = rng() * r * 0.55;
      const s = r * (0.16 + rng() * 0.12);
      ctx.save();
      ctx.translate(Math.cos(a) * rr, Math.sin(a) * rr);
      ctx.rotate(rng() * TAU);
      polyPath(ctx, circlePts(6, s, 0, 0.18, mulberry32(n.seed + i)), s * 0.3);
      ctx.fillStyle = '#f0bd3c';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#a5761c';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(-s * 0.2, -s * 0.2, s * 0.22, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  },

  node(ctx, n, t) {
    switch (n.type) {
      case 'tree': this.tree(ctx, n, t); break;
      case 'pine': this.pine(ctx, n, t); break;
      case 'cactus': this.cactus(ctx, n, t); break;
      case 'bush': this.bush(ctx, n, t); break;
      case 'stone': this.stone(ctx, n, t); break;
      case 'gold': this.gold(ctx, n, t); break;
    }
  },

  /* ----------------------------- weapons ------------------------------- */
  /* drawn in "hand space": origin at the grip, blade pointing +x         */

  weapon(ctx, id, scale = 1) {
    const s = scale;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const handle = (len, w, col) => {
      ctx.beginPath();
      ctx.roundRect(0, -w / 2, len, w, w / 2);
      ctx.fillStyle = col || '#a0703f';
      ctx.fill();
      this.outline(ctx, 4 * s);
    };

    switch (id) {
      case 'hammer':
        handle(40 * s, 9 * s);
        ctx.beginPath();
        ctx.roundRect(34 * s, -16 * s, 22 * s, 32 * s, 5 * s);
        ctx.fillStyle = '#b9c0c8';
        ctx.fill();
        this.outline(ctx, 4.5 * s);
        break;

      case 'axe':
      case 'greatAxe': {
        const big = id === 'greatAxe' ? 1.25 : 1;
        handle(44 * s, 9 * s);
        ctx.beginPath();
        ctx.moveTo(36 * s, -6 * s);
        ctx.quadraticCurveTo(62 * s * big, -30 * s * big, 66 * s * big, -4 * s);
        ctx.quadraticCurveTo(62 * s * big, 22 * s * big, 36 * s, 6 * s);
        ctx.closePath();
        ctx.fillStyle = '#c3cad2';
        ctx.fill();
        this.outline(ctx, 4.5 * s);
        ctx.beginPath();
        ctx.moveTo(48 * s, -14 * s * big);
        ctx.quadraticCurveTo(58 * s * big, -4 * s, 48 * s, 14 * s * big);
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 3 * s;
        ctx.stroke();
        break;
      }

      case 'maul':
        handle(46 * s, 11 * s);
        ctx.beginPath();
        ctx.roundRect(38 * s, -22 * s, 28 * s, 44 * s, 6 * s);
        ctx.fillStyle = '#8d949c';
        ctx.fill();
        this.outline(ctx, 5 * s);
        ctx.beginPath();
        ctx.roundRect(42 * s, -16 * s, 8 * s, 32 * s, 3 * s);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        ctx.fill();
        break;

      case 'sword':
      case 'sabre': {
        const len = id === 'sabre' ? 78 : 66;
        handle(18 * s, 8 * s, '#7a4f2a');
        /* guard */
        ctx.beginPath();
        ctx.roundRect(16 * s, -13 * s, 7 * s, 26 * s, 3 * s);
        ctx.fillStyle = '#d8a93c';
        ctx.fill();
        this.outline(ctx, 4 * s);
        /* blade */
        ctx.beginPath();
        ctx.moveTo(22 * s, -7 * s);
        ctx.lineTo((len - 8) * s, -6 * s);
        ctx.lineTo(len * s, 0);
        ctx.lineTo((len - 8) * s, 6 * s);
        ctx.lineTo(22 * s, 7 * s);
        ctx.closePath();
        ctx.fillStyle = '#d5dbe2';
        ctx.fill();
        this.outline(ctx, 4.5 * s);
        ctx.beginPath();
        ctx.moveTo(26 * s, -2 * s);
        ctx.lineTo((len - 10) * s, -1.5 * s);
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 2.5 * s;
        ctx.stroke();
        break;
      }

      case 'spear':
      case 'polearm': {
        const len = id === 'polearm' ? 104 : 88;
        handle(len * s, 8 * s, '#8a5c32');
        ctx.beginPath();
        ctx.moveTo((len - 6) * s, -9 * s);
        ctx.lineTo((len + 22) * s, 0);
        ctx.lineTo((len - 6) * s, 9 * s);
        ctx.closePath();
        ctx.fillStyle = '#ccd3da';
        ctx.fill();
        this.outline(ctx, 4.5 * s);
        if (id === 'polearm') {
          ctx.beginPath();
          ctx.moveTo((len - 10) * s, -8 * s);
          ctx.quadraticCurveTo((len + 4) * s, -26 * s, (len + 14) * s, -10 * s);
          ctx.quadraticCurveTo((len) * s, -6 * s, (len - 10) * s, -8 * s);
          ctx.fillStyle = '#b8c0c8';
          ctx.fill();
          this.outline(ctx, 4 * s);
        }
        break;
      }

      case 'bat':
        ctx.beginPath();
        ctx.moveTo(0, -6 * s);
        ctx.quadraticCurveTo(40 * s, -9 * s, 72 * s, -14 * s);
        ctx.quadraticCurveTo(80 * s, 0, 72 * s, 14 * s);
        ctx.quadraticCurveTo(40 * s, 9 * s, 0, 6 * s);
        ctx.closePath();
        ctx.fillStyle = '#c08a4e';
        ctx.fill();
        this.outline(ctx, 4.5 * s);
        ctx.strokeStyle = 'rgba(120,80,40,0.5)';
        ctx.lineWidth = 2 * s;
        for (let i = 1; i < 4; i++) {
          ctx.beginPath();
          ctx.moveTo(20 * s * i, -9 * s);
          ctx.lineTo(20 * s * i, 9 * s);
          ctx.stroke();
        }
        break;

      case 'daggers':
        handle(14 * s, 7 * s, '#5c4029');
        ctx.beginPath();
        ctx.moveTo(14 * s, -6 * s);
        ctx.lineTo(44 * s, 0);
        ctx.lineTo(14 * s, 6 * s);
        ctx.closePath();
        ctx.fillStyle = '#dfe5ec';
        ctx.fill();
        this.outline(ctx, 4 * s);
        break;

      case 'bow':
        ctx.beginPath();
        ctx.arc(10 * s, 0, 34 * s, -1.25, 1.25);
        ctx.strokeStyle = '#8a5c32';
        ctx.lineWidth = 8 * s;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(10 * s, 0, 34 * s, -1.25, 1.25);
        ctx.strokeStyle = '#3d3226';
        ctx.lineWidth = 2 * s;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(10 * s + Math.cos(-1.25) * 34 * s, Math.sin(-1.25) * 34 * s);
        ctx.lineTo(4 * s, 0);
        ctx.lineTo(10 * s + Math.cos(1.25) * 34 * s, Math.sin(1.25) * 34 * s);
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 2 * s;
        ctx.stroke();
        break;

      case 'crossbow':
      case 'repeater':
        handle(46 * s, 10 * s, '#7a4f2a');
        ctx.beginPath();
        ctx.roundRect(24 * s, -30 * s, 8 * s, 60 * s, 4 * s);
        ctx.fillStyle = '#5f4128';
        ctx.fill();
        this.outline(ctx, 4 * s);
        ctx.beginPath();
        ctx.moveTo(28 * s, -28 * s);
        ctx.lineTo(14 * s, 0);
        ctx.lineTo(28 * s, 28 * s);
        ctx.strokeStyle = 'rgba(255,255,255,0.7)';
        ctx.lineWidth = 2 * s;
        ctx.stroke();
        if (id === 'repeater') {
          ctx.beginPath();
          ctx.roundRect(30 * s, -20 * s, 14 * s, 14 * s, 3 * s);
          ctx.fillStyle = '#8a5c32';
          ctx.fill();
          this.outline(ctx, 3.5 * s);
        }
        break;

      case 'musket':
        handle(20 * s, 14 * s, '#6b4526');
        ctx.beginPath();
        ctx.roundRect(16 * s, -7 * s, 60 * s, 12 * s, 4 * s);
        ctx.fillStyle = '#6b4526';
        ctx.fill();
        this.outline(ctx, 4.5 * s);
        ctx.beginPath();
        ctx.roundRect(58 * s, -6 * s, 24 * s, 10 * s, 4 * s);
        ctx.fillStyle = '#4d5157';
        ctx.fill();
        this.outline(ctx, 4 * s);
        break;
    }
  },

  /* ------------------------------- hats -------------------------------- */

  hat(ctx, id, r) {
    if (!id || id === 'none') return;
    const h = HAT_BY_ID[id];
    const col = (h && h.color) || '#c0c0c0';
    ctx.save();

    switch (id) {
      case 'straw':
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.15, r * 1.1, 0, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.68, r * 0.64, 0, 0, TAU);
        ctx.fillStyle = shade(col, -0.15);
        ctx.fill();
        this.outline(ctx, 4);
        break;

      case 'explorer':
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.05, r * 1.02, 0, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.ellipse(r * 0.45, 0, r * 0.62, r * 0.7, 0, -HALF_PI, HALF_PI);
        ctx.fillStyle = shade(col, -0.22);
        ctx.fill();
        this.outline(ctx, 4);
        break;

      case 'winter':
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.0, r * 0.98, 0, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.arc(-r * 0.75, 0, r * 0.34, 0, TAU);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        this.outline(ctx, 4);
        break;

      case 'scavenger':
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.02, r * 1.0, 0, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.roundRect(-r * 0.2, -r * 1.1, r * 0.4, r * 0.45, r * 0.12);
        ctx.fillStyle = '#c9a227';
        ctx.fill();
        this.outline(ctx, 3.5);
        break;

      case 'bush': {
        const pts = circlePts(9, r * 1.35, 0, 0.22, mulberry32(7));
        polyPath(ctx, pts, r * 0.4);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.arc(r * 0.3, -r * 0.3, r * 0.16, 0, TAU);
        ctx.fillStyle = '#d6414a';
        ctx.fill();
        break;
      }

      case 'booster':
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.0, r * 0.98, 0, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.moveTo(-r * 0.2, -r * 0.5);
        ctx.lineTo(r * 0.55, 0);
        ctx.lineTo(-r * 0.2, r * 0.5);
        ctx.closePath();
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        this.outline(ctx, 3.5);
        break;

      case 'spike': {
        const pts = starPts(9, r * 1.4, r * 0.95);
        polyPath(ctx, pts, r * 0.08);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.72, 0, TAU);
        ctx.fillStyle = shade(col, -0.2);
        ctx.fill();
        this.outline(ctx, 4);
        break;
      }

      case 'soldier':
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.08, r * 1.05, 0, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.roundRect(-r * 0.12, -r * 1.05, r * 0.24, r * 2.1, r * 0.1);
        ctx.fillStyle = shade(col, 0.25);
        ctx.fill();
        this.outline(ctx, 3.5);
        break;

      case 'bull':
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 1.02, r * 1.0, 0, 0, TAU);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        for (const sgn of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(r * 0.1, sgn * r * 0.8);
          ctx.quadraticCurveTo(r * 1.0, sgn * r * 1.5, r * 1.35, sgn * r * 0.55);
          ctx.quadraticCurveTo(r * 0.85, sgn * r * 1.0, r * 0.25, sgn * r * 0.5);
          ctx.closePath();
          ctx.fillStyle = '#efe6d2';
          ctx.fill();
          this.outline(ctx, 4);
        }
        break;

      case 'emerald': {
        const pts = starPts(6, r * 1.25, r * 0.8);
        polyPath(ctx, pts, r * 0.16);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.arc(-r * 0.25, -r * 0.25, r * 0.28, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.fill();
        break;
      }

      case 'crown': {
        const pts = [
          [-r * 1.0, r * 0.55], [-r * 1.05, -r * 0.5], [-r * 0.45, -r * 0.05],
          [0, -r * 0.95], [r * 0.45, -r * 0.05], [r * 1.05, -r * 0.5], [r * 1.0, r * 0.55]
        ];
        ctx.save();
        ctx.rotate(-HALF_PI);
        polyPath(ctx, pts, r * 0.08);
        ctx.fillStyle = col;
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.arc(0, r * 0.2, r * 0.2, 0, TAU);
        ctx.fillStyle = '#d6414a';
        ctx.fill();
        ctx.restore();
        break;
      }
    }
    ctx.restore();
  },

  /* ------------------------------ player ------------------------------- */

  player(ctx, p, t, isMe) {
    const r = p.r;
    const disguised = p.hat().disguise && !isMe && (Game.time - p.lastHit > 3);

    this.shadow(ctx, p.x + 5, p.y + 8, r * 0.95, r * 0.7);

    if (disguised) {
      this.bush(ctx, { x: p.x, y: p.y, r: r * 1.25, seed: p.id * 31, rot: 0, shake: 0 }, t);
      return;
    }

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.dir);

    const w = p.held.kind === 'weapon' ? WEAPONS[p.held.id] : null;
    const swing = p.swing;
    /* ease the swing so it snaps out and drifts back */
    const sw = Math.sin(swing * Math.PI) * (w && w.slot === 'secondary' ? 0.25 : 1);
    const baseAng = 0.78;
    const handR = r * 0.95;

    const handAngles = [baseAng - sw * 0.55, -baseAng + sw * 0.55];

    /* back hand first so the weapon overlaps correctly */
    const drawHand = (ang, holding) => {
      const hx = Math.cos(ang) * handR;
      const hy = Math.sin(ang) * handR;
      if (holding && w) {
        ctx.save();
        ctx.translate(hx, hy);
        ctx.rotate(-ang * 0.5 + sw * 0.35);
        this.weapon(ctx, p.held.id, 0.72);
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(hx, hy, r * 0.36, 0, TAU);
      ctx.fillStyle = p.skin;
      ctx.fill();
      this.outline(ctx, 5);
    };

    if (p.held.kind === 'build') {
      /* holding a blueprint: show it faintly in front */
      const d = BUILDINGS[p.held.id];
      if (d && d.r) {
        ctx.save();
        ctx.globalAlpha = 0.45;
        ctx.translate(r + d.r + 6, 0);
        this.structureShape(ctx, { type: p.held.id, r: d.r, dir: 0, spin: t * 2, hp: d.hp, maxHp: d.hp }, t, true);
        ctx.restore();
      }
    }

    drawHand(handAngles[1], false);
    drawHand(handAngles[0], p.held.kind === 'weapon');

    /* body */
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fillStyle = p.hurtFlash > 0 ? mixHex(p.skin, '#ff5a5a', p.hurtFlash / 0.22 * 0.7) : p.skin;
    ctx.fill();
    this.outline(ctx, 6);

    /* subtle shading on the trailing side */
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,0.10)';
    ctx.beginPath();
    ctx.arc(-r * 0.45, r * 0.2, r, 0, TAU);
    ctx.fill();
    ctx.restore();

    this.hat(ctx, p.hatId, r * 0.72);
    ctx.restore();

    /* invulnerability shimmer */
    if (Game.time - p.spawnTime < CFG.respawnInvuln) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 8 + Math.sin(t * 8) * 2, 0, TAU);
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    if (p.trapped) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 12, 0, TAU);
      ctx.strokeStyle = 'rgba(200,80,60,0.75)';
      ctx.setLineDash([8, 8]);
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  },

  nameplate(ctx, p, isMe) {
    const r = p.r;
    if (p.hat().disguise && !isMe && (Game.time - p.lastHit > 3)) return;
    ctx.textAlign = 'center';
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.fillStyle = isMe ? '#ffe9a8' : '#ffffff';
    ctx.strokeText(p.name, p.x, p.y - r - 36);
    ctx.fillText(p.name, p.x, p.y - r - 36);

    /* health bar */
    const bw = 76, bh = 10;
    const bx = p.x - bw / 2, by = p.y - r - 18;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 6);
    ctx.fill();
    const frac = clamp(p.health / p.maxHealth, 0, 1);
    ctx.fillStyle = frac > 0.5 ? '#63c65a' : frac > 0.25 ? '#e0b93c' : '#d64545';
    ctx.beginPath();
    ctx.roundRect(bx, by, bw * frac, bh, 5);
    ctx.fill();
  },

  /* ------------------------------ animals ------------------------------ */

  animal(ctx, a, t) {
    const d = a.d;
    const r = a.r;
    this.shadow(ctx, a.x + 5, a.y + 8, r * 0.95, r * 0.65);

    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(a.dir);

    const bob = Math.sin(a.walkPhase) * r * 0.06;
    const lunge = (a.lunge || 0) * r * 0.25;

    /* legs */
    ctx.strokeStyle = shade(d.color, -0.35);
    ctx.lineWidth = r * 0.22;
    ctx.lineCap = 'round';
    for (const sgn of [-1, 1]) {
      for (const fx of [0.45, -0.4]) {
        const ph = Math.sin(a.walkPhase + (fx > 0 ? 0 : Math.PI) + (sgn > 0 ? 0.6 : 0)) * r * 0.22;
        ctx.beginPath();
        ctx.moveTo(r * fx, sgn * r * 0.45);
        ctx.lineTo(r * fx + ph, sgn * r * 0.85);
        ctx.stroke();
      }
    }

    /* tail */
    ctx.strokeStyle = shade(d.color, -0.2);
    ctx.lineWidth = r * 0.16;
    ctx.beginPath();
    ctx.moveTo(-r * 0.85, 0);
    ctx.quadraticCurveTo(-r * 1.2, Math.sin(t * 6 + a.seed) * r * 0.2, -r * 1.35, Math.sin(t * 6 + a.seed) * r * 0.35);
    ctx.stroke();

    /* body */
    ctx.save();
    ctx.translate(lunge, bob);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.05, r * 0.82, 0, 0, TAU);
    ctx.fillStyle = a.hurtFlash > 0 ? mixHex(d.color, '#ff6b6b', 0.6) : d.color;
    ctx.fill();
    this.outline(ctx, 6);

    if (a.type === 'woolly') {
      /* fluffy wool ring */
      const pts = circlePts(11, r * 0.95, 0, 0.16, mulberry32(a.seed));
      polyPath(ctx, pts, r * 0.28);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      this.outline(ctx, 5);
    }
    if (a.type === 'bear' || a.type === 'elk') {
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, r * 0.2, r * 0.7, r * 0.45, 0, 0, TAU);
      ctx.fill();
    }

    /* head */
    const hx = r * 0.86;
    ctx.beginPath();
    ctx.arc(hx, 0, r * 0.52, 0, TAU);
    ctx.fillStyle = a.hurtFlash > 0 ? mixHex(shade(d.color, 0.08), '#ff6b6b', 0.6) : shade(d.color, 0.08);
    ctx.fill();
    this.outline(ctx, 5.5);

    /* ears / horns */
    if (a.type === 'elk') {
      for (const sgn of [-1, 1]) {
        ctx.strokeStyle = '#d9cbb0';
        ctx.lineWidth = r * 0.12;
        ctx.beginPath();
        ctx.moveTo(hx, sgn * r * 0.3);
        ctx.lineTo(hx + r * 0.5, sgn * r * 0.75);
        ctx.moveTo(hx + r * 0.25, sgn * r * 0.5);
        ctx.lineTo(hx + r * 0.2, sgn * r * 0.9);
        ctx.moveTo(hx + r * 0.4, sgn * r * 0.66);
        ctx.lineTo(hx + r * 0.62, sgn * r * 1.0);
        ctx.stroke();
      }
    } else if (a.type === 'hog') {
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hx + r * 0.3, sgn * r * 0.28);
        ctx.quadraticCurveTo(hx + r * 0.66, sgn * r * 0.4, hx + r * 0.58, sgn * r * 0.1);
        ctx.strokeStyle = '#f3ead6';
        ctx.lineWidth = r * 0.11;
        ctx.stroke();
      }
    } else {
      for (const sgn of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(hx - r * 0.1, sgn * r * 0.42, r * 0.2, r * 0.15, sgn * 0.6, 0, TAU);
        ctx.fillStyle = shade(d.color, -0.18);
        ctx.fill();
        this.outline(ctx, 4);
      }
    }

    /* snout + eyes */
    ctx.beginPath();
    ctx.ellipse(hx + r * 0.3, 0, r * 0.2, r * 0.16, 0, 0, TAU);
    ctx.fillStyle = shade(d.color, -0.3);
    ctx.fill();
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(hx + r * 0.12, sgn * r * 0.2, r * 0.075, 0, TAU);
      ctx.fillStyle = '#2b2620';
      ctx.fill();
    }
    ctx.restore();
    ctx.restore();

    /* health bar for wounded animals */
    if (a.health < a.maxHealth) {
      const bw = r * 1.8, bh = 8;
      const bx = a.x - bw / 2, by = a.y - r - 20;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 5);
      ctx.fill();
      ctx.fillStyle = d.hostile ? '#d64545' : '#63c65a';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * clamp(a.health / a.maxHealth, 0, 1), bh, 4);
      ctx.fill();
    }
  },

  /* ---------------------------- structures ----------------------------- */

  structureShape(ctx, s, t, ghost) {
    const r = s.r;
    const type = s.type;
    ctx.save();
    ctx.rotate(s.dir || 0);

    const woodBase = (sides, col) => {
      const pts = circlePts(sides, r, 0);
      polyPath(ctx, pts, r * 0.14);
      ctx.fillStyle = col;
      ctx.fill();
      this.outline(ctx, 6);
    };

    switch (type) {
      case 'wall':
        woodBase(8, '#b5793f');
        ctx.strokeStyle = 'rgba(90,55,25,0.5)';
        ctx.lineWidth = 3;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(i * r * 0.45, -r * 0.8);
          ctx.lineTo(i * r * 0.45, r * 0.8);
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.42, 0, TAU);
        ctx.fillStyle = '#c98a4c';
        ctx.fill();
        this.outline(ctx, 4);
        break;

      case 'stoneWall':
        woodBase(8, '#8f98a3');
        ctx.strokeStyle = 'rgba(55,62,70,0.45)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(-r * 0.8, -r * 0.25); ctx.lineTo(r * 0.8, -r * 0.25);
        ctx.moveTo(-r * 0.8, r * 0.3); ctx.lineTo(r * 0.8, r * 0.3);
        ctx.moveTo(-r * 0.15, -r * 0.85); ctx.lineTo(-r * 0.15, -r * 0.25);
        ctx.moveTo(r * 0.35, -r * 0.25); ctx.lineTo(r * 0.35, r * 0.3);
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(-r * 0.2, -r * 0.5, r * 0.3, r * 0.16, 0, 0, TAU);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fill();
        break;

      case 'spikes':
      case 'bigSpikes': {
        const n = type === 'bigSpikes' ? 10 : 8;
        const pts = starPts(n, r * 1.28, r * 0.78);
        polyPath(ctx, pts, r * 0.05);
        ctx.fillStyle = type === 'bigSpikes' ? '#c0c7cf' : '#9aa3ad';
        ctx.fill();
        this.outline(ctx, 5.5);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.7, 0, TAU);
        ctx.fillStyle = '#b5793f';
        ctx.fill();
        this.outline(ctx, 5);
        ctx.strokeStyle = 'rgba(90,55,25,0.45)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-r * 0.5, 0); ctx.lineTo(r * 0.5, 0);
        ctx.stroke();
        break;
      }

      case 'windmill':
      case 'fastmill': {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.82, 0, TAU);
        ctx.fillStyle = '#b5793f';
        ctx.fill();
        this.outline(ctx, 6);
        ctx.save();
        ctx.rotate(s.spin || 0);
        const blades = 4;
        for (let i = 0; i < blades; i++) {
          ctx.save();
          ctx.rotate((i / blades) * TAU);
          ctx.beginPath();
          ctx.roundRect(r * 0.2, -r * 0.28, r * 1.3, r * 0.56, r * 0.12);
          ctx.fillStyle = type === 'fastmill' ? '#e9d7a6' : '#e6e0cf';
          ctx.fill();
          this.outline(ctx, 5);
          ctx.restore();
        }
        ctx.restore();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.26, 0, TAU);
        ctx.fillStyle = '#8a5c32';
        ctx.fill();
        this.outline(ctx, 4.5);
        break;
      }

      case 'trap': {
        const pts = starPts(12, r * 1.05, r * 0.62);
        polyPath(ctx, pts, r * 0.05);
        ctx.fillStyle = '#7d5433';
        ctx.fill();
        this.outline(ctx, 5.5);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.55, 0, TAU);
        ctx.fillStyle = '#3c2a1c';
        ctx.fill();
        this.outline(ctx, 4.5);
        break;
      }

      case 'boost':
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.25);
        ctx.fillStyle = '#c98a4c';
        ctx.fill();
        this.outline(ctx, 5.5);
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(i * r * 0.5 - r * 0.25, -r * 0.5);
          ctx.lineTo(i * r * 0.5 + r * 0.35, 0);
          ctx.lineTo(i * r * 0.5 - r * 0.25, r * 0.5);
          ctx.strokeStyle = 'rgba(255,255,255,0.8)';
          ctx.lineWidth = 5;
          ctx.stroke();
        }
        break;

      case 'platform':
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.18);
        ctx.fillStyle = '#cfa063';
        ctx.fill();
        this.outline(ctx, 5.5);
        ctx.strokeStyle = 'rgba(100,65,30,0.45)';
        ctx.lineWidth = 3;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.moveTo(-r, i * r * 0.4);
          ctx.lineTo(r, i * r * 0.4);
          ctx.stroke();
        }
        break;

      case 'turret': {
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.9, 0, TAU);
        ctx.fillStyle = '#8f98a3';
        ctx.fill();
        this.outline(ctx, 6);
        ctx.beginPath();
        ctx.roundRect(-r * 0.2, -r * 0.3, r * 1.5, r * 0.6, r * 0.18);
        ctx.fillStyle = '#5d646d';
        ctx.fill();
        this.outline(ctx, 5);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.4, 0, TAU);
        ctx.fillStyle = '#b5bcc4';
        ctx.fill();
        this.outline(ctx, 4.5);
        break;
      }

      case 'healpad':
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.3);
        ctx.fillStyle = '#e8d9b5';
        ctx.fill();
        this.outline(ctx, 5.5);
        ctx.fillStyle = '#4fbd6a';
        ctx.beginPath();
        ctx.roundRect(-r * 0.22, -r * 0.62, r * 0.44, r * 1.24, r * 0.1);
        ctx.roundRect(-r * 0.62, -r * 0.22, r * 1.24, r * 0.44, r * 0.1);
        ctx.fill();
        this.outline(ctx, 4);
        break;

      case 'spawnpad':
        ctx.beginPath();
        ctx.roundRect(-r, -r, r * 2, r * 2, r * 0.3);
        ctx.fillStyle = '#d7c3e8';
        ctx.fill();
        this.outline(ctx, 5.5);
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.5 + Math.sin(t * 3) * 3, 0, TAU);
        ctx.strokeStyle = '#8b5bbf';
        ctx.lineWidth = 6;
        ctx.stroke();
        break;
    }

    ctx.restore();
  },

  structure(ctx, s, t) {
    const d = BUILDINGS[s.type];
    if (d.solid) this.shadow(ctx, s.x + 5, s.y + 7, s.r * 0.95, s.r * 0.7);
    ctx.save();
    ctx.translate(s.x, s.y);
    if (s.hurtFlash > 0) {
      ctx.save();
      ctx.globalAlpha = s.hurtFlash / 0.2 * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, s.r * 1.25, 0, TAU);
      ctx.fillStyle = '#ff6b6b';
      ctx.fill();
      ctx.restore();
    }
    this.structureShape(ctx, s, t, false);
    ctx.restore();

    if (s.hp < s.maxHp) {
      const bw = s.r * 1.7, bh = 7;
      const bx = s.x - bw / 2, by = s.y - s.r - 16;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.roundRect(bx - 2, by - 2, bw + 4, bh + 4, 5);
      ctx.fill();
      ctx.fillStyle = '#63c65a';
      ctx.beginPath();
      ctx.roundRect(bx, by, bw * clamp(s.hp / s.maxHp, 0, 1), bh, 4);
      ctx.fill();
    }
  },

  /* --------------------------- projectiles ----------------------------- */

  projectile(ctx, p) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.dir);
    if (p.type === 'ball') {
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, TAU);
      ctx.fillStyle = '#4d5157';
      ctx.fill();
      this.outline(ctx, 4);
      ctx.beginPath();
      ctx.arc(-3, -3, 3, 0, TAU);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fill();
    } else {
      const len = p.type === 'bolt' ? 26 : 34;
      ctx.beginPath();
      ctx.roundRect(-len / 2, -2.5, len, 5, 2.5);
      ctx.fillStyle = '#a5763f';
      ctx.fill();
      this.outline(ctx, 3.5);
      ctx.beginPath();
      ctx.moveTo(len / 2 - 2, -6);
      ctx.lineTo(len / 2 + 10, 0);
      ctx.lineTo(len / 2 - 2, 6);
      ctx.closePath();
      ctx.fillStyle = '#d5dbe2';
      ctx.fill();
      this.outline(ctx, 3.5);
      ctx.beginPath();
      ctx.moveTo(-len / 2, 0);
      ctx.lineTo(-len / 2 - 8, -6);
      ctx.lineTo(-len / 2 - 2, 0);
      ctx.lineTo(-len / 2 - 8, 6);
      ctx.closePath();
      ctx.fillStyle = '#e8e2d2';
      ctx.fill();
    }
    ctx.restore();
  },

  particle(ctx, p) {
    const a = clamp(p.life / p.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.roundRect(-p.size / 2, -p.size / 2, p.size, p.size, p.size * 0.3);
    ctx.fill();
    ctx.restore();
  },

  /* ------------------------- item icon for the UI ---------------------- */

  icon(ctx, item, size) {
    ctx.save();
    ctx.translate(size / 2, size / 2);
    if (item.kind === 'weapon') {
      const s = size / 110;
      ctx.rotate(-Math.PI * 0.75);
      ctx.translate(-size * 0.22, 0);
      this.weapon(ctx, item.id, s * 1.15);
    } else {
      const d = BUILDINGS[item.id];
      if (d.kind === 'consume') {
        const r = size * 0.28;
        ctx.beginPath();
        ctx.arc(0, r * 0.15, r, 0, TAU);
        ctx.fillStyle = item.id === 'apple' ? '#d6414a' : '#d9a441';
        ctx.fill();
        this.outline(ctx, 4);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.7);
        ctx.quadraticCurveTo(r * 0.5, -r * 1.3, r * 0.9, -r * 0.9);
        ctx.strokeStyle = '#3f7a33';
        ctx.lineWidth = 5;
        ctx.stroke();
      } else {
        const sc = (size * 0.40) / d.r;
        ctx.scale(sc, sc);
        this.structureShape(ctx, { type: item.id, r: d.r, dir: 0, spin: 0.6 }, 0, false);
      }
    }
    ctx.restore();
  }
};
