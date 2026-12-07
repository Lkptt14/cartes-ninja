'use strict';
/* =========================================================
   CARTES NINJA — simulation (autoritaire, tourne chez l'hôte)
   ========================================================= */
const W = 1280, H = 720, GROUND = 640, STEP = 1 / 60;
const GRAV = 2600, MOVE = 400, JUMP = 1000, DJUMP = 900, MAXHP = 100;
const PW = 18, PH = 100; // demi-largeur et hauteur de la hitbox
const PLATFORMS = [{ x: 130, y: 475, w: 260 }, { x: 890, y: 475, w: 260 }, { x: 510, y: 325, w: 260 }];

const SUITS = {
  coeur:   { name: 'Cœur',    color: '#ff3d63', dark: '#7a1029', theme: 'vol de vie' },
  trefle:  { name: 'Trèfle',  color: '#38e07b', dark: '#0f5a2c', theme: 'contrôle' },
  pique:   { name: 'Pique',   color: '#b08cff', dark: '#3a1f78', theme: 'assassin' },
  carreau: { name: 'Carreau', color: '#ffa630', dark: '#7a4206', theme: 'explosif' },
};
const SUIT_KEYS = ['coeur', 'trefle', 'pique', 'carreau'];

// bits d'entrée
const K = { LEFT: 0, RIGHT: 1, UP: 2, DOWN: 3, SPACE: 4, C2: 5, C3: 6, C4: 7, C5: 8, C6: 9,
  LUCKY: 10, BOOM: 11, PARRY: 12, DASH: 13, J: 14, Q: 15, KING: 16, ACE: 17 };
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'V', 'D', 'R', 'A'];
const SLOT = { LUCKY: 5, BOOM: 6, PARRY: 7, DASH: 8, V: 9, D: 10, R: 11, A: 12 };
// temps de recharge (s). Parade : se tient jusqu'à 2 s, recharge proportionnelle (max 8 s).
const CDMAX = [2, 2, 2, 2, 2, 1, 5, 10, 5, 6, 10, 14, 16];
const CARD_NAMES = { V: 'Valet', D: 'Dame', R: 'Roi', A: 'As', J: 'Joker' };

const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const bit = (m, k) => (m >> k) & 1;

function makePlayer(i, suit) {
  return {
    idx: i, suit, x: i === 0 ? 300 : W - 300, y: GROUND, vx: 0, vy: 0, face: i === 0 ? 1 : -1,
    hp: MAXHP, onGround: true, jumps: 0, rp: 0, arm: 0,
    cd: new Array(13).fill(0), lucky: 0, luckyCard: '', luckyShow: 0,
    throwT: 0, hitT: 0, parryT: 0, parryFlash: 0, dashT: 0, inv: 0, slashT: 0, koT: 0,
    root: 0, boundT: 0, slow: 0, slowF: 1, invert: 0, shield: 0, crit: 0, hidden: 0, charge: 0,
    parryUsed: 0, pullT: 0, clone: 0, cx: 0, cy: 0, rapid: 0, dropT: 0, boomOut: 0, lie: 0,
  };
}

function newGame(s0, s1) {
  return { t: 0, ph: 'cd', pt: 3, p: [makePlayer(0, s0), makePlayer(1, s1)], pr: [], z: [], win: -1, ev: [], nid: 1 };
}

function emit(s, e) { s.ev.push(e); }

/* ---------------- boucle de simulation ---------------- */
function step(s, inp, dt) {
  s.t += dt;
  if (s.ph === 'cd') { s.pt -= dt; if (s.pt <= 0) { s.ph = 'fight'; emit(s, { e: 'go' }); } }
  else if (s.ph === 'ko') { s.pt -= dt; if (s.pt <= 0) s.ph = 'over'; }
  for (let i = 0; i < 2; i++) updatePlayer(s, s.p[i], s.p[1 - i], inp[i] || { h: 0, p: 0 }, dt);
  updateProjectiles(s, dt);
  updateZones(s, dt);
  if (s.dummy) { const d = s.p[1]; if (s.t - (d.lastHit || 0) > 2.5) d.hp = Math.min(MAXHP, d.hp + 40 * dt); }
  if (s.ph === 'fight') {
    const d0 = s.p[0].hp <= 0, d1 = s.p[1].hp <= 0;
    if (d0 || d1) { s.ph = 'ko'; s.pt = 2.4; s.win = d0 && d1 ? -2 : (d0 ? 1 : 0); emit(s, { e: 'ko' }); }
  }
}

