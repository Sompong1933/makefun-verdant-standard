'use strict';
/* VERDANT STANDARD — The Orchard War.
   A complete, original turn-based tactics game in one file: initiative
   turn order (every unit acts on its own speed), five hero classes with
   signature abilities, four enemy kinds plus a boss, terrain that costs
   movement and grants cover, a three-mission campaign on hand-drawn maps,
   enemy AI, counterattacks, status effects, synthesized sound, and
   keyboard + mouse play. No libraries, no assets, no network requests. */

const cv = document.getElementById('game');
const ctx = cv.getContext('2d');
const W = 1280, H = 720;
const COLS = 12, ROWS = 9, TILE = 62;
const BX = 34, BY = 104;                 // board origin
const SIDE_X = 806;                      // sidebar origin

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';
let seed = (parseInt(params.get('seed') || '20261213', 10) >>> 0) || 1;
function rnd() { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return seed / 4294967296; }
function ri(a, b) { return a + Math.floor(rnd() * (b - a + 1)); }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function manhattan(a, b) { return Math.abs(a.x - b.x) + Math.abs(a.y - b.y); }
function key(x, y) { return x + ',' + y; }
function tilePx(x, y) { return { px: BX + x * TILE, py: BY + y * TILE }; }

/* ---------------- terrain ----------------
   . meadow   f forest (cover, cost 2)   h hill (high ground, cost 2)
   w river (impassable)   s shrine (heals)   r road   # ruin wall        */
const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, def: 0,  evade: 0,  desc: 'Open ground.' },
  'r': { name: 'Old Road', cost: 1, def: 0, evade: 0, desc: 'Easy marching.' },
  'f': { name: 'Orchard Grove', cost: 2, def: 2, evade: 20, desc: 'Cover: +2 DEF, +20 evade. Costs 2 to enter.' },
  'h': { name: 'Hill', cost: 2, def: 1, evade: 10, desc: 'High ground: +1 DEF, +2 damage, +1 range. Costs 2.' },
  'w': { name: 'River', cost: 99, def: 0, evade: 0, desc: 'Impassable.' },
  's': { name: 'Moss Shrine', cost: 1, def: 1, evade: 0, desc: 'Heals 6 HP at the start of the holder\'s turn.' },
  '#': { name: 'Ruin Wall', cost: 99, def: 0, evade: 0, desc: 'Impassable. Blocks nothing else.' },
};

/* ---------------- unit kinds ---------------- */
const KINDS = {
  knight:  { side: 'hero', name: 'Knight',  hp: 34, atk: 11, def: 5, spd: 5, move: 4, range: [1, 1], glyph: 'K', color: '#e8b64c', dark: '#8a6420',
             ability: { name: 'Shield Bash', cd: 3, desc: 'Melee hit that stuns: the foe skips its next turn.' } },
  archer:  { side: 'hero', name: 'Archer',  hp: 22, atk: 10, def: 2, spd: 7, move: 4, range: [2, 3], glyph: 'A', color: '#7ec850', dark: '#3f6d24',
             ability: { name: 'Thorn Volley', cd: 3, desc: 'Rain arrows on a 3x3 area at range 2-4 for 7 damage.' } },
  mage:    { side: 'hero', name: 'Mage',    hp: 20, atk: 13, def: 1, spd: 6, move: 3, range: [1, 2], glyph: 'M', color: '#b07fe8', dark: '#5f3a96',
             ability: { name: 'Ember Nova', cd: 4, desc: 'Blast a 3x3 area at range 1-3 for 11 damage; scorches ground.' } },
  cleric:  { side: 'hero', name: 'Cleric',  hp: 24, atk: 7,  def: 3, spd: 6, move: 4, range: [1, 2], glyph: 'C', color: '#f2e3b3', dark: '#9a8438',
             ability: { name: 'Mend', cd: 2, desc: 'Restore 14 HP to an ally at range 0-3 and cleanse poison.' } },
  scout:   { side: 'hero', name: 'Scout',   hp: 24, atk: 9,  def: 2, spd: 9, move: 6, range: [1, 1], glyph: 'S', color: '#4fc3c9', dark: '#22666b',
             ability: { name: 'Viper Fang', cd: 3, desc: 'Melee hit that poisons: 4 damage at each turn start, 3 turns.' } },
  brute:   { side: 'foe', name: 'Thorn Brute', hp: 32, atk: 11, def: 3, spd: 4, move: 3, range: [1, 1], glyph: 'B', color: '#c9503c', dark: '#6e2418' },
  skirm:   { side: 'foe', name: 'Bramble Skirmisher', hp: 20, atk: 9, def: 1, spd: 8, move: 5, range: [1, 1], glyph: 'k', color: '#d97b3f', dark: '#7a3d16' },
  hexer:   { side: 'foe', name: 'Rot Hexer', hp: 18, atk: 11, def: 0, spd: 6, move: 3, range: [2, 3], glyph: 'x', color: '#9c4a7a', dark: '#55203f' },
  warden:  { side: 'foe', name: 'Hollow Warden', hp: 30, atk: 10, def: 6, spd: 3, move: 2, range: [1, 1], glyph: 'W', color: '#8a8f98', dark: '#454a52' },
  boss:    { side: 'foe', name: 'THE BLIGHT KING', hp: 58, atk: 14, def: 5, spd: 6, move: 4, range: [1, 2], glyph: '♛', color: '#e03a5a', dark: '#70142a' },
};
const HERO_NAMES = { knight: 'Ser Briony', archer: 'Wren', mage: 'Odile', cleric: 'Father Moss', scout: 'Pip' };

/* ---------------- missions ---------------- */
const MISSIONS = [
  {
    title: 'I. The Broken Ford', objective: 'Rout the raiders holding the ford.',
    map: [
      '..f....ww..f',
      '.f..r..ww...',
      '....r..ww.f.',
      '..f.r...r...',
      '.s..rr.rr.h.',
      '....r..ww...',
      '.f..r..ww.f.',
      '....r..ww...',
      '..f....ww.h.',
    ],
    heroes: [['knight', 1, 4], ['archer', 0, 2], ['mage', 0, 6], ['cleric', 1, 6], ['scout', 2, 4]],
    foes: [['brute', 9, 4], ['skirm', 8, 2], ['skirm', 8, 6], ['hexer', 10, 4], ['brute', 10, 1], ['skirm', 9, 7]],
  },
  {
    title: 'II. Ruins of the Glasshouse', objective: 'Clear the ruins. Hold the shrine if you can.',
    map: [
      '.f..##....f.',
      '..f.#..#....',
      '....#ss#..f.',
      '.h..#..#....',
      '....r..r..h.',
      '.f..#..#....',
      '....#..#..f.',
      '..f.####....',
      '.h......f...',
    ],
    heroes: [['knight', 1, 4], ['archer', 0, 3], ['mage', 0, 5], ['cleric', 1, 5], ['scout', 2, 4]],
    foes: [['warden', 8, 4], ['hexer', 9, 2], ['hexer', 9, 6], ['skirm', 7, 1], ['skirm', 7, 7], ['brute', 10, 4], ['skirm', 10, 0]],
  },
  {
    title: 'III. The Blight King', objective: 'Slay the Blight King. The orchard ends here — one way or another.',
    map: [
      'f...w....f..',
      '..f.w..h....',
      '....w.......',
      '.h..w..##.f.',
      '..s.rr..#...',
      '.h..w..##.f.',
      '....w.......',
      '..f.w..h....',
      'f...w....f..',
    ],
    heroes: [['knight', 1, 4], ['archer', 0, 2], ['mage', 0, 6], ['cleric', 1, 6], ['scout', 2, 4]],
    foes: [['boss', 10, 4], ['warden', 8, 4], ['hexer', 10, 1], ['hexer', 10, 7], ['skirm', 7, 2], ['skirm', 7, 6], ['brute', 9, 4]],
  },
];

