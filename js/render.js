'use strict';
/* =========================================================
   CARTES NINJA — rendu Canvas, effets, HUD, sons
   ========================================================= */
const cv = document.getElementById('c');
const ctx = cv.getContext('2d');
const SYM = { coeur: '♥︎', trefle: '♣︎', pique: '♠︎', carreau: '♦︎' };
const FONT = '"Segoe UI", "Helvetica Neue", Arial, sans-serif';
const SYMFONT = '"Segoe UI Symbol", "DejaVu Sans", "Arial Unicode MS", sans-serif';
const col = s => (SUITS[s] ? SUITS[s].color : '#ffffff');
const rnd = (a, b) => a + Math.random() * (b - a);
const fmt = v => (Math.round(v * 10) / 10).toString().replace('.', ',');
const ease = t => t * t * (3 - 2 * t);
const rgb = s => { const h = col(s).slice(1); return [0, 2, 4].map(i => parseInt(h.substr(i, 2), 16)).join(','); };
const SUIT_DE = { coeur: 'DE CŒUR', trefle: 'DE TRÈFLE', pique: 'DE PIQUE', carreau: 'DE CARREAU' };
const SPECIAL_P = new Set(['steal', 'cupid', 'pierce', 'blade', 'gem', 'dcard', 'bigdia', 'mine', 'seed', 'jheart', 'vine', 'hclover']);

const fx = { parts: [], petals: [], shake: 0, flash: 0, flashC: '255,255,255', banner: null, lag: [MAXHP, MAXHP], time: 0, lastParryTxt: 0 };
function resetFx() { fx.parts.length = 0; fx.shake = 0; fx.flash = 0; fx.banner = null; fx.lag = [MAXHP, MAXHP]; }

/* ---------------- sons (WebAudio, synthétisés) ---------------- */
let AC = null, soundOn = true;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(f, dur, type = 'sine', vol = 0.12, slide = 1, delay = 0) {
  const a = AC; if (!a || !soundOn) return;
  const t0 = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t0);
  if (slide !== 1) o.frequency.exponentialRampToValueAtTime(Math.max(30, f * slide), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g).connect(a.destination); o.start(t0); o.stop(t0 + dur + 0.02);
}
let NOISE = null;
function noise(dur, vol = 0.15, freq = 2000, type = 'highpass') {
  const a = AC; if (!a || !soundOn) return;
  if (!NOISE) { NOISE = a.createBuffer(1, a.sampleRate, a.sampleRate); const d = NOISE.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = NOISE; f.type = type; f.frequency.value = freq;
  g.gain.setValueAtTime(vol, a.currentTime); g.gain.exponentialRampToValueAtTime(0.0008, a.currentTime + dur);
  src.connect(f).connect(g).connect(a.destination); src.start(); src.stop(a.currentTime + dur + 0.02);
}
function sfx(n) {
  if (!AC || !soundOn) return;
  switch (n) {
    case 'throw': noise(0.08, 0.06, 3500); tone(1300, 0.05, 'triangle', 0.03, 1.5); break;
    case 'hit': noise(0.09, 0.12, 900, 'lowpass'); tone(220, 0.1, 'square', 0.04, 0.5); break;
    case 'bighit': noise(0.35, 0.3, 600, 'lowpass'); tone(110, 0.4, 'sawtooth', 0.1, 0.3); break;
    case 'parry': tone(1800, 0.18, 'triangle', 0.08, 1.02); tone(2700, 0.12, 'sine', 0.05); break;
    case 'dash': noise(0.22, 0.12, 1200, 'bandpass'); tone(500, 0.2, 'sine', 0.05, 2.5); break;
    case 'jump': tone(500, 0.12, 'sine', 0.05, 1.8); break;
    case 'lucky': [660, 880, 1100, 1320].forEach((f, i) => tone(f, 0.15, 'triangle', 0.07, 1, i * 0.07)); break;
    case 'joker': tone(90, 0.9, 'sawtooth', 0.12, 0.5); [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.25, 'square', 0.05, 1, i * 0.09)); break;
    case 'laser': noise(0.4, 0.2, 2500, 'bandpass'); tone(1600, 0.4, 'sawtooth', 0.07, 0.3); break;
    case 'charge': tone(200, 0.8, 'sine', 0.06, 6); break;
    case 'slash': noise(0.15, 0.15, 4000); tone(900, 0.12, 'sawtooth', 0.05, 0.4); break;
    case 'heal': tone(880, 0.12, 'sine', 0.04, 1.3); break;
    case 'shield': tone(600, 0.3, 'sine', 0.06, 1.6); break;
    case 'pop': tone(1200, 0.1, 'triangle', 0.07, 0.4); break;
    case 'boom': noise(0.5, 0.35, 400, 'lowpass'); tone(70, 0.6, 'sine', 0.2, 0.4); break;
    case 'ko': tone(300, 0.7, 'sawtooth', 0.1, 0.25); noise(0.6, 0.2, 500, 'lowpass'); break;
    case 'go': tone(523, 0.12, 'square', 0.06); tone(784, 0.25, 'square', 0.06, 1, 0.12); break;
    case 'tick': tone(440, 0.08, 'square', 0.04); break;
    case 'ui': tone(700, 0.05, 'triangle', 0.04); break;
    case 'special': noise(0.35, 0.18, 1500, 'bandpass'); tone(180, 0.45, 'sawtooth', 0.09, 3); [392, 523, 659].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, 1, 0.05 + i * 0.05)); break;
  }
}

/* ---------------- sprites de cartes ---------------- */
const cardCache = {};
function rr(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function cardSprite(rank, suit) {
  const key = rank + suit;
  if (cardCache[key]) return cardCache[key];
  const S = 3, w = 26, h = 36, c = document.createElement('canvas');
  c.width = w * S; c.height = h * S;
  const g = c.getContext('2d'); g.scale(S, S);
  rr(g, 0.5, 0.5, w - 1, h - 1, 3.5); g.fillStyle = '#fbf6ea'; g.fill();
  g.lineWidth = 1.4; g.strokeStyle = col(suit); g.stroke();
  g.fillStyle = col(suit); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = `bold 8px ${FONT}`; g.fillText(rank, 6, 6.5);
  g.font = `16px ${SYMFONT}`; g.fillText(SYM[suit], w / 2, h / 2 + 2);
  cardCache[key] = c; return c;
}

/* ---------------- décor ---------------- */
let BG = null;
function buildBG() {
  BG = document.createElement('canvas'); BG.width = W; BG.height = H;
  const g = BG.getContext('2d');
  let gr = g.createLinearGradient(0, 0, 0, GROUND);
  gr.addColorStop(0, '#07051a'); gr.addColorStop(0.55, '#1d1040'); gr.addColorStop(1, '#4b1d48');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  // étoiles
  for (let i = 0; i < 140; i++) { g.fillStyle = `rgba(255,255,255,${Math.random() * 0.7 + 0.1})`; g.fillRect(Math.random() * W, Math.random() * 420, Math.random() < 0.1 ? 2 : 1, Math.random() < 0.1 ? 2 : 1); }
  // lune
  const mx = 960, my = 170;
  gr = g.createRadialGradient(mx, my, 40, mx, my, 260); gr.addColorStop(0, 'rgba(255,220,230,.35)'); gr.addColorStop(1, 'rgba(255,200,230,0)');
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffe9ef'; g.beginPath(); g.arc(mx, my, 92, 0, 7); g.fill();
  g.fillStyle = 'rgba(230,190,210,.5)';
  [[-30, -20, 18], [25, 15, 12], [-10, 35, 9], [40, -35, 8]].forEach(([dx, dy, r]) => { g.beginPath(); g.arc(mx + dx, my + dy, r, 0, 7); g.fill(); });
  // montagnes
  const mountains = (base, amp, color, seed) => {
    g.fillStyle = color; g.beginPath(); g.moveTo(0, GROUND);
    for (let x = 0; x <= W; x += 20) { const y = base - Math.abs(Math.sin(x * 0.004 + seed)) * amp - Math.sin(x * 0.013 + seed * 2) * amp * 0.25; g.lineTo(x, y); }
    g.lineTo(W, GROUND); g.fill();
  };
  mountains(470, 170, '#2a1546', 1.3);
  mountains(540, 120, '#1e0f35', 4.1);
  // pagode à gauche
  g.fillStyle = '#120a22';
  const pag = (cx, base, s) => {
    for (let i = 0; i < 4; i++) {
      const y = base - i * 46 * s, w = (120 - i * 22) * s;
      g.fillRect(cx - w * 0.32, y - 34 * s, w * 0.64, 34 * s);
      g.beginPath(); g.moveTo(cx - w * 0.75, y - 30 * s); g.quadraticCurveTo(cx, y - 52 * s, cx + w * 0.75, y - 30 * s);
      g.lineTo(cx + w * 0.55, y - 40 * s); g.lineTo(cx - w * 0.55, y - 40 * s); g.fill();
    }
    g.fillRect(cx - 2 * s, base - 4 * 46 * s - 40 * s, 4 * s, 40 * s);
  };
  pag(250, 600, 1.15);
  // bambous à droite
  for (let i = 0; i < 14; i++) {
    const x = 1080 + i * 16 + Math.sin(i * 7) * 10, top = 300 + Math.sin(i * 3.1) * 60;
    g.strokeStyle = '#0f1f18'; g.lineWidth = 7; g.beginPath(); g.moveTo(x, GROUND); g.quadraticCurveTo(x + 10, (GROUND + top) / 2, x + Math.sin(i) * 20, top); g.stroke();
    g.strokeStyle = '#0a1510'; g.lineWidth = 2;
    for (let y = GROUND - 50; y > top + 20; y -= 48) { g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x + 6, y); g.stroke(); }
  }
  // torii au centre (loin)
  g.fillStyle = '#2e0f22';
  g.fillRect(600, 470, 10, 120); g.fillRect(672, 470, 10, 120); g.fillRect(585, 462, 112, 10); g.fillRect(595, 482, 92, 7);
  // brume
  gr = g.createLinearGradient(0, 480, 0, GROUND); gr.addColorStop(0, 'rgba(120,60,140,0)'); gr.addColorStop(1, 'rgba(160,80,150,.35)');
  g.fillStyle = gr; g.fillRect(0, 480, W, GROUND - 480);
  // sol (plancher de dojo)
  gr = g.createLinearGradient(0, GROUND, 0, H); gr.addColorStop(0, '#3a2030'); gr.addColorStop(1, '#170b14');
  g.fillStyle = gr; g.fillRect(0, GROUND, W, H - GROUND);
  g.fillStyle = '#b8283f'; g.fillRect(0, GROUND, W, 4);
  g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 1;
  for (let x = 0; x < W; x += 64) { g.beginPath(); g.moveTo(x, GROUND + 4); g.lineTo(x - 30, H); g.stroke(); }
  // plateformes
  for (const pl of PLATFORMS) {
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(pl.x + 6, pl.y + 14, pl.w - 12, 6);
    gr = g.createLinearGradient(0, pl.y, 0, pl.y + 14); gr.addColorStop(0, '#6b3a2a'); gr.addColorStop(1, '#3a1d16');
    g.fillStyle = gr; g.fillRect(pl.x, pl.y, pl.w, 14);
    g.fillStyle = '#c4303f'; g.fillRect(pl.x - 8, pl.y - 3, 16, 20); g.fillRect(pl.x + pl.w - 8, pl.y - 3, 16, 20);
    g.fillStyle = '#e8b04a'; g.fillRect(pl.x - 8, pl.y - 3, 16, 3); g.fillRect(pl.x + pl.w - 8, pl.y - 3, 16, 3);
    // lanternes
    for (const lx of [pl.x + 30, pl.x + pl.w - 30]) {
      g.strokeStyle = '#2a1410'; g.beginPath(); g.moveTo(lx, pl.y + 14); g.lineTo(lx, pl.y + 26); g.stroke();
      const lg = g.createRadialGradient(lx, pl.y + 36, 2, lx, pl.y + 36, 30); lg.addColorStop(0, 'rgba(255,170,80,.5)'); lg.addColorStop(1, 'rgba(255,120,60,0)');
      g.fillStyle = lg; g.fillRect(lx - 30, pl.y + 6, 60, 60);
      g.fillStyle = '#ff6a3d'; g.beginPath(); g.ellipse(lx, pl.y + 36, 8, 11, 0, 0, 7); g.fill();
      g.fillStyle = '#2a1410'; g.fillRect(lx - 5, pl.y + 24, 10, 2); g.fillRect(lx - 5, pl.y + 46, 10, 2);
    }
  }
}