const PARRY_MAX = 2, PARRY_CD = 8, PARRY_CD_MIN = 1.5;
function endParry(p) { if (p.parryT > 0 || p.parryUsed > 0) { p.cd[SLOT.PARRY] = Math.max(PARRY_CD_MIN, PARRY_CD * Math.min(1, p.parryUsed / PARRY_MAX)); } p.parryT = 0; p.parryUsed = 0; }
const TIMERS = ['throwT', 'hitT', 'parryFlash', 'dashT', 'inv', 'root', 'boundT', 'slow', 'invert',
  'shield', 'crit', 'luckyShow', 'clone', 'slashT', 'rapid', 'dropT', 'pullT'];

function updatePlayer(s, p, o, inp, dt) {
  for (const k of TIMERS) if (p[k] > 0) p[k] = Math.max(0, p[k] - dt);
  for (let i = 0; i < 13; i++) if (i !== SLOT.LUCKY && p.cd[i] > 0 && !(i === SLOT.BOOM && p.boomOut)) p.cd[i] = Math.max(0, p.cd[i] - dt);
  if (p.hp <= 0) p.koT += dt;

  if (p.hidden > 0) { p.hidden -= dt; if (p.hidden <= 0) { p.hidden = 0; kingStrike(s, p, o); } }
  if (p.charge > 0) { p.charge -= dt; if (p.charge <= 0) { p.charge = 0; fireLaser(s, p, o); } }

  const alive = p.hp > 0, active = alive && s.ph === 'fight';
  const h = active ? inp.h : 0, pr = active ? inp.p : 0;
  let L = bit(h, K.LEFT), R = bit(h, K.RIGHT);
  if (p.invert > 0) { const t = L; L = R; R = t; }
  const busy = p.hidden > 0 || p.charge > 0;
  const rooted = p.root > 0 || busy || !alive;
  // s'allonger : maintenir ↓ au sol (les cartes passent au-dessus)
  const wantLie = alive && p.onGround && bit(h, K.DOWN) && !busy;
  p.lie = clamp(p.lie + (wantLie ? 1 : -1) * dt * 9, 0, 1);
  const lying = p.lie > 0.5;
  const spd = MOVE * (p.slow > 0 ? p.slowF : 1) * (lying ? 0.3 : 1) * (p.crit > 0 ? 1.3 : 1);
  const target = rooted ? 0 : (R - L) * spd;
  const acc = p.onGround ? 4200 : 2400;
  if (p.dashT <= 0 && p.pullT <= 0) p.vx += clamp(target - p.vx, -acc * dt, acc * dt);

  if (!rooted && bit(pr, K.UP)) {
    if (p.onGround && bit(h, K.DOWN) && p.y < GROUND - 1) { p.dropT = 0.25; p.onGround = false; p.lie = 0; } // ↓ + ↑ : descendre
    else if (p.onGround) { p.vy = -JUMP; p.onGround = false; p.jumps = 1; p.lie = 0; emit(s, { e: 'jump', x: p.x, y: p.y }); }
    else if (p.jumps < 2) { p.vy = -DJUMP; p.jumps = 2; emit(s, { e: 'djump', x: p.x, y: p.y, c: p.suit }); }
  }
  if (!p.onGround && bit(h, K.DOWN) && p.vy > -200) p.vy += 1800 * dt;

  // parade : active tant que la touche est maintenue (2 s max)
  if (p.parryT > 0) {
    p.parryT -= dt; p.parryUsed += dt;
    if (!(active && bit(h, K.PARRY)) || p.parryT <= 0 || busy) endParry(p);
  }
  if (!busy && alive) p.face = o.x >= p.x ? 1 : -1;
  if (active && !busy) actions(s, p, o, h, pr, L, R);

  // physique
  const prevY = p.y, wasGround = p.onGround;
  if (p.hidden <= 0) {
    p.vy += GRAV * dt;
    if (p.charge > 0 && p.vy > 0) p.vy *= 0.85; // flotte un peu en chargeant
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  if (p.x < 24) { p.x = 24; if (p.vx < 0) p.vx = 0; }
  if (p.x > W - 24) { p.x = W - 24; if (p.vx > 0) p.vx = 0; }
  if (p.y < -300) { p.y = -300; p.vy = Math.max(0, p.vy); }
  p.onGround = false;
  if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.onGround = true; }
  else if (p.vy >= 0 && p.dropT <= 0) {
    for (const pl of PLATFORMS) {
      if (p.x > pl.x - 6 && p.x < pl.x + pl.w + 6 && prevY <= pl.y + 1 && p.y >= pl.y) { p.y = pl.y; p.vy = 0; p.onGround = true; break; }
    }
  }
  if (p.onGround) { if (!wasGround && p.hidden <= 0) emit(s, { e: 'land', x: p.x, y: p.y }); p.jumps = 0; }
  if (p.onGround && Math.abs(p.vx) > 30) p.rp += Math.abs(p.vx) * dt * 0.032;
  if (p.clone > 0) {
    const tx = p.x - p.face * 70, ty = p.y, k = Math.min(1, dt * 9);
    p.cx += (tx - p.cx) * k; p.cy += (ty - p.cy) * k;
  }
}

