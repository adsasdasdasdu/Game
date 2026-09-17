'use strict';
/* ------------------------------------------------------------------
   ui.js - DOM overlay: menu, HUD, hotbar, store, upgrades, death
------------------------------------------------------------------ */

Game.ui = {
  mapVisible: true,
  storeOpen: false,
  savedBest: 0,
  toasts: [],

  $(id) { return document.getElementById(id); },

  init() {
    this.loadProfile();

    this.menu = this.$('menu');
    this.hud = this.$('hud');
    this.nameInput = this.$('nameInput');
    this.nameInput.value = this.profile.name || '';

    this.$('playBtn').addEventListener('click', () => this.play());
    this.nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.play(); });

    this.$('storeBtn').addEventListener('click', () => this.toggleStore());
    this.$('menuStoreBtn').addEventListener('click', () => this.toggleStore());
    this.$('closeStore').addEventListener('click', () => this.toggleStore());
    this.$('mapBtn').addEventListener('click', () => this.toggleMap());
    this.$('soundBtn').addEventListener('click', (e) => {
      const on = Sound.toggle();
      e.currentTarget.textContent = on ? '🔊' : '🔇';
    });
    this.$('respawnBtn').addEventListener('click', () => {
      this.$('death').classList.add('hidden');
      Game.respawn();
    });
    this.$('menuBtn').addEventListener('click', () => {
      this.$('death').classList.add('hidden');
      Game.state = 'menu';
      this.menu.classList.remove('hidden');
      this.hud.classList.add('hidden');
      this.renderStore();
    });

    this.buildStore();
    this.renderStore();
    this.renderHatPreview();
  },

  /* ------------------------- saved profile ------------------------- */

  loadProfile() {
    let p = null;
    try { p = JSON.parse(localStorage.getItem('meadow_profile') || 'null'); } catch (e) { p = null; }
    this.profile = p || { name: '', gold: 0, owned: ['none', 'straw'], hat: 'none', best: 0 };
    if (!this.profile.owned.includes('none')) this.profile.owned.push('none');
    this.savedBest = this.profile.best || 0;
  },

  saveProfile() {
    if (Game.me) {
      this.profile.gold = Math.max(this.profile.gold, 0);
      this.profile.best = Math.max(this.profile.best || 0, Game.me.score, this.savedBest || 0);
    }
    try { localStorage.setItem('meadow_profile', JSON.stringify(this.profile)); } catch (e) { /* private mode */ }
  },

  /* ---------------------------- menu ------------------------------- */

  play() {
    const name = (this.nameInput.value || '').trim().slice(0, 14) || 'Wanderer';
    this.profile.name = name;
    this.saveProfile();
    this.menu.classList.add('hidden');
    this.hud.classList.remove('hidden');
    this.$('store').classList.add('hidden');
    this.storeOpen = false;
    Game.startGame(name, this.profile.hat);
    /* carry banked gold into the run */
    Game.me.res.gold = this.profile.gold;
    this.updateResources();
  },

  /* ---------------------------- hotbar ----------------------------- */

  buildHotbar() {
    const bar = this.$('hotbar');
    bar.innerHTML = '';
    const items = Game.me.hotbar();
    Game.hotbarItems = items;

    items.forEach((it, i) => {
      const slot = document.createElement('div');
      slot.className = 'slot';
      slot.dataset.index = i;

      const cv = document.createElement('canvas');
      cv.width = cv.height = 96;
      cv.className = 'slotIcon';
      Art.icon(cv.getContext('2d'), it, 96);
      slot.appendChild(cv);

      const key = document.createElement('span');
      key.className = 'slotKey';
      key.textContent = i < 9 ? (i + 1) : '';
      slot.appendChild(key);

      const label = document.createElement('span');
      label.className = 'slotName';
      label.textContent = it.kind === 'weapon' ? WEAPONS[it.id].name : BUILDINGS[it.id].name;
      slot.appendChild(label);

      if (it.kind === 'build') {
        const cost = document.createElement('span');
        cost.className = 'slotCost';
        const d = BUILDINGS[it.id];
        cost.innerHTML = Object.keys(d.cost)
          .map(k => `<i class="res ${k}"></i>${d.cost[k]}`).join(' ');
        slot.appendChild(cost);
      }

      slot.addEventListener('click', () => Game.selectSlot(i));
      bar.appendChild(slot);
    });

    this.updateHotbarSelection();
  },

  updateHotbarSelection() {
    const items = Game.hotbarItems || [];
    const slots = this.$('hotbar').children;
    for (let i = 0; i < slots.length; i++) {
      const it = items[i];
      const sel = it && Game.me.held.kind === it.kind && Game.me.held.id === it.id;
      slots[i].classList.toggle('selected', !!sel);
      if (it && it.kind === 'build') {
        const afford = Game.me.canAfford(BUILDINGS[it.id].cost);
        slots[i].classList.toggle('poor', !afford);
        if (sel) Game.lastBuild = it.id;
      }
    }
  },

  /* --------------------------- resources --------------------------- */

  updateResources() {
    const r = Game.me.res;
    this.$('wood').textContent = fmt(r.wood);
    this.$('stone').textContent = fmt(r.stone);
    this.$('gold').textContent = fmt(r.gold);
    this.$('food').textContent = fmt(r.food);
    this.updateHotbarSelection();
  },

  /* --------------------------- upgrades ---------------------------- */

  showUpgrades() {
    const p = Game.me;
    const panel = this.$('upgrades');
    const list = this.$('upgradeList');
    const opts = (UPGRADES[p.age] || []).filter(id => !p.unlocked[id] && !p.perks[id]);

    if (!opts.length) {
      p.pendingUpgrades = Math.max(0, p.pendingUpgrades - 1);
      panel.classList.add('hidden');
      if (p.pendingUpgrades > 0) this.showUpgrades();
      return;
    }

    list.innerHTML = '';
    this.$('upgradeAge').textContent = 'AGE ' + p.age;

    opts.forEach(id => {
      const card = document.createElement('div');
      card.className = 'upCard';

      const cv = document.createElement('canvas');
      cv.width = cv.height = 110;
      const c2 = cv.getContext('2d');
      if (WEAPONS[id]) Art.icon(c2, { kind: 'weapon', id }, 110);
      else if (BUILDINGS[id]) Art.icon(c2, { kind: 'build', id }, 110);
      else {
        /* perk badge */
        c2.translate(55, 55);
        polyPath(c2, starPts(6, 34, 22), 5);
        c2.fillStyle = '#f0bd3c';
        c2.fill();
        Art.outline(c2, 5);
      }
      card.appendChild(cv);

      const nm = document.createElement('div');
      nm.className = 'upName';
      nm.textContent = WEAPONS[id] ? WEAPONS[id].name : BUILDINGS[id] ? BUILDINGS[id].name : PERKS[id].name;
      card.appendChild(nm);

      const desc = document.createElement('div');
      desc.className = 'upDesc';
      if (WEAPONS[id]) {
        const w = WEAPONS[id];
        desc.textContent = w.slot === 'secondary'
          ? `${w.dmg} dmg · ranged`
          : `${w.dmg} dmg · ${Math.round(w.range)} reach${w.gather > 1 ? ' · ' + w.gather + '× gather' : ''}`;
      } else if (BUILDINGS[id]) {
        const d = BUILDINGS[id];
        desc.textContent = d.pps ? `+${d.pps} points/sec`
          : d.dmg ? `${d.dmg} contact damage`
          : d.turret ? 'Shoots nearby enemies'
          : d.heal ? `Heals ${d.heal}/sec`
          : d.trap ? 'Holds enemies in place'
          : d.hp ? `${d.hp} hp barrier` : '';
      } else {
        desc.textContent = PERKS[id].desc;
      }
      card.appendChild(desc);

      card.addEventListener('click', () => {
        p.unlock(id);
        p.pendingUpgrades--;
        panel.classList.add('hidden');
        Sound.play('buy');
        if (p.pendingUpgrades > 0) this.showUpgrades();
      });

      list.appendChild(card);
    });

    panel.classList.remove('hidden');
  },

  /* ----------------------------- store ----------------------------- */

  buildStore() {
    const grid = this.$('storeGrid');
    grid.innerHTML = '';
    HATS.forEach(h => {
      const card = document.createElement('div');
      card.className = 'hatCard';
      card.dataset.id = h.id;

      const cv = document.createElement('canvas');
      cv.width = cv.height = 100;
      const c = cv.getContext('2d');
      c.translate(50, 54);
      /* draw a little head wearing the hat */
      c.beginPath();
      c.arc(0, 0, 26, 0, TAU);
      c.fillStyle = '#e8b98e';
      c.fill();
      Art.outline(c, 5);
      c.save();
      c.rotate(-HALF_PI);
      Art.hat(c, h.id, 24);
      c.restore();
      card.appendChild(cv);

      const nm = document.createElement('div');
      nm.className = 'hatName';
      nm.textContent = h.name;
      card.appendChild(nm);

      const ds = document.createElement('div');
      ds.className = 'hatDesc';
      ds.textContent = h.desc;
      card.appendChild(ds);

      const btn = document.createElement('button');
      btn.className = 'hatBtn';
      card.appendChild(btn);

      btn.addEventListener('click', () => this.hatAction(h));
      grid.appendChild(card);
    });
  },

  hatAction(h) {
    const owned = this.profile.owned.includes(h.id);
    if (owned) {
      this.profile.hat = h.id;
      if (Game.me) Game.me.hatId = h.id;
      Sound.play('buy');
    } else {
      const bank = Game.me && Game.state === 'playing' ? Game.me.res.gold : this.profile.gold;
      if (bank < h.price) { this.toast('Not enough gold'); return; }
      if (Game.me && Game.state === 'playing') Game.me.res.gold -= h.price;
      this.profile.gold = Math.max(0, bank - h.price);
      this.profile.owned.push(h.id);
      this.profile.hat = h.id;
      if (Game.me) Game.me.hatId = h.id;
      Sound.play('buy');
      this.toast('Bought ' + h.name);
      if (Game.state === 'playing') this.updateResources();
    }
    this.saveProfile();
    this.renderStore();
    this.renderHatPreview();
  },

  renderStore() {
    const bank = Game.me && Game.state === 'playing' ? Game.me.res.gold : this.profile.gold;
    this.$('storeGold').textContent = fmt(bank);
    const cards = this.$('storeGrid').children;
    for (const card of cards) {
      const h = HAT_BY_ID[card.dataset.id];
      const owned = this.profile.owned.includes(h.id);
      const equipped = this.profile.hat === h.id;
      const btn = card.querySelector('.hatBtn');
      btn.textContent = equipped ? 'Equipped' : owned ? 'Equip' : fmt(h.price) + ' gold';
      btn.className = 'hatBtn' + (equipped ? ' equipped' : owned ? ' owned' : (bank >= h.price ? '' : ' poor'));
      card.classList.toggle('isEquipped', equipped);
    }
  },

  renderHatPreview() {
    const cv = this.$('menuPreview');
    if (!cv) return;
    const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cv.width, cv.height);
    c.save();
    c.translate(cv.width / 2, cv.height / 2 + 6);
    const r = 40;
    /* hands */
    for (const sgn of [-1, 1]) {
      c.beginPath();
      c.arc(Math.cos(-HALF_PI + sgn * 0.78) * r * 0.95, Math.sin(-HALF_PI + sgn * 0.78) * r * 0.95, r * 0.36, 0, TAU);
      c.fillStyle = '#e8b98e';
      c.fill();
      Art.outline(c, 5);
    }
    c.beginPath();
    c.arc(0, 0, r, 0, TAU);
    c.fillStyle = '#e8b98e';
    c.fill();
    Art.outline(c, 6);
    c.save();
    c.rotate(-HALF_PI);
    Art.hat(c, this.profile.hat, r * 0.72);
    c.restore();
    c.restore();
  },

  toggleStore() {
    this.storeOpen = !this.storeOpen;
    this.$('store').classList.toggle('hidden', !this.storeOpen);
    if (this.storeOpen) this.renderStore();
  },

  toggleMap() { this.mapVisible = !this.mapVisible; },

  closePanels() {
    if (this.storeOpen) this.toggleStore();
  },

  /* ----------------------------- death ----------------------------- */

  showDeath(killer) {
    Game.state = 'dead';
    Sound.play('death');
    const p = Game.me;
    this.profile.gold = p.res.gold;
    this.profile.best = Math.max(this.profile.best || 0, p.score);
    this.saveProfile();

    this.$('deathScore').textContent = fmt(p.score);
    this.$('deathAge').textContent = p.age;
    this.$('deathKills').textContent = p.kills;
    this.$('deathBest').textContent = fmt(this.profile.best);
    this.$('deathBy').textContent = killer && killer.name ? 'Taken down by ' + killer.name : 'You did not survive';
    this.$('death').classList.remove('hidden');
  },

  /* ---------------------------- toasts ----------------------------- */

  toast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    this.$('toasts').appendChild(el);
    setTimeout(() => el.classList.add('out'), 1400);
    setTimeout(() => el.remove(), 1900);
  },

  /* --------------------------- per-frame --------------------------- */

  tick(dt) {
    if (Game.state === 'menu') return;
    const p = Game.me;
    if (!p) return;

    /* health bar */
    const frac = clamp(p.health / p.maxHealth, 0, 1);
    this.$('healthFill').style.width = (frac * 100) + '%';
    this.$('healthText').textContent = Math.max(0, Math.ceil(p.health)) + ' / ' + p.maxHealth;

    /* age bar */
    const cur = AGE_XP[p.age - 1] || 0;
    const next = AGE_XP[p.age];
    if (next === undefined) {
      this.$('ageFill').style.width = '100%';
      this.$('ageText').textContent = 'AGE ' + p.age + ' · MAX';
    } else {
      this.$('ageFill').style.width = (clamp((p.xp - cur) / (next - cur), 0, 1) * 100) + '%';
      this.$('ageText').textContent = 'AGE ' + p.age + ' · ' + fmt(p.xp - cur) + ' / ' + fmt(next - cur);
    }

    this.$('scoreVal').textContent = fmt(p.score);

    /* leaderboard, refreshed a few times a second */
    this.lbTimer = (this.lbTimer || 0) - dt;
    if (this.lbTimer <= 0) {
      this.lbTimer = 0.4;
      const top = Game.players.slice().sort((a, b) => b.score - a.score).slice(0, 10);
      const lb = this.$('leaderboard');
      lb.innerHTML = top.map((pl, i) =>
        `<li class="${pl === p ? 'me' : ''}"><span class="lbRank">${i + 1}</span>` +
        `<span class="lbName">${this.esc(pl.name)}</span>` +
        `<span class="lbScore">${fmt(pl.score)}</span></li>`).join('');
      this.updateResources();
    }

    /* day/night tint on the HUD clock */
    const n = Game.nightAmount();
    const clock = this.$('clock');
    if (clock) {
      clock.textContent = n > 0.45 ? '🌙 Night' : n > 0.12 ? '🌆 Dusk' : '☀️ Day';
    }
  },

  esc(s) {
    return String(s).replace(/[&<>"']/g, c =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
};