/* ---------------- particules ---------------- */
function addP(o) {
  if (fx.parts.length > 900) return;
  fx.parts.push(Object.assign({ vx: 0, vy: 0, g: 0, drag: 0, life: 0.5, size: 3, c: '#fff', k: 'dot', rot: 0, vr: 0 }, o, { max: o.life || 0.5 }));
}
function sparks(x, y, c, n, sp = 420) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = rnd(0.3, 1) * sp; addP({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: rnd(0.2, 0.45), size: rnd(1.5, 3.5), c, k: 'spark', drag: 3 }); } }
function glyphs(x, y, suit, n, sp = 250, g = 500) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = rnd(0.3, 1) * sp; addP({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80, g, life: rnd(0.5, 0.9), size: rnd(12, 22), c: col(suit), k: 'glyph', sym: SYM[suit], rot: rnd(-1, 1), vr: rnd(-6, 6) }); } }
function cardsCloud(x, y, suit, n, sp = 260) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, v = rnd(0.2, 1) * sp; addP({ x: x + rnd(-14, 14), y: y + rnd(-30, 30), vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.5, g: 60, life: rnd(0.4, 0.8), size: rnd(0.6, 1), c: col(suit), k: 'card', suit, rot: rnd(0, 6), vr: rnd(-12, 12) }); } }
function smoke(x, y, n, c = '200,190,235', sp = 80) { for (let i = 0; i < n; i++) addP({ x: x + rnd(-15, 15), y: y + rnd(-15, 15), vx: rnd(-sp, sp), vy: rnd(-sp, sp * 0.3), drag: 1.5, life: rnd(0.4, 0.8), size: rnd(8, 18), c, k: 'smoke' }); }
function ring(x, y, c, r0, r1, life = 0.3, w = 3) { addP({ x, y, life, size: r0, r1, c, k: 'ring', w }); }
function ftext(x, y, str, c, size = 22, life = 0.9) { addP({ x: x + rnd(-10, 10), y, vy: -70, drag: 1, life, size, c, k: 'text', str }); }

function updateFx(dt) {
  for (const p of fx.parts) {
    p.life -= dt;
    if (p.drag) { const d = Math.max(0, 1 - p.drag * dt); p.vx *= d; p.vy *= d; }
    p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
  }
  fx.parts = fx.parts.filter(p => p.life > 0);
  fx.shake = Math.max(0, fx.shake - dt * 40);
  fx.flash = Math.max(0, fx.flash - dt * 1.8);
  if (fx.banner) { fx.banner.t -= dt; if (fx.banner.t <= 0) fx.banner = null; }
  // pétales de sakura
  while (fx.petals.length < 34) fx.petals.push({ x: rnd(-100, W), y: rnd(-H, 0), vx: rnd(20, 60), vy: rnd(30, 70), r: rnd(0, 6), vr: rnd(-2, 2), s: rnd(3, 6), ph: rnd(0, 6) });
  for (const p of fx.petals) {
    p.ph += dt; p.x += (p.vx + Math.sin(p.ph * 1.5) * 30) * dt; p.y += p.vy * dt; p.r += p.vr * dt;
    if (p.y > GROUND + 10 || p.x > W + 20) { p.x = rnd(-100, W); p.y = rnd(-80, -10); }
  }
}

function drawParts() {
  for (const p of fx.parts) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a;
    switch (p.k) {
      case 'dot': ctx.fillStyle = p.c; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, 7); ctx.fill(); break;
      case 'spark': ctx.strokeStyle = p.c; ctx.lineWidth = p.size; ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.04, p.y - p.vy * 0.04); ctx.stroke(); break;
      case 'glyph': ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c; ctx.font = `${p.size}px ${SYMFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(p.sym, 0, 0); ctx.restore(); break;
      case 'card': ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(p.size * Math.cos(p.rot * 2), p.size); ctx.drawImage(cardSprite('', p.suit), -9, -12, 18, 24); ctx.restore(); break;
      case 'smoke': ctx.fillStyle = `rgba(${p.c},${0.35 * a})`; ctx.globalAlpha = 1; ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.6 - a * 0.6), 0, 7); ctx.fill(); break;
      case 'ring': ctx.strokeStyle = p.c; ctx.lineWidth = p.w * a; ctx.beginPath(); ctx.arc(p.x, p.y, p.r1 + (p.size - p.r1) * a, 0, 7); ctx.stroke(); break;
      case 'splash': {
        const k = 1 - a, sc = 1.6 + k * 2.2;
        ctx.save(); ctx.translate(p.x, p.y - k * 30); ctx.rotate(Math.sin(k * 3) * 0.15); ctx.scale(sc * Math.min(1, k * 8 + 0.2), sc);
        ctx.shadowColor = p.c; ctx.shadowBlur = 30; ctx.drawImage(cardSprite(p.str, p.suit), -13, -18, 26, 36); ctx.restore(); break;
      }
      case 'slash':
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.strokeStyle = p.c; ctx.shadowColor = p.c; ctx.shadowBlur = 20; ctx.lineCap = 'round';
        ctx.lineWidth = 14 * a; ctx.beginPath(); ctx.arc(0, 0, p.size + (1 - a) * 30, -1.2, 1.2); ctx.stroke();
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 4 * a; ctx.stroke(); ctx.restore(); break;
      case 'text':
        ctx.font = `900 ${p.size}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(p.str, p.x, p.y);
        ctx.fillStyle = p.c; ctx.fillText(p.str, p.x, p.y); break;
    }
  }
  ctx.globalAlpha = 1;
}