function actions(s, p, o, h, pr, L, R) {
  // Dash ninja : utilisable même en parade ou immobilisé (sauf lianes)
  if (bit(pr, K.DASH) && p.cd[SLOT.DASH] <= 0 && p.boundT <= 0) {
    const dir = (R - L) || p.face;
    const ox = p.x;
    p.x = clamp(p.x + dir * 240, 24, W - 24);
    p.inv = 0.4; p.dashT = 0.18; p.vy = Math.min(p.vy, 0) * 0.2; p.vx = dir * 220; p.root = 0;
    p.cd[SLOT.DASH] = CDMAX[SLOT.DASH];
    emit(s, { e: 'dash', x: ox, y: p.y, x2: p.x, c: p.suit });
  }
  if (bit(h, K.PARRY) && p.cd[SLOT.PARRY] <= 0 && p.parryT <= 0) {
    p.parryT = PARRY_MAX; p.parryUsed = 0;
    emit(s, { e: 'parryOn', x: p.x, y: p.y - 55 });
  }
  if (p.parryT > 0) return; // en parade : pas de lancer

  const simple = [K.C2, K.C3, K.C4, K.C5, K.C6];
  for (let i = 0; i < 5; i++) if (bit(pr, simple[i]) && p.cd[i] <= 0) throwSimple(s, p, i);
  if (bit(h, K.SPACE) && (bit(pr, K.SPACE) || p.rapid <= 0)) {
    for (let i = 0; i < 5; i++) if (p.cd[i] <= 0) { throwSimple(s, p, i); p.rapid = 0.13; break; }
  }
  if (bit(pr, K.LUCKY) && !p.lucky) {
    p.lucky = 1; p.cd[SLOT.LUCKY] = 1;
    const card = Math.random() < 0.1 ? 'J' : ['V', 'D', 'R', 'A'][Math.floor(Math.random() * 4)];
    p.luckyCard = card; p.luckyShow = 2;
    emit(s, { e: 'lucky', i: p.idx, card, x: p.x, y: p.y - 140, c: p.suit });
    cast(s, p, o, card);
  }
  if (bit(pr, K.BOOM) && p.cd[SLOT.BOOM] <= 0 && !p.boomOut) {
    const q = spawn(s, p, { type: 'boom', rank: '8', spd: 1150, dmg: 7, r: 17, life: 5 }, false);
    q.dir = p.face; p.boomOut = 1; p.cd[SLOT.BOOM] = CDMAX[SLOT.BOOM];
    p.throwT = 0.2; p.arm ^= 1;
    emit(s, { e: 'throw', x: p.x, y: p.y - 62, big: 1 });
  }
  const sp = [[K.J, 'V', SLOT.V], [K.Q, 'D', SLOT.D], [K.KING, 'R', SLOT.R], [K.ACE, 'A', SLOT.A]];
  for (const [k, c, sl] of sp) {
    if (bit(pr, k) && p.cd[sl] <= 0 && p.hidden <= 0 && p.charge <= 0) { p.cd[sl] = CDMAX[sl]; cast(s, p, o, c); }
  }
}

function spawn(s, p, o, clonable, ang = 0) {
  const mk = (x, y, mult) => {
    const q = {
      id: s.nid++, type: o.type, o: p.idx, suit: p.suit, rank: o.rank || '',
      x: x + p.face * 28, y: y - (p.lie > 0.5 ? 18 : 62), vx: Math.cos(ang) * o.spd * p.face, vy: Math.sin(ang) * o.spd,
      r: o.r || 12, dmg: o.dmg * mult, life: o.life || 2, age: 0, pierce: o.pierce || 0,
      hits: 0, ht: 0, drill: 0, back: 0, hitOut: 0, hitBack: 0, dir: p.face, cl: 0,
    };
    s.pr.push(q); return q;
  };
  const a = mk(p.x, p.y, 1);
  if (clonable && p.clone > 0) { const c = mk(p.cx, p.cy, 0.6); c.cl = 1; }
  return a;
}

