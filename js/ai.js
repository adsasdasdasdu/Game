'use strict';
/* ------------------------------------------------------------------
   ai.js - the computer-controlled villagers you share the map with
------------------------------------------------------------------ */

const Bot = {

  /** pick an age-up reward without human input */
  autoUpgrade(p) {
    while (p.pendingUpgrades > 0) {
      p.pendingUpgrades--;
      const opts = (UPGRADES[p.age] || []).filter(id => !p.unlocked[id] && !p.perks[id]);
      if (!opts.length) continue;
      /* mild preference: weapons first, then income, then the rest */
      const weighted = opts.slice().sort((a, b) => this.prio(b) - this.prio(a));
      const choice = Math.random() < 0.7 ? weighted[0] : pick(opts);
      p.unlock(choice);
    }
  },

  prio(id) {
    if (WEAPONS[id]) return WEAPONS[id].slot === 'primary' ? 3 : 2;
    if (PERKS[id]) return 2.5;
    if (BUILDINGS[id] && BUILDINGS[id].pps) return 2.2;
    return 1;
  },

  init(p) {
    p.ai = {
      state: 'gather',
      target: null,
      think: rand(0, 0.6),
      wander: rand(0, TAU),
      buildCd: rand(4, 12),
      millCd: rand(6, 16),
      eatCd: 0,
      aggression: rand(0.25, 0.9),
      skill: rand(0.45, 1)
    };
    /* bots wear hats too, drawn from what their score could afford */
    p.hatId = pick(['none', 'straw', 'explorer', 'winter', 'scavenger', 'booster', 'soldier', 'bull']);
  },

  update(p, dt) {
    if (!p.alive) return;
    if (!p.ai) this.init(p);
    const ai = p.ai;

    ai.think -= dt;
    ai.buildCd -= dt;
    ai.millCd -= dt;
    ai.eatCd -= dt;

    if (p.pendingUpgrades > 0) this.autoUpgrade(p);

    if (ai.think <= 0) {
      ai.think = rand(0.25, 0.6);
      this.decide(p);
    }

    /* keep out of the cold and the river unless equipped for it */
    const biome = Game.world.biomeAt(p.y);
    if ((biome === 'snow' && !p.hat().cold) || biome === 'water') {
      ai.state = 'reposition';
      ai.repoY = CFG.riverY + CFG.riverH + 600;
    }

    this.act(p, dt);
  },

  decide(p) {
    const ai = p.ai;

    /* survival first */
    if (p.health < p.maxHealth * 0.4) {
      if (p.res.food >= 10 && ai.eatCd <= 0) {
        const prev = p.held;
        p.held = { kind: 'build', id: p.unlocked.bread && p.res.food >= 25 ? 'bread' : 'apple' };
        p.placeHeld();
        p.held = prev;
        ai.eatCd = 0.8;
      }
      const threat = Game.nearestEnemy(p.x, p.y, 700, p);
      if (threat) { ai.state = 'flee'; ai.target = threat; return; }
    }

    /* fight someone nearby */
    const enemy = Game.nearestEnemy(p.x, p.y, 640, p);
    if (enemy && p.health > p.maxHealth * 0.45 && Math.random() < ai.aggression) {
      ai.state = 'fight';
      ai.target = enemy;
      return;
    }

    /* hostile animals that are already chasing this bot */
    for (const a of Game.animals) {
      if (!a.alive || !a.d.hostile) continue;
      if (a.target === p && dist2(p.x, p.y, a.x, a.y) < 420 * 420) {
        ai.state = 'fight';
        ai.target = a;
        return;
      }
    }

    /* income: drop a windmill now and then */
    if (ai.millCd <= 0 && p.unlocked.windmill) {
      const mill = p.unlocked.fastmill ? 'fastmill' : 'windmill';
      if (p.canAfford(BUILDINGS[mill].cost) && (p.counts[mill] || 0) < BUILDINGS[mill].limit) {
        ai.state = 'build';
        ai.buildId = mill;
        ai.millCd = rand(10, 22);
        return;
      }
      ai.millCd = rand(4, 9);
    }

    /* occasional defences */
    if (ai.buildCd <= 0) {
      const opts = ['wall', 'spikes', 'bigSpikes', 'stoneWall'].filter(
        id => p.unlocked[id] && p.canAfford(BUILDINGS[id].cost) &&
             (p.counts[id] || 0) < BUILDINGS[id].limit);
      if (opts.length) {
        ai.state = 'build';
        ai.buildId = pick(opts);
        ai.buildCd = rand(3, 9);
        return;
      }
      ai.buildCd = rand(2, 5);
    }

    /* otherwise gather whatever is scarcest */
    ai.state = 'gather';
    ai.target = this.findNode(p);
  },

  findNode(p) {
    const want = this.wantedResource(p);
    const near = Game.world.grid.query(p.x, p.y, 1400);
    let best = null, bestScore = -Infinity;
    for (const n of near) {
      if (!n.alive) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      if (Game.world.biomeAt(n.y) === 'snow' && !p.hat().cold) continue;
      let sc = -d;
      if (RESOURCES[n.type].give === want) sc += 900;
      if (n.type === 'gold') sc += 200;
      if (sc > bestScore) { bestScore = sc; best = n; }
    }
    return best;
  },

  wantedResource(p) {
    const r = p.res;
    if (r.food < 40) return 'food';
    if (r.wood < 150) return 'wood';
    if (r.stone < 120) return 'stone';
    return 'gold';
  },

  /** pick the best weapon the bot owns for the job at hand */
  equipFor(p, mode) {
    if (mode === 'gather') {
      const order = ['greatAxe', 'axe', 'hammer'];
      for (const id of order) if (p.unlocked[id] || p.primary === id) {
        if (p.held.id !== id) p.held = { kind: 'weapon', id };
        return;
      }
      p.held = { kind: 'weapon', id: p.primary };
    } else {
      if (p.held.kind !== 'weapon' || WEAPONS[p.held.id].slot !== 'primary') {
        p.held = { kind: 'weapon', id: p.primary };
      }
    }
  },

  act(p, dt) {
    const ai = p.ai;
    p.moveX = 0; p.moveY = 0;
    p.attacking = false;

    const moveTo = (tx, ty, stopAt) => {
      const d = dist(p.x, p.y, tx, ty);
      const a = Math.atan2(ty - p.y, tx - p.x);
      p.dir = a;
      if (d > stopAt) { p.moveX = Math.cos(a); p.moveY = Math.sin(a); }
      return d;
    };

    switch (ai.state) {
      case 'gather': {
        this.equipFor(p, 'gather');
        let n = ai.target;
        if (!n || !n.alive) { n = ai.target = this.findNode(p); }
        if (!n) {
          ai.wander += rand(-0.4, 0.4);
          p.moveX = Math.cos(ai.wander);
          p.moveY = Math.sin(ai.wander);
          p.dir = ai.wander;
          break;
        }
        const reach = WEAPONS[p.held.id].range * 0.75 + n.r * 0.6;
        const d = moveTo(n.x, n.y, reach);
        if (d <= reach + 12) p.attacking = true;
        break;
      }

      case 'fight': {
        this.equipFor(p, 'fight');
        const t = ai.target;
        if (!t || !t.alive) { ai.state = 'gather'; break; }
        const w = WEAPONS[p.held.id];
        const ideal = w.range * 0.62 + t.r * 0.5;
        const d = dist(p.x, p.y, t.x, t.y);
        /* lead the target a little so strafing enemies still get hit */
        const lead = ai.skill * 0.12;
        const px = t.x + (t.vx || 0) * lead;
        const py = t.y + (t.vy || 0) * lead;
        p.dir = Math.atan2(py - p.y, px - p.x);
        if (d > ideal + 18) {
          p.moveX = Math.cos(p.dir); p.moveY = Math.sin(p.dir);
        } else if (d < ideal - 30) {
          p.moveX = -Math.cos(p.dir); p.moveY = -Math.sin(p.dir);
        } else {
          /* circle strafe */
          const s = (p.id % 2 ? 1 : -1);
          p.moveX = Math.cos(p.dir + HALF_PI * s);
          p.moveY = Math.sin(p.dir + HALF_PI * s);
        }
        if (d < w.range + t.r) p.attacking = true;
        if (d > 900 || p.health < p.maxHealth * 0.25) ai.state = 'flee';
        break;
      }

      case 'flee': {
        const t = ai.target;
        if (!t) { ai.state = 'gather'; break; }
        const a = Math.atan2(p.y - t.y, p.x - t.x);
        p.moveX = Math.cos(a); p.moveY = Math.sin(a);
        p.dir = a;
        if (p.res.food >= 10 && ai.eatCd <= 0 && p.health < p.maxHealth * 0.8) {
          const prev = p.held;
          p.held = { kind: 'build', id: 'apple' };
          p.placeHeld();
          p.held = prev;
          ai.eatCd = 0.7;
        }
        /* wall off the pursuer */
        if (ai.buildCd <= 0 && p.unlocked.wall && p.canAfford(BUILDINGS.wall.cost)) {
          const back = p.dir;
          p.dir = back + Math.PI;
          p.held = { kind: 'build', id: p.unlocked.spikes ? 'spikes' : 'wall' };
          p.placeHeld();
          p.dir = back;
          p.held = { kind: 'weapon', id: p.primary };
          ai.buildCd = rand(1.2, 3);
        }
        if (dist(p.x, p.y, t.x, t.y) > 1000 || !t.alive || p.health > p.maxHealth * 0.75) {
          ai.state = 'gather';
        }
        break;
      }

      case 'build': {
        const id = ai.buildId;
        const d = BUILDINGS[id];
        if (!d || !p.canAfford(d.cost)) { ai.state = 'gather'; break; }
        /* face a clear direction, then place */
        let placed = false;
        for (let i = 0; i < 6; i++) {
          p.dir = rand(0, TAU);
          const prev = p.held;
          p.held = { kind: 'build', id };
          placed = p.placeHeld();
          p.held = prev;
          if (placed) break;
        }
        ai.state = 'gather';
        break;
      }

      case 'reposition': {
        const d = moveTo(p.x + rand(-200, 200), ai.repoY, 60);
        if (Math.abs(p.y - ai.repoY) < 120) ai.state = 'gather';
        break;
      }
    }
  }
};