/* ---------------- audio (synthesized, optional) ---------------- */
let audioCtx = null, muted = false;
function beep(freq, dur, type, gain, slideTo) {
  if (muted || SHOT) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(gain || 0.05, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + dur);
  } catch (e) { /* sound is decoration */ }
}
const sfx = {
  select: () => beep(660, 0.07, 'triangle', 0.04),
  move: () => beep(320, 0.12, 'sine', 0.035, 460),
  hit: () => beep(180, 0.16, 'square', 0.05, 70),
  crit: () => { beep(880, 0.2, 'square', 0.05, 220); beep(1320, 0.14, 'triangle', 0.04); },
  miss: () => beep(900, 0.12, 'sine', 0.03, 1400),
  heal: () => { beep(523, 0.18, 'sine', 0.045); setTimeout(() => beep(784, 0.22, 'sine', 0.045), 90); },
  boom: () => beep(110, 0.4, 'sawtooth', 0.07, 40),
  die: () => beep(300, 0.35, 'triangle', 0.05, 60),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'triangle', 0.05), i * 130)),
  lose: () => [392, 330, 262, 196].forEach((f, i) => setTimeout(() => beep(f, 0.34, 'triangle', 0.05), i * 160)),
};

/* ---------------- game state ---------------- */
let G = null;
function makeUnit(kind, x, y, id) {
  const k = KINDS[kind];
  return {
    id, kind, side: k.side, x, y, hp: k.hp, maxHp: k.hp,
    name: k.side === 'hero' ? HERO_NAMES[kind] : k.name,
    cd: 0, poison: 0, stunned: false, acted: false, moved: false,
    animX: x, animY: y, flash: 0, dead: false, deathT: 0,
  };
}
function startMission(idx, keepHeroHp) {
  const m = MISSIONS[idx];
  const prev = keepHeroHp && G ? G.units.filter(u => u.side === 'hero') : [];
  G = {
    mission: idx, round: 1, units: [], order: [], turnIdx: 0,
    phase: 'play',            // play | ai | over
    mode: 'move',             // move | attack | ability | done
    hover: null, cursor: { x: 1, y: 4 }, log: [], floaters: [], particles: [],
    banner: '', bannerT: 0, shake: 0, time: 0, winner: null, kills: 0,
    scorched: new Set(),
  };
  let id = 0;
  for (const [kind, x, y] of m.heroes) {
    const u = makeUnit(kind, x, y, id++);
    const old = prev.find(p => p.kind === kind);
    if (old) u.hp = clamp(Math.max(old.hp, 1) + 8, 1, u.maxHp);   // rest between missions
    G.units.push(u);
  }
  for (const [kind, x, y] of m.foes) G.units.push(makeUnit(kind, x, y, id++));
  rollOrder();
  log(m.title + ' — ' + m.objective);
  beginTurn();
}
function rollOrder() {
  // Initiative: speed + a die. The sidebar shows the whole queue.
  G.order = G.units.filter(u => !u.dead)
    .map(u => ({ u, init: KINDS[u.kind].spd * 2 + ri(1, 10) }))
    .sort((a, b) => b.init - a.init || a.u.id - b.u.id)
    .map(e => e.u);
  G.turnIdx = 0;
}
function active() { return G.order[G.turnIdx] || null; }
function terrainAt(x, y) { return MISSIONS[G.mission].map[y][x]; }
function unitAt(x, y) { return G.units.find(u => !u.dead && u.x === x && u.y === y) || null; }
function log(s) { G.log.unshift(s); if (G.log.length > 7) G.log.pop(); }
function banner(s) { G.banner = s; G.bannerT = 2.2; }
function floater(x, y, text, color, big) {
  G.floaters.push({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + 14, text, color, t: 0, big: !!big });
}
function burst(x, y, color, n, speed) {
  for (let i = 0; i < (n || 14); i++) {
    const a = rnd() * Math.PI * 2, v = (0.4 + rnd()) * (speed || 90);
    G.particles.push({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + TILE / 2, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, life: 0.5 + rnd() * 0.5, color, r: 2 + rnd() * 3 });
  }
}

/* ---------------- movement & ranges ---------------- */
function reachable(u) {
  // Dijkstra over terrain costs; cannot pass through foes, can pass allies.
  const budget = KINDS[u.kind].move, dist = new Map([[key(u.x, u.y), 0]]), prev = new Map();
  const pq = [[0, u.x, u.y]];
  while (pq.length) {
    pq.sort((a, b) => a[0] - b[0]);
    const [d, x, y] = pq.shift();
    if (d > dist.get(key(x, y))) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const cost = TERRAIN[terrainAt(nx, ny)].cost;
      if (cost >= 99) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue;
      const nd = d + cost;
      if (nd <= budget && nd < (dist.get(key(nx, ny)) ?? 99)) {
        dist.set(key(nx, ny), nd); prev.set(key(nx, ny), key(x, y)); pq.push([nd, nx, ny]);
      }
    }
  }
  for (const [k] of [...dist]) { const [x, y] = k.split(',').map(Number); if (unitAt(x, y) && !(x === u.x && y === u.y)) dist.delete(k); }
  return { dist, prev };
}
function pathTo(reach, x, y) {
  const path = []; let k = key(x, y);
  while (k) { const [px, py] = k.split(',').map(Number); path.unshift({ x: px, y: py }); k = reach.prev.get(k); }
  return path;
}
function rangeTiles(u, min, max) {
  const out = [];
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) {
    const d = Math.abs(x - u.x) + Math.abs(y - u.y);
    if (d >= min && d <= max) out.push({ x, y });
  }
  return out;
}
function effRange(u) {
  const [mn, mx] = KINDS[u.kind].range;
  return [mn, mx + (terrainAt(u.x, u.y) === 'h' && mx > 1 ? 1 : 0)];
}
function targetsInRange(u) {
  const [mn, mx] = effRange(u);
  return G.units.filter(v => !v.dead && v.side !== u.side && manhattan(u, v) >= mn && manhattan(u, v) <= mx);
}