function throwSimple(s, p, i) {
  p.cd[i] = CDMAX[i]; p.throwT = 0.2; p.arm ^= 1;
  spawn(s, p, { type: 'card', rank: RANKS[i], spd: 950, dmg: 4, r: 13 }, true);
  emit(s, { e: 'throw', x: p.x + p.face * 28, y: p.y - 62 });
}

/* ---------------- les cartes spéciales ---------------- */
function cast(s, p, o, c) {
  const su = p.suit, f = p.face;
  p.throwT = 0.24; p.arm ^= 1;
  emit(s, { e: 'cast', x: p.x, y: p.y - 60, c: su, card: c });
  if (c === 'J') emit(s, { e: 'joker', c: su, i: p.idx });

  if (su === 'coeur') {
    if (c === 'V') spawn(s, p, { type: 'steal', rank: 'V', spd: 820, dmg: 8, r: 14 }, true);
    else if (c === 'D') { p.shield = 4; emit(s, { e: 'shield', x: p.x, y: p.y - 50 }); }
    else if (c === 'R') s.z.push({ id: s.nid++, type: 'hrain', o: p.idx, x: o.x, y: GROUND, w: 300, life: 3, age: 0, tick: 0.25 });
    else if (c === 'A') spawn(s, p, { type: 'cupid', rank: 'A', spd: 1150, dmg: 5, r: 11 }, true);
    else spawn(s, p, { type: 'jheart', spd: 380, dmg: MAXHP / 2, r: 46, life: 6, pierce: 1 }, false);
  } else if (su === 'trefle') {
    if (c === 'V') spawn(s, p, { type: 'vine', rank: 'V', spd: 950, dmg: 6, r: 14, life: 1.1 }, false);          // liane-grappin
    else if (c === 'D') { for (const a of [-0.2, 0, 0.2]) spawn(s, p, { type: 'hclover', rank: 'D', spd: 720, dmg: 4, r: 13, life: 2.2 }, false, a); } // rafale de trèfles
    else if (c === 'R') {                                                                                           // séisme de racines
      const q = spawn(s, p, { type: 'quake', rank: 'R', spd: 780, dmg: 14, r: 26, life: 3 }, false);
      q.y = p.onGround ? p.y : surfaceBelow(p.x, p.y); q.vy = 0; q.x = p.x + f * 30;
      emit(s, { e: 'quake', x: p.x, y: q.y });
    } else if (c === 'A') { p.crit = 4; emit(s, { e: 'crit', x: p.x, y: p.y - 130 }); }
    else s.z.push({ id: s.nid++, type: 'vines', o: p.idx, x: o.x, y: GROUND, life: 2.6, age: 0, st: 0, caught: 0 });
  } else if (su === 'pique') {
    if (c === 'V') spawn(s, p, { type: 'pierce', rank: 'V', spd: 900, dmg: 4, r: 13 }, true);
    else if (c === 'D') { p.clone = 3; p.cx = p.x - f * 70; p.cy = p.y; emit(s, { e: 'clone', x: p.cx, y: p.y - 50 }); }
    else if (c === 'R') { p.hidden = 0.45; p.vx = 0; p.vy = 0; emit(s, { e: 'vanish', x: p.x, y: p.y - 50 }); }
    else if (c === 'A') spawn(s, p, { type: 'blade', rank: 'A', spd: 1300, dmg: 11, r: 14, pierce: 1 }, true);
    else s.z.push({ id: s.nid++, type: 'bigspade', o: p.idx, x: o.x, y: GROUND, life: 1.7, age: 0, st: 0 });
  } else { // carreau
    if (c === 'V') spawn(s, p, { type: 'gem', rank: 'V', spd: 800, dmg: 5, r: 14, life: 0.75 }, true);
    else if (c === 'D') { for (const a of [-0.32, -0.16, 0, 0.16, 0.32]) spawn(s, p, { type: 'dcard', rank: 'D', spd: 850, dmg: 4, r: 12 }, true, a); }
    else if (c === 'R') { const q = spawn(s, p, { type: 'bigdia', rank: 'R', spd: 0, dmg: 10, r: 34, life: 4.5 }, false); q.vx = f * 620; q.vy = -380; }
    else if (c === 'A') { p.charge = 0.8; emit(s, { e: 'charge', x: p.x, y: p.y - 60 }); }
    else s.z.push({ id: s.nid++, type: 'tornado', o: p.idx, x: o.x, y: GROUND, life: 2.6, age: 0, tick: 0.25 });
  }
}

