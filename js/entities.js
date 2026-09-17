'use strict';
/* ------------------------------------------------------------------
   entities.js - players, animals, structures, projectiles, particles
------------------------------------------------------------------ */

let NEXT_ID = 1;

class Player {
  constructor(name, isBot) {
    this.id = NEXT_ID++;
    this.kind = 'player';
    this.name = name;
    this.bot = !!isBot;
    this.r = CFG.playerR;
    this.skin = pick(SKIN_TONES);
    this.reset();
  }

  reset() {
    const p = Game.world.spawnPoint();
    this.x = p.x; this.y = p.y;
    this.vx = 0; this.vy = 0;
    this.dir = rand(0, TAU);
    this.maxHealth = CFG.maxHealth;
    this.health = this.maxHealth;
    this.alive = true;
    this.score = 0;
    this.kills = 0;
    this.age = 1;
    this.xp = 0;
    this.res = { wood: 0, stone: 0, gold: 0, food: 0 };
    this.unlocked = { hammer: true, apple: true, wall: true };
    this.perks = {};
    this.primary = 'hammer';
    this.secondary = null;
    this.held = { kind: 'weapon', id: 'hammer' };
    this.pendingUpgrades = 0;
    this.swing = 0;          // 0..1 animation progress
    this.swingCd = 0;
    this.attacking = false;
    this.autoAttack = false;
    this.lastHit = -99;
    this.spawnTime = Game.time;
    this.trapped = null;
    this.hitCooldowns = {};  // per-structure contact damage timers
    this.counts = {};        // placed structure counts
    this.hurtFlash = 0;
    this.buildGhostOk = false;
    this.damageDealt = 0;
  }

  /* ------------------------- modifiers ------------------------- */

  hat() { return HAT_BY_ID[this.hatId || 'none'] || HAT_BY_ID.none; }

  mod(key, base) {
    let v = base;
    const h = this.hat();
    if (h[key] !== undefined) v *= h[key];
    for (const k in this.perks) {
      const p = PERKS[k];
      if (p && p[key] !== undefined) v *= p[key];
    }
    return v;
  }

  sumMod(key) {
    let v = 0;
    const h = this.hat();
    if (h[key]) v += h[key];
    for (const k in this.perks) {
      const p = PERKS[k];
      if (p && p[key]) v += p[key];
    }
    return v;
  }

  get weapon() {
    return this.held.kind === 'weapon' ? WEAPONS[this.held.id] : WEAPONS[this.primary];
  }

  speedMul() {
    let s = this.mod('spd', 1);
    const w = this.held.kind === 'weapon' ? WEAPONS[this.held.id] : null;
    if (w && w.spd) s *= w.spd;
    const b = Game.world.biomeAt(this.y);
    if (b === 'snow' && !this.hat().cold) s *= 0.88;
    if (b === 'water') s *= 0.78;
    return s;
  }

  /* --------------------------- economy -------------------------- */

  canAfford(cost) {
    for (const k in cost) if ((this.res[k] || 0) < cost[k]) return false;
    return true;
  }
  pay(cost) { for (const k in cost) this.res[k] -= cost[k]; }

  give(type, amount) {
    this.res[type] = (this.res[type] || 0) + amount;
    if (this.res[type] > 9999) this.res[type] = 9999;
  }

  addScore(n) {
    this.score += n;
    this.xp += n;
    while (this.age < MAX_AGE && this.xp >= AGE_XP[this.age]) {
      this.age++;
      this.pendingUpgrades++;
      if (this === Game.me) {
        Game.ui.showUpgrades();
        Sound.play('age');
        Game.popText(this.x, this.y - 70, 'AGE ' + this.age + '!', '#ffe27a', 26);
      } else if (this.bot) {
        Bot.autoUpgrade(this);
      }
    }
  }