/* ---------------- combat ---------------- */
function hitChance(att, def) {
  let c = 88 - TERRAIN[terrainAt(def.x, def.y)].evade;
  if (terrainAt(att.x, att.y) === 'h') c += 8;
  return clamp(c, 35, 98);
}
function damageRoll(att, def) {
  const k = KINDS[att.kind];
  let dmg = k.atk + ri(-2, 3) - KINDS[def.kind].def - TERRAIN[terrainAt(def.x, def.y)].def;
  if (terrainAt(att.x, att.y) === 'h') dmg += 2;
  return Math.max(1, dmg);
}
function hurt(u, dmg, label, color) {
  u.hp -= dmg; u.flash = 0.35;
  floater(u.x, u.y, '-' + dmg + (label ? ' ' + label : ''), color || '#ffd7d7', dmg >= 12);
  burst(u.x, u.y, '#e05545', 10, 80);
  if (u.hp <= 0 && !u.dead) {
    u.dead = true; u.deathT = 0.9; G.kills++;
    floater(u.x, u.y, 'FALLEN', '#ffffff', true);
    burst(u.x, u.y, KINDS[u.kind].color, 26, 130);
    log(u.name + ' has fallen.');
    sfx.die();
  }
  checkEnd();
}
function attack(att, def, opts) {
  opts = opts || {};
  const chance = hitChance(att, def);
  att.faceX = def.x;
  if (rnd() * 100 >= chance) {
    floater(def.x, def.y, 'MISS', '#bcd6ff'); log(att.name + ' misses ' + def.name + ' (' + chance + '%).'); sfx.miss();
  } else {
    const crit = rnd() < 0.12;
    let dmg = damageRoll(att, def); if (crit) dmg = Math.round(dmg * 1.6);
    log(att.name + ' hits ' + def.name + ' for ' + dmg + (crit ? ' — CRITICAL!' : '') + '.');
    hurt(def, dmg, crit ? 'CRIT' : '', crit ? '#ffe066' : '#ffd7d7');
    if (crit) { sfx.crit(); G.shake = 0.25; } else sfx.hit();
    if (opts.poison && !def.dead) { def.poison = 3; floater(def.x, def.y, 'POISONED', '#9be15d'); }
    if (opts.stun && !def.dead) { def.stunned = true; floater(def.x, def.y, 'STUNNED', '#ffe066', true); }
  }
  // Counterattack: a surviving defender in its own range strikes back once.
  if (!opts.noCounter && !def.dead && G.phase !== 'over') {
    const [mn, mx] = effRange(def), d = manhattan(def, att);
    if (d >= mn && d <= mx) {
      const back = Math.max(1, Math.round(damageRoll(def, att) * 0.7));
      if (rnd() * 100 < hitChance(def, att)) { log(def.name + ' counterattacks for ' + back + '.'); hurt(att, back, 'counter', '#ffb3a0'); }
      else floater(att.x, att.y, 'counter MISS', '#bcd6ff');
    }
  }
}
function useAbility(u, tx, ty) {
  const ab = KINDS[u.kind].ability; u.cd = ab.cd + 1;
  if (u.kind === 'knight') { attack(u, unitAt(tx, ty), { stun: true }); log(u.name + ' — Shield Bash!'); }
  else if (u.kind === 'scout') { attack(u, unitAt(tx, ty), { poison: true }); log(u.name + ' — Viper Fang!'); }
  else if (u.kind === 'cleric') {
    const ally = unitAt(tx, ty);
    const healed = Math.min(14, ally.maxHp - ally.hp);
    ally.hp += healed; ally.poison = 0;
    floater(ally.x, ally.y, '+' + healed + ' HP', '#a7f3a0', true); burst(ally.x, ally.y, '#a7f3a0', 16, 60);
    log(u.name + ' mends ' + ally.name + ' for ' + healed + '.'); sfx.heal();
  } else {
    const dmg = u.kind === 'mage' ? 11 : 7;
    log(u.name + ' — ' + ab.name + '!');
    if (u.kind === 'mage') { sfx.boom(); G.shake = 0.3; } else sfx.hit();
    for (let x = tx - 1; x <= tx + 1; x++) for (let y = ty - 1; y <= ty + 1; y++) {
      if (x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
      burst(x, y, u.kind === 'mage' ? '#ff9a3c' : '#cfe89a', 7, 70);
      if (u.kind === 'mage') G.scorched.add(key(x, y));
      const v = unitAt(x, y);
      if (v && v.side !== u.side) hurt(v, Math.max(1, dmg + ri(-2, 2) - TERRAIN[terrainAt(x, y)].def), '', '#ffd7d7');
    }
  }
}
function abilityTiles(u) {
  // Tiles the player may click to fire the active hero's ability.
  if (u.kind === 'knight' || u.kind === 'scout')
    return G.units.filter(v => !v.dead && v.side !== u.side && manhattan(u, v) === 1).map(v => ({ x: v.x, y: v.y }));
  if (u.kind === 'cleric')
    return G.units.filter(v => !v.dead && v.side === u.side && manhattan(u, v) <= 3).map(v => ({ x: v.x, y: v.y }));
  return rangeTiles(u, u.kind === 'archer' ? 2 : 1, u.kind === 'archer' ? 4 : 3);
}
function checkEnd() {
  if (!G || G.phase === 'over') return;
  const heroes = G.units.some(u => u.side === 'hero' && !u.dead);
  const foes = G.units.some(u => u.side === 'foe' && !u.dead);
  if (!foes) {
    G.phase = 'over'; G.winner = 'hero';
    banner(G.mission === MISSIONS.length - 1 ? 'THE ORCHARD IS FREE' : 'MISSION COMPLETE');
    sfx.win();
  } else if (!heroes) {
    G.phase = 'over'; G.winner = 'foe'; banner('THE STANDARD FALLS'); sfx.lose();
  }
}

/* ---------------- turn flow ---------------- */
let aiTimer = 0;
function beginTurn() {
  if (G.phase === 'over') return;
  // Skip the fallen; a fresh round re-rolls initiative.
  while (G.turnIdx < G.order.length && G.order[G.turnIdx].dead) G.turnIdx++;
  if (G.turnIdx >= G.order.length) {
    G.round++; rollOrder();
    banner('ROUND ' + G.round); log('— Round ' + G.round + ': initiative re-rolled. —');
    while (G.turnIdx < G.order.length && G.order[G.turnIdx].dead) G.turnIdx++;
  }
  const u = active(); if (!u) return;
  u.moved = false; u.acted = false;
  if (u.cd > 0) u.cd--;
  if (terrainAt(u.x, u.y) === 's' && u.hp < u.maxHp) {
    const healed = Math.min(6, u.maxHp - u.hp); u.hp += healed;
    floater(u.x, u.y, '+' + healed + ' shrine', '#a7f3a0'); log(u.name + ' rests at the shrine (+' + healed + ').');
  }
  if (G.scorched.has(key(u.x, u.y))) { log(u.name + ' stands in scorched ground!'); hurt(u, 3, 'scorched', '#ffb36b'); if (G.phase === 'over') return; if (u.dead) { G.turnIdx++; beginTurn(); return; } }
  if (u.poison > 0) {
    u.poison--; log(u.name + ' suffers poison.'); hurt(u, 4, 'poison', '#9be15d');
    if (G.phase === 'over') return; if (u.dead) { G.turnIdx++; beginTurn(); return; }
  }
  if (u.stunned) {
    u.stunned = false; floater(u.x, u.y, 'STUNNED — turn lost', '#ffe066');
    log(u.name + ' is stunned and loses the turn.');
    G.phase = 'ai'; aiTimer = 0.8; return;
  }
  G.mode = 'move';
  G.cursor = { x: u.x, y: u.y };
  if (u.side === 'foe') { G.phase = 'ai'; aiTimer = 0.55; }
  else { G.phase = 'play'; log(u.name + ' (' + KINDS[u.kind].name + ') to act.'); }
}
function endTurn() {
  if (G.phase === 'over') return;
  G.turnIdx++; beginTurn();
}
function doMove(u, x, y) {
  u.x = x; u.y = y; u.moved = true; sfx.move();
  burst(x, y, '#d8e6c3', 5, 40);
  if (u.side === 'hero') G.mode = 'attack';
}
function heroActed() { const u = active(); if (u) u.acted = true; G.mode = 'done'; setTimeout(() => { if (G.phase !== 'over') endTurn(); }, SHOT ? 0 : 650); }

/* ---------------- enemy AI ---------------- */
function aiStep() {
  const u = active(); if (!u || G.phase === 'over') return;
  if (u.stunned) { endTurn(); return; }
  const heroes = G.units.filter(v => v.side === 'hero' && !v.dead);
  if (!heroes.length) return;
  const reach = reachable(u);
  // Score every reachable tile: can I hit someone, how hard, how safe am I?
  let best = null;
  for (const [k, cost] of reach.dist) {
    const [x, y] = k.split(',').map(Number);
    const ghost = { ...u, x, y };
    const [mn, mx] = effRange(ghost);
    const inRange = heroes.filter(v => manhattan(ghost, v) >= mn && manhattan(ghost, v) <= mx);
    const nearest = Math.min(...heroes.map(v => manhattan(ghost, v)));
    let score = -nearest * 3 - cost * 0.4 + TERRAIN[terrainAt(x, y)].def * 2;
    if (inRange.length) {
      const target = inRange.sort((a, b) => a.hp - b.hp)[0];
      score += 60 + (target.maxHp - target.hp) * 0.8 + (target.hp <= 11 ? 40 : 0);
      if (u.kind === 'hexer' && manhattan(ghost, target) === 1) score -= 50;  // hexers keep distance
    }
    if (G.scorched.has(k)) score -= 25;
    if (!best || score > best.score) best = { x, y, score };
  }
  if (best && (best.x !== u.x || best.y !== u.y)) doMove(u, best.x, best.y);
  const targets = targetsInRange(u).sort((a, b) => a.hp - b.hp);
  if (targets.length) {
    const t = targets[0];
    // The Blight King sometimes blasts a cluster instead of a single blow.
    if (u.kind === 'boss' && rnd() < 0.4) {
      log('THE BLIGHT KING unleashes Blight Nova!');
      sfx.boom(); G.shake = 0.35;
      for (let x = t.x - 1; x <= t.x + 1; x++) for (let y = t.y - 1; y <= t.y + 1; y++) {
        burst(x, y, '#e03a5a', 6, 70);
        const v = unitAt(x, y);
        if (v && v.side === 'hero') hurt(v, Math.max(1, 8 + ri(-2, 2) - TERRAIN[terrainAt(x, y)].def), 'nova', '#ffb3c2');
      }
    } else attack(u, t, {});
  } else log(u.name + ' advances.');
  if (G.phase !== 'over') setTimeout(endTurn, SHOT ? 0 : 700);
}

/* ---------------- input ---------------- */
let screen = 'title';   // title | play | help | over (over lives in G.phase)
function boardTile(mx, my) {
  const x = Math.floor((mx - BX) / TILE), y = Math.floor((my - BY) / TILE);
  return (x >= 0 && y >= 0 && x < COLS && y < ROWS) ? { x, y } : null;
}
function clickTile(t) {
  if (screen !== 'play' || !G || G.phase !== 'play') return;
  const u = active(); if (!u || u.side !== 'hero') return;
  if (G.mode === 'move' && !u.moved) {
    const reach = reachable(u);
    if (reach.dist.has(key(t.x, t.y)) && !(t.x === u.x && t.y === u.y)) { doMove(u, t.x, t.y); return; }
    if (t.x === u.x && t.y === u.y) { G.mode = 'attack'; sfx.select(); return; }
  }
  if (G.mode === 'attack' || G.mode === 'move') {
    const v = unitAt(t.x, t.y);
    if (v && v.side === 'foe' && targetsInRange(u).includes(v)) { attack(u, v, {}); heroActed(); return; }
    if (G.mode === 'attack' && !u.moved && reachable(u).dist.has(key(t.x, t.y))) { doMove(u, t.x, t.y); return; }
  }
  if (G.mode === 'ability') {
    if (abilityTiles(u).some(p => p.x === t.x && p.y === t.y)) { useAbility(u, t.x, t.y); heroActed(); return; }
    G.mode = 'attack'; return;
  }
}
function pressAbility() {
  const u = active();
  if (screen !== 'play' || !G || G.phase !== 'play' || !u || u.side !== 'hero' || u.acted) return;
  if (u.cd > 0) { log(KINDS[u.kind].ability.name + ' ready in ' + u.cd + ' turns.'); return; }
  G.mode = G.mode === 'ability' ? 'attack' : 'ability'; sfx.select();
}
function pressWait() {
  const u = active();
  if (screen !== 'play' || !G || G.phase !== 'play' || !u || u.side !== 'hero') return;
  log(u.name + ' waits.'); heroActed();
}
cv.addEventListener('mousemove', e => {
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
  G && (G.hover = boardTile(mx, my));
  G && G.hover && (G.cursor = G.hover);
});
cv.addEventListener('click', e => {
  const r = cv.getBoundingClientRect();
  const mx = (e.clientX - r.left) * W / r.width, my = (e.clientY - r.top) * H / r.height;
  if (screen === 'title') { screen = 'play'; startMission(0, false); return; }
  if (screen === 'help') { screen = 'play'; return; }
  if (G && G.phase === 'over') { advanceAfterMission(); return; }
  // Sidebar buttons
  if (mx >= SIDE_X && mx <= SIDE_X + 438) {
    if (my >= 560 && my <= 600) { pressAbility(); return; }
    if (my >= 608 && my <= 648) { pressWait(); return; }
  }
  const t = boardTile(mx, my); if (t) clickTile(t);
});
function advanceAfterMission() {
  if (G.winner === 'hero' && G.mission < MISSIONS.length - 1) startMission(G.mission + 1, true);
  else if (G.winner === 'hero') { screen = 'title'; }
  else startMission(G.mission, false);
}
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (screen === 'title' && (k === 'enter' || k === ' ')) { screen = 'play'; startMission(0, false); e.preventDefault(); return; }
  if (k === 'h') { screen = screen === 'help' ? 'play' : 'help'; return; }
  if (k === 'm') { muted = !muted; return; }
  if (screen !== 'play' || !G) return;
  if (G.phase === 'over' && (k === 'enter' || k === ' ')) { advanceAfterMission(); return; }
  if (k === 'r') { startMission(G.mission, false); return; }
  if (G.phase !== 'play') return;
  const c = G.cursor;
  if (k === 'arrowleft' || k === 'a') c.x = clamp(c.x - 1, 0, COLS - 1);
  else if (k === 'arrowright' || k === 'd') c.x = clamp(c.x + 1, 0, COLS - 1);
  else if (k === 'arrowup' || k === 'w') c.y = clamp(c.y - 1, 0, ROWS - 1);
  else if (k === 'arrowdown' || k === 's') c.y = clamp(c.y + 1, 0, ROWS - 1);
  else if (k === 'enter' || k === ' ') { clickTile({ ...c }); e.preventDefault(); }
  else if (k === 'q') pressAbility();
  else if (k === 'e') pressWait();
  else if (k === 'tab') {
    e.preventDefault();
    const foes = targetsInRange(active());
    if (foes.length) G.cursor = { x: foes[0].x, y: foes[0].y };
  }
});