function kingStrike(s, p, o) {
  const side = Math.sign(o.x - p.x) || 1;
  let nx = o.x + side * 60;
  if (nx < 24 || nx > W - 24) nx = o.x - side * 60;
  p.x = clamp(nx, 24, W - 24); p.y = o.y; p.vx = 0; p.vy = 0;
  p.face = o.x >= p.x ? 1 : -1; p.slashT = 0.32; p.inv = 0.15;
  emit(s, { e: 'appear', x: p.x, y: p.y - 50, c: p.suit });
  if (Math.abs(o.y - p.y) < 130) hurt(s, o, 14, p, { sp: 1, kb: p.face * 520, up: -380 });
}

function fireLaser(s, p, o) {
  const y = p.y - 62, x0 = p.x + p.face * 30;
  let x1 = p.face > 0 ? W + 20 : -20;
  for (const z of s.z) {
    if (z.type !== 'wall' || z.o === p.idx || y < z.y - 250 || y > z.y) continue;
    if (p.face > 0 && z.x > x0 && z.x - 18 < x1) x1 = z.x - 18;
    if (p.face < 0 && z.x < x0 && z.x + 18 > x1) x1 = z.x + 18;
  }
  s.z.push({ id: s.nid++, type: 'laser', o: p.idx, x: x0, x2: x1, y, life: 0.4, age: 0 });
  emit(s, { e: 'laser', x: x0, y, x2: x1, c: p.suit });
  const lo = Math.min(x0, x1), hi = Math.max(x0, x1);
  if (o.x + PW > lo && o.x - PW < hi && y > o.y - hb(o) - 14 && y < o.y + 14) hurt(s, o, 22, p, { sp: 1, kb: p.face * 650, up: -250 });
  p.throwT = 0.35; p.vx = -p.face * 260;
}

/* ---------------- dégâts / soins ---------------- */
function hurt(s, t, amt, src, o) {
  o = o || {};
  if (t.hp <= 0 || t.inv > 0 || t.hidden > 0) return 'miss';
  if (t.parryT > 0 && !o.pierce) { t.parryFlash = 0.22; emit(s, { e: 'parry', x: t.x + t.face * 24, y: t.y - 60, q: o.quiet ? 1 : 0 }); return 'parry'; }
  if (t.shield > 0 && !o.pierce) { t.shield = 0; emit(s, { e: 'shieldpop', x: t.x, y: t.y - 50 }); return 'absorb'; }
  const crit = src && src.crit > 0;
  const d = amt * (crit ? 2 : 1);
  t.hp = Math.max(s.dummy && t.idx === 1 ? 1 : 0, t.hp - d); t.hitT = 0.22; t.lastHit = s.t;
  if (o.kb) t.vx += o.kb;
  if (o.up) { t.vy = Math.min(t.vy, o.up); t.onGround = false; }
  emit(s, { e: 'hit', x: t.x, y: t.y - (t.lie > 0.5 ? 20 : 60), d, cr: crit ? 1 : 0, c: src ? src.suit : '', j: o.joker ? 1 : 0, sp: o.sp ? 1 : 0 });
  return 'hit';
}

function heal(s, p, a) {
  if (p.hp <= 0) return;
  p.hp = Math.min(MAXHP, p.hp + a);
  emit(s, { e: 'heal', x: p.x, y: p.y - 70, a });
}

function hb(p) { return p.lie > 0.5 ? 34 : PH; }
function hitsP(q, p) {
  const cx = clamp(q.x, p.x - PW, p.x + PW), cy = clamp(q.y, p.y - hb(p), p.y);
  const dx = q.x - cx, dy = q.y - cy;
  return dx * dx + dy * dy <= q.r * q.r;
}

function surfaceBelow(x, y) {
  let g = GROUND;
  for (const pl of PLATFORMS) if (x > pl.x && x < pl.x + pl.w && pl.y >= y - 1 && pl.y < g) g = pl.y;
  return g;
}
function groundBelow(x, yPrev, y) {
  if (y >= GROUND) return GROUND;
  for (const pl of PLATFORMS) if (x > pl.x && x < pl.x + pl.w && yPrev <= pl.y && y >= pl.y) return pl.y;
  return null;
}

function burst(s, q, add, n = 7) {
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.3;
    add.push({ id: s.nid++, type: 'shard', o: q.o, suit: q.suit, rank: '', x: q.x, y: q.y,
      vx: Math.cos(a) * 560, vy: Math.sin(a) * 560, r: 7, dmg: 1.3, life: 0.45, age: 0, pierce: 0,
      hits: 0, ht: 0, drill: 0, back: 0, hitOut: 0, hitBack: 0, dir: 1, cl: 0 });
  }
  emit(s, { e: 'burst', x: q.x, y: q.y, big: n > 7 ? 1 : 0 });
}