  unlock(id) {
    this.unlocked[id] = true;
    if (WEAPONS[id]) {
      if (WEAPONS[id].slot === 'primary') { this.primary = id; this.select({ kind: 'weapon', id }); }
      else this.secondary = id;
    } else if (PERKS[id]) {
      this.perks[id] = true;
      if (PERKS[id].hp) { this.maxHealth += PERKS[id].hp; this.health += PERKS[id].hp; }
    }
    if (this === Game.me) Game.ui.buildHotbar();
  }

  hotbar() {
    const list = [{ kind: 'weapon', id: this.primary }];
    if (this.secondary) list.push({ kind: 'weapon', id: this.secondary });
    for (const id in BUILDINGS) {
      if (this.unlocked[id]) list.push({ kind: 'build', id });
    }
    return list;
  }

  select(item) {
    this.held = item;
    if (this === Game.me) Game.ui.updateHotbarSelection();
  }

  /* ---------------------------- damage -------------------------- */

  hurt(amount, from, opts = {}) {
    if (!this.alive) return;
    if (Game.time - this.spawnTime < CFG.respawnInvuln && from) return;
    const armor = clamp(this.sumMod('armor'), 0, 0.85);
    let dmg = amount * (1 - armor);
    this.health -= dmg;
    this.lastHit = Game.time;
    this.hurtFlash = 0.22;

    if (from && opts.melee && typeof from.hurt === 'function') {
      const refl = this.sumMod('reflect');
      if (refl > 0) from.hurt(dmg * refl, null, {});
    }
    if (from && from.kind === 'player') {
      from.damageDealt += dmg;
      const leech = from.sumMod('leech');
      if (leech > 0) from.heal(dmg * leech);
    }
    Game.spawnParticles(this.x, this.y, 5, '#d64545', 150);

    if (this.health <= 0) this.die(from);
  }

  heal(n) {
    this.health = Math.min(this.maxHealth, this.health + n);
  }

  die(killer) {
    if (!this.alive) return;
    this.alive = false;
    Game.spawnParticles(this.x, this.y, 22, '#d64545', 280);
    Game.spawnParticles(this.x, this.y, 10, this.skin, 220);
    if (killer && killer.kind === 'player') {
      killer.kills++;
      const goldMul = killer.hat().goldMul || 1;
      const bounty = Math.floor(30 + this.score * 0.06);
      killer.addScore(bounty);
      killer.give('gold', Math.floor(12 * goldMul));
      if (killer === Game.me) Game.popText(this.x, this.y - 50, '+' + bounty, '#ffe27a', 20);
    }
    /* drop the structures this player owned */
    for (let i = Game.world.structures.length - 1; i >= 0; i--) {
      const s = Game.world.structures[i];
      if (s.owner === this) { Game.breakStructure(s, false); }
    }
    if (this === Game.me) Game.ui.showDeath(killer);
    else if (this.bot) setTimeout(() => { if (Game.state === 'playing') this.reset(); }, 2500);
  }

  /* --------------------------- updating ------------------------- */