/* ---------------- événements -> effets ---------------- */
function fxHandle(evs, sound) {
  const S = sound ? sfx : () => {};
  for (const e of evs) {
    switch (e.e) {
      case 'throw': S('throw'); break;
      case 'jump': smoke(e.x, e.y - 4, 3); break;
      case 'djump': ring(e.x, e.y - 10, col(e.c), 8, 46, 0.35); cardsCloud(e.x, e.y, e.c, 4, 150); S('jump'); break;
      case 'land': smoke(e.x, e.y - 3, 2, '200,190,235', 50); break;
      case 'dash':
        cardsCloud(e.x, e.y - 50, e.c, 16); smoke(e.x, e.y - 50, 6); cardsCloud(e.x2, e.y - 50, e.c, 10, 180);
        ring(e.x2, e.y - 50, col(e.c), 10, 60, 0.3); S('dash'); break;
      case 'hit': {
        const c = e.c ? col(e.c) : '#fff';
        sparks(e.x, e.y, c, Math.min(30, 8 + e.d * 1.5)); sparks(e.x, e.y, '#fff', 5, 300);
        ftext(e.x, e.y - 30, (e.cr ? 'CRIT ' : '') + '-' + fmt(e.d), e.cr ? '#ffe14d' : '#ffffff', e.cr ? 30 : Math.min(40, 18 + e.d * 0.6));
        fx.shake = Math.max(fx.shake, Math.min(22, 2 + e.d * 0.5));
        if (e.sp && e.c) {
          glyphs(e.x, e.y, e.c, 10, 380); ring(e.x, e.y, c, 10, 90, 0.35, 6); ring(e.x, e.y, '#fff', 6, 55, 0.25, 3);
          fx.shake = Math.max(fx.shake, 10); if (fx.flash < 0.2) { fx.flash = 0.2; fx.flashC = rgb(e.c); }
        }
        if (e.d >= 20) { fx.flash = 0.55; fx.flashC = '255,255,255'; S('bighit'); } else S(e.sp ? 'bighit' : 'hit');
        break;
      }
      case 'parry':
        sparks(e.x, e.y, '#bfe9ff', 14, 520); ring(e.x, e.y, '#e6f7ff', 6, 42, 0.25, 4);
        if (!e.q || fx.time - fx.lastParryTxt > 0.6) { if (fx.time - fx.lastParryTxt > 0.35) ftext(e.x, e.y - 50, 'PARÉ !', '#cfefff', 20, 0.6); fx.lastParryTxt = fx.time; S('parry'); }
        break;
      case 'parryOn': ring(e.x, e.y, '#dff4ff', 20, 70, 0.3, 3); S('slash'); break;
      case 'shield': ring(e.x, e.y, col('coeur'), 20, 66, 0.4, 4); glyphs(e.x, e.y, 'coeur', 6, 150, -100); S('shield'); break;
      case 'shieldpop': glyphs(e.x, e.y, 'coeur', 12, 300); ring(e.x, e.y, '#ff9fb2', 60, 100, 0.3, 5); ftext(e.x, e.y - 70, 'ABSORBÉ !', '#ff9fb2', 22); S('pop'); break;
      case 'heal':
        addP({ x: e.x + rnd(-15, 15), y: e.y, vy: -90, life: 0.7, size: 14, c: '#5dff9a', k: 'glyph', sym: '+' });
        if (e.a >= 3) { ftext(e.x, e.y - 40, '+' + fmt(e.a), '#5dff9a', 22); S('heal'); }
        break;
      case 'burst': glyphs(e.x, e.y, 'carreau', e.big ? 12 : 7, 320); sparks(e.x, e.y, '#ffd08a', 14, 500); S('pop'); break;
      case 'block': sparks(e.x, e.y, '#8dffb5', 10, 350); glyphs(e.x, e.y, 'trefle', 2, 150); S('parry'); break;
      case 'lucky': {
        const j = e.card === 'J';
        fx.banner = { txt: j ? 'JOKER !!!' : 'LUCKY CARD : ' + CARD_NAMES[e.card].toUpperCase(), sub: j ? 'Attaque ultime ' + SUITS[e.c].name : '', c: j ? '#ffe14d' : col(e.c), t: 2, max: 2 };
        cardsCloud(e.x, e.y, e.c, 14, 220); S(j ? 'joker' : 'lucky');
        break;
      }
      case 'joker': fx.flash = 0.6; fx.flashC = '255,225,90'; fx.shake = 10; break;
      case 'cast':
        cardsCloud(e.x, e.y, e.c, 14, 320);
        if (e.card !== 'J') {
          const c = col(e.c);
          addP({ x: e.x, y: e.y - 95, life: 0.9, k: 'splash', str: e.card, suit: e.c, c });
          ftext(e.x, e.y - 170, CARD_NAMES[e.card].toUpperCase() + ' ' + SUIT_DE[e.c], c, 30, 1.2);
          ring(e.x, e.y, c, 20, 170, 0.5, 8); ring(e.x, e.y, '#fff', 10, 110, 0.35, 3);
          sparks(e.x, e.y, c, 34, 650); glyphs(e.x, e.y, e.c, 10, 300, 200);
          for (let k = 0; k < 14; k++) { const a = k / 14 * 6.283; addP({ x: e.x + Math.cos(a) * 26, y: e.y + Math.sin(a) * 26, vx: Math.cos(a) * 900, vy: Math.sin(a) * 900, drag: 5, life: 0.35, size: 4, c, k: 'spark' }); }
          fx.shake = Math.max(fx.shake, 9); fx.flash = Math.max(fx.flash, 0.28); fx.flashC = rgb(e.c);
          S('special');
        }
        break;
      case 'vanish': smoke(e.x, e.y, 20, '90,60,140', 140); cardsCloud(e.x, e.y, 'pique', 10); S('dash'); break;
      case 'appear': smoke(e.x, e.y, 14, '90,60,140', 160); sparks(e.x, e.y, col('pique'), 30, 700);
        addP({ x: e.x, y: e.y, life: 0.4, size: 55, c: col('pique'), k: 'slash', rot: rnd(-0.6, 0.6) }); addP({ x: e.x, y: e.y, life: 0.32, size: 40, c: '#e8dcff', k: 'slash', rot: Math.PI + rnd(-0.5, 0.5) });
        fx.shake = Math.max(fx.shake, 12); S('slash'); break;
      case 'charge': S('charge'); break;
      case 'laser': fx.flash = 0.35; fx.flashC = '255,210,140'; fx.shake = Math.max(fx.shake, 10); sparks(e.x2, e.y, '#fff3d6', 20, 500); S('laser'); break;
      case 'root': ftext(e.x, e.y, 'IMMOBILISÉ !', col('trefle'), 22); glyphs(e.x, e.y + 100, 'trefle', 8, 200); break;
      case 'mineboom': sparks(e.x, e.y - 10, col('trefle'), 18, 380); S('pop'); break;
      case 'mineland': glyphs(e.x, e.y - 5, 'trefle', 2, 80); break;
      case 'bramble': glyphs(e.x, e.y - 10, 'trefle', 6, 200); smoke(e.x, e.y - 5, 5, '80,140,90'); break;
      case 'invert': ftext(e.x, e.y, 'CONTRÔLES INVERSÉS !', '#ff8fb0', 22, 1.2); glyphs(e.x, e.y + 40, 'coeur', 6, 150); break;
      case 'crit': ftext(e.x, e.y, 'TRÈFLE À 4 FEUILLES : CRIT ×2', col('trefle'), 22, 1.3); glyphs(e.x, e.y + 60, 'trefle', 10, 200, -150); S('lucky'); break;
      case 'clone': smoke(e.x, e.y, 14, '40,20,70', 100); S('dash'); break;
      case 'wall': glyphs(e.x, e.y, 'trefle', 10, 200); S('shield'); break;
      case 'pull': ftext(e.x, e.y - 60, 'ATTIRÉ !', col('trefle'), 24, 0.9); glyphs(e.x, e.y, 'trefle', 8, 260); S('slash'); break;
      case 'quake': fx.shake = Math.max(fx.shake, 8); smoke(e.x, e.y - 5, 8, '120,90,60', 160); S('boom'); break;
      case 'launch': fx.shake = Math.max(fx.shake, 16); sparks(e.x, e.y - 10, col('trefle'), 30, 600); smoke(e.x, e.y - 5, 10, '120,90,60', 200); glyphs(e.x, e.y - 20, 'trefle', 10, 400); ftext(e.x, e.y - 150, 'PROJETÉ !', col('trefle'), 26, 1); break;
      case 'combo': ftext(e.x, e.y, 'ALLER-RETOUR ×1,2 !', '#ffe14d', 26, 1.1); break;
      case 'catch': ftext(e.x, e.y, 'PIÉGÉ PAR LES LIANES !', col('trefle'), 24, 1.2); S('slash'); break;
      case 'fizzle': smoke(e.x, e.y - 5, 6, '80,140,90'); break;
      case 'crush': fx.shake = 24; sparks(e.x, e.y, col('trefle'), 40, 700); smoke(e.x, e.y + 40, 12, '80,140,90', 200); S('boom'); break;
      case 'impact': fx.shake = 26; sparks(e.x, e.y - 10, col('pique'), 40, 800); smoke(e.x, e.y - 10, 16, '120,100,160', 260); S('boom'); break;
      case 'jboom': fx.shake = 22; glyphs(e.x, e.y, 'coeur', 24, 450); ring(e.x, e.y, '#ff7a90', 20, 160, 0.5, 8); S('boom'); break;
      case 'ko': fx.banner = { txt: 'K.O.', c: '#ff4d6d', t: 2.2, max: 2.2 }; fx.flash = 0.8; fx.flashC = '255,255,255'; S('ko'); break;
      case 'go': fx.banner = { txt: 'COMBAT !', c: '#ffe14d', t: 1, max: 1 }; S('go'); break;
    }
  }
}

/* ---------------- stickman ---------------- */
// pose = [penché, cuisseAv, genouAv, cuisseAr, genouAr, épauleAv, coudeAv, épauleAr, coudeAr]
const POSE = {
  idle:   [0.06, 0.32, -0.5, -0.28, -0.35, 1.0, 1.35, 0.35, 1.9],
  rise:   [0.12, 1.1, -1.9, 0.25, -1.3, 2.0, 0.6, -0.8, 0.5],
  fall:   [0.0, 0.5, -0.6, -0.35, -0.5, 2.4, -0.3, -2.2, 0.3],
  hit:    [-0.4, 0.45, -0.3, -0.2, -0.2, 2.6, 0.4, 2.2, 0.6],
  charge: [-0.08, 0.5, -0.6, -0.45, -0.35, 1.57, 0.05, 1.45, 0.15],
  stance: [0.0, 0.6, -0.8, -0.6, -0.25],
};
// gestes de parade : [épAv, coudeAv, épAr, coudeAr]
const PARRY_KEYS = [[2.75, 0.9, 0.6, 1.9], [1.2, -1.1, 2.5, 0.4], [0.45, 1.9, 2.95, -0.7], [1.95, 0.0, 0.9, 1.5], [2.4, -0.9, -0.4, 2.0], [0.9, 1.4, 2.0, -0.2]];
const lerpA = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function parryArms(u) {
  const n = PARRY_KEYS.length, i = ((Math.floor(u) % n) + n) % n, f = ease(u - Math.floor(u));
  return lerpA(PARRY_KEYS[i], PARRY_KEYS[(i + 1) % n], f);
}