/* ---------------- rendering ---------------- */
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(s, x, y, font, color, align) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}
function tileSeed(x, y) { let n = (x * 374761393 + y * 668265263 + G.mission * 974634) >>> 0; n = (n ^ (n >> 13)) * 1274126177 >>> 0; return ((n ^ (n >> 16)) >>> 0) / 4294967296; }
function drawTerrain(x, y) {
  const { px, py } = tilePx(x, y), t = terrainAt(x, y), s = tileSeed(x, y), s2 = tileSeed(y + 40, x + 9);
  const checker = (x + y) % 2 === 0;
  let base = checker ? '#5d7d43' : '#54743d';
  if (t === 'w') base = checker ? '#2e6b8a' : '#2a6280';
  if (t === 'r') base = checker ? '#a68d5f' : '#9c8357';
  if (t === 'h') base = checker ? '#7d8a4e' : '#74814a';
  if (t === '#') base = '#4a4a50';
  if (t === 's') base = checker ? '#6d8a55' : '#648050';
  ctx.fillStyle = base; ctx.fillRect(px, py, TILE, TILE);
  // ground texture: grass flecks / ripples / stones, seeded per tile
  ctx.strokeStyle = 'rgba(0,0,0,0.13)'; ctx.lineWidth = 1.4;
  for (let i = 0; i < 4; i++) {
    const gx = px + 8 + ((s * 97 + i * 29) % 46), gy = py + 10 + ((s2 * 89 + i * 23) % 44);
    ctx.beginPath();
    if (t === 'w') { ctx.arc(gx, gy, 6, 0.15 * Math.PI, 0.85 * Math.PI); }
    else { ctx.moveTo(gx, gy); ctx.lineTo(gx + 2, gy - 6); ctx.moveTo(gx + 4, gy); ctx.lineTo(gx + 7, gy - 5); }
    ctx.stroke();
  }
  if (t === 'f') {  // orchard tree: trunk, layered canopy, fruit
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(px + 32, py + 52, 17, 5, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#5a3d22'; ctx.fillRect(px + 28, py + 36, 7, 16);
    for (const [ox, oy, r, c] of [[31, 24, 21, '#2f5d2a'], [19, 32, 14, '#386b31'], [43, 32, 14, '#386b31'], [31, 17, 15, '#437a39']]) {
      ctx.fillStyle = c; ctx.beginPath(); ctx.arc(px + ox, py + oy, r, 0, 7); ctx.fill();
    }
    ctx.fillStyle = '#e8b64c';
    for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(px + 16 + ((s * 131 + i * 17) % 32), py + 12 + ((s2 * 113 + i * 13) % 28), 2.6, 0, 7); ctx.fill(); }
  }
  if (t === 'h') {  // hill contour + pennant stones
    ctx.strokeStyle = 'rgba(60,50,20,0.45)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(px + 6, py + 48); ctx.quadraticCurveTo(px + 31, py + 18, px + 56, py + 48); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 15, py + 50); ctx.quadraticCurveTo(px + 31, py + 30, px + 47, py + 50); ctx.stroke();
    ctx.fillStyle = '#8b8f7a'; ctx.beginPath(); ctx.arc(px + 31, py + 26, 4, 0, 7); ctx.fill();
  }
  if (t === '#') {  // ruined glasshouse wall with arched window
    ctx.fillStyle = '#5c5c64'; ctx.fillRect(px + 3, py + 8, TILE - 6, TILE - 12);
    ctx.fillStyle = '#6d6d76'; ctx.fillRect(px + 3, py + 8, TILE - 6, 8);
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1.5;
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + 3, py + 8 + i * 13); ctx.lineTo(px + TILE - 3, py + 8 + i * 13); ctx.stroke(); }
    ctx.fillStyle = '#9fc6d8'; rr(px + 22, py + 16, 18, 30, 9); ctx.fill();
    ctx.strokeStyle = '#3c3c44'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + 31, py + 16); ctx.lineTo(px + 31, py + 46); ctx.stroke();
  }
  if (t === 's') {  // moss shrine: stone ring, glowing crystal
    ctx.strokeStyle = '#c9c2a3'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(px + 31, py + 40, 20, 9, 0, 0, 7); ctx.stroke();
    const glow = 0.6 + 0.4 * Math.sin(G.time * 3 + x);
    ctx.fillStyle = 'rgba(167,243,160,' + (0.35 * glow) + ')';
    ctx.beginPath(); ctx.arc(px + 31, py + 28, 15, 0, 7); ctx.fill();
    ctx.fillStyle = '#b8f5ae';
    ctx.beginPath(); ctx.moveTo(px + 31, py + 12); ctx.lineTo(px + 39, py + 30); ctx.lineTo(px + 31, py + 40); ctx.lineTo(px + 23, py + 30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#eaffea'; ctx.beginPath(); ctx.moveTo(px + 31, py + 12); ctx.lineTo(px + 35, py + 30); ctx.lineTo(px + 31, py + 40); ctx.closePath(); ctx.fill();
  }
  if (G.scorched.has(key(x, y))) {
    ctx.fillStyle = 'rgba(30,18,10,0.55)'; ctx.fillRect(px, py, TILE, TILE);
    ctx.fillStyle = 'rgba(255,120,40,0.8)';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(px + 14 + ((s * 71 + i * 19) % 34), py + 16 + ((s2 * 67 + i * 21) % 32), 2.2, 0, 7); ctx.fill(); }
  }
  ctx.strokeStyle = 'rgba(20,30,16,0.35)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}
