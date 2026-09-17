'use strict';
/* ------------------------------------------------------------------
   defs.js - every balance number in the game lives here
------------------------------------------------------------------ */

const CFG = {
  worldW: 9600,
  worldH: 9600,
  playerR: 35,
  baseSpeed: 330,
  maxHealth: 100,
  regen: 1.4,            // hp per second, out of combat
  regenDelay: 5,         // seconds after damage before regen kicks in
  respawnInvuln: 3,
  botCount: 14,
  dayLength: 190,        // seconds for a full day/night cycle
  viewW: 1700,           // logical view width used for zoom fitting
  snowY: 1500,
  riverY: 4450,
  riverH: 620,
  desertY: 7700
};

const AGE_XP = [0, 280, 800, 1600, 2800, 4600, 7200, 10800, 15600, 22000, 30500, 41000, 54000];
const MAX_AGE = AGE_XP.length;

/* ----------------------------- weapons --------------------------- */
/* dmg      - damage to players & animals
   bdmg     - multiplier against structures
   gather   - resource yield multiplier
   range    - reach measured from the player centre
   arc      - half-angle of the swing cone (radians)
   speed    - seconds per swing
   knock    - knockback impulse
   spd      - movement speed multiplier while equipped                */

const WEAPONS = {
  hammer:    { name: 'Tool Hammer',  slot: 'primary', dmg: 25, bdmg: 1.0, gather: 1, range: 78,  arc: 1.15, speed: 0.30, knock: 170, spd: 1.00, age: 1 },
  axe:       { name: 'Hand Axe',     slot: 'primary', dmg: 30, bdmg: 1.2, gather: 2, range: 82,  arc: 1.10, speed: 0.34, knock: 190, spd: 1.00, age: 2 },
  greatAxe:  { name: 'Great Axe',    slot: 'primary', dmg: 35, bdmg: 1.4, gather: 4, range: 90,  arc: 1.20, speed: 0.44, knock: 230, spd: 0.96, age: 8 },
  sword:     { name: 'Short Sword',  slot: 'primary', dmg: 36, bdmg: 1.1, gather: 1, range: 112, arc: 1.35, speed: 0.40, knock: 210, spd: 0.98, age: 4 },
  sabre:     { name: 'Sabre',        slot: 'primary', dmg: 44, bdmg: 1.0, gather: 1, range: 108, arc: 1.30, speed: 0.38, knock: 220, spd: 1.00, age: 6 },
  spear:     { name: 'Spear',        slot: 'primary', dmg: 48, bdmg: 0.9, gather: 1, range: 142, arc: 0.72, speed: 0.50, knock: 300, spd: 1.02, age: 4 },
  polearm:   { name: 'Polearm',      slot: 'primary', dmg: 64, bdmg: 1.0, gather: 1, range: 165, arc: 0.60, speed: 0.66, knock: 340, spd: 0.94, age: 8 },
  bat:       { name: 'Oak Bat',      slot: 'primary', dmg: 28, bdmg: 1.0, gather: 1, range: 102, arc: 1.25, speed: 0.34, knock: 620, spd: 1.00, age: 6 },
  daggers:   { name: 'Twin Daggers', slot: 'primary', dmg: 21, bdmg: 0.7, gather: 1, range: 70,  arc: 1.40, speed: 0.17, knock: 110, spd: 1.13, age: 6 },
  maul:      { name: 'Great Hammer', slot: 'primary', dmg: 30, bdmg: 4.0, gather: 1, range: 96,  arc: 1.20, speed: 0.44, knock: 260, spd: 0.97, age: 8 },
  bow:       { name: 'Short Bow',    slot: 'secondary', dmg: 26, bdmg: 1.0, speed: 0.70, proj: 'arrow', pspd: 1000, prange: 1150, cost: { wood: 4 }, spd: 0.98, age: 3 },
  crossbow:  { name: 'Crossbow',     slot: 'secondary', dmg: 36, bdmg: 1.1, speed: 0.90, proj: 'bolt',  pspd: 1150, prange: 1350, cost: { wood: 5 }, spd: 0.96, age: 5 },
  repeater:  { name: 'Repeater',     slot: 'secondary', dmg: 22, bdmg: 0.9, speed: 0.34, proj: 'bolt',  pspd: 1050, prange: 1000, cost: { wood: 3 }, spd: 0.96, age: 9 },
  musket:    { name: 'Hand Cannon',  slot: 'secondary', dmg: 58, bdmg: 1.3, speed: 1.60, proj: 'ball',  pspd: 1500, prange: 1500, cost: { stone: 12 }, spd: 0.94, age: 9 }
};