  update(dt) {
    if (!this.alive) return;

    /* regeneration */
    const regenBonus = this.sumMod('regen');
    if (Game.time - this.lastHit > CFG.regenDelay) this.heal((CFG.regen + regenBonus) * dt);
    else if (regenBonus > 0) this.heal(regenBonus * 0.5 * dt);

    this.hurtFlash = Math.max(0, this.hurtFlash - dt);

    /* biome hazards */
    const biome = Game.world.biomeAt(this.y);
    if (biome === 'snow' && !this.hat().cold) {
      this.coldTick = (this.coldTick || 0) + dt;
      if (this.coldTick > 1) { this.coldTick = 0; this.hurt(4, null); }
    }
    if (biome === 'water') {
      this.vx += 190 * dt;   // the current pushes east
    }

    /* movement */
    let ax = 0, ay = 0;
    if (this.moveX || this.moveY) {
      const l = Math.hypot(this.moveX, this.moveY) || 1;
      ax = this.moveX / l; ay = this.moveY / l;
    }
    const speed = CFG.baseSpeed * this.speedMul();
    const accel = speed * 9;
    if (this.trapped) { ax = 0; ay = 0; }

    this.vx += ax * accel * dt;
    this.vy += ay * accel * dt;

    const fric = Math.pow(0.0016, dt);
    this.vx *= fric; this.vy *= fric;

    const sp = Math.hypot(this.vx, this.vy);
    const cap = this.trapped ? 0 : speed;
    if (sp > cap) { this.vx = (this.vx / sp) * cap; this.vy = (this.vy / sp) * cap; }

    this.x += this.vx * dt;
    this.y += this.vy * dt;

    this.x = clamp(this.x, this.r, Game.world.w - this.r);
    this.y = clamp(this.y, this.r, Game.world.h - this.r);

    this.collide(dt);

    /* swing animation + attack loop */
    this.swingCd = Math.max(0, this.swingCd - dt);
    if (this.swing > 0) this.swing = Math.max(0, this.swing - dt / 0.22);

    const wantAttack = this.attacking || this.autoAttack;
    if (wantAttack && this.swingCd <= 0 && this.held.kind === 'weapon') {
      this.doAttack();
    }
  }

  /** push out of solid things */
  collide(dt) {
    const nodes = Game.world.grid.query(this.x, this.y, this.r + 90);
    for (const n of nodes) {
      const rd = RESOURCES[n.type];
      if (rd.solid === false) continue;
      const d = dist(this.x, this.y, n.x, n.y);
      const min = this.r + n.r * 0.72;
      if (d < min && d > 0.001) {
        const push = (min - d);
        this.x += ((this.x - n.x) / d) * push;
        this.y += ((this.y - n.y) / d) * push;
        if (rd.touchDmg) {
          const key = 'n' + n.seed;
          if (!this.hitCooldowns[key] || Game.time - this.hitCooldowns[key] > 1) {
            this.hitCooldowns[key] = Game.time;
            this.hurt(rd.touchDmg, null);
          }
        }
      }
    }

    const structs = Game.world.sgrid.query(this.x, this.y, this.r + 110);
    this.onPlatform = false;
    this.onBoost = null;
    let stillTrapped = false;

    for (const s of structs) {
      const d = def(s);
      const dd = dist(this.x, this.y, s.x, s.y);
      if (d.solid) {
        const min = this.r + s.r;
        if (dd < min && dd > 0.001) {
          const push = min - dd;
          this.x += ((this.x - s.x) / dd) * push;
          this.y += ((this.y - s.y) / dd) * push;
          if (d.dmg && s.owner !== this && !this.sameTeam(s.owner)) {
            const key = 's' + s.id;
            if (!this.hitCooldowns[key] || Game.time - this.hitCooldowns[key] > 0.55) {
              this.hitCooldowns[key] = Game.time;
              this.hurt(d.dmg, s.owner, { melee: true });
              const a = Math.atan2(this.y - s.y, this.x - s.x);
              this.vx += Math.cos(a) * 260;
              this.vy += Math.sin(a) * 260;
            }
          }
        }
      } else if (dd < s.r + this.r * 0.4) {
        if (d.platform) this.onPlatform = true;
        if (d.boost) {
          this.vx += Math.cos(s.dir) * d.boost * dt;
          this.vy += Math.sin(s.dir) * d.boost * dt;
        }
        if (d.heal && (s.owner === this || this.sameTeam(s.owner))) this.heal(d.heal * dt);
        if (d.trap && s.owner !== this && !this.sameTeam(s.owner)) {
          this.trapped = s;
          stillTrapped = true;
        }
      }
    }
    if (!stillTrapped) this.trapped = null;

    /* players push each other apart */
    for (const p of Game.players) {
      if (p === this || !p.alive) continue;
      const d = dist(this.x, this.y, p.x, p.y);
      const min = this.r + p.r;
      if (d < min && d > 0.001) {
        const push = (min - d) * 0.5;
        this.x += ((this.x - p.x) / d) * push;
        this.y += ((this.y - p.y) / d) * push;
      }
    }
  }