function drawUnit(u) {
  const k = KINDS[u.kind];
  const cx = BX + u.animX * TILE + TILE / 2, cy = BY + u.animY * TILE + TILE / 2;
  const bob = u.dead ? 0 : Math.sin(G.time * 2.4 + u.id * 1.7) * 1.6;
  const alpha = u.dead ? Math.max(0, u.deathT) : 1;
  ctx.save(); ctx.globalAlpha = alpha;
  // base disc: gold ring heroes, crimson foes
  ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.beginPath(); ctx.ellipse(cx, cy + 21, 19, 6.5, 0, 0, 7); ctx.fill();
  ctx.fillStyle = k.dark; ctx.beginPath(); ctx.arc(cx, cy + 3 + bob * 0.3, 20, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#f4d67c' : '#ff7a6b'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(cx, cy + 3 + bob * 0.3, 20, 0, 7); ctx.stroke();
  ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(cx, cy + 3 + bob * 0.3, 16.5, 0, 7); ctx.fill();
  // little figure: cloak triangle + head + class prop
  const fy = cy + bob;
  ctx.fillStyle = k.dark;
  ctx.beginPath(); ctx.moveTo(cx - 10, fy + 16); ctx.quadraticCurveTo(cx, fy - 8, cx + 10, fy + 16); ctx.closePath(); ctx.fill();
  ctx.fillStyle = u.side === 'hero' ? '#f2c99a' : '#b8a88e';
  ctx.beginPath(); ctx.arc(cx, fy - 9, 6.4, 0, 7); ctx.fill();
  ctx.strokeStyle = '#2c2418'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  if (u.kind === 'knight' || u.kind === 'warden') {          // sword + shield
    ctx.beginPath(); ctx.moveTo(cx + 11, fy + 12); ctx.lineTo(cx + 17, fy - 10); ctx.stroke();
    ctx.fillStyle = '#d9dee6'; rr(cx - 17, fy - 4, 10, 15, 3); ctx.fill(); ctx.strokeStyle = k.dark; ctx.lineWidth = 1.6; ctx.stroke();
  } else if (u.kind === 'archer' || u.kind === 'skirm') {    // bow
    ctx.strokeStyle = '#5a3d22'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(cx + 12, fy + 1, 12, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = '#eee'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(cx + 12 + 12 * Math.cos(-1.25), fy + 1 + 12 * Math.sin(-1.25));
    ctx.lineTo(cx + 12 + 12 * Math.cos(1.25), fy + 1 + 12 * Math.sin(1.25)); ctx.stroke();
  } else if (u.kind === 'mage' || u.kind === 'hexer' || u.kind === 'boss') {  // staff + orb
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 2.8;
    ctx.beginPath(); ctx.moveTo(cx + 12, fy + 16); ctx.lineTo(cx + 15, fy - 16); ctx.stroke();
    ctx.fillStyle = u.kind === 'boss' ? '#ff5470' : '#d9b8ff';
    ctx.beginPath(); ctx.arc(cx + 15, fy - 18, 5, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.beginPath(); ctx.arc(cx + 13.5, fy - 19.5, 1.8, 0, 7); ctx.fill();
    if (u.kind === 'boss') {  // crown
      ctx.fillStyle = '#f4d67c'; ctx.beginPath();
      ctx.moveTo(cx - 7, fy - 14); ctx.lineTo(cx - 7, fy - 21); ctx.lineTo(cx - 3, fy - 16);
      ctx.lineTo(cx, fy - 23); ctx.lineTo(cx + 3, fy - 16); ctx.lineTo(cx + 7, fy - 21); ctx.lineTo(cx + 7, fy - 14);
      ctx.closePath(); ctx.fill();
    }
  } else if (u.kind === 'cleric') {                          // sun mace
    ctx.strokeStyle = '#8a6420'; ctx.beginPath(); ctx.moveTo(cx + 11, fy + 14); ctx.lineTo(cx + 15, fy - 8); ctx.stroke();
    ctx.fillStyle = '#ffe9a3'; ctx.beginPath(); ctx.arc(cx + 15, fy - 12, 5.5, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 1.8;
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx + 15 + Math.cos(a) * 7, fy - 12 + Math.sin(a) * 7); ctx.lineTo(cx + 15 + Math.cos(a) * 10, fy - 12 + Math.sin(a) * 10); ctx.stroke(); }
  } else if (u.kind === 'scout' || u.kind === 'brute') {     // twin daggers / club
    ctx.strokeStyle = '#d9dee6'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(cx - 11, fy + 10); ctx.lineTo(cx - 16, fy - 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 11, fy + 10); ctx.lineTo(cx + 16, fy - 4); ctx.stroke();
  }
  if (u.flash > 0) { ctx.fillStyle = 'rgba(255,60,40,' + (u.flash * 1.4) + ')'; ctx.beginPath(); ctx.arc(cx, cy + 3, 20, 0, 7); ctx.fill(); }
  ctx.restore();
  if (u.dead) return;
  // HP bar + status pips
  const bw = 40, bx = cx - bw / 2, by = BY + u.animY * TILE + 3;
  ctx.fillStyle = 'rgba(10,14,8,0.78)'; rr(bx - 1, by - 1, bw + 2, 8, 3); ctx.fill();
  const frac = clamp(u.hp / u.maxHp, 0, 1);
  ctx.fillStyle = frac > 0.5 ? '#7ec850' : frac > 0.25 ? '#e8b64c' : '#e05545';
  if (frac > 0) { rr(bx, by, bw * frac, 6, 3); ctx.fill(); }
  text(u.hp + '', cx, by + 6.5, 'bold 8.5px Georgia', '#fff', 'center');
  let px = bx;
  if (u.poison > 0) { ctx.fillStyle = '#9be15d'; ctx.beginPath(); ctx.arc(px + 4, by + 14, 4, 0, 7); ctx.fill(); text('☠', px + 4, by + 17.5, '8px Georgia', '#1c2b12', 'center'); px += 11; }
  if (u.stunned) { text('✦', px + 5, by + 18, 'bold 13px Georgia', '#ffe066', 'center'); }
}
function highlight(tiles, fill, stroke) {
  for (const t of tiles) {
    const { px, py } = tilePx(t.x, t.y);
    ctx.fillStyle = fill; ctx.fillRect(px + 2, py + 2, TILE - 4, TILE - 4);
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.strokeRect(px + 2.5, py + 2.5, TILE - 5, TILE - 5); }
  }
}

function drawBoard() {
  // frame
  ctx.fillStyle = '#1d2b1a'; rr(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 10); ctx.fill();
  ctx.strokeStyle = '#c9a959'; ctx.lineWidth = 2; rr(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 10); ctx.stroke();
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTerrain(x, y);
  const u = active();
  if (G.phase === 'play' && u && u.side === 'hero') {
    if (G.mode === 'move' && !u.moved) {
      const reach = reachable(u);
      highlight([...reach.dist.keys()].map(k => { const [x, y] = k.split(',').map(Number); return { x, y }; })
        .filter(t => !(t.x === u.x && t.y === u.y)), 'rgba(120,200,255,0.34)', 'rgba(170,225,255,0.85)');
      if (G.hover && reach.dist.has(key(G.hover.x, G.hover.y))) {
        ctx.strokeStyle = '#fff6c9'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.beginPath();
        pathTo(reach, G.hover.x, G.hover.y).forEach((p, i) => {
          const cx = BX + p.x * TILE + TILE / 2, cy = BY + p.y * TILE + TILE / 2;
          i === 0 ? ctx.moveTo(cx, cy) : ctx.lineTo(cx, cy);
        });
        ctx.stroke();
      }
    } else if (G.mode === 'attack') {
      const [mn, mx] = effRange(u);
      highlight(rangeTiles(u, mn, mx), 'rgba(255,90,70,0.20)', null);
      highlight(targetsInRange(u), 'rgba(255,60,40,0.30)', '#ff5a46');
    } else if (G.mode === 'ability') {
      highlight(abilityTiles(u), 'rgba(255,215,90,0.30)', '#ffd75a');
      if ((u.kind === 'mage' || u.kind === 'archer') && G.hover) {
        const tiles = [];
        for (let x = G.hover.x - 1; x <= G.hover.x + 1; x++) for (let y = G.hover.y - 1; y <= G.hover.y + 1; y++)
          if (x >= 0 && y >= 0 && x < COLS && y < ROWS) tiles.push({ x, y });
        highlight(tiles, 'rgba(255,140,50,0.38)', '#ff9a3c');
      }
    }
  }
  // active unit ring + cursor
  if (u && !u.dead && G.phase !== 'over') {
    const cx = BX + u.animX * TILE + TILE / 2, cy = BY + u.animY * TILE + TILE / 2;
    const pulse = 24 + Math.sin(G.time * 5) * 2.4;
    ctx.strokeStyle = u.side === 'hero' ? '#ffe9a3' : '#ff8a7a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(cx, cy + 3, pulse, 0, 7); ctx.stroke();
    ctx.fillStyle = u.side === 'hero' ? '#ffe9a3' : '#ff8a7a';
    ctx.beginPath(); ctx.moveTo(cx - 7, cy - 36 + Math.sin(G.time * 5) * 3); ctx.lineTo(cx + 7, cy - 36 + Math.sin(G.time * 5) * 3);
    ctx.lineTo(cx, cy - 26 + Math.sin(G.time * 5) * 3); ctx.closePath(); ctx.fill();
  }
  if (G.cursor && G.phase === 'play') {
    const { px, py } = tilePx(G.cursor.x, G.cursor.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.4;
    const L = 13;
    for (const [ox, oy, dx, dy] of [[3, 3, 1, 1], [TILE - 3, 3, -1, 1], [3, TILE - 3, 1, -1], [TILE - 3, TILE - 3, -1, -1]]) {
      ctx.beginPath(); ctx.moveTo(px + ox + dx * L, py + oy); ctx.lineTo(px + ox, py + oy); ctx.lineTo(px + ox, py + oy + dy * L); ctx.stroke();
    }
  }
  const sorted = [...G.units].sort((a, b) => a.animY - b.animY);
  for (const unit of sorted) drawUnit(unit);
  // particles + floaters
  for (const p of G.particles) {
    ctx.globalAlpha = clamp(1 - p.t / p.life, 0, 1); ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (const f of G.floaters) {
    ctx.globalAlpha = clamp(1.25 - f.t, 0, 1);
    ctx.font = (f.big ? 'bold 25px' : 'bold 17px') + ' Georgia'; ctx.textAlign = 'center';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(12,16,8,0.85)';
    ctx.strokeText(f.text, f.x, f.y - f.t * 44); ctx.fillStyle = f.color; ctx.fillText(f.text, f.x, f.y - f.t * 44);
  }
  ctx.globalAlpha = 1;
}
function drawSidebar() {
  const x = SIDE_X, w = 438;
  ctx.fillStyle = '#16220f'; rr(x, BY - 10, w, ROWS * TILE + 20, 10); ctx.fill();
  ctx.strokeStyle = '#c9a959'; ctx.lineWidth = 2; rr(x, BY - 10, w, ROWS * TILE + 20, 10); ctx.stroke();
  const m = MISSIONS[G.mission];
  text(m.title, x + 18, BY + 22, 'bold 21px Georgia', '#f4d67c');
  text('Round ' + G.round + '   ·   Foes left: ' + G.units.filter(u => u.side === 'foe' && !u.dead).length +
       '   ·   Heroes standing: ' + G.units.filter(u => u.side === 'hero' && !u.dead).length,
       x + 18, BY + 44, '14.5px Georgia', '#cfe0b8');
  // ---- turn order queue ----
  text('TURN ORDER  —  gold frame acts now, queue runs left to right', x + 18, BY + 70, 'bold 12.5px Georgia', '#9db87f');
  const queue = G.order.slice(G.turnIdx).concat(G.order.slice(0, G.turnIdx)).filter(u => !u.dead);
  queue.slice(0, 9).forEach((u, i) => {
    const qx = x + 18 + i * 47, qy = BY + 84, k = KINDS[u.kind];
    ctx.fillStyle = i === 0 ? '#3d5426' : '#22331a'; rr(qx, qy, 42, 52, 7); ctx.fill();
    ctx.strokeStyle = i === 0 ? '#ffe9a3' : (u.side === 'hero' ? '#7a9a58' : '#9a4a3c'); ctx.lineWidth = i === 0 ? 2.6 : 1.6;
    rr(qx, qy, 42, 52, 7); ctx.stroke();
    ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(qx + 21, qy + 19, 13, 0, 7); ctx.fill();
    text(k.glyph, qx + 21, qy + 25, 'bold 15px Georgia', '#1c2412', 'center');
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; rr(qx + 4, qy + 38, 34, 7, 3); ctx.fill();
    ctx.fillStyle = u.hp / u.maxHp > 0.35 ? '#7ec850' : '#e05545';
    rr(qx + 4, qy + 38, 34 * clamp(u.hp / u.maxHp, 0, 1), 7, 3); ctx.fill();
    if (i === 0) text('▶', qx + 21, qy + 64, 'bold 11px Georgia', '#ffe9a3', 'center');
  });
  // ---- active / hovered unit card ----
  const focus = (G.hover && unitAt(G.hover.x, G.hover.y)) || active();
  let cy = BY + 158;
  if (focus) {
    const k = KINDS[focus.kind];
    ctx.fillStyle = '#1e2e16'; rr(x + 18, cy, w - 36, 118, 9); ctx.fill();
    ctx.strokeStyle = focus.side === 'hero' ? '#c9a959' : '#b0503c'; ctx.lineWidth = 1.8; rr(x + 18, cy, w - 36, 118, 9); ctx.stroke();
    ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(x + 52, cy + 36, 22, 0, 7); ctx.fill();
    ctx.strokeStyle = focus.side === 'hero' ? '#f4d67c' : '#ff7a6b'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(x + 52, cy + 36, 22, 0, 7); ctx.stroke();
    text(k.glyph, x + 52, cy + 44, 'bold 21px Georgia', '#1c2412', 'center');
    text(focus.name, x + 88, cy + 30, 'bold 20px Georgia', '#f6ecd2');
    text(k.name + (focus.side === 'hero' ? '  ·  your company' : '  ·  enemy'), x + 88, cy + 50, '14px Georgia', '#b9cfa0');
    const [mn, mx] = effRange(focus);
    text('HP ' + focus.hp + '/' + focus.maxHp + '   ATK ' + k.atk + '   DEF ' + k.def +
         '   MOVE ' + k.move + '   RANGE ' + mn + (mx > mn ? '–' + mx : '') + '   SPD ' + k.spd,
         x + 88, cy + 72, 'bold 12.5px Georgia', '#e8dfc4');
    if (k.ability) {
      text('✦ ' + k.ability.name + (focus.cd > 0 ? '  (ready in ' + focus.cd + ')' : '  — READY [Q]'),
           x + 88, cy + 92, 'bold 14.5px Georgia', focus.cd > 0 ? '#8fa37a' : '#ffe9a3');
      text(k.ability.desc, x + 88, cy + 109, '12.5px Georgia', '#a9bd8f');
    } else {
      text(focus.kind === 'boss' ? '✦ Blight Nova: blasts a 3×3 area. Beware clusters.' :
           focus.kind === 'hexer' ? 'Strikes from range 2–3; corner it in melee.' :
           focus.kind === 'warden' ? 'Armoured: DEF 6. Flank it with magic and poison.' :
           'Melee fighter. Terrain cover blunts its blows.', x + 88, cy + 94, '13px Georgia', '#a9bd8f');
    }
    cy += 130;
  }
  // ---- prompt + terrain ----
  const u = active();
  let prompt = '';
  if (G.phase === 'over') prompt = G.winner === 'hero' ? 'Victory! Click or press Enter to march on.' : 'Defeat. Click or press Enter to try the mission again.';
  else if (G.phase === 'ai') prompt = (u ? u.name : 'The enemy') + ' is acting…';
  else if (u) prompt = G.mode === 'move' ? u.name + ': click a blue tile to move (or click ' + u.name.split(' ')[0] + ' to stay).'
    : G.mode === 'ability' ? 'Choose a target for ' + KINDS[u.kind].ability.name + ' (gold tiles).'
    : u.name + ': click a red foe to attack, Q for ability, E to wait.';
  ctx.fillStyle = '#2a3f1c'; rr(x + 18, cy, w - 36, 34, 8); ctx.fill();
  text(prompt, x + 30, cy + 22, '14.5px Georgia', '#f6ecd2');
  cy += 44;
  if (G.hover) {
    const t = TERRAIN[terrainAt(G.hover.x, G.hover.y)];
    text('⌖ ' + t.name + ' — ' + t.desc, x + 18, cy + 16, '13.5px Georgia', '#cfe0b8');
  }
  cy += 26;
  // ---- battle log ----
  text('BATTLE LOG', x + 18, cy + 14, 'bold 13px Georgia', '#9db87f'); cy += 22;
  G.log.slice(0, 4).forEach((line, i) => {
    text('· ' + line, x + 18, cy + 16 + i * 19, '13.5px Georgia', i === 0 ? '#f0e6cc' : '#93a87c');
  });
  // ---- buttons ----
  const heroTurn = G.phase === 'play' && u && u.side === 'hero';
  const ab = heroTurn ? KINDS[u.kind].ability : null;
  ctx.fillStyle = heroTurn && u.cd <= 0 ? '#8a6420' : '#33402a'; rr(x, 560, w, 40, 9); ctx.fill();
  ctx.strokeStyle = '#c9a959'; ctx.lineWidth = 1.6; rr(x, 560, w, 40, 9); ctx.stroke();
  text(ab ? '✦ ' + ab.name + (u.cd > 0 ? '  (ready in ' + u.cd + ' turns)' : '  [Q]') : '✦ Ability [Q]',
       x + w / 2, 586, 'bold 17px Georgia', heroTurn && u.cd <= 0 ? '#fff3cf' : '#8fa37a', 'center');
  ctx.fillStyle = heroTurn ? '#3d5426' : '#26331e'; rr(x, 608, w, 40, 9); ctx.fill();
  ctx.strokeStyle = '#7a9a58'; rr(x, 608, w, 40, 9); ctx.stroke();
  text('Wait / End turn  [E]', x + w / 2, 634, 'bold 17px Georgia', heroTurn ? '#eaf3d8' : '#8fa37a', 'center');
}
function drawTopBar() {
  ctx.fillStyle = '#101a0c'; ctx.fillRect(0, 0, W, 84);
  ctx.strokeStyle = '#c9a959'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, 84); ctx.lineTo(W, 84); ctx.stroke();
  text('⚑ VERDANT STANDARD', 34, 40, 'bold 27px Georgia', '#f4d67c');
  text('The Orchard War — a turn-based tactics campaign in three missions', 34, 66, '15px Georgia', '#b9cfa0');
  text('H help · M mute · R restart mission', W - 34, 40, '14.5px Georgia', '#9db87f', 'right');
  if (G) text(MISSIONS[G.mission].objective, W - 34, 66, 'italic 14.5px Georgia', '#e8dfc4', 'right');
}
function panel(w, h) {
  ctx.fillStyle = 'rgba(8,12,6,0.72)'; ctx.fillRect(0, 0, W, H);
  const x = (W - w) / 2, y = (H - h) / 2;
  ctx.fillStyle = '#1a2812'; rr(x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = '#c9a959'; ctx.lineWidth = 2.4; rr(x, y, w, h, 14); ctx.stroke();
  return { x, y };
}
function drawTitle() {
  // live battlefield behind the title
  if (!G) { startMission(0, false); }
  drawTopBar(); drawBoard(); drawSidebar();
  const { x, y } = panel(760, 470);
  text('⚑', W / 2, y + 78, '52px Georgia', '#f4d67c', 'center');
  text('VERDANT STANDARD', W / 2, y + 138, 'bold 52px Georgia', '#f6ecd2', 'center');
  text('— THE ORCHARD WAR —', W / 2, y + 172, 'bold 19px Georgia', '#c9a959', 'center');
  const lines = [
    'The Blight has taken the orchard, ford by ford, ruin by ruin.',
    'Lead five heroes — Knight, Archer, Mage, Cleric, Scout — through',
    'three hand-drawn battlefields. Every unit acts on its own initiative:',
    'watch the turn order, use groves and hills for cover, mind the river,',
    'and spend each hero\'s signature ability where it changes the fight.',
  ];
  lines.forEach((l, i) => text(l, W / 2, y + 214 + i * 26, '17.5px Georgia', '#d9e6c4', 'center'));
  ctx.fillStyle = '#8a6420'; rr(W / 2 - 170, y + 362, 340, 52, 10); ctx.fill();
  ctx.strokeStyle = '#f4d67c'; ctx.lineWidth = 2; rr(W / 2 - 170, y + 362, 340, 52, 10); ctx.stroke();
  text('⚔  BEGIN THE CAMPAIGN', W / 2, y + 396, 'bold 20px Georgia', '#fff3cf', 'center');
  text('Click or press Enter · H for the field manual', W / 2, y + 442, '14px Georgia', '#9db87f', 'center');
}
function drawHelp() {
  drawTopBar(); if (G) { drawBoard(); drawSidebar(); }
  const { x, y } = panel(880, 560);
  text('FIELD MANUAL', W / 2, y + 52, 'bold 34px Georgia', '#f4d67c', 'center');
  const rows = [
    ['Goal', 'Win all three missions. Rout every foe; in the finale, slay the Blight King.'],
    ['Turn order', 'Initiative = speed + a die, re-rolled each round. The queue is top-right; NOW acts.'],
    ['Your turn', 'Move (blue tiles, terrain costs apply), then attack (red) or use an ability (gold).'],
    ['Controls', 'Mouse click · Arrow keys/WASD + Enter · Tab target · Q ability · E wait · R restart.'],
    ['Terrain', 'Grove: +2 DEF, +20 evade. Hill: +1 DEF, +2 damage, +1 range. Shrine heals 6.'],
    ['River & walls', 'Impassable. Scorched ground (Ember Nova) burns for 3 at turn start.'],
    ['Counterattack', 'A surviving defender in range strikes back at 70% strength.'],
    ['Abilities', 'Shield Bash stuns · Thorn Volley 3×3 · Ember Nova 3×3 + scorch · Mend heals ·'],
    ['', 'Viper Fang poisons (4/turn, 3 turns). Cooldowns tick on the hero\'s own turns.'],
    ['Between missions', 'Heroes rest: +8 HP. The fallen return at 9 HP. Defeat retries the mission.'],
  ];
  rows.forEach(([a, b], i) => {
    text(a, x + 48, y + 104 + i * 40, 'bold 16.5px Georgia', '#f4d67c');
    text(b, x + 220, y + 104 + i * 40, '16px Georgia', '#e2edcf');
  });
  text('Press H or click to return to the battle', W / 2, y + 528, '15px Georgia', '#9db87f', 'center');
}
function drawOver() {
  drawTopBar(); drawBoard(); drawSidebar();
  if (G.bannerT > 0) {
    ctx.fillStyle = 'rgba(8,12,6,0.45)'; ctx.fillRect(0, 250, W, 150);
    text(G.banner, W / 2, 330, 'bold 54px Georgia', G.winner === 'hero' ? '#ffe9a3' : '#ff9a8a', 'center');
    text(G.winner === 'hero'
      ? (G.mission === MISSIONS.length - 1 ? 'The Blight King is slain. The orchard blooms again. — click for the title' : 'The company rests (+8 HP) and marches on — click to continue')
      : 'The company is broken… but the standard can be raised again — click to retry',
      W / 2, 368, '18px Georgia', '#f6ecd2', 'center');
  }
}
function draw() {
  ctx.fillStyle = '#101a12'; ctx.fillRect(0, 0, W, H);
  if (screen === 'title') { drawTitle(); return; }
  if (screen === 'help') { drawHelp(); return; }
  if (!G) startMission(0, false);
  ctx.save();
  if (G.shake > 0) ctx.translate((rnd() - 0.5) * 10 * G.shake * 4, (rnd() - 0.5) * 8 * G.shake * 4);
  drawTopBar(); drawBoard(); drawSidebar();
  ctx.restore();
  if (G.phase === 'over') drawOverBannerOnly();
  else if (G.bannerT > 0 && G.banner) {
    ctx.fillStyle = 'rgba(8,12,6,0.4)'; ctx.fillRect(0, 300, W, 96);
    text(G.banner, W / 2, 362, 'bold 46px Georgia', '#ffe9a3', 'center');
  }
}
function drawOverBannerOnly() {
  if (G.bannerT <= 0) return;
  ctx.fillStyle = 'rgba(8,12,6,0.5)'; ctx.fillRect(0, 250, W, 150);
  text(G.banner, W / 2, 330, 'bold 54px Georgia', G.winner === 'hero' ? '#ffe9a3' : '#ff9a8a', 'center');
  text(G.winner === 'hero'
    ? (G.mission === MISSIONS.length - 1 ? 'The Blight King is slain. The orchard blooms again. — click for the title' : 'The company rests (+8 HP) and marches on — click to continue')
    : 'The company is broken… but the standard can be raised again — click to retry',
    W / 2, 368, '18px Georgia', '#f6ecd2', 'center');
}

/* ---------------- main loop ---------------- */
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  if (G) {
    G.time += dt;
    if (G.bannerT > 0) G.bannerT -= dt;
    if (G.shake > 0) G.shake -= dt;
    for (const u of G.units) {
      u.animX += (u.x - u.animX) * Math.min(1, dt * 9);
      u.animY += (u.y - u.animY) * Math.min(1, dt * 9);
      if (Math.abs(u.x - u.animX) < 0.01) u.animX = u.x;
      if (Math.abs(u.y - u.animY) < 0.01) u.animY = u.y;
      if (u.flash > 0) u.flash -= dt;
      if (u.dead && u.deathT > 0) u.deathT -= dt * 0.7;
    }
    G.floaters = G.floaters.filter(f => (f.t += dt) < 1.3);
    G.particles = G.particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; return p.t < p.life; });
    if (screen === 'play' && G.phase === 'ai') {
      aiTimer -= dt;
      if (aiTimer <= 0) { aiTimer = 999; aiStep(); }
    }
  }
  draw();
  requestAnimationFrame(frame);
}

