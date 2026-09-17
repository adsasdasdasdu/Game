'use strict';
/* ------------------------------------------------------------------
   game.js - main loop, camera, input, world drawing and glue
------------------------------------------------------------------ */

const Game = {
  state: 'menu',
  time: 0,
  dayTime: 60,
  players: [],
  animals: [],
  projectiles: [],
  particles: [],
  texts: [],
  me: null,
  world: null,
  cam: { x: 0, y: 0, zoom: 1 },
  keys: {},
  mouse: { x: 0, y: 0, down: false, wx: 0, wy: 0 },
  hotbarItems: [],

  /* ============================== setup ============================== */

  init() {
    this.canvas = document.getElementById('game');
    this.ctx = this.canvas.getContext('2d');
    this.dark = document.createElement('canvas');
    this.darkCtx = this.dark.getContext('2d');

    this.resize();
    window.addEventListener('resize', () => this.resize());

    this.world = new World();
    Art.init(this.ctx);
    this.ui.init();
    this.bindInput();

    this.spawnAnimals();
    for (let i = 0; i < CFG.botCount; i++) this.addBot();

    this.last = performance.now();
    requestAnimationFrame((t) => this.frame(t));
  },

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = window.innerWidth;
    this.H = window.innerHeight;
    this.canvas.width = this.W * dpr;
    this.canvas.height = this.H * dpr;
    this.canvas.style.width = this.W + 'px';
    this.canvas.style.height = this.H + 'px';
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.dpr = dpr;
    this.dark.width = this.W;
    this.dark.height = this.H;
    this.cam.zoom = clamp(this.W / CFG.viewW, 0.55, 1.5);
  },

  addBot() {
    const used = this.players.map(p => p.name);
    const avail = BOT_NAMES.filter(n => !used.includes(n));
    const p = new Player(avail.length ? pick(avail) : pick(BOT_NAMES) + randInt(2, 99), true);
    Bot.init(p);
    this.players.push(p);
    return p;
  },

  spawnAnimals() {
    const add = (type, count, biome) => {
      for (let i = 0; i < count; i++) {
        let x, y, tries = 0;
        do {
          x = rand(200, this.world.w - 200);
          y = rand(200, this.world.h - 200);
          tries++;
        } while (tries < 60 && (this.world.biomeAt(y) !== biome || this.world.inWater(y)));
        this.animals.push(new Animal(type, x, y));
      }
    };
    add('woolly', 34, 'grass');
    add('hog', 20, 'grass');
    add('wolf', 14, 'grass');
    add('bear', 7, 'grass');
    add('woolly', 8, 'snow');
    add('wolf', 8, 'snow');
    add('elk', 5, 'snow');
    add('hog', 8, 'desert');
  },

  startGame(name, hatId) {
    if (this.me) {
      const i = this.players.indexOf(this.me);
      if (i >= 0) this.players.splice(i, 1);
    }
    const p = new Player(name || 'Wanderer', false);
    p.hatId = hatId || 'none';
    this.me = p;
    this.players.push(p);
    this.state = 'playing';
    this.cam.x = p.x;
    this.cam.y = p.y;
    this.ui.buildHotbar();
    this.ui.updateResources();
    Sound.unlock();
  },

  respawn() {
    const p = this.me;
    const gold = p.res.gold;
    const bestScore = Math.max(p.score, this.ui.savedBest || 0);
    p.reset();
    p.res.gold = gold;                 // gold is the persistent currency
    this.ui.savedBest = bestScore;
    this.ui.saveProfile();
    this.state = 'playing';
    this.ui.buildHotbar();
    this.ui.updateResources();
  },

  /* ============================== input ============================== */

  bindInput() {
    const c = this.canvas;

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      this.keys[e.code] = true;

      if (this.state !== 'playing') return;

      /* hotbar selection */
      if (e.code.startsWith('Digit')) {
        const n = parseInt(e.code.slice(5), 10);
        if (n >= 1 && n <= 9) { this.selectSlot(n - 1); e.preventDefault(); }
      }
      if (e.code === 'KeyQ') this.selectSlot(0);
      if (e.code === 'KeyE') {
        this.me.autoAttack = !this.me.autoAttack;
        this.ui.toast(this.me.autoAttack ? 'Auto-attack ON' : 'Auto-attack OFF');
      }
      if (e.code === 'KeyH') this.ui.toggleStore();
      if (e.code === 'KeyM') this.ui.toggleMap();
      if (e.code === 'Space') e.preventDefault();
      if (e.code === 'Escape') this.ui.closePanels();
    });

    window.addEventListener('keyup', (e) => { this.keys[e.code] = false; });

    c.addEventListener('mousemove', (e) => {
      const r = c.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    });
    c.addEventListener('mousedown', (e) => {
      if (e.button === 0) { this.mouse.down = true; this.onPrimaryDown(); }
      if (e.button === 2) { this.onSecondaryDown(); }
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    c.addEventListener('contextmenu', (e) => e.preventDefault());

    /* touch: left half drives a virtual stick, right half aims + acts */
    this.touch = { stick: null, aim: null };
    c.addEventListener('touchstart', (e) => {
      for (const t of e.changedTouches) {
        if (t.clientX < this.W / 2 && !this.touch.stick) {
          this.touch.stick = { id: t.identifier, ox: t.clientX, oy: t.clientY, x: t.clientX, y: t.clientY };
        } else if (!this.touch.aim) {
          this.touch.aim = { id: t.identifier, x: t.clientX, y: t.clientY };
          this.mouse.x = t.clientX; this.mouse.y = t.clientY;
          this.mouse.down = true;
          this.onPrimaryDown();
        }
      }
      e.preventDefault();
    }, { passive: false });
    c.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (this.touch.stick && t.identifier === this.touch.stick.id) {
          this.touch.stick.x = t.clientX; this.touch.stick.y = t.clientY;
        } else if (this.touch.aim && t.identifier === this.touch.aim.id) {
          this.mouse.x = t.clientX; this.mouse.y = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const endTouch = (e) => {
      for (const t of e.changedTouches) {
        if (this.touch.stick && t.identifier === this.touch.stick.id) this.touch.stick = null;
        if (this.touch.aim && t.identifier === this.touch.aim.id) { this.touch.aim = null; this.mouse.down = false; }
      }
    };
    c.addEventListener('touchend', endTouch);
    c.addEventListener('touchcancel', endTouch);
  },

  selectSlot(i) {
    const items = this.hotbarItems;
    if (i < 0 || i >= items.length) return;
    const it = items[i];
    if (this.me.held.kind === it.kind && this.me.held.id === it.id && it.kind === 'build') {
      /* pressing the same build key again puts the weapon back */
      this.me.select({ kind: 'weapon', id: this.me.primary });
      return;
    }
    this.me.select({ kind: it.kind, id: it.id });
  },

  onPrimaryDown() {
    if (this.state !== 'playing' || !this.me.alive) return;
    if (this.me.held.kind === 'build') this.me.placeHeld();
  },

  onSecondaryDown() {
    if (this.state !== 'playing' || !this.me.alive) return;
    /* right click = quick swap between weapon and last building */
    if (this.me.held.kind === 'build') this.me.select({ kind: 'weapon', id: this.me.primary });
    else if (this.lastBuild) this.me.select({ kind: 'build', id: this.lastBuild });
  },

  /* ============================ simulation =========================== */

  frame(now) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    dt = Math.min(dt, 0.05);
    this.time += dt;
    this.dayTime = (this.dayTime + dt) % CFG.dayLength;

    if (this.state === 'playing' || this.state === 'dead') this.update(dt);
    this.render();
    this.ui.tick(dt);

    requestAnimationFrame((t) => this.frame(t));
  },

  update(dt) {
    const me = this.me;

    if (me && me.alive && this.state === 'playing') {
      /* aim */
      me.dir = Math.atan2(this.mouse.y - this.H / 2, this.mouse.x - this.W / 2);

      /* keyboard movement */
      let mx = 0, my = 0;
      if (this.keys.KeyW || this.keys.ArrowUp) my -= 1;
      if (this.keys.KeyS || this.keys.ArrowDown) my += 1;
      if (this.keys.KeyA || this.keys.ArrowLeft) mx -= 1;
      if (this.keys.KeyD || this.keys.ArrowRight) mx += 1;

      /* virtual stick */
      if (this.touch && this.touch.stick) {
        const s = this.touch.stick;
        const dx = s.x - s.ox, dy = s.y - s.oy;
        const l = Math.hypot(dx, dy);
        if (l > 8) { mx = dx / Math.max(l, 60); my = dy / Math.max(l, 60); }
        me.dir = Math.atan2(this.mouse.y - this.H / 2, this.mouse.x - this.W / 2);
      }

      me.moveX = mx; me.moveY = my;
      me.attacking = (this.mouse.down && me.held.kind === 'weapon') || !!this.keys.Space;
    } else if (me) {
      me.moveX = 0; me.moveY = 0; me.attacking = false;
    }

    for (const p of this.players) {
      if (p.bot) Bot.update(p, dt);
      p.update(dt);
    }

    for (const a of this.animals) a.update(dt);
    /* repopulate wildlife */
    for (let i = this.animals.length - 1; i >= 0; i--) {
      if (!this.animals[i].alive) {
        const dead = this.animals[i];
        this.animals.splice(i, 1);
        setTimeout(() => {
          if (this.state === 'menu') return;
          let x, y, tries = 0, biome = pick(dead.d.biomes);
          do { x = rand(200, this.world.w - 200); y = rand(200, this.world.h - 200); tries++; }
          while (tries < 50 && (this.world.biomeAt(y) !== biome || this.world.inWater(y)));
          this.animals.push(new Animal(dead.type, x, y));
        }, 8000);
      }
    }

    for (const s of this.world.structures) s.update(dt);

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.update(dt);
      if (p.dead) this.projectiles.splice(i, 1);
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.update(dt);
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life -= dt;
      t.y -= 34 * dt;
      if (t.life <= 0) this.texts.splice(i, 1);
    }

    /* camera */
    if (me) {
      const laX = clamp((this.mouse.x - this.W / 2) * 0.12, -110, 110);
      const laY = clamp((this.mouse.y - this.H / 2) * 0.12, -110, 110);
      const tx = me.x + laX, ty = me.y + laY;
      const k = 1 - Math.pow(0.0009, dt);
      this.cam.x = lerp(this.cam.x, tx, k);
      this.cam.y = lerp(this.cam.y, ty, k);
    }
  },

  /* =========================== interactions ========================== */

  gather(player, node, weapon) {
    const d = RESOURCES[node.type];
    node.shake = 1;
    node.shakeDir = Math.atan2(node.y - player.y, node.x - player.x);
    setTimeout(() => { node.shake = 0; }, 180);

    const amount = Math.round(d.amount * (weapon.gather || 1));
    player.give(d.give, amount);
    player.addScore(d.xp);

    const colors = { wood: '#a5763f', stone: '#9199a3', gold: '#f0bd3c', food: '#d6414a' };
    this.spawnParticles(node.x, node.y, 6, colors[d.give], 220);

    if (player === this.me) {
      this.popText(node.x, node.y - node.r * 0.6, '+' + amount, colors[d.give], 16);
      this.ui.updateResources();
      Sound.play(d.give === 'stone' || d.give === 'gold' ? 'stone' : 'chop');
    }
  },

  damageStructure(s, dmg, from) {
    s.hp -= dmg;
    s.hurtFlash = 0.2;
    this.spawnParticles(s.x, s.y, 4, '#b5793f', 180);
    if (s.hp <= 0) this.breakStructure(s, true, from);
  },

  breakStructure(s, fx, from) {
    if (fx) {
      this.spawnParticles(s.x, s.y, 14, '#b5793f', 280);
      Sound.play('break');
    }
    if (s.owner && s.owner.counts) {
      s.owner.counts[s.type] = Math.max(0, (s.owner.counts[s.type] || 1) - 1);
    }
    /* free anyone the trap was holding */
    for (const p of this.players) if (p.trapped === s) p.trapped = null;
    this.world.removeStructure(s);
    if (from && from.kind === 'player' && from !== s.owner) from.addScore(6);
  },

  canBuildAt(x, y, r, owner) {
    if (x < r || y < r || x > this.world.w - r || y > this.world.h - r) return false;
    if (this.world.inWater(y)) return false;
    const nodes = this.world.grid.query(x, y, r + 120);
    for (const n of nodes) {
      if (RESOURCES[n.type].solid === false) continue;
      if (dist2(x, y, n.x, n.y) < (r + n.r * 0.75) ** 2) return false;
    }
    const ss = this.world.sgrid.query(x, y, r + 130);
    for (const s of ss) {
      if (dist2(x, y, s.x, s.y) < (r + s.r + 4) ** 2) return false;
    }
    for (const p of this.players) {
      if (!p.alive || p === owner) continue;
      if (dist2(x, y, p.x, p.y) < (r + p.r) ** 2) return false;
    }
    return true;
  },

  nearestPlayer(x, y, maxR) {
    let best = null, bd = maxR * maxR;
    for (const p of this.players) {
      if (!p.alive) continue;
      const d = dist2(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  },

  nearestEnemy(x, y, maxR, except) {
    let best = null, bd = maxR * maxR;
    for (const p of this.players) {
      if (!p.alive || p === except) continue;
      const d = dist2(x, y, p.x, p.y);
      if (d < bd) { bd = d; best = p; }
    }
    return best;
  },

  spawnParticles(x, y, n, color, speed) {
    if (this.particles.length > 500) return;
    for (let i = 0; i < n; i++) this.particles.push(new Particle(x, y, color, speed));
  },

  popText(x, y, text, color, size) {
    this.texts.push({ x, y, text, color, size: size || 18, life: 0.9, maxLife: 0.9 });
  },

  /* ============================== drawing ============================ */

  worldToScreen(x, y) {
    return {
      x: (x - this.cam.x) * this.cam.zoom + this.W / 2,
      y: (y - this.cam.y) * this.cam.zoom + this.H / 2
    };
  },

  /** 0 = noon, 1 = deep night */
  nightAmount() {
    const t = this.dayTime / CFG.dayLength;      // 0..1
    /* night sits in the last third of the cycle, with soft dusk/dawn */
    const x = (Math.cos(t * TAU) + 1) / 2;       // 1 at t=0 (day), 0 at t=0.5
    return clamp((0.62 - x) / 0.62, 0, 1) * 0.72;
  },

  render() {
    const ctx = this.ctx;
    const z = this.cam.zoom;
    ctx.save();
    ctx.fillStyle = '#5f9c43';
    ctx.fillRect(0, 0, this.W, this.H);

    ctx.translate(this.W / 2, this.H / 2);
    ctx.scale(z, z);
    ctx.translate(-this.cam.x, -this.cam.y);

    /* visible world rect */
    const halfW = this.W / 2 / z, halfH = this.H / 2 / z;
    const vx0 = this.cam.x - halfW - 120, vx1 = this.cam.x + halfW + 120;
    const vy0 = this.cam.y - halfH - 120, vy1 = this.cam.y + halfH + 120;

    this.drawGround(ctx, vx0, vy0, vx1, vy1);
    this.drawDecor(ctx, vx0, vy0, vx1, vy1);
    this.drawWater(ctx, vx0, vy0, vx1, vy1);

    /* flat structures sit under everything living */
    const structs = this.world.sgrid.queryRect(vx0, vy0, vx1, vy1);
    for (const s of structs) if (!BUILDINGS[s.type].solid) Art.structure(ctx, s, this.time);

    /* ground-level scenery */
    const nodes = this.world.grid.queryRect(vx0, vy0, vx1, vy1);
    const canopy = [];
    for (const n of nodes) {
      if (n.type === 'tree' || n.type === 'pine') canopy.push(n);
      else Art.node(ctx, n, this.time);
    }

    /* solid structures */
    for (const s of structs) if (BUILDINGS[s.type].solid) Art.structure(ctx, s, this.time);

    /* animals then players */
    for (const a of this.animals) {
      if (a.x < vx0 || a.x > vx1 || a.y < vy0 || a.y > vy1) continue;
      Art.animal(ctx, a, this.time);
    }
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.x < vx0 || p.x > vx1 || p.y < vy0 || p.y > vy1) continue;
      Art.player(ctx, p, this.time, p === this.me);
    }

    for (const p of this.projectiles) Art.projectile(ctx, p);

    /* tree canopies draw over everything - you can hide under them */
    for (const n of canopy) Art.node(ctx, n, this.time);

    for (const p of this.particles) Art.particle(ctx, p);

    /* nameplates last so they never get buried */
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.x < vx0 || p.x > vx1 || p.y < vy0 || p.y > vy1) continue;
      Art.nameplate(ctx, p, p === this.me);
    }

    /* floating numbers */
    ctx.textAlign = 'center';
    for (const t of this.texts) {
      ctx.save();
      ctx.globalAlpha = clamp(t.life / t.maxLife, 0, 1);
      ctx.font = `700 ${t.size}px system-ui, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.strokeText(t.text, t.x, t.y);
      ctx.fillStyle = t.color;
      ctx.fillText(t.text, t.x, t.y);
      ctx.restore();
    }

    /* build placement ghost */
    const me = this.me;
    if (me && me.alive && me.held.kind === 'build' && BUILDINGS[me.held.id].r) {
      const d = BUILDINGS[me.held.id];
      const pos = me.buildSpot(me.held.id);
      const ok = this.canBuildAt(pos.x, pos.y, d.r, me) && me.canAfford(d.cost);
      ctx.save();
      ctx.globalAlpha = 0.5;
      ctx.translate(pos.x, pos.y);
      if (!ok) {
        ctx.beginPath();
        ctx.arc(0, 0, d.r * 1.1, 0, TAU);
        ctx.fillStyle = 'rgba(220,70,70,0.35)';
        ctx.fill();
      }
      Art.structureShape(ctx, { type: me.held.id, r: d.r, dir: me.dir, spin: this.time * 2 }, this.time, true);
      ctx.restore();
    }

    ctx.restore();

    this.drawNight(ctx);
    this.drawMinimap(ctx);
    if (this.touch && this.touch.stick) this.drawStick(ctx);
  },

  drawGround(ctx, x0, y0, x1, y1) {
    const bands = [
      { y0: 0, y1: CFG.snowY, pat: Art.patterns.snow, base: BIOME_COLORS.snow.base },
      { y0: CFG.snowY, y1: CFG.desertY, pat: Art.patterns.grass, base: BIOME_COLORS.grass.base },
      { y0: CFG.desertY, y1: this.world.h, pat: Art.patterns.desert, base: BIOME_COLORS.desert.base }
    ];
    for (const b of bands) {
      const ty0 = Math.max(y0, b.y0), ty1 = Math.min(y1, b.y1);
      if (ty1 <= ty0) continue;
      ctx.fillStyle = b.pat || b.base;
      ctx.fillRect(x0, ty0, x1 - x0, ty1 - ty0);
    }
    /* soft blend lines between biomes */
    ctx.save();
    for (const edge of [CFG.snowY, CFG.desertY]) {
      if (edge < y0 - 80 || edge > y1 + 80) continue;
      const g = ctx.createLinearGradient(0, edge - 70, 0, edge + 70);
      const above = edge === CFG.snowY ? BIOME_COLORS.snow.base : BIOME_COLORS.grass.base;
      const below = edge === CFG.snowY ? BIOME_COLORS.grass.base : BIOME_COLORS.desert.base;
      g.addColorStop(0, rgba(above, 0.9));
      g.addColorStop(0.5, rgba(mixHex(above, below, 0.5), 0.55));
      g.addColorStop(1, rgba(below, 0));
      ctx.fillStyle = g;
      ctx.fillRect(x0, edge - 70, x1 - x0, 140);
    }
    ctx.restore();

    /* world border */
    ctx.strokeStyle = 'rgba(40,35,25,0.35)';
    ctx.lineWidth = 12;
    ctx.strokeRect(0, 0, this.world.w, this.world.h);
  },

  drawDecor(ctx, x0, y0, x1, y1) {
    const list = this.world.decorGrid.queryRect(x0, y0, x1, y1);
    for (const d of list) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.rot);
      ctx.scale(d.s, d.s);
      if (d.biome === 'grass') {
        if (d.t < 0.55) {
          /* grass tuft */
          ctx.strokeStyle = 'rgba(62,120,46,0.75)';
          ctx.lineWidth = 3.5;
          ctx.lineCap = 'round';
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.moveTo(i * 6, 6);
            ctx.quadraticCurveTo(i * 8, -4, i * 11, -12);
            ctx.stroke();
          }
        } else if (d.t < 0.85) {
          /* pebble */
          polyPath(ctx, circlePts(6, 7, 0, 0.3, mulberry32((d.x * 7 + d.y) | 0)), 2);
          ctx.fillStyle = 'rgba(140,148,156,0.65)';
          ctx.fill();
        } else {
          /* flower */
          for (let i = 0; i < 5; i++) {
            ctx.beginPath();
            ctx.arc(Math.cos(i / 5 * TAU) * 5, Math.sin(i / 5 * TAU) * 5, 3.4, 0, TAU);
            ctx.fillStyle = d.t > 0.93 ? 'rgba(235,235,245,0.9)' : 'rgba(240,205,90,0.9)';
            ctx.fill();
          }
          ctx.beginPath();
          ctx.arc(0, 0, 2.6, 0, TAU);
          ctx.fillStyle = '#e0a13c';
          ctx.fill();
        }
      } else if (d.biome === 'snow') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        polyPath(ctx, circlePts(7, 9, 0, 0.3, mulberry32((d.x * 3 + d.y) | 0)), 3);
        ctx.fill();
      } else if (d.biome === 'desert') {
        ctx.strokeStyle = 'rgba(180,150,95,0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-9, 0); ctx.lineTo(9, 3);
        ctx.stroke();
      }
      ctx.restore();
    }
  },

  drawWater(ctx, x0, y0, x1, y1) {
    const ry0 = CFG.riverY, ry1 = CFG.riverY + CFG.riverH;
    if (ry1 < y0 || ry0 > y1) return;
    const t = this.time;

    ctx.save();
    ctx.fillStyle = BIOME_COLORS.water.base;
    ctx.fillRect(x0, ry0, x1 - x0, CFG.riverH);

    /* depth gradient */
    const g = ctx.createLinearGradient(0, ry0, 0, ry1);
    g.addColorStop(0, rgba(BIOME_COLORS.water.dark, 0.55));
    g.addColorStop(0.5, rgba(BIOME_COLORS.water.base, 0));
    g.addColorStop(1, rgba(BIOME_COLORS.water.dark, 0.55));
    ctx.fillStyle = g;
    ctx.fillRect(x0, ry0, x1 - x0, CFG.riverH);

    /* rocks in the riverbed */
    for (const r of this.world.riverRocks) {
      if (r.x < x0 - 60 || r.x > x1 + 60) continue;
      ctx.save();
      ctx.translate(r.x, r.y);
      polyPath(ctx, circlePts(6, r.r, 0, 0.25, mulberry32(r.seed)), r.r * 0.3);
      ctx.fillStyle = 'rgba(70,110,135,0.55)';
      ctx.fill();
      ctx.restore();
    }

    /* moving surface highlights */
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const step = 130;
    const sx = Math.floor(x0 / step) * step;
    for (let x = sx; x < x1; x += step) {
      for (let i = 0; i < 4; i++) {
        const yy = ry0 + 70 + i * (CFG.riverH - 140) / 3 + Math.sin(x * 0.01 + i * 2 + t) * 14;
        const off = ((x * 0.7 + t * 70 + i * 40) % (x1 - x0 + step));
        const px = sx + off;
        ctx.beginPath();
        ctx.moveTo(px, yy);
        ctx.quadraticCurveTo(px + 22, yy - 6, px + 44, yy);
        ctx.stroke();
      }
    }

    /* foam edges */
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 6;
    for (const edge of [ry0, ry1]) {
      ctx.beginPath();
      for (let x = x0; x <= x1; x += 24) {
        const y = edge + Math.sin(x * 0.012 + t * 1.6 + (edge === ry0 ? 0 : 1.7)) * 7;
        if (x === x0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  },

  drawNight(ctx) {
    const n = this.nightAmount();
    if (n < 0.02) return;
    const d = this.darkCtx;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.clearRect(0, 0, this.W, this.H);
    d.fillStyle = `rgba(12,20,48,${n})`;
    d.fillRect(0, 0, this.W, this.H);

    if (this.me && this.me.alive) {
      const s = this.worldToScreen(this.me.x, this.me.y);
      const R = 330 * this.cam.zoom;
      const g = d.createRadialGradient(s.x, s.y, R * 0.15, s.x, s.y, R);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.55, 'rgba(0,0,0,0.65)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      d.globalCompositeOperation = 'destination-out';
      d.fillStyle = g;
      d.beginPath();
      d.arc(s.x, s.y, R, 0, TAU);
      d.fill();
      d.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(this.dark, 0, 0);
  },

  drawMinimap(ctx) {
    if (!this.ui.mapVisible) return;
    const size = Math.min(190, this.W * 0.28);
    const pad = 16;
    const x = this.W - size - pad;
    const y = this.H - size - pad;
    const sc = size / this.world.w;

    ctx.save();
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 12);
    ctx.fillStyle = 'rgba(20,28,18,0.55)';
    ctx.fill();
    ctx.clip();

    /* biome bands */
    ctx.fillStyle = BIOME_COLORS.snow.base;
    ctx.fillRect(x, y, size, CFG.snowY * sc);
    ctx.fillStyle = BIOME_COLORS.grass.base;
    ctx.fillRect(x, y + CFG.snowY * sc, size, (CFG.desertY - CFG.snowY) * sc);
    ctx.fillStyle = BIOME_COLORS.desert.base;
    ctx.fillRect(x, y + CFG.desertY * sc, size, (this.world.h - CFG.desertY) * sc);
    ctx.fillStyle = BIOME_COLORS.water.base;
    ctx.fillRect(x, y + CFG.riverY * sc, size, CFG.riverH * sc);

    /* my buildings */
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    for (const s of this.world.structures) {
      if (s.owner !== this.me) continue;
      ctx.fillRect(x + s.x * sc - 1.5, y + s.y * sc - 1.5, 3, 3);
    }

    /* other players as faint dots */
    ctx.fillStyle = 'rgba(230,90,80,0.8)';
    for (const p of this.players) {
      if (!p.alive || p === this.me) continue;
      if (dist2(p.x, p.y, this.me ? this.me.x : 0, this.me ? this.me.y : 0) > 2600 * 2600) continue;
      ctx.beginPath();
      ctx.arc(x + p.x * sc, y + p.y * sc, 2.6, 0, TAU);
      ctx.fill();
    }

    /* me */
    if (this.me && this.me.alive) {
      ctx.fillStyle = '#ffe27a';
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x + this.me.x * sc, y + this.me.y * sc, 4.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, size, size, 12);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  },

  drawStick(ctx) {
    const s = this.touch.stick;
    ctx.save();
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.arc(s.ox, s.oy, 58, 0, TAU);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.stroke();
    const dx = s.x - s.ox, dy = s.y - s.oy;
    const l = Math.min(Math.hypot(dx, dy), 58) || 0;
    const a = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.arc(s.ox + Math.cos(a) * l, s.oy + Math.sin(a) * l, 24, 0, TAU);
    ctx.fillStyle = '#fff';
    ctx.fill();
    ctx.restore();
  }
};