  sameTeam() { return false; }

  /* --------------------------- attacking ------------------------ */

  doAttack() {
    const w = this.weapon;
    if (!w) return;

    if (w.slot === 'secondary') {
      if (w.cost && !this.canAfford(w.cost)) {
        if (this === Game.me) Game.popText(this.x, this.y - 60, 'Need ammo', '#ff9a9a', 15);
        this.swingCd = 0.4;
        return;
      }
      if (w.cost) this.pay(w.cost);
      this.swingCd = w.speed;
      this.swing = 1;
      Game.projectiles.push(new Projectile(this, w));
      Sound.play('shoot');
      return;
    }

    this.swingCd = w.speed;
    this.swing = 1;
    Sound.play('swing');

    const reach = w.range * this.mod('reach', 1);
    const dmgMul = this.mod('dmg', 1);
    let hitAny = false;

    /* resource nodes */
    const nodes = Game.world.grid.query(this.x, this.y, reach + 80);
    for (const n of nodes) {
      const d = dist(this.x, this.y, n.x, n.y);
      if (d > reach + n.r * 0.7) continue;
      const a = Math.atan2(n.y - this.y, n.x - this.x);
      if (Math.abs(angDiff(a, this.dir)) > w.arc) continue;
      hitAny = true;
      Game.gather(this, n, w);
    }

    /* structures */
    const structs = Game.world.sgrid.query(this.x, this.y, reach + 80);
    for (const s of structs) {
      const d = dist(this.x, this.y, s.x, s.y);
      if (d > reach + s.r) continue;
      const a = Math.atan2(s.y - this.y, s.x - this.x);
      if (Math.abs(angDiff(a, this.dir)) > w.arc) continue;
      if (s.owner === this && !def(s).trap) continue;
      hitAny = true;
      Game.damageStructure(s, w.dmg * dmgMul * (w.bdmg || 1), this);
    }

    /* animals */
    for (const an of Game.animals) {
      if (!an.alive) continue;
      const d = dist(this.x, this.y, an.x, an.y);
      if (d > reach + an.r) continue;
      const a = Math.atan2(an.y - this.y, an.x - this.x);
      if (Math.abs(angDiff(a, this.dir)) > w.arc) continue;
      hitAny = true;
      an.hurt(w.dmg * dmgMul, this);
      an.vx += Math.cos(a) * w.knock;
      an.vy += Math.sin(a) * w.knock;
    }

    /* other players */
    for (const p of Game.players) {
      if (p === this || !p.alive) continue;
      const d = dist(this.x, this.y, p.x, p.y);
      if (d > reach + p.r) continue;
      const a = Math.atan2(p.y - this.y, p.x - this.x);
      if (Math.abs(angDiff(a, this.dir)) > w.arc) continue;
      hitAny = true;
      p.hurt(w.dmg * dmgMul, this, { melee: true });
      p.vx += Math.cos(a) * w.knock;
      p.vy += Math.sin(a) * w.knock;
      Game.spawnParticles(p.x, p.y, 6, '#c93b3b', 220);
      if (this === Game.me) Sound.play('hit');
    }

    if (hitAny) Sound.play('thud');
  }

  /* --------------------------- building ------------------------- */