/* ---------------- projectiles ---------------- */
function updateProjectiles(s, dt) {
  const add = [];
  for (const q of s.pr) {
    if (q.dead) continue;
    q.age += dt; q.life -= dt;
    if (q.ht > 0) q.ht -= dt;
    const own = s.p[q.o], tg = s.p[1 - q.o];
    const py = q.y;
    if (q.type === 'boom') {
      if (!q.back) { q.vx = q.dir * 1150 * Math.max(0, 1 - q.age / 0.6); q.vy = 0; if (q.age >= 0.6) q.back = 1; }
      else {
        const dx = own.x - q.x, dy = (own.y - 60) - q.y, d = Math.hypot(dx, dy) || 1;
        const sp = Math.min(1300, 300 + (q.age - 0.6) * 1400);
        q.vx = dx / d * sp; q.vy = dy / d * sp;
        if (d < 34 || own.hp <= 0) q.dead = 1;
      }
    } else if (q.type === 'hclover' && q.age > 0.12) {
      const dx = tg.x - q.x, dy = (tg.y - 55) - q.y;
      const a = Math.atan2(q.vy, q.vx), want = Math.atan2(dy, dx);
      let da = want - a;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const na = a + clamp(da, -2.2 * dt, 2.2 * dt), sp = Math.hypot(q.vx, q.vy);
      q.vx = Math.cos(na) * sp; q.vy = Math.sin(na) * sp;
    } else if (q.type === 'quake') {
      // l'onde suit le sol ; si elle sort d'une plateforme, elle tombe au sol
      if (q.y < GROUND && !PLATFORMS.some(pl => q.x > pl.x && q.x < pl.x + pl.w && Math.abs(pl.y - q.y) < 2)) q.y = GROUND;
      if (q.x < 14 || q.x > W - 14) q.dead = 1;
    } else if (q.type === 'jheart') {
      const dx = tg.x - q.x, dy = (tg.y - 55) - q.y;
      const a = Math.atan2(q.vy, q.vx), want = Math.atan2(dy, dx);
      let da = want - a;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const na = a + clamp(da, -1.5 * dt, 1.5 * dt), sp = Math.hypot(q.vx, q.vy);
      q.vx = Math.cos(na) * sp; q.vy = Math.sin(na) * sp;
    } else if ((q.type === 'mine' || q.type === 'seed') && !q.landed) q.vy += 2000 * dt;
    else if (q.type === 'pierce' && q.drill > 0) q.drill -= dt;

    const slow = (q.type === 'pierce' && q.drill > 0) ? 0.12 : 1;
    if (!q.landed) { q.x += q.vx * dt * slow; q.y += q.vy * dt * slow; }

    if ((q.type === 'mine' || q.type === 'seed') && !q.landed && q.vy > 0) {
      const gy = groundBelow(q.x, py, q.y);
      if (gy !== null) {
        q.y = gy;
        if (q.type === 'mine') { q.landed = 1; q.vx = q.vy = 0; q.arm = 0; emit(s, { e: 'mineland', x: q.x, y: q.y }); }
        else {
          q.dead = 1;
          s.z.push({ id: s.nid++, type: 'bramble', o: q.o, x: q.x, y: gy, w: 260, life: 5, age: 0, tick: 0 });
          emit(s, { e: 'bramble', x: q.x, y: gy });
        }
      }
    }
    if (q.type === 'mine' && q.landed) q.arm += dt;
    if (q.type === 'bigdia') {
      if (q.x < q.r) { q.x = q.r; q.vx = Math.abs(q.vx); }
      if (q.x > W - q.r) { q.x = W - q.r; q.vx = -Math.abs(q.vx); }
      if (q.y > GROUND - q.r) { q.y = GROUND - q.r; q.vy = -Math.abs(q.vy); }
      if (q.y < q.r) { q.y = q.r; q.vy = Math.abs(q.vy); }
    }
    // murs de trèfles adverses
    for (const z of s.z) {
      if (q.dead || z.type !== 'wall' || z.o === q.o) continue;
      if (q.x + q.r > z.x - 18 && q.x - q.r < z.x + 18 && q.y + q.r > z.y - 250 && q.y - q.r < z.y) {
        if (q.type === 'jheart' || q.type === 'seed') continue;
        if (q.type === 'boom') { q.back = 1; continue; }
        if (q.type === 'mine' && q.landed) continue;
        if (q.type === 'bigdia') { q.vx = q.x < z.x ? -Math.abs(q.vx) : Math.abs(q.vx); emit(s, { e: 'block', x: q.x, y: q.y }); continue; }
        q.dead = 1; emit(s, { e: 'block', x: q.x, y: q.y });
        if (q.type === 'gem') burst(s, q, add);
      }
    }
    if (q.dead) continue;
    if (q.type === 'quake') { if (tg.hp > 0 && !q.hitDone && Math.abs(tg.x - q.x) < q.r + PW && Math.abs(tg.y - q.y) < 14) projHit(s, q, own, tg, add); }
    else if (tg.hp > 0 && hitsP(q, tg)) projHit(s, q, own, tg, add);
    if (q.dead) continue;
    if (q.life <= 0) { q.dead = 1; if (q.type === 'gem') burst(s, q, add); continue; }
    if (q.type === 'gem' && (q.x < 12 || q.x > W - 12)) { q.dead = 1; burst(s, q, add); continue; }
    if (q.type !== 'bigdia' && q.type !== 'boom' && (q.x < -80 || q.x > W + 80 || q.y > H + 80 || q.y < -500)) q.dead = 1;
  }
  for (const q of s.pr) {
    if (q.dead && q.type === 'boom' && !q.reset) { q.reset = 1; const o = s.p[q.o]; o.boomOut = 0; o.cd[SLOT.BOOM] = CDMAX[SLOT.BOOM]; }
  }
  s.pr = s.pr.filter(q => !q.dead).concat(add);
}