/* ---------------------------- buildings -------------------------- */

const BUILDINGS = {
  apple:     { name: 'Apple',        cost: { food: 10 },               kind: 'consume', heal: 22 },
  bread:     { name: 'Honey Loaf',   cost: { food: 25 },               kind: 'consume', heal: 55, age: 5 },
  wall:      { name: 'Wood Wall',    cost: { wood: 10 },  hp: 380,  r: 48, solid: true,  limit: 32 },
  stoneWall: { name: 'Stone Wall',   cost: { stone: 25 }, hp: 900,  r: 50, solid: true,  limit: 32, age: 5 },
  spikes:    { name: 'Spikes',       cost: { wood: 20, stone: 5 },  hp: 420, r: 48, solid: true, limit: 16, dmg: 20 },
  bigSpikes: { name: 'Greater Spikes', cost: { wood: 30, stone: 15 }, hp: 560, r: 52, solid: true, limit: 16, dmg: 34, age: 5 },
  windmill:  { name: 'Windmill',     cost: { wood: 50, stone: 10 }, hp: 420, r: 46, solid: true, limit: 7, pps: 1.0 },
  fastmill:  { name: 'Faster Mill',  cost: { wood: 70, stone: 25 }, hp: 420, r: 46, solid: true, limit: 7, pps: 1.8, age: 6 },
  trap:      { name: 'Pit Trap',     cost: { wood: 30, stone: 30 }, hp: 500, r: 50, solid: false, limit: 8, trap: true },
  boost:     { name: 'Boost Pad',    cost: { wood: 20, stone: 5 },  hp: 160, r: 46, solid: false, limit: 14, boost: 900 },
  platform:  { name: 'Platform',     cost: { wood: 20 },            hp: 300, r: 50, solid: false, limit: 14, platform: true },
  turret:    { name: 'Turret',       cost: { wood: 200, stone: 150 }, hp: 820, r: 50, solid: true, limit: 2, turret: { dmg: 26, rate: 2.4, range: 760 } },
  healpad:   { name: 'Healing Pad',  cost: { wood: 30, food: 15 },  hp: 400, r: 46, solid: false, limit: 6, heal: 12 },
  spawnpad:  { name: 'Spawn Pad',    cost: { wood: 100, stone: 100 }, hp: 400, r: 46, solid: false, limit: 1, spawn: true }
};

/* -------------------------- age upgrades ------------------------- */
/* each entry: what becomes available when you reach that age        */

const UPGRADES = {
  2:  ['axe', 'spikes'],
  3:  ['bow', 'windmill'],
  4:  ['sword', 'spear', 'trap'],
  5:  ['crossbow', 'stoneWall', 'bigSpikes', 'bread'],
  6:  ['sabre', 'bat', 'daggers', 'fastmill'],
  7:  ['boost', 'platform', 'healpad'],
  8:  ['greatAxe', 'polearm', 'maul', 'turret'],
  9:  ['musket', 'repeater', 'spawnpad'],
  10: ['tank', 'swift', 'thorns'],
  11: ['bulk', 'leech', 'hawkeye'],
  12: ['champion']
};

/* passive perks granted by late-age upgrades */
const PERKS = {
  tank:     { name: 'Iron Skin',   desc: '-20% damage taken',        armor: 0.20 },
  swift:    { name: 'Swift Boots', desc: '+12% movement speed',      spd: 1.12 },
  thorns:   { name: 'Thorn Hide',  desc: 'Reflect 25% melee damage', reflect: 0.25 },
  bulk:     { name: 'Hardy',       desc: '+40 max health',           hp: 40 },
  leech:    { name: 'Lifesteal',   desc: 'Heal 20% of damage dealt', leech: 0.20 },
  hawkeye:  { name: 'Hawk Eye',    desc: '+15% weapon reach',        reach: 1.15 },
  champion: { name: 'Champion',    desc: '+15% damage, +10% speed',  dmg: 1.15, spd: 1.10 }
};

/* ------------------------------ hats ----------------------------- */