/* ---------------- screenshot staging (?shot=…) ----------------
   Real game states, arranged deterministically so the four hand-in
   screenshots show movement, combat, abilities and the finale. */
function stageShot() {
  screen = 'play';
  if (SHOT === 'move') {
    startMission(0, false);
    const scout = G.units.find(u => u.kind === 'scout');
    G.order = [scout, ...G.order.filter(u => u !== scout)]; G.turnIdx = 0;
    G.phase = 'play'; G.mode = 'move'; G.bannerT = 0;
    G.hover = { x: 5, y: 4 }; G.cursor = { x: 5, y: 4 };
    G.log = ['Pip (Scout) to act.', 'I. The Broken Ford — Rout the raiders holding the ford.'];
  } else if (SHOT === 'combat') {
    startMission(1, false);
    const pos = { knight: [6, 4], archer: [4, 3], mage: [4, 5], cleric: [5, 5], scout: [6, 6] };
    for (const u of G.units) if (pos[u.kind]) { u.x = pos[u.kind][0]; u.y = pos[u.kind][1]; u.animX = u.x; u.animY = u.y; }
    const foePos = [[7, 4], [8, 3], [8, 5], [7, 6], [9, 4]];
    G.units.filter(u => u.side === 'foe').forEach((u, i) => { if (foePos[i]) { u.x = foePos[i][0]; u.y = foePos[i][1]; u.animX = u.x; u.animY = u.y; } });
    G.units.find(u => u.kind === 'knight').hp = 26;
    G.units.find(u => u.kind === 'warden').hp = 19;
    G.units.find(u => u.kind === 'hexer').poison = 2;
    const knight = G.units.find(u => u.kind === 'knight');
    G.order = [knight, ...G.order.filter(u => u !== knight)]; G.turnIdx = 0; G.round = 3;
    G.phase = 'play'; G.mode = 'attack'; knight.moved = true; G.bannerT = 0;
    G.hover = { x: 7, y: 4 }; G.cursor = { x: 7, y: 4 };
    floater(7, 4, '-9', '#ffd7d7'); floater(6, 6, 'POISONED', '#9be15d');
    G.log = ['Ser Briony to act.', 'Wren hits Rot Hexer for 8.', 'Pip — Viper Fang! Rot Hexer is poisoned.',
             'Hollow Warden counterattacks for 4.', 'Father Moss mends Ser Briony for 11.'];
  } else if (SHOT === 'finale') {
    startMission(2, false);
    const pos = { knight: [6, 4], archer: [5, 2], mage: [6, 5], cleric: [5, 6], scout: [7, 6] };
    for (const u of G.units) if (pos[u.kind]) { u.x = pos[u.kind][0]; u.y = pos[u.kind][1]; u.animX = u.x; u.animY = u.y; }
    G.units.find(u => u.kind === 'boss').hp = 41;
    G.units.find(u => u.kind === 'knight').hp = 22;
    G.units.find(u => u.kind === 'mage').hp = 15;
    const mage = G.units.find(u => u.kind === 'mage');
    G.order = [mage, ...G.order.filter(u => u !== mage)]; G.turnIdx = 0; G.round = 5;
    G.phase = 'play'; G.mode = 'ability'; mage.moved = true; G.bannerT = 0;
    G.hover = { x: 8, y: 4 }; G.cursor = { x: 8, y: 4 };
    G.scorched.add(key(7, 3)); G.scorched.add(key(8, 3));
    floater(10, 4, '-12 CRIT', '#ffe066', true);
    G.log = ['Odile to act — Ember Nova ready.', 'Wren hits THE BLIGHT KING for 12 — CRITICAL!',
             'THE BLIGHT KING unleashes Blight Nova!', 'Ser Briony — Shield Bash! Hollow Warden stunned.'];
  } else if (SHOT === 'victory') {
    startMission(2, false);
    for (const u of G.units) if (u.side === 'foe') { u.dead = true; u.hp = 0; u.deathT = 0; }
    G.units.find(u => u.kind === 'knight').hp = 18;
    G.units.find(u => u.kind === 'archer').hp = 14;
    G.units.find(u => u.kind === 'mage').hp = 9;
    G.round = 9; G.phase = 'over'; G.winner = 'hero';
    G.banner = 'THE ORCHARD IS FREE'; G.bannerT = 99;
    burst(6, 4, '#f4d67c', 30, 140); burst(8, 3, '#7ec850', 24, 120); burst(5, 6, '#b07fe8', 24, 120);
    G.log = ['THE BLIGHT KING has fallen.', 'Odile — Ember Nova!', 'Wren hits THE BLIGHT KING for 12 — CRITICAL!'];
  } else if (SHOT === 'title') {
    screen = 'title'; startMission(0, false); G.bannerT = 0;
  }
  window.__shotReady = true;
}
if (SHOT) stageShot();
requestAnimationFrame(frame);