function projHit(s, q, own, tg, add) {
  const sp = (q.type !== 'card' && q.type !== 'shard' && q.type !== 'boom' && !q.cl) ? 1 : 0;
  const kb = Math.sign(q.vx || q.dir || 1);
  let r;
  switch (q.type) {
    case 'card': case 'dcard': case 'steal': case 'cupid': case 'blade': case 'shard':
      r = hurt(s, tg, q.dmg, own, { sp, pierce: q.pierce, kb: kb * 140 });
      if (r === 'miss') return;
      q.dead = 1;
      if (r === 'hit' && q.type === 'steal') heal(s, own, q.dmg * 0.3);
      if (r === 'hit' && q.type === 'cupid') { tg.invert = 2; emit(s, { e: 'invert', x: tg.x, y: tg.y - 130 }); }
      return;
    case 'gem':
      r = hurt(s, tg, q.dmg, own, { sp, kb: kb * 160 });
      if (r === 'miss') return;
      q.dead = 1; burst(s, q, add); return;
    case 'pierce':
      if (q.done || q.ht > 0) return;
      r = hurt(s, tg, q.dmg, own, { sp, kb: kb * 40 });
      if (r === 'miss') return;
      if (r !== 'hit') { q.dead = 1; return; }
      q.hits++; q.ht = 0.16;
      if (q.hits === 1) q.drill = 0.5;
      if (q.hits >= 3) { q.done = 1; q.drill = 0; }
      return;
    case 'boom':
      if (!q.back) {
        if (q.hitOut) return;
        r = hurt(s, tg, q.dmg, own, { sp, kb: kb * 120 });
        if (r === 'miss') return;
        if (r === 'hit') q.hitOut = 1; else { q.back = 1; q.hitOut = 2; }
      } else {
        if (q.hitBack) return;
        const both = q.hitOut === 1;
        // si les deux passages touchent : total = 2 × 7 × 1.2
        r = hurt(s, tg, both ? q.dmg * 1.4 : q.dmg, own, { sp, kb: kb * 120 });
        if (r === 'miss') return;
        q.hitBack = 1;
        if (r === 'hit' && both) emit(s, { e: 'combo', x: tg.x, y: tg.y - 150 });
      }
      return;
    case 'jheart':
      r = hurt(s, tg, q.dmg, own, { sp, pierce: 1, kb: kb * 500, up: -520, joker: 1 });
      if (r === 'miss') return;
      q.dead = 1; heal(s, own, 10); emit(s, { e: 'jboom', x: q.x, y: q.y, c: q.suit });
      return;
    case 'mine':
      if (!q.landed || q.arm < 0.5) return;
      r = hurt(s, tg, q.dmg, own, { sp,});
      if (r === 'miss') return;
      q.dead = 1;
      if (r === 'hit') { tg.root = 1.5; emit(s, { e: 'root', x: tg.x, y: tg.y - 130 }); }
      emit(s, { e: 'mineboom', x: q.x, y: q.y });
      return;
    case 'vine':
      r = hurt(s, tg, q.dmg, own, { sp });
      if (r === 'miss') return;
      q.dead = 1;
      if (r === 'hit') {
        // attire l'adversaire jusque devant soi
        const dest = clamp(own.x + Math.sign(tg.x - own.x || 1) * 70, 24, W - 24);
        tg.pullT = 0.26; tg.vx = (dest - tg.x) / 0.26; tg.vy = Math.min(tg.vy, -280); tg.onGround = false;
        emit(s, { e: 'pull', x: tg.x, y: tg.y - 60, o: own.idx });
      }
      return;
    case 'hclover':
      r = hurt(s, tg, q.dmg, own, { sp, kb: kb * 80 });
      if (r === 'miss') return;
      q.dead = 1;
      if (r === 'hit') { tg.slow = Math.max(tg.slow, 1); tg.slowF = 0.55; }
      return;
    case 'quake':
      r = hurt(s, tg, q.dmg, own, { sp, up: -950, kb: kb * 200 });
      if (r === 'miss') return;
      q.hitDone = 1; if (r !== 'hit') q.dead = 1;
      if (r === 'hit') emit(s, { e: 'launch', x: tg.x, y: tg.y });
      return;
    case 'bigdia':
      if (q.ht > 0) return;
      r = hurt(s, tg, q.dmg, own, { sp, kb: kb * 300, up: -300 });
      if (r === 'miss') return;
      q.ht = 0.6; q.hits++;
      if (r === 'parry') q.vx = -q.vx;
      if (q.hits >= 3) { q.dead = 1; burst(s, q, add, 10); }
      return;
  }
}