function getPose(p, t) {
  let po;
  if (p.hp <= 0) po = [0, 0.2, -0.1, -0.15, -0.1, 2.9, 0.1, 2.7, 0.2];
  else if (p.charge > 0) po = POSE.charge.slice();
  else if (p.hitT > 0) po = POSE.hit.slice();
  else if (!p.onGround) po = (p.vy < 0 ? POSE.rise : POSE.fall).slice();
  else if (Math.abs(p.vx) > 40) {
    const ph = p.rp, fwd = Math.sign(p.vx) === p.face;
    const s1 = Math.sin(ph);
    po = [fwd ? 0.45 : -0.05, 0.15 + s1 * 0.85, -0.2 - Math.max(0, Math.cos(ph)) * 1.4, 0.15 - s1 * 0.85, -0.2 - Math.max(0, -Math.cos(ph)) * 1.4,
      fwd ? -1.3 + s1 * 0.1 : 1.0, fwd ? 0.35 : 1.35, fwd ? -1.1 : 0.35, fwd ? 0.35 : 1.9];
    if (!fwd) { po[1] = 0.1 - s1 * 0.6; po[3] = -0.1 + s1 * 0.6; }
  } else {
    po = POSE.idle.slice();
    const b = Math.sin(t * 3 + p.idx) * 0.05;
    po[5] += b; po[7] -= b; po[2] -= b;
  }
  if (p.parryT > 0 && p.hp > 0) {
    po.splice(0, 5, ...POSE.stance); po[0] += Math.sin(t * 9) * 0.05;
    const arms = p.parryFlash > 0 ? [1.6, 0.0, -0.7, 0.9] : parryArms((2 - p.parryT) * 7);
    po[5] = arms[0]; po[6] = arms[1]; po[7] = arms[2]; po[8] = arms[3];
  }
  if (p.throwT > 0 && p.hp > 0 && p.parryT <= 0) {
    const k = 1 - p.throwT / 0.22, e = 1 - Math.pow(1 - Math.min(1, k * 1.8), 3);
    const sa = -1.4 + 3.05 * e, el = 0.9 * (1 - e);
    if (p.arm) { po[5] = sa; po[6] = el; po[7] = -0.6; po[8] = 0.6; } else { po[7] = sa; po[8] = el; po[5] = 0.8; po[6] = 1.6; }
    po[0] += 0.12 * e;
  }
  if (p.slashT > 0) { const k = 1 - p.slashT / 0.32; po[5] = 2.9 - 3.1 * ease(Math.min(1, k * 2)); po[6] = 0.1; po[0] = 0.35; po[7] = -1.2; }
  return po;
}

function limb(x, y, a, len, f) { return [x + Math.sin(a) * len * f, y + Math.cos(a) * len]; }

function joints(x, y, f, po) {
  const [lean, fh, fk, bh, bk, fs, fe, bs, be] = po;
  const kF = limb(0, 0, fh, 25, f), ftF = limb(kF[0], kF[1], fh + fk, 25, f);
  const kB = limb(0, 0, bh, 25, f), ftB = limb(kB[0], kB[1], bh + bk, 25, f);
  const drop = Math.max(ftF[1], ftB[1], 30);
  const hx = x, hy = y - drop;
  const neck = [hx + Math.sin(lean) * 32 * f, hy - Math.cos(lean) * 32];
  const head = [neck[0] + Math.sin(lean) * 13 * f, neck[1] - Math.cos(lean) * 13];
  const sh = [neck[0] - Math.sin(lean) * 3 * f, neck[1] + 4];
  const eF = limb(sh[0], sh[1], fs, 19, f), hF = limb(eF[0], eF[1], fs + fe, 19, f);
  const eB = limb(sh[0], sh[1], bs, 19, f), hB = limb(eB[0], eB[1], bs + be, 19, f);
  const off = (pt) => [hx + pt[0], hy + pt[1]];
  return { hip: [hx, hy], neck, head, sh, kF: off(kF), ftF: off(ftF), kB: off(kB), ftB: off(ftB), eF, hF, eB, hB };
}

function line3(a, b, c) { ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.stroke(); }

function drawStick(x, y, f, po, st, t, vx) {
  const J = joints(x, y, f, po);
  ctx.save();
  ctx.globalAlpha = st.alpha;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.shadowColor = st.glow; ctx.shadowBlur = st.blur == null ? 12 : st.blur;
  // membres arrière
  ctx.strokeStyle = st.back; ctx.lineWidth = 5;
  line3(J.hip, J.kB, J.ftB); line3(J.sh, J.eB, J.hB);
  // corps
  ctx.strokeStyle = st.body; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(J.hip[0], J.hip[1]); ctx.lineTo(J.neck[0], J.neck[1]); ctx.stroke();
  // écharpe
  ctx.strokeStyle = st.band; ctx.lineWidth = 4;
  const sw = Math.sin(t * 10) * 3 - vx * 0.012 * f;
  ctx.beginPath(); ctx.moveTo(J.neck[0], J.neck[1] + 2); ctx.quadraticCurveTo(J.neck[0] - f * 14, J.neck[1] + 6 + sw, J.neck[0] - f * 24 - vx * 0.02, J.neck[1] + 14 + sw); ctx.stroke();
  ctx.strokeStyle = st.body; ctx.lineWidth = 5.5;
  line3(J.hip, J.kF, J.ftF); line3(J.sh, J.eF, J.hF);
  // tête
  ctx.shadowBlur = 0;
  ctx.fillStyle = st.head; ctx.beginPath(); ctx.arc(J.head[0], J.head[1], 11, 0, 7); ctx.fill();
  ctx.strokeStyle = st.body; ctx.lineWidth = 3; ctx.stroke();
  // bandeau + rubans
  ctx.strokeStyle = st.band; ctx.lineWidth = 4.5;
  ctx.beginPath(); ctx.arc(J.head[0], J.head[1], 11, f > 0 ? Math.PI * 0.95 : -0.12 * Math.PI, f > 0 ? Math.PI * 2.12 : Math.PI * 1.05); ctx.stroke();
  const bx = J.head[0] - f * 10, by = J.head[1] - 3;
  ctx.lineWidth = 3.5;
  for (let k = 0; k < 2; k++) {
    const w1 = Math.sin(t * 13 + k * 1.7) * 4, w2 = Math.sin(t * 11 + k) * 6;
    const len = 26 + k * 6 + Math.min(18, Math.abs(vx) * 0.03);
    ctx.beginPath(); ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(bx - f * len * 0.5, by + 2 + w1, bx - f * len, by + (k ? 9 : 1) + w2); ctx.stroke();
  }
  // yeux
  ctx.fillStyle = st.eye;
  ctx.fillRect(J.head[0] + (f > 0 ? 2 : -8), J.head[1] - 1.5, 6, 2.5);
  ctx.restore();
  return J;
}