const HATS = [
  { id: 'none',      name: 'Bare Head',      price: 0,     desc: 'No bonus' },
  { id: 'straw',     name: 'Straw Hat',      price: 0,     desc: 'Looks sharp', color: '#e3c96b' },
  { id: 'explorer',  name: 'Explorer Cap',   price: 450,   desc: '+8% speed',            spd: 1.08,  color: '#c98b4b' },
  { id: 'winter',    name: 'Winter Cap',     price: 700,   desc: 'Immune to frost',      cold: true, color: '#e8534a' },
  { id: 'scavenger', name: 'Scavenger Gear', price: 1200,  desc: 'Double gold from kills', goldMul: 2, color: '#6fae5a' },
  { id: 'bush',      name: 'Bush Gear',      price: 2600,  desc: 'Disguised as a bush',  disguise: true, color: '#3f7a33' },
  { id: 'booster',   name: 'Booster Hat',    price: 3600,  desc: '+16% speed',           spd: 1.16,  color: '#5db0e0' },
  { id: 'spike',     name: 'Spike Gear',     price: 4200,  desc: 'Reflect 45% melee',    reflect: 0.45, color: '#9aa3ad' },
  { id: 'soldier',   name: 'Soldier Helm',   price: 4500,  desc: '-25% damage, -6% speed', armor: 0.25, spd: 0.94, color: '#5d6d54' },
  { id: 'bull',      name: 'Bull Helm',      price: 6000,  desc: '+30% damage, -4% speed', dmg: 1.30, spd: 0.96, color: '#b3452f' },
  { id: 'emerald',   name: 'Emerald Gear',   price: 8000,  desc: '+2.5 hp/sec regen',    regen: 2.5, color: '#2fbf7a' },
  { id: 'crown',     name: 'Gold Crown',     price: 14000, desc: '+15% dmg, -15% taken, regen', dmg: 1.15, armor: 0.15, regen: 1.2, color: '#f2c744' }
];

const HAT_BY_ID = {};
HATS.forEach(h => (HAT_BY_ID[h.id] = h));

/* ---------------------------- animals ---------------------------- */

const ANIMALS = {
  woolly: { name: 'Woolly',   hp: 130, spd: 120, r: 36, hostile: false, dmg: 0,  food: 12, xp: 25,  color: '#f0ece0', biomes: ['grass', 'snow'] },
  hog:    { name: 'Hog',      hp: 260, spd: 155, r: 40, hostile: true,  dmg: 22, food: 20, xp: 65,  color: '#8b6a4d', biomes: ['grass', 'desert'] },
  wolf:   { name: 'Wolf',     hp: 210, spd: 235, r: 34, hostile: true,  dmg: 19, food: 8,  xp: 80,  color: '#767d8a', biomes: ['grass', 'snow'] },
  bear:   { name: 'Bear',     hp: 720, spd: 170, r: 56, hostile: true,  dmg: 42, food: 35, xp: 260, color: '#4f3a2a', biomes: ['grass', 'snow'] },
  elk:    { name: 'Great Elk',hp: 980, spd: 200, r: 62, hostile: true,  dmg: 52, food: 45, xp: 420, color: '#5b4331', biomes: ['snow'] }
};

/* ------------------------- resource nodes ------------------------ */

const RESOURCES = {
  tree:   { r: 62, give: 'wood',  amount: 4, xp: 10, shake: 1 },
  pine:   { r: 58, give: 'wood',  amount: 4, xp: 10, shake: 1 },
  cactus: { r: 46, give: 'wood',  amount: 3, xp: 10, shake: 1, touchDmg: 12 },
  bush:   { r: 42, give: 'food',  amount: 4, xp: 12, shake: 1, solid: false },
  stone:  { r: 54, give: 'stone', amount: 4, xp: 14, shake: 0.5 },
  gold:   { r: 52, give: 'gold',  amount: 3, xp: 22, shake: 0.5 }
};

const BOT_NAMES = [
  'Bramble', 'Fern', 'Juniper', 'Quill', 'Basalt', 'Marrow', 'Pike', 'Cinder',
  'Willow', 'Tamarin', 'Sorrel', 'Hollow', 'Vex', 'Kestrel', 'Onyx', 'Rook',
  'Thistle', 'Ember', 'Gale', 'Moss', 'Drift', 'Flint', 'Harrow', 'Nettle'
];

const SKIN_TONES = ['#e8b98e', '#d9a271', '#c08552', '#96603a', '#6f4529', '#f0cfae'];