/* ---------------- zones ---------------- */
function inCol(p, x, hw) { return Math.abs(p.x - x) < hw + PW; }

function updateZones(s, dt) {
  for (const z of s.z) {
    z.age += dt; z.life -= dt;
    const own = s.p[z.o], tg = s.p[1 - z.o];
    switch (z.type) {
      case 'hrain':
        z.tick -= dt;
        if (z.tick <= 0) {
          z.tick = 0.25;
          if (inCol(tg, z.x, z.w / 2)) hurt(s, tg, 1.5, own, { quiet: 1 });
          if (inCol(own, z.x, z.w / 2)) heal(s, own, 0.5);
        }
        break;
      case 'bramble':
        if (tg.hp > 0 && inCol(tg, z.x, z.w / 2) && Math.abs(tg.y - z.y) < 40) {
          tg.slow = Math.max(tg.slow, 0.2); tg.slowF = 0.45;
          z.tick -= dt;
          if (z.tick <= 0) { z.tick = 0.5; hurt(s, tg, 1, own, { quiet: 1 }); }
        }
        break;
      case 'vines':
        if (z.st === 0) {
          z.x += clamp(tg.x - z.x, -520 * dt, 520 * dt);
          if (z.age >= 0.8) {
            z.st = 1;
            if (tg.hp > 0 && inCol(tg, z.x, 70) && tg.inv <= 0 && tg.hidden <= 0) {
              z.caught = 1; tg.root = 1.4; tg.boundT = 1.4; endParry(tg);
              emit(s, { e: 'catch', x: tg.x, y: tg.y - 130 });
            } else { z.life = Math.min(z.life, 0.5); emit(s, { e: 'fizzle', x: z.x, y: GROUND }); }
          }
        } else if (z.st === 1 && z.caught) {
          tg.vx = 0; tg.vy = 0; z.x = tg.x;
          if (z.age >= 2.0) {
            z.st = 2; tg.root = 0; tg.boundT = 0;
            hurt(s, tg, MAXHP / 2, own, { pierce: 1, up: -300, joker: 1 });
            emit(s, { e: 'crush', x: tg.x, y: tg.y - 50 });
            z.life = Math.min(z.life, 0.6);
          }
        }
        break;
      case 'bigspade':
        if (z.st === 0) {
          if (z.age < 0.65) z.x += clamp(tg.x - z.x, -650 * dt, 650 * dt);
          if (z.age >= 1.0) {
            z.st = 1; emit(s, { e: 'impact', x: z.x, y: GROUND });
            if (inCol(tg, z.x, 62)) hurt(s, tg, MAXHP / 2, own, { pierce: 1, up: -600, joker: 1 });
          }
        }
        break;
      case 'tornado': {
        z.x += clamp(tg.x - z.x, -300 * dt, 300 * dt);
        const inside = inCol(tg, z.x, 60) && tg.y > GROUND - 440;
        if (inside) { tg.slow = Math.max(tg.slow, 0.15); tg.slowF = 0.3; }
        z.tick -= dt;
        if (z.tick <= 0) { z.tick = 0.25; if (inside) hurt(s, tg, 5, own, { pierce: 1, quiet: 1, joker: 1 }); }
        break;
      }
    }
  }
  s.z = s.z.filter(z => z.life > 0);
}