function drawPlayer(s, p, meIdx, showLabels) {
  const t = s.t, c = col(p.suit);
  if (p.hidden > 0) {
    ctx.globalAlpha = 0.25 + Math.sin(t * 40) * 0.1;
    ctx.fillStyle = c; ctx.font = `30px ${SYMFONT}`; ctx.textAlign = 'center'; ctx.fillText(SYM.pique, p.x, p.y - 40);
    ctx.globalAlpha = 1; return;
  }
  const po = getPose(p, t);
  // clone d'ombre
  if (p.clone > 0) drawStick(p.cx, p.cy, p.face, po, { alpha: 0.7 * Math.min(1, p.clone * 2), body: '#2a1a4a', back: '#1a1030', head: '#0a0612', band: '#6a3dff', glow: '#8a5cff', eye: '#ff3d63', blur: 18 }, t + 0.3, p.vx);
  // ombre au sol
  if (p.hp > 0) { ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(p.x, groundUnder(p) + 2, 22, 5, 0, 0, 7); ctx.fill(); }
  let alpha = 1;
  if (p.dashT > 0) alpha = 0.35;
  else if (p.inv > 0) alpha = 0.6 + 0.3 * Math.sin(t * 50);
  ctx.save();
  let px = p.x;
  if (p.hp <= 0) {
    const k = Math.min(1, p.koT * 3);
    ctx.translate(p.x, p.y); ctx.rotate(-p.face * 1.45 * k); ctx.translate(-p.x, -p.y);
    alpha = 0.85;
  } else if (p.lie > 0) {
    // allongé à plat ventre, appuyé sur les coudes, tête vers l'adversaire
    const k = ease(p.lie), pvx = p.x - p.face * 46 * k;
    ctx.translate(pvx, p.y); ctx.rotate(p.face * 1.38 * k); ctx.translate(-pvx, -p.y);
    px = pvx;
    const lp = [0.05, 0.08, -0.15, -0.08, -0.1, 1.9, 1.24, 1.75, 1.35];
    for (let i = 0; i < 9; i++) po[i] += (lp[i] - po[i]) * k;
  }
  const J = drawStick(px, p.y, p.face, po, { alpha, body: '#f4f1ff', back: 'rgba(200,192,230,.85)', head: '#15111f', band: c, glow: c, eye: '#ffffff' }, t, p.vx);
  ctx.restore();
  if (p.hp <= 0) return;

  // liane qui tire le joueur
  if (p.pullT > 0) {
    const o = s.p[1 - p.idx], hx = o.x + o.face * 26, hy = o.y - 62;
    ctx.save(); ctx.strokeStyle = '#2f8f4e'; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.shadowColor = '#38e07b'; ctx.shadowBlur = 12;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(p.x, p.y - 60); ctx.stroke();
    ctx.strokeStyle = '#7dffad'; ctx.lineWidth = 2; ctx.stroke(); ctx.restore();
  }
  // traînées de parade (gestes rapides et précis)
  if (p.parryT > 0) {
    const u0 = (2 - p.parryT) * 7;
    ctx.save(); ctx.lineCap = 'round'; ctx.shadowColor = '#bfe9ff'; ctx.shadowBlur = 10;
    for (const hand of ['hF', 'hB']) {
      ctx.beginPath();
      for (let k = 0; k <= 7; k++) {
        const pp = po.slice(); const a = parryArms(u0 - k * 0.07);
        pp[5] = a[0]; pp[6] = a[1]; pp[7] = a[2]; pp[8] = a[3];
        const jj = joints(p.x, p.y, p.face, pp)[hand];
        if (k === 0) ctx.moveTo(jj[0], jj[1]); else ctx.lineTo(jj[0], jj[1]);
      }
      const g = ctx.createLinearGradient(J[hand][0] - 30, J[hand][1] - 30, J[hand][0] + 30, J[hand][1] + 30);
      ctx.strokeStyle = 'rgba(220,245,255,.75)'; ctx.lineWidth = 3; ctx.stroke();
    }
    // cercle de garde
    ctx.globalAlpha = 0.18 + (p.parryFlash > 0 ? 0.4 : 0);
    ctx.strokeStyle = '#dff4ff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(p.x + p.face * 10, p.y - 58, 46, -1.2 + t * 6, 1.2 + t * 6); ctx.stroke();
    ctx.beginPath(); ctx.arc(p.x + p.face * 10, p.y - 58, 46, 2 + t * 6, 4 + t * 6); ctx.stroke();
    ctx.restore();
  }
  // bulle-cœur
  if (p.shield > 0) {
    const pul = 1 + Math.sin(t * 5) * 0.04;
    ctx.save(); ctx.globalAlpha = p.shield < 1 ? 0.5 * Math.abs(Math.sin(t * 20)) : 0.55;
    const g = ctx.createRadialGradient(p.x, p.y - 50, 20, p.x, p.y - 50, 66 * pul);
    g.addColorStop(0, 'rgba(255,80,120,0)'); g.addColorStop(0.8, 'rgba(255,90,130,.25)'); g.addColorStop(1, 'rgba(255,160,190,.8)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y - 50, 66 * pul, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffb3c4'; ctx.font = `16px ${SYMFONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let k = 0; k < 4; k++) { const a = t * 1.5 + k * 1.57; ctx.fillText(SYM.coeur, p.x + Math.cos(a) * 62, p.y - 50 + Math.sin(a) * 62); }
    ctx.restore();
  }
  // aura critique
  if (p.crit > 0) {
    ctx.save(); ctx.fillStyle = col('trefle'); ctx.font = `14px ${SYMFONT}`; ctx.textAlign = 'center';
    for (let k = 0; k < 4; k++) { const a = t * 4 + k * 1.57; ctx.globalAlpha = 0.8; ctx.fillText(SYM.trefle, p.x + Math.cos(a) * 34, p.y - 50 + Math.sin(a) * 50); }
    ctx.restore();
  }
  // contrôles inversés
  if (p.invert > 0) {
    ctx.save(); ctx.fillStyle = '#ff8fb0'; ctx.font = `13px ${SYMFONT}`; ctx.textAlign = 'center';
    for (let k = 0; k < 3; k++) { const a = t * 6 + k * 2.09; ctx.fillText(SYM.coeur, p.x + Math.cos(a) * 18, p.y - 122 + Math.sin(a) * 6); }
    ctx.font = `bold 13px ${FONT}`; ctx.fillText('⇄', p.x, p.y - 136); ctx.restore();
  }
  // immobilisé
  if (p.root > 0) {
    ctx.save(); ctx.strokeStyle = col('trefle'); ctx.lineWidth = 3; ctx.shadowColor = col('trefle'); ctx.shadowBlur = 8;
    for (let k = 0; k < 4; k++) { const ox = (k - 1.5) * 9; ctx.beginPath(); ctx.moveTo(p.x + ox, p.y); ctx.quadraticCurveTo(p.x + ox + Math.sin(t * 6 + k) * 12, p.y - 22, p.x + ox * 0.4, p.y - 42 - k * 3); ctx.stroke(); }
    ctx.restore();
  }
  // ralenti
  if (p.slow > 0 && p.root <= 0) { ctx.save(); ctx.strokeStyle = '#7a5a30'; ctx.lineWidth = 2; for (let k = 0; k < 5; k++) { const ox = (k - 2) * 7; ctx.beginPath(); ctx.moveTo(p.x + ox, p.y); ctx.lineTo(p.x + ox + 4, p.y - 14); ctx.stroke(); } ctx.restore(); }
  // charge du laser
  if (p.charge > 0) {
    const k = 1 - p.charge / 0.8, hx = (J.hF[0] + J.hB[0]) / 2, hy = (J.hF[1] + J.hB[1]) / 2;
    ctx.save(); ctx.shadowColor = '#ffd08a'; ctx.shadowBlur = 30;
    ctx.fillStyle = `rgba(255,240,210,${0.6 + k * 0.4})`; diamondPath(hx, hy, 6 + k * 14, 9 + k * 20, t * 8); ctx.fill();
    ctx.restore();
    if (Math.random() < 0.6) { const a = Math.random() * 6.28; addP({ x: hx + Math.cos(a) * 60, y: hy + Math.sin(a) * 60, vx: -Math.cos(a) * 220, vy: -Math.sin(a) * 220, life: 0.27, size: 2.5, c: '#ffd08a', k: 'spark' }); }
  }
  // étiquette
  if (showLabels) {
    const me = p.idx === meIdx;
    ctx.font = `800 12px ${FONT}`; ctx.textAlign = 'center';
    ctx.fillStyle = me ? '#fff' : 'rgba(255,255,255,.6)';
    ctx.fillText(me ? 'TOI' : 'J' + (p.idx + 1), p.x, p.y - 150);
    if (me) { ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(p.x - 6, p.y - 144); ctx.lineTo(p.x + 6, p.y - 144); ctx.lineTo(p.x, p.y - 137); ctx.fill(); }
  }
  // carte Lucky tirée
  if (p.luckyShow > 0) {
    const k = 2 - p.luckyShow, sc = k < 0.5 ? Math.abs(Math.cos(k * 6 * Math.PI)) : 1;
    const y = p.y - 190 - Math.min(1, k * 4) * 10;
    ctx.save(); ctx.translate(p.x, y); ctx.scale(Math.max(0.05, sc), 1);
    ctx.globalAlpha = Math.min(1, p.luckyShow * 2);
    ctx.shadowColor = p.luckyCard === 'J' ? '#ffe14d' : c; ctx.shadowBlur = 20;
    rr(ctx, -22, -30, 44, 60, 5); ctx.fillStyle = k < 0.25 ? '#2a1e50' : '#fbf6ea'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = p.luckyCard === 'J' ? '#ffcf3a' : c; ctx.stroke();
    if (k >= 0.25) {
      ctx.shadowBlur = 0; ctx.fillStyle = p.luckyCard === 'J' ? '#c0186b' : c; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      if (p.luckyCard === 'J') { ctx.font = `900 9px ${FONT}`; ctx.fillText('JOKER', 0, -16); ctx.font = `26px ${SYMFONT}`; ctx.fillText('★', 0, 6); }
      else { ctx.font = `900 22px ${FONT}`; ctx.fillText(p.luckyCard, 0, -6); ctx.font = `16px ${SYMFONT}`; ctx.fillText(SYM[p.suit], 0, 16); }
    }
    ctx.restore();
  }
}

function groundUnder(p) {
  let g = GROUND;
  for (const pl of PLATFORMS) if (p.x > pl.x - 6 && p.x < pl.x + pl.w + 6 && pl.y >= p.y - 1 && pl.y < g) g = pl.y;
  return g;
}

/* ---------------- formes ---------------- */
function diamondPath(x, y, w, h, rot = 0) {
  ctx.beginPath();
  for (let k = 0; k < 4; k++) { const a = rot + k * Math.PI / 2; const rr2 = k % 2 ? w : h; ctx.lineTo(x + Math.sin(a) * rr2, y - Math.cos(a) * rr2); }
  ctx.closePath();
}
function heartPath(x, y, s) {
  ctx.beginPath();
  ctx.moveTo(x, y + s * 0.9);
  ctx.bezierCurveTo(x - s * 1.3, y + s * 0.1, x - s * 0.9, y - s * 0.95, x, y - s * 0.4);
  ctx.bezierCurveTo(x + s * 0.9, y - s * 0.95, x + s * 1.3, y + s * 0.1, x, y + s * 0.9);
  ctx.closePath();
}
function glyph(sym, x, y, size, color, rot = 0) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.fillStyle = color; ctx.font = `${size}px ${SYMFONT}`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(sym, 0, 0); ctx.restore();
}

/* ---------------- projectiles ---------------- */
function drawProj(s, q) {
  const c = col(q.suit), t = s.t;
  ctx.save();
  if (q.cl) ctx.globalAlpha = 0.65;
  // traînée
  if (q.type !== 'mine' || !q.landed) addP({ x: q.x, y: q.y, life: 0.22, size: Math.min(8, q.r * 0.45), c: q.cl ? '#6a3dff' : c, k: 'dot' });
  if (SPECIAL_P.has(q.type) && !q.landed && Math.random() < 0.55) {
    addP({ x: q.x + rnd(-6, 6), y: q.y + rnd(-6, 6), vx: -q.vx * 0.08 + rnd(-40, 40), vy: -q.vy * 0.08 + rnd(-40, 40), life: 0.45, size: rnd(10, 16), c, k: 'glyph', sym: SYM[q.suit], rot: rnd(-1, 1), vr: rnd(-5, 5) });
    addP({ x: q.x, y: q.y, life: 0.3, size: q.r * 0.9, c: 'rgba(255,255,255,.8)', k: 'dot' });
  }
  switch (q.type) {
    case 'card': case 'dcard': case 'steal': {
      ctx.translate(q.x, q.y); ctx.rotate(q.age * 24 * Math.sign(q.vx || 1));
      const big = q.type === 'card' ? 1 : q.type === 'steal' ? 1.6 : 1.3;
      ctx.shadowColor = q.type === 'steal' ? '#ff1744' : c; ctx.shadowBlur = q.type === 'card' ? 12 : 28;
      if (big > 1) { ctx.save(); ctx.rotate(-q.age * 24 * Math.sign(q.vx || 1)); ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.globalAlpha *= 0.7; ctx.beginPath(); ctx.arc(0, 0, 22 * big * (1 + 0.1 * Math.sin(q.age * 30)), 0, 7); ctx.stroke(); ctx.restore(); }
      ctx.drawImage(cardSprite(q.rank, q.suit), -13 * big, -18 * big, 26 * big, 36 * big);
      break;
    }
    case 'pierce': {
      ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx));
      ctx.shadowColor = c; ctx.shadowBlur = 18;
      ctx.fillStyle = 'rgba(176,140,255,.35)'; ctx.fillRect(-60, -4, 50, 8);
      ctx.scale(1, 0.35); ctx.rotate(Math.PI / 2); ctx.drawImage(cardSprite('V', q.suit), -13, -18, 26, 36);
      if (q.drill > 0) { ctx.restore(); ctx.save(); for (let k = 0; k < 3; k++) sparks(q.x, q.y, c, 1, 300); }
      break;
    }
    case 'boom': {
      ctx.translate(q.x, q.y); ctx.rotate(q.age * 30);
      ctx.shadowColor = c; ctx.shadowBlur = 16;
      ctx.drawImage(cardSprite('8', q.suit), -17, -23, 34, 46);
      ctx.strokeStyle = c; ctx.lineWidth = 2; ctx.globalAlpha *= 0.6; ctx.beginPath(); ctx.arc(0, 0, 30, 0, 2); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, 30, 3.14, 5.1); ctx.stroke();
      break;
    }
    case 'cupid': {
      ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx)); ctx.scale(1.4, 1.4);
      ctx.shadowColor = '#ff7a90'; ctx.shadowBlur = 24;
      ctx.strokeStyle = '#ffe0e8'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(8, 0); ctx.stroke();
      ctx.fillStyle = '#ff7a90'; ctx.beginPath(); ctx.moveTo(-34, 0); ctx.lineTo(-42, -7); ctx.lineTo(-30, 0); ctx.lineTo(-42, 7); ctx.fill();
      ctx.rotate(-Math.PI / 2); heartPath(0, 14, 9); ctx.fillStyle = '#ff3d63'; ctx.fill();
      break;
    }
    case 'jheart': {
      const pul = 1 + Math.sin(t * 12) * 0.08;
      ctx.shadowColor = '#ff1744'; ctx.shadowBlur = 40;
      const g = ctx.createRadialGradient(q.x - 10, q.y - 14, 4, q.x, q.y, q.r * 1.3);
      g.addColorStop(0, '#ffd0da'); g.addColorStop(0.5, '#ff3d63'); g.addColorStop(1, '#9a0d2c');
      ctx.fillStyle = g; heartPath(q.x, q.y, q.r * pul); ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffe14d'; ctx.stroke();
      ctx.shadowBlur = 0; ctx.fillStyle = '#ffe14d'; ctx.font = `900 13px ${FONT}`; ctx.textAlign = 'center'; ctx.fillText('JOKER', q.x, q.y + 2);
      if (Math.random() < 0.5) glyphs(q.x, q.y, 'coeur', 1, 120, 0);
      break;
    }
    case 'mine': {
      const armed = q.landed && q.arm >= 0.5;
      if (armed) { ctx.globalAlpha = 0.5 + 0.5 * Math.abs(Math.sin(t * 6)); ctx.strokeStyle = col('trefle'); ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(q.x, q.y - 2, 22, 6, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
      ctx.shadowColor = c; ctx.shadowBlur = armed ? 16 : 6;
      glyph(SYM.trefle, q.x, q.y - (q.landed ? 12 : 0), 26, armed ? '#7dffad' : c, q.landed ? 0 : q.age * 10);
      break;
    }
    case 'vine': {
      const own = s.p[q.o], hx = own.x + own.face * 26, hy = own.y - 62;
      ctx.strokeStyle = '#2f8f4e'; ctx.lineWidth = 4; ctx.lineCap = 'round'; ctx.shadowColor = c; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(hx, hy);
      const mx = (hx + q.x) / 2, my = (hy + q.y) / 2 + Math.sin(t * 25) * 14;
      ctx.quadraticCurveTo(mx, my, q.x, q.y); ctx.stroke();
      ctx.strokeStyle = '#7dffad'; ctx.lineWidth = 1.5; ctx.stroke();
      for (let k = 1; k < 5; k++) { const u = k / 5, lx = hx + (q.x - hx) * u, ly = hy + (q.y - hy) * u + Math.sin(u * Math.PI) * (my - (hy + q.y) / 2); glyph(SYM.trefle, lx, ly - 6, 11, '#7dffad', u * 4); }
      ctx.translate(q.x, q.y); ctx.rotate(q.age * 20 * Math.sign(q.vx || 1));
      ctx.shadowBlur = 24; ctx.drawImage(cardSprite('V', q.suit), -17, -23, 34, 46);
      break;
    }
    case 'hclover': {
      const pul = 1 + Math.sin(q.age * 25) * 0.12;
      ctx.shadowColor = c; ctx.shadowBlur = 24;
      ctx.fillStyle = 'rgba(56,224,123,.25)'; ctx.beginPath(); ctx.arc(q.x, q.y, 20 * pul, 0, 7); ctx.fill();
      glyph(SYM.trefle, q.x, q.y, 32 * pul, '#7dffad', q.age * 12);
      break;
    }
    case 'quake': {
      ctx.shadowColor = c; ctx.shadowBlur = 16;
      for (let k = -3; k <= 3; k++) {
        const x = q.x - Math.sign(q.vx) * Math.abs(k) * 10 + k * 7, h = (34 - Math.abs(k) * 7) * (0.8 + 0.3 * Math.sin(t * 40 + k));
        ctx.fillStyle = k % 2 ? '#5a3a1a' : '#2f8f4e';
        ctx.beginPath(); ctx.moveTo(x - 7, q.y); ctx.quadraticCurveTo(x - 2, q.y - h * 0.6, x + Math.sin(k) * 4, q.y - h); ctx.quadraticCurveTo(x + 2, q.y - h * 0.6, x + 7, q.y); ctx.fill();
      }
      glyph(SYM.trefle, q.x, q.y - 44, 20, '#7dffad', Math.sin(t * 10) * 0.4);
      if (Math.random() < 0.7) addP({ x: q.x + rnd(-20, 20), y: q.y - 2, vx: rnd(-60, 60), vy: -rnd(120, 300), g: 900, life: 0.5, size: rnd(2, 4), c: '#8a6a40', k: 'dot' });
      if (Math.random() < 0.3) smoke(q.x, q.y - 4, 1, '120,90,60', 60);
      break;
    }
    case 'seed': ctx.shadowColor = c; ctx.shadowBlur = 10; ctx.fillStyle = '#5a3a1a'; ctx.beginPath(); ctx.arc(q.x, q.y, 7, 0, 7); ctx.fill(); glyph(SYM.trefle, q.x + 4, q.y - 7, 12, c, q.age * 6); break;
    case 'blade': {
      ctx.translate(q.x, q.y); ctx.rotate(Math.atan2(q.vy, q.vx)); ctx.scale(1.4, 1.4);
      ctx.shadowColor = c; ctx.shadowBlur = 30;
      ctx.fillStyle = 'rgba(176,140,255,.3)'; ctx.beginPath(); ctx.moveTo(-90, -6); ctx.lineTo(0, 0); ctx.lineTo(-90, 6); ctx.fill();
      ctx.fillStyle = '#1b0f33'; ctx.strokeStyle = '#e8dcff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(26, 0); ctx.quadraticCurveTo(0, -14, -22, -6); ctx.lineTo(-30, 0); ctx.lineTo(-22, 6); ctx.quadraticCurveTo(0, 14, 26, 0); ctx.fill(); ctx.stroke();
      glyph(SYM.pique, -2, 0, 14, c, Math.PI / 2);
      break;
    }
    case 'gem': ctx.shadowColor = c; ctx.shadowBlur = 26; ctx.fillStyle = '#ffd08a'; diamondPath(q.x, q.y, 15, 22, q.age * 10); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); break;
    case 'shard': ctx.fillStyle = c; diamondPath(q.x, q.y, 3, 7, Math.atan2(q.vy, q.vx) + Math.PI / 2); ctx.fill(); break;
    case 'bigdia': {
      ctx.shadowColor = c; ctx.shadowBlur = 30;
      const g = ctx.createLinearGradient(q.x - 30, q.y - 40, q.x + 30, q.y + 40); g.addColorStop(0, '#fff3d6'); g.addColorStop(0.5, '#ffa630'); g.addColorStop(1, '#a35a00');
      ctx.fillStyle = g; diamondPath(q.x, q.y, q.r * 0.8, q.r * 1.2, q.age * 3); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
      ctx.globalAlpha = 0.5; ctx.beginPath(); ctx.moveTo(q.x, q.y - q.r); ctx.lineTo(q.x, q.y + q.r); ctx.moveTo(q.x - q.r * 0.8, q.y); ctx.lineTo(q.x + q.r * 0.8, q.y); ctx.stroke();
      break;
    }
  }
  ctx.restore();
}

/* ---------------- zones ---------------- */
function zoneSeed(z, k) { const v = Math.sin(z.id * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }

function drawZoneBack(s, z) {
  const t = s.t, fade = Math.min(1, z.life * 3, z.age * 6);
  ctx.save(); ctx.globalAlpha = fade;
  switch (z.type) {
    case 'hrain': {
      const hw = z.w / 2;
      const g = ctx.createLinearGradient(0, 70, 0, GROUND); g.addColorStop(0, 'rgba(255,90,130,.25)'); g.addColorStop(1, 'rgba(255,90,130,.05)');
      ctx.fillStyle = g; ctx.fillRect(z.x - hw, 90, z.w, GROUND - 90);
      ctx.fillStyle = 'rgba(255,170,195,.85)';
      for (let k = 0; k < 7; k++) { ctx.beginPath(); ctx.arc(z.x - hw + 20 + k * (z.w - 40) / 6, 90 + Math.sin(k * 2 + t * 2) * 6, 26 + (k % 3) * 6, 0, 7); ctx.fill(); }
      for (let k = 0; k < 2; k++) addP({ x: z.x + rnd(-hw, hw), y: 100, vy: rnd(420, 560), life: (GROUND - 100) / 480, size: rnd(14, 22), c: '#ff5a82', k: 'glyph', sym: SYM.coeur, rot: rnd(-0.4, 0.4) });
      break;
    }
    case 'bramble': {
      const hw = z.w / 2;
      ctx.strokeStyle = '#4c7a2e'; ctx.lineWidth = 3; ctx.shadowColor = '#38e07b'; ctx.shadowBlur = 6;
      for (let k = 0; k < 3; k++) {
        ctx.beginPath(); ctx.moveTo(z.x - hw, z.y - 4);
        for (let x = -hw; x <= hw; x += 16) ctx.lineTo(z.x + x, z.y - 6 - Math.abs(Math.sin(x * 0.07 + k * 2 + z.id)) * (14 + k * 6));
        ctx.stroke();
      }
      ctx.fillStyle = '#9ec46a';
      for (let k = 0; k < 16; k++) { const x = z.x - hw + zoneSeed(z, k) * z.w, h = 8 + zoneSeed(z, k + 40) * 14; ctx.beginPath(); ctx.moveTo(x - 3, z.y); ctx.lineTo(x, z.y - h); ctx.lineTo(x + 3, z.y); ctx.fill(); }
      break;
    }
    case 'wall': {
      const flick = z.life < 0.6 ? (Math.sin(t * 40) > 0 ? 0.4 : 1) : 1;
      ctx.globalAlpha = fade * flick;
      const g = ctx.createLinearGradient(z.x - 20, 0, z.x + 20, 0); g.addColorStop(0, 'rgba(56,224,123,0)'); g.addColorStop(0.5, 'rgba(56,224,123,.35)'); g.addColorStop(1, 'rgba(56,224,123,0)');
      ctx.fillStyle = g; ctx.fillRect(z.x - 22, z.y - 250, 44, 250);
      ctx.shadowColor = '#38e07b'; ctx.shadowBlur = 14;
      const grow = Math.min(1, z.age * 5);
      for (let k = 0; k < 9; k++) { if (k / 9 > grow) break; glyph(SYM.trefle, z.x + Math.sin(k * 1.7 + t * 2) * 4, z.y - 14 - k * 28, 30, k % 2 ? '#38e07b' : '#7dffad', Math.sin(t * 3 + k) * 0.2); }
      break;
    }
    case 'vines':
      if (z.st === 0) {
        const pul = 0.6 + 0.4 * Math.sin(t * 16);
        ctx.strokeStyle = `rgba(56,224,123,${pul})`; ctx.lineWidth = 3; ctx.shadowColor = '#38e07b'; ctx.shadowBlur = 16;
        ctx.beginPath(); ctx.ellipse(z.x, GROUND - 2, 80, 12, 0, 0, 7); ctx.stroke();
        ctx.fillStyle = 'rgba(56,224,123,.15)'; ctx.fill();
        if (Math.random() < 0.5) addP({ x: z.x + rnd(-70, 70), y: GROUND - 4, vy: -rnd(40, 120), life: 0.4, size: 12, c: '#38e07b', k: 'glyph', sym: SYM.trefle });
      }
      break;
    case 'bigspade':
      if (z.st === 0) {
        const k = Math.min(1, z.age / 1.0);
        ctx.fillStyle = `rgba(20,0,40,${0.25 + k * 0.4})`; ctx.beginPath(); ctx.ellipse(z.x, GROUND - 2, 40 + k * 40, 8 + k * 6, 0, 0, 7); ctx.fill();
        ctx.fillStyle = `rgba(176,140,255,${0.08 + 0.08 * Math.sin(t * 20)})`; ctx.fillRect(z.x - 70, 0, 140, GROUND);
      }
      break;
  }
  ctx.restore();
}

function drawZoneFront(s, z) {
  const t = s.t;
  ctx.save();
  switch (z.type) {
    case 'vines': {
      if (z.st === 0) break;
      const tg = s.p[1 - z.o];
      const top = z.caught ? Math.min(GROUND - tg.y + 120, 520) : 80;
      const grow = Math.min(1, (z.age - 0.8) * 6) * Math.min(1, z.life * 3);
      ctx.strokeStyle = '#2f8f4e'; ctx.lineCap = 'round'; ctx.shadowColor = '#38e07b'; ctx.shadowBlur = 10;
      const squeeze = z.st === 2 ? 0.3 : 1;
      for (let k = 0; k < 6; k++) {
        const side = k % 2 ? 1 : -1, spread = (40 + k * 8) * squeeze;
        ctx.lineWidth = 9 - k;
        ctx.beginPath(); ctx.moveTo(z.x + side * spread, GROUND);
        const h = top * grow;
        ctx.bezierCurveTo(z.x + side * spread * 1.4, GROUND - h * 0.4, z.x - side * 30 * squeeze, GROUND - h * 0.7 + Math.sin(t * 5 + k) * 8, z.x + side * 10, GROUND - h);
        ctx.stroke();
      }
      ctx.fillStyle = '#38e07b';
      for (let k = 0; k < 10; k++) glyph(SYM.trefle, z.x + Math.sin(k * 2.3) * 40 * squeeze, GROUND - (k / 10) * top * grow, 14, '#7dffad', k);
      break;
    }
    case 'bigspade': {
      const fall = clamp((z.age - 0.7) / 0.3, 0, 1);
      if (z.age < 0.7) break;
      const y = -260 + (GROUND - 120 + 260) * (fall * fall);
      ctx.globalAlpha = Math.min(1, z.life * 2);
      ctx.translate(z.x, y);
      ctx.shadowColor = '#b08cff'; ctx.shadowBlur = 40;
      const g = ctx.createLinearGradient(-60, 0, 60, 0); g.addColorStop(0, '#2a1458'); g.addColorStop(0.5, '#8a5cff'); g.addColorStop(1, '#2a1458');
      ctx.fillStyle = g; ctx.strokeStyle = '#efe6ff'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 130); ctx.bezierCurveTo(-70, 40, -80, -40, -20, -60); ctx.lineTo(-10, -170); ctx.lineTo(10, -170); ctx.lineTo(20, -60); ctx.bezierCurveTo(80, -40, 70, 40, 0, 130); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1b0f33'; ctx.fillRect(-40, -80, 80, 12);
      if (fall < 1) { ctx.globalAlpha = 0.3; ctx.fillStyle = '#b08cff'; ctx.fillRect(-30, -420, 60, 260); }
      break;
    }
    case 'laser': {
      const k = z.life / 0.4, w = 30 * k + 6 * Math.sin(t * 80);
      ctx.globalCompositeOperation = 'lighter';
      ctx.shadowColor = '#ffa630'; ctx.shadowBlur = 30;
      ctx.fillStyle = `rgba(255,166,48,${0.6 * k})`; ctx.fillRect(Math.min(z.x, z.x2), z.y - w, Math.abs(z.x2 - z.x), w * 2);
      ctx.fillStyle = `rgba(255,250,235,${k})`; ctx.fillRect(Math.min(z.x, z.x2), z.y - w * 0.35, Math.abs(z.x2 - z.x), w * 0.7);
      for (let i = 0; i < 4; i++) { const x = z.x + (z.x2 - z.x) * Math.random(); ctx.fillStyle = '#fff'; diamondPath(x, z.y + rnd(-w, w), 3, 6, 0); ctx.fill(); }
      break;
    }
    case 'tornado': {
      const fade = Math.min(1, z.life * 3, z.age * 4);
      ctx.globalAlpha = fade * 0.25;
      const g = ctx.createLinearGradient(z.x - 90, 0, z.x + 90, 0); g.addColorStop(0, 'rgba(255,166,48,0)'); g.addColorStop(0.5, 'rgba(255,200,120,.8)'); g.addColorStop(1, 'rgba(255,166,48,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(z.x - 30, GROUND); ctx.lineTo(z.x - 110, GROUND - 440); ctx.lineTo(z.x + 110, GROUND - 440); ctx.lineTo(z.x + 30, GROUND); ctx.fill();
      ctx.shadowColor = '#ffa630'; ctx.shadowBlur = 8;
      for (let k = 0; k < 34; k++) {
        const h = (k / 34) * 440, a = t * 9 + k * 0.75, r = 26 + h * 0.18;
        const depth = Math.sin(a);
        ctx.globalAlpha = fade * (0.55 + depth * 0.45);
        ctx.fillStyle = depth > 0 ? '#ffe0a8' : '#d07a10';
        diamondPath(z.x + Math.cos(a) * r, GROUND - h, 5, 9, a);
        ctx.fill();
      }
      break;
    }
  }
  ctx.restore();
}

/* ---------------- HUD ---------------- */
let KB = 'azerty';
// lettres qui changent selon le clavier : Lucky (7) et Boomerang (8)
const KB_LETTERS = { azerty: { L: 'A', B: 'Z' }, qwerty: { L: 'Q', B: 'W' } };
let KEYLBL = [];
function setKeyLabels() { const L = KB_LETTERS[KB]; KEYLBL = ['ESP', 'ESP', 'ESP', 'ESP', 'ESP', L.L, L.B, 'E', 'R', 'T', 'Y', 'U', 'I']; }
setKeyLabels();
const SLOT_TXT = { 5: 'LUCKY', 6: 'BOOM', 7: 'PARADE', 8: 'DASH' };
// ordre d'affichage : paquet 2-6, puis les touches dans l'ordre du clavier (A/Q Z/W E R T Y U I)
const ROW_ORDER = [SLOT.LUCKY, SLOT.BOOM, SLOT.PARRY, SLOT.DASH, SLOT.V, SLOT.D, SLOT.R, SLOT.A];
const ROW_W = sc => (9 * 54 - 8 + 12) * sc;

function keyPill(label, cx, y, sc) {
  ctx.font = `800 ${10 * sc}px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const tw = ctx.measureText(label).width + 8;
  rr(ctx, cx - tw / 2, y, tw, 13, 4); ctx.fillStyle = '#120c24'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillText(label, cx, y + 6.5);
}

function cdOverlay(x, y, w, h, sc, ratio, label) {
  ctx.save(); rr(ctx, x, y, w, h, 5 * sc); ctx.clip();
  ctx.fillStyle = 'rgba(10,6,25,.55)'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(10,6,25,.45)'; ctx.fillRect(x, y + h * (1 - ratio), w, h * ratio);
  ctx.restore();
  if (!label) return;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff'; ctx.font = `900 ${(label.length > 2 ? 11 : 18) * sc}px ${FONT}`;
  ctx.lineWidth = 3 * sc; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(label, x + w / 2, y + h / 2); ctx.fillText(label, x + w / 2, y + h / 2);
}

// paquet des cartes simples 2 à 6 (Espace)
function drawSimpleStack(p, x, y, sc, keys) {
  const w = 46 * sc, h = 58 * sc, c = col(p.suit);
  let ready = 0, minCd = 99;
  for (let i = 0; i < 5; i++) { if (p.cd[i] <= 0) ready++; else minCd = Math.min(minCd, p.cd[i]); }
  ctx.save();
  for (let k = 2; k >= 1; k--) {   // cartes en éventail derrière
    ctx.save(); ctx.translate(x + w / 2, y + h); ctx.rotate(-k * 0.09); ctx.translate(-(x + w / 2), -(y + h));
    rr(ctx, x - k * 2 * sc, y, w, h, 5 * sc); ctx.fillStyle = k <= ready - 1 ? '#efe9db' : '#8a8396'; ctx.fill();
    ctx.lineWidth = 1.5 * sc; ctx.strokeStyle = c; ctx.stroke(); ctx.restore();
  }
  rr(ctx, x, y, w, h, 5 * sc); ctx.fillStyle = '#fbf6ea'; ctx.fill();
  ctx.lineWidth = 2 * sc; ctx.strokeStyle = c; ctx.stroke();
  ctx.fillStyle = c; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = `900 ${11 * sc}px ${FONT}`; ctx.fillText('2–6', x + 4 * sc, y + 3 * sc);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `${20 * sc}px ${SYMFONT}`; ctx.fillText(SYM[p.suit], x + w / 2, y + h * 0.5);
  // pastilles : une par carte prête
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.arc(x + w / 2 + (i - 2) * 7.5 * sc, y + h * 0.8, 2.6 * sc, 0, 7);
    ctx.fillStyle = i < ready ? c : 'rgba(40,30,60,.35)'; ctx.fill();
  }
  if (ready === 0) cdOverlay(x, y, w, h, sc, Math.min(1, minCd / CDMAX[0]), Math.ceil(minCd).toString());
  if (keys) keyPill('ESPACE', x + w / 2, y + h - 6, sc);
  ctx.restore();
}

function drawSlotCard(p, i, x, y, sc, keys) {
  const w = 46 * sc, h = 58 * sc, c = col(p.suit);
  ctx.save();
  const active = (i === SLOT.PARRY && p.parryT > 0) || (i === SLOT.BOOM && p.boomOut);
  if (active) { ctx.shadowColor = '#fff'; ctx.shadowBlur = 16; }
  rr(ctx, x, y, w, h, 5 * sc);
  ctx.fillStyle = i >= 9 ? '#fff4dc' : '#e9e4ff'; ctx.fill();
  ctx.lineWidth = 2 * sc; ctx.strokeStyle = i >= 9 ? '#e8b04a' : c; ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.fillStyle = c; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.font = `900 ${13 * sc}px ${FONT}`; ctx.fillText(RANKS[i], x + 4 * sc, y + 3 * sc);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (SLOT_TXT[i]) {
    ctx.font = `${18 * sc}px ${SYMFONT}`;
    ctx.fillText(i === 5 ? '★' : i === 6 ? '↻' : i === 7 ? '❂' : '➤', x + w / 2, y + h * 0.52);
    if (sc > 0.6) { ctx.font = `800 ${7 * sc}px ${FONT}`; ctx.fillStyle = '#5a4a80'; ctx.fillText(SLOT_TXT[i], x + w / 2, y + h * 0.82); }
  } else {
    ctx.font = `${24 * sc}px ${SYMFONT}`; ctx.fillText(SYM[p.suit], x + w / 2, y + h * 0.58);
  }
  let ratio = 0, label = '';
  if (i === SLOT.LUCKY) { if (p.lucky) { ratio = 1; label = '✕'; } }
  else if (i === SLOT.BOOM && p.boomOut) { ratio = 1; label = 'vol'; }
  else if (i === SLOT.PARRY && p.parryT > 0) { ratio = 0; }
  else if (p.cd[i] > 0) { const mx = i === SLOT.PARRY ? 8 : CDMAX[i]; ratio = Math.min(1, p.cd[i] / mx); label = Math.ceil(p.cd[i]).toString(); }
  if (ratio > 0) cdOverlay(x, y, w, h, sc, ratio, label);
  if (i === SLOT.PARRY && p.parryT > 0) { ctx.fillStyle = 'rgba(190,233,255,.45)'; ctx.fillRect(x, y + h * (1 - p.parryT / 2), w, h * p.parryT / 2); }
  if (keys) keyPill(KEYLBL[i], x + w / 2, y + h - 6, sc);
  ctx.restore();
}

function drawCardRow(p, x0, y0, sc, keys) {
  const gap = 54 * sc;
  drawSimpleStack(p, x0, y0, sc, keys);
  let x = x0 + gap + 12 * sc;
  for (const i of ROW_ORDER) { drawSlotCard(p, i, x, y0, sc, keys); x += gap; }
}

function drawBar(s, i, meIdx, dt, names) {
  const p = s.p[i], left = i === 0, w = 440, h = 22, x = left ? 28 : W - 28 - w, y = 20, c = col(p.suit);
  if (fx.lag[i] < p.hp) fx.lag[i] = p.hp; else fx.lag[i] += (p.hp - fx.lag[i]) * Math.min(1, dt * 2.5);
  ctx.save();
  rr(ctx, x - 3, y - 3, w + 6, h + 6, 8); ctx.fillStyle = 'rgba(8,5,20,.8)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.25)'; ctx.lineWidth = 1.5; ctx.stroke();
  const lw = w * fx.lag[i] / MAXHP, hw = w * p.hp / MAXHP;
  ctx.fillStyle = 'rgba(255,255,255,.7)'; ctx.fillRect(left ? x : x + w - lw, y, lw, h);
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#ffffff'); g.addColorStop(0.25, c); g.addColorStop(1, SUITS[p.suit].dark);
  ctx.fillStyle = g; ctx.fillRect(left ? x : x + w - hw, y, hw, h);
  ctx.fillStyle = 'rgba(0,0,0,.25)'; for (let k = 1; k < 10; k++) ctx.fillRect(x + k * w / 10, y, 1, h);
  // nom
  ctx.font = `900 16px ${FONT}`; ctx.textBaseline = 'top'; ctx.textAlign = left ? 'left' : 'right';
  const nm = `${names[i]}  ${SYM[p.suit]} ${SUITS[p.suit].name.toUpperCase()}`;
  ctx.fillStyle = '#fff'; ctx.fillText(nm, left ? x : x + w, y + h + 6);
  ctx.font = `800 14px ${FONT}`; ctx.fillStyle = c; ctx.textAlign = left ? 'right' : 'left';
  ctx.fillText(Math.ceil(p.hp) + ' / ' + MAXHP, left ? x + w : x, y + h + 7);
  // statuts
  const st = [];
  if (p.shield > 0) st.push(['BULLE', '#ff8fb0']);
  if (p.crit > 0) st.push(['CRIT ×2', '#7dffad']);
  if (p.invert > 0) st.push(['INVERSÉ', '#ff8fb0']);
  if (p.root > 0) st.push(['IMMOBILE', '#7dffad']);
  if (p.slow > 0) st.push(['RALENTI', '#d7b98a']);
  if (p.clone > 0) st.push(['CLONE', '#b08cff']);
  if (p.parryT > 0) st.push(['PARADE', '#bfe9ff']);
  ctx.font = `800 11px ${FONT}`; ctx.textBaseline = 'middle';
  let sx = left ? x : x + w;
  for (const [txt, cc] of st) {
    const tw = ctx.measureText(txt).width + 12;
    const bx = left ? sx : sx - tw;
    rr(ctx, bx, y + h + 28, tw, 16, 5); ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.fill(); ctx.strokeStyle = cc; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = cc; ctx.textAlign = 'center'; ctx.fillText(txt, bx + tw / 2, y + h + 36.5);
    sx += left ? tw + 5 : -(tw + 5);
  }
  ctx.restore();
  // mini rangée de cartes de l'adversaire
  if (i !== meIdx) drawCardRow(p, left ? x : x + w - ROW_W(0.42), y + h + 50, 0.42, false);
}

function drawHUD(s, me, dt, names) {
  drawBar(s, 0, me, dt, names); drawBar(s, 1, me, dt, names);
  const sc = 1, total = ROW_W(sc);
  drawCardRow(s.p[me], (W - total) / 2, H - 70, sc, true);
  if (s.ph === 'cd') {
    const n = Math.ceil(s.pt), k = s.pt - Math.floor(s.pt);
    ctx.save(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = `900 ${120 + k * 60}px ${FONT}`; ctx.globalAlpha = Math.min(1, k * 2 + 0.2);
    ctx.lineWidth = 8; ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeText(n, W / 2, H / 2 - 40);
    ctx.fillStyle = '#ffe14d'; ctx.fillText(n, W / 2, H / 2 - 40);
    ctx.restore();
  }
}

function drawBanner() {
  const b = fx.banner; if (!b) return;
  const k = 1 - b.t / b.max, pop = k < 0.12 ? 0.6 + k / 0.12 * 0.5 : 1.1 - Math.min(0.1, (k - 0.12));
  ctx.save(); ctx.translate(W / 2, H * 0.36); ctx.scale(pop, pop);
  ctx.globalAlpha = Math.min(1, b.t * 3);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 64px ${FONT}`;
  ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.strokeText(b.txt, 0, 0);
  ctx.shadowColor = b.c; ctx.shadowBlur = 24; ctx.fillStyle = b.c; ctx.fillText(b.txt, 0, 0);
  if (b.sub) { ctx.shadowBlur = 0; ctx.font = `800 22px ${FONT}`; ctx.lineWidth = 5; ctx.strokeText(b.sub, 0, 48); ctx.fillStyle = '#fff'; ctx.fillText(b.sub, 0, 48); }
  ctx.restore();
}

function drawPetals() {
  ctx.fillStyle = 'rgba(255,183,207,.75)';
  for (const p of fx.petals) {
    ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, 0.55 + 0.45 * Math.sin(p.ph * 3));
    ctx.beginPath(); ctx.ellipse(0, 0, p.s, p.s * 0.55, 0, 0, 7); ctx.fill(); ctx.restore();
  }
}

/* ---------------- rendu principal ---------------- */
function render(s, dt, me, hud, names) {
  if (!BG) buildBG();
  fx.time += dt;
  updateFx(dt);
  ctx.save();
  if (fx.shake > 0) ctx.translate(rnd(-fx.shake, fx.shake) * 0.6, rnd(-fx.shake, fx.shake) * 0.6);
  ctx.fillStyle = '#05030c'; ctx.fillRect(-40, -40, W + 80, H + 80);
  ctx.drawImage(BG, 0, 0);
  drawPetals();
  if (s) {
    for (const z of s.z) drawZoneBack(s, z);
    for (const p of s.p) drawPlayer(s, p, me, hud);
    for (const q of s.pr) drawProj(s, q);
    for (const z of s.z) drawZoneFront(s, z);
  }
  drawParts();
  ctx.restore();
  if (fx.flash > 0) { ctx.fillStyle = `rgba(${fx.flashC},${Math.min(0.7, fx.flash)})`; ctx.fillRect(0, 0, W, H); }
  if (s && hud) drawHUD(s, me, dt, names);
  if (hud) drawBanner();
}