  placeHeld() {
    if (this.held.kind !== 'build') return false;
    const id = this.held.id;
    const d = BUILDINGS[id];
    if (!this.canAfford(d.cost)) {
      if (this === Game.me) Game.popText(this.x, this.y - 60, 'Not enough resources', '#ff9a9a', 15);
      return false;
    }

    if (d.kind === 'consume') {
      if (this.health >= this.maxHealth) return false;
      this.pay(d.cost);
      this.heal(d.heal);
      Game.popText(this.x, this.y - 55, '+' + d.heal, '#7ee081', 18);
      Sound.play('eat');
      if (this === Game.me) Game.ui.updateResources();
      return true;
    }

    const count = this.counts[id] || 0;
    if (d.limit && count >= d.limit) {
      if (this === Game.me) Game.popText(this.x, this.y - 60, 'Limit reached', '#ff9a9a', 15);
      return false;
    }

    const pos = this.buildSpot(id);
    if (!Game.canBuildAt(pos.x, pos.y, d.r, this)) return false;

    this.pay(d.cost);
    this.counts[id] = count + 1;
    const s = new Structure(id, pos.x, pos.y, this.dir, this);
    Game.world.addStructure(s);
    Game.spawnParticles(pos.x, pos.y, 8, '#b07a45', 160);
    Sound.play('build');
    if (this === Game.me) Game.ui.updateResources();
    return true;
  }

  buildSpot(id) {
    const d = BUILDINGS[id];
    const off = this.r + d.r + 6;
    return { x: this.x + Math.cos(this.dir) * off, y: this.y + Math.sin(this.dir) * off };
  }
}

/* ------------------------------------------------------------------ */

function def(s) { return BUILDINGS[s.type]; }

class Structure {
  constructor(type, x, y, dir, owner) {
    this.id = NEXT_ID++;
    this.kind = 'structure';
    this.type = type;
    this.x = x; this.y = y;
    this.dir = dir;
    this.owner = owner;
    const d = BUILDINGS[type];
    this.r = d.r;
    this.maxHp = d.hp;
    this.hp = d.hp;
    this.spin = 0;
    this.cd = rand(0, 1);
    this.hurtFlash = 0;
    this.born = Game.time;
  }

  update(dt) {
    const d = def(this);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);

    if (d.pps) {
      this.spin += dt * (1.2 + d.pps * 0.5);
      if (this.owner && this.owner.alive) {
        this.acc = (this.acc || 0) + d.pps * dt;
        if (this.acc >= 1) { const n = Math.floor(this.acc); this.acc -= n; this.owner.addScore(n); }
      }
    }
    if (d.turret) {
      this.cd -= dt;
      if (this.cd <= 0) {
        const t = Game.nearestEnemy(this.x, this.y, d.turret.range, this.owner);
        if (t) {
          this.cd = d.turret.rate;
          this.dir = Math.atan2(t.y - this.y, t.x - this.x);
          Game.projectiles.push(new Projectile(this.owner, {
            dmg: d.turret.dmg, proj: 'ball', pspd: 900, prange: d.turret.range + 120, bdmg: 1
          }, this.x, this.y, this.dir));
          Sound.play('shoot', 0.4);
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ */

class Animal {
  constructor(type, x, y) {
    this.id = NEXT_ID++;
    this.kind = 'animal';
    this.type = type;
    const d = ANIMALS[type];
    this.d = d;
    this.x = x; this.y = y;
    this.vx = 0; this.vy = 0;
    this.r = d.r;
    this.maxHealth = d.hp;
    this.health = d.hp;
    this.dir = rand(0, TAU);
    this.alive = true;
    this.state = 'idle';
    this.target = null;
    this.think = rand(0, 1.5);
    this.wander = rand(0, TAU);
    this.walkPhase = rand(0, TAU);
    this.atkCd = 0;
    this.hurtFlash = 0;
    this.seed = (Math.random() * 1e9) | 0;
  }

  hurt(n, from) {
    this.health -= n;
    this.hurtFlash = 0.2;
    Game.spawnParticles(this.x, this.y, 5, '#c93b3b', 200);
    if (from && from.kind === 'player') {
      this.target = from;
      this.state = this.d.hostile ? 'chase' : 'flee';
      this.think = 0.4;
    }
    if (this.health <= 0) this.die(from);
  }

  die(killer) {
    this.alive = false;
    Game.spawnParticles(this.x, this.y, 16, this.d.color, 260);
    Game.spawnParticles(this.x, this.y, 8, '#c93b3b', 200);
    if (killer && killer.kind === 'player') {
      killer.addScore(this.d.xp);
      if (this.d.food) killer.give('food', this.d.food);
      if (killer === Game.me) {
        Game.popText(this.x, this.y - 40, '+' + this.d.xp, '#ffe27a', 17);
        Sound.play('kill');
      }
    }
  }

  update(dt) {
    if (!this.alive) return;
    const d = this.d;
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.think -= dt;
    this.atkCd = Math.max(0, this.atkCd - dt);

    if (this.think <= 0) {
      this.think = rand(0.4, 1.2);
      const near = Game.nearestPlayer(this.x, this.y, d.hostile ? 620 : 300);
      if (near) {
        this.target = near;
        this.state = d.hostile ? 'chase' : 'flee';
      } else if (this.state !== 'idle' && (!this.target || !this.target.alive ||
                 dist(this.x, this.y, this.target.x, this.target.y) > 900)) {
        this.state = 'idle';
        this.target = null;
      }
      if (this.state === 'idle' && chance(0.5)) this.wander = rand(0, TAU);
    }

    let ax = 0, ay = 0, speed = d.spd;
    if (this.state === 'chase' && this.target && this.target.alive) {
      const a = Math.atan2(this.target.y - this.y, this.target.x - this.x);
      ax = Math.cos(a); ay = Math.sin(a);
      this.dir = a;
      const dd = dist(this.x, this.y, this.target.x, this.target.y);
      if (dd < this.r + this.target.r + 14 && this.atkCd <= 0) {
        this.atkCd = 1.1;
        this.target.hurt(d.dmg, this, { melee: true });
        this.target.vx += Math.cos(a) * 420;
        this.target.vy += Math.sin(a) * 420;
        this.lunge = 1;
      }
    } else if (this.state === 'flee' && this.target) {
      const a = Math.atan2(this.y - this.target.y, this.x - this.target.x);
      ax = Math.cos(a); ay = Math.sin(a);
      this.dir = a;
      speed *= 1.15;
    } else {
      ax = Math.cos(this.wander) * 0.5;
      ay = Math.sin(this.wander) * 0.5;
      if (ax || ay) this.dir = Math.atan2(ay, ax);
      speed *= 0.45;
    }

    this.lunge = Math.max(0, (this.lunge || 0) - dt * 3);

    this.vx += ax * speed * 8 * dt;
    this.vy += ay * speed * 8 * dt;
    const fr = Math.pow(0.002, dt);
    this.vx *= fr; this.vy *= fr;
    const sp = Math.hypot(this.vx, this.vy);
    if (sp > speed) { this.vx = (this.vx / sp) * speed; this.vy = (this.vy / sp) * speed; }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.walkPhase += sp * dt * 0.035;

    this.x = clamp(this.x, this.r, Game.world.w - this.r);
    this.y = clamp(this.y, this.r, Game.world.h - this.r);

    /* bump off scenery and walls */
    const nodes = Game.world.grid.query(this.x, this.y, this.r + 80);
    for (const n of nodes) {
      if (RESOURCES[n.type].solid === false) continue;
      const dd = dist(this.x, this.y, n.x, n.y);
      const min = this.r + n.r * 0.7;
      if (dd < min && dd > 0.001) {
        this.x += ((this.x - n.x) / dd) * (min - dd);
        this.y += ((this.y - n.y) / dd) * (min - dd);
      }
    }
    const ss = Game.world.sgrid.query(this.x, this.y, this.r + 90);
    for (const s of ss) {
      if (!def(s).solid) continue;
      const dd = dist(this.x, this.y, s.x, s.y);
      const min = this.r + s.r;
      if (dd < min && dd > 0.001) {
        this.x += ((this.x - s.x) / dd) * (min - dd);
        this.y += ((this.y - s.y) / dd) * (min - dd);
        if (this.state === 'chase' && this.atkCd <= 0) {
          this.atkCd = 1.0;
          Game.damageStructure(s, d.dmg * 0.8, null);
        }
      }
    }
  }
}

/* ------------------------------------------------------------------ */

class Projectile {
  constructor(owner, w, x, y, dir) {
    this.owner = owner;
    this.type = w.proj;
    this.dmg = w.dmg * (owner ? owner.mod('dmg', 1) : 1);
    this.bdmg = w.bdmg || 1;
    this.x = x !== undefined ? x : owner.x + Math.cos(owner.dir) * 40;
    this.y = y !== undefined ? y : owner.y + Math.sin(owner.dir) * 40;
    this.dir = dir !== undefined ? dir : owner.dir;
    this.speed = w.pspd;
    this.vx = Math.cos(this.dir) * this.speed;
    this.vy = Math.sin(this.dir) * this.speed;
    this.life = w.prange / w.pspd;
    this.dead = false;
    this.r = this.type === 'ball' ? 9 : 6;
  }

  update(dt) {
    const px = this.x, py = this.y;
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.life -= dt;
    if (this.life <= 0) { this.dead = true; return; }
    if (this.x < 0 || this.y < 0 || this.x > Game.world.w || this.y > Game.world.h) { this.dead = true; return; }

    const hitR = this.r;

    for (const p of Game.players) {
      if (!p.alive || p === this.owner) continue;
      if (dist2(this.x, this.y, p.x, p.y) < (p.r + hitR) ** 2) {
        p.hurt(this.dmg, this.owner);
        p.vx += Math.cos(this.dir) * 220;
        p.vy += Math.sin(this.dir) * 220;
        this.hitFx();
        return;
      }
    }
    for (const a of Game.animals) {
      if (!a.alive) continue;
      if (dist2(this.x, this.y, a.x, a.y) < (a.r + hitR) ** 2) {
        a.hurt(this.dmg, this.owner);
        a.vx += Math.cos(this.dir) * 260;
        a.vy += Math.sin(this.dir) * 260;
        this.hitFx();
        return;
      }
    }
    const ss = Game.world.sgrid.query(this.x, this.y, 80);
    for (const s of ss) {
      if (!def(s).solid) continue;
      if (s.owner === this.owner) continue;
      if (dist2(this.x, this.y, s.x, s.y) < (s.r + hitR) ** 2) {
        Game.damageStructure(s, this.dmg * this.bdmg, this.owner);
        this.hitFx();
        return;
      }
    }
    const nn = Game.world.grid.query(this.x, this.y, 90);
    for (const n of nn) {
      if (RESOURCES[n.type].solid === false) continue;
      if (dist2(this.x, this.y, n.x, n.y) < (n.r * 0.7 + hitR) ** 2) { this.hitFx(); return; }
    }
  }

  hitFx() {
    this.dead = true;
    Game.spawnParticles(this.x, this.y, 5, '#d9c9a8', 180);
  }
}

/* ------------------------------------------------------------------ */

class Particle {
  constructor(x, y, color, speed) {
    this.x = x; this.y = y;
    const a = rand(0, TAU);
    const s = speed * rand(0.35, 1);
    this.vx = Math.cos(a) * s;
    this.vy = Math.sin(a) * s;
    this.color = color;
    this.life = rand(0.35, 0.75);
    this.maxLife = this.life;
    this.size = rand(3, 8);
    this.rot = rand(0, TAU);
    this.spin = rand(-9, 9);
  }
  update(dt) {
    this.x += this.vx * dt;
    this.y += this.vy * dt;
    this.vx *= Math.pow(0.02, dt);
    this.vy *= Math.pow(0.02, dt);
    this.rot += this.spin * dt;
    this.life -= dt;
  }
}
