'use strict';
/* =========================================================
   CARTES NINJA — menus, clavier, bot, boucle principale
   ========================================================= */
const $ = id => document.getElementById(id);

let mode = 'attract';      // attract | local | host | guest
let S = null;              // état de jeu affiché
let localIdx = 0;
let screen = 'main';
let paused = false;
let held = 0, pressed = 0;
let remote = { h: 0, p: 0 };
let acc = 0, last = performance.now(), lastSend = 0;
let pendingEv = [];
let bots = [null, null];
let rematch = [0, 0];
let menuIdx = 0;
let mySuit = 'coeur';
try { const v = localStorage.getItem('cn-suit'); if (SUIT_KEYS.includes(v)) mySuit = v; } catch (e) { /* ignore */ }
const inviteCode = (new URLSearchParams(location.search).get('partie') || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);

/* ---------------- descriptions des couleurs ---------------- */
const SUIT_INFO = {
  coeur:   { V: 'Carte qui vole de la vie', D: 'Bulle-cœur : absorbe un coup', R: 'Pluie de cœurs : blesse et te soigne si tu restes dessous', A: 'Flèche de Cupidon : contrôles inversés 2 s', J: 'Cœur géant qui frappe et rend de la vie' },
  trefle:  { V: 'Liane-grappin : attire l’adversaire vers toi', D: 'Rafale de 3 trèfles guidés qui ralentissent', R: 'Séisme de racines : onde au sol qui projette en l’air (saute pour l’éviter)', A: 'Trèfle à 4 feuilles : 4 s de critiques ×2 et +30 % de vitesse', J: 'Lianes qui bloquent puis écrasent' },
  pique:   { V: 'Carte qui transperce plusieurs fois', D: 'Clone d\'ombre qui imite tes lancers 3 s', R: 'Disparition, puis coup violent dans le dos', A: 'Lame qui traverse la parade', J: 'Lame-pique géante tombée du ciel' },
  carreau: { V: 'Carte-diamant qui éclate en éclats', D: 'Éventail de 5 cartes-diamants', R: 'Diamant géant qui rebondit sur les murs', A: 'Laser de cristal chargé, lent mais dévastateur', J: 'Tornade de diamants autour de l\'adversaire' },
};

function buildSuitUI() {
  const box = $('suits'); box.innerHTML = '';
  SUIT_KEYS.forEach((k, i) => {
    const d = document.createElement('div');
    d.className = 'suit'; d.style.color = SUITS[k].color; d.dataset.k = k;
    d.innerHTML = `<span class="c">A</span><span class="s">${SYM[k]}</span><span class="n">${SUITS[k].name}</span>`;
    d.onclick = () => { setSuit(k); };
    box.appendChild(d);
  });
  const tb = $('suitTable'); tb.innerHTML = '';
  for (const k of SUIT_KEYS) {
    const c = document.createElement('div'); c.className = 'st-card'; c.style.color = SUITS[k].color; c.dataset.k = k;
    const I = SUIT_INFO[k];
    c.innerHTML = `<h3>${SYM[k]} ${SUITS[k].name} <small>(${SUITS[k].theme})</small></h3>` +
      `<div><b>Valet T</b>${I.V}</div><div><b>Dame Y</b>${I.D}</div><div><b>Roi U</b>${I.R}</div><div><b>As I</b>${I.A}</div><div><b>Joker</b>${I.J}</div>`;
    tb.appendChild(c);
  }
  setSuit(mySuit, true);
}

function setSuit(k, silent) {
  mySuit = k;
  try { localStorage.setItem('cn-suit', k); } catch (e) { /* ignore */ }
  document.querySelectorAll('.suit').forEach(d => d.classList.toggle('sel', d.dataset.k === k));
  document.querySelectorAll('.st-card').forEach(d => d.classList.toggle('me', d.dataset.k === k));
  $('suitDesc').innerHTML = `<b>${SUITS[k].name}</b> — ${SUITS[k].theme} · Joker : ${SUIT_INFO[k].J.toLowerCase()}`;
  if (!silent) sfx('ui');
}

function setMenu(i) {
  const items = [...document.querySelectorAll('#mainMenu li')];
  menuIdx = (i + items.length) % items.length;
  items.forEach((li, j) => li.classList.toggle('sel', j === menuIdx));
}

function show(name) {
  screen = name;
  document.querySelectorAll('.screen').forEach(s => s.classList.toggle('on', s.id === 'scr-' + name));
  if (name === 'join') setTimeout(() => $('joinCode').focus(), 30);
  else if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
}

let toastT = null;
function toast(msg, ms = 3200) {
  const t = $('toast'); t.textContent = msg; t.classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms);
}

/* ---------------- disposition du clavier ---------------- */
function setKb(k, save) {
  KB = k; setKeyLabels();
  if (save) { try { localStorage.setItem('cn-kb', k); } catch (e) { /* ignore */ } toast('Clavier ' + k.toUpperCase() + ' : Lucky = ' + KB_LETTERS[k].L + ', Boomerang = ' + KB_LETTERS[k].B, 1800); }
  const L = KB_LETTERS[k];
  document.querySelectorAll('.kb-l').forEach(el => el.textContent = L.L);
  document.querySelectorAll('.kb-b').forEach(el => el.textContent = L.B);
  document.querySelectorAll('.kb-name').forEach(el => el.textContent = k.toUpperCase());
}
function detectKb() {
  let saved = null;
  try { saved = localStorage.getItem('cn-kb'); } catch (e) { /* ignore */ }
  if (saved === 'azerty' || saved === 'qwerty') { setKb(saved); return; }
  setKb((navigator.language || '').toLowerCase().startsWith('fr') ? 'azerty' : 'qwerty');
  // détection précise quand le navigateur le permet (Chrome, Edge)
  if (navigator.keyboard && navigator.keyboard.getLayoutMap) {
    navigator.keyboard.getLayoutMap().then(m => { const q = m.get('KeyQ'); if (q === 'a') setKb('azerty'); else if (q === 'q') setKb('qwerty'); }).catch(() => {});
  }
}

/* ---------------- clavier ---------------- */
function keyBit(e) {
  switch (e.code) {
    case 'ArrowLeft': return K.LEFT;
    case 'ArrowRight': return K.RIGHT;
    case 'ArrowUp': return K.UP;
    case 'ArrowDown': return K.DOWN;
    case 'Space': return K.SPACE;
    case 'Digit7': case 'Numpad7': return K.LUCKY;
    case 'Digit8': case 'Numpad8': return K.BOOM;
    case 'Digit9': case 'Numpad9': return K.PARRY;
    case 'Digit0': case 'Numpad0': return K.DASH;
  }
  // lettres : position physique de la touche, identique en AZERTY et QWERTY
  // AZERTY : A Z E R T Y U I  —  QWERTY : Q W E R T Y U I
  // = 7 (Lucky) 8 (Boomerang) 9 (Parade) 10 (Dash) Valet Dame Roi As
  switch (e.code) {
    case 'KeyQ': return K.LUCKY;
    case 'KeyW': return K.BOOM;
    case 'KeyE': return K.PARRY;
    case 'KeyR': return K.DASH;
    case 'KeyT': return K.J;
    case 'KeyY': return K.Q;
    case 'KeyU': return K.KING;
    case 'KeyI': return K.ACE;
  }
  return -1;
}

const inGame = () => (mode === 'local' || mode === 'host' || mode === 'guest') && screen === 'game';

addEventListener('keydown', e => {
  audio();
  if (document.activeElement === $('joinCode')) {
    if (e.key === 'Enter') { e.preventDefault(); doJoin(); }
    else if (e.key === 'Escape') { e.preventDefault(); goMenu(); }
    return;
  }
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  const b = keyBit(e);
  if (inGame()) {
    if (b >= 0) { e.preventDefault(); if (!e.repeat) { held |= 1 << b; pressed |= 1 << b; } return; }
  } else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
  uiKey(e);
});
addEventListener('keyup', e => { const b = keyBit(e); if (b >= 0) held &= ~(1 << b); });
addEventListener('blur', () => { held = 0; });

function uiKey(e) {
  const k = e.key;
  if ((k === 'm' || k === 'M') && screen !== 'join') { soundOn = !soundOn; toast(soundOn ? 'Son activé' : 'Son coupé', 1200); return; }
  switch (screen) {
    case 'main':
      if (k === 'ArrowLeft' || k === 'ArrowRight') { const i = SUIT_KEYS.indexOf(mySuit); setSuit(SUIT_KEYS[(i + (k === 'ArrowLeft' ? 3 : 1)) % 4]); }
      else if (k === 'ArrowUp') { setMenu(menuIdx - 1); sfx('ui'); }
      else if (k === 'ArrowDown') { setMenu(menuIdx + 1); sfx('ui'); }
      else if (k === 'Enter' || e.code === 'Space') menuAction(document.querySelectorAll('#mainMenu li')[menuIdx].dataset.a);
      else if (['1', '2', '3', '4'].includes(k)) setSuit(SUIT_KEYS[+k - 1]);
      break;
    case 'host':
      if (k === 'Escape') goMenu();
      else if (k === 'c' || k === 'C') copyLink();
      break;
    case 'join':
      if (k === 'Enter') doJoin();
      else if (k === 'Escape') goMenu();
      else $('joinCode').focus();
      break;
    case 'train': trainKey(k); break;
    case 'help':
      if (k === 'Escape' || k === 'Enter' || k === 'Backspace') show('main');
      break;
    case 'game':
      if (k === 'Escape') { show('pause'); if (mode === 'local') paused = true; $('pauseInfo').textContent = mode === 'local' ? 'Jeu en pause. Quitter l\'entraînement ?' : 'La partie continue ! Quitter et abandonner ?'; }
      break;
    case 'pause':
      if (k === 'Escape') { paused = false; show('game'); }
      else if (k === 'Enter') goMenu();
      break;
    case 'end':
      if (k === 'Enter') askRematch();
      else if (k === 'Escape') goMenu();
      break;
  }
}

function menuAction(a) {
  sfx('ui');
  if (a === 'train') openTrain();
  else if (a === 'help') show('help');
  else if (a === 'host') startHost();
  else if (a === 'kb') setKb(KB === 'azerty' ? 'qwerty' : 'azerty', true);
  else if (a === 'join') { show('join'); $('joinStatus').textContent = ' '; $('joinStatus').classList.remove('err'); if (inviteCode) $('joinCode').value = inviteCode; }
}

document.querySelectorAll('#mainMenu li').forEach((li, i) => {
  li.addEventListener('mouseenter', () => setMenu(i));
  li.addEventListener('click', () => { setMenu(i); menuAction(li.dataset.a); });
});
document.querySelectorAll('#scr-train .opt').forEach((el, i) => el.addEventListener('click', () => { train.row = i; if (i === 2) startTraining(); else trainKey('ArrowRight'); }));
$('btnRematch').onclick = () => askRematch();
$('btnMenu').onclick = () => goMenu();

/* ---------------- modes de jeu ---------------- */
function randomSuit() { return SUIT_KEYS[Math.floor(Math.random() * 4)]; }
function newAttract() { bots = [makeBot(0.7), makeBot(0.7)]; const g = newGame(randomSuit(), randomSuit()); g.pt = 0.5; return g; }

/* ---------------- réglages de l'entraînement ---------------- */
const LEVELS = [
  { id: 'dummy', name: 'Mannequin', desc: 'Inerte, ne meurt jamais et se soigne tout seul : idéal pour tester tes cartes.' },
  { id: 'easy', name: 'Facile', desc: 'Lent à réagir, tire peu. Parfait pour débuter.', skill: 0.45 },
  { id: 'medium', name: 'Moyen', desc: 'Un ninja correct : esquive, pare et utilise ses spéciales.', skill: 1 },
  { id: 'hard', name: 'Difficile', desc: 'Réflexes affûtés, tir rapide et parades fréquentes.', skill: 1.9 },
];
const BOT_SUITS = ['random', ...SUIT_KEYS];
const train = { row: 0, level: 2, suit: 0 };
try { const v = JSON.parse(localStorage.getItem('cn-train') || '{}'); if (v.level >= 0 && v.level < 4) train.level = v.level; if (v.suit >= 0 && v.suit < 5) train.suit = v.suit; } catch (e) { /* ignore */ }

function openTrain() { train.row = 0; renderTrain(); show('train'); }
function renderTrain() {
  const lv = LEVELS[train.level], su = BOT_SUITS[train.suit];
  $('trLevel').textContent = lv.name; $('trLevelDesc').textContent = lv.desc;
  $('trSuit').textContent = su === 'random' ? 'Aléatoire' : SYM[su] + ' ' + SUITS[su].name;
  $('trSuit').style.color = su === 'random' ? '' : SUITS[su].color;
  document.querySelectorAll('#scr-train .opt').forEach((el, i) => el.classList.toggle('sel', i === train.row));
  try { localStorage.setItem('cn-train', JSON.stringify({ level: train.level, suit: train.suit })); } catch (e) { /* ignore */ }
}
function trainKey(k) {
  if (k === 'ArrowUp' || k === 'ArrowDown') { train.row = (train.row + (k === 'ArrowUp' ? 2 : 1)) % 3; sfx('ui'); renderTrain(); }
  else if (k === 'ArrowLeft' || k === 'ArrowRight') {
    const d = k === 'ArrowLeft' ? -1 : 1;
    if (train.row === 0) train.level = (train.level + d + 4) % 4;
    else if (train.row === 1) train.suit = (train.suit + d + 5) % 5;
    sfx('ui'); renderTrain();
  } else if (k === 'Enter') startTraining();
  else if (k === 'Escape') show('main');
}

function startTraining() {
  Net.destroy();
  mode = 'local'; localIdx = 0; paused = false;
  const lv = LEVELS[train.level], su = BOT_SUITS[train.suit];
  bots = [null, lv.id === 'dummy' ? null : makeBot(lv.skill)];
  S = newGame(mySuit, su === 'random' ? randomSuit() : su);
  if (lv.id === 'dummy') S.dummy = 1;
  resetFx(); acc = 0;
  show('game');
}

function goMenu() {
  Net.onClose = null; Net.onError = null; Net.onMsg = null; Net.onOpen = null;
  Net.destroy();
  mode = 'attract'; paused = false; held = 0; pressed = 0;
  S = newAttract(); resetFx();
  show('main');
}

function startHost() {
  if (!Net.available()) { toast('PeerJS n\'a pas pu être chargé : vérifie ta connexion Internet.'); return; }
  show('host');
  $('hostCode').textContent = '· · · · ·'; $('hostLink').textContent = '';
  $('hostStatus').textContent = 'Connexion au serveur de mise en relation…'; $('hostStatus').classList.remove('err');
  Net.onError = e => { $('hostStatus').textContent = Net.errorText(e); $('hostStatus').classList.add('err'); if (mode === 'host') { toast(Net.errorText(e)); } };
  Net.onOpen = () => { $('hostStatus').textContent = 'Adversaire trouvé ! Lancement…'; Net.send({ t: 'hello', suit: mySuit, v: GAME_VERSION }); };
  Net.onMsg = hostMsg;
  Net.onClose = () => onDisconnect();
  Net.host(code => {
    $('hostCode').textContent = code;
    $('hostLink').textContent = location.origin + location.pathname + '?partie=' + code;
    $('hostStatus').textContent = 'En attente de ton adversaire…';
  });
}

function copyLink() {
  const txt = $('hostLink').textContent;
  if (!txt) return;
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('Lien copié !', 1500), () => toast('Copie impossible : sélectionne le lien à la main.'));
}

function hostMsg(m) {
  if (m.t === 'hello') {
    checkVersion(m.v);
    S = newGame(mySuit, SUIT_KEYS.includes(m.suit) ? m.suit : 'coeur');
    mode = 'host'; localIdx = 0; rematch = [0, 0]; remote = { h: 0, p: 0 }; pendingEv = [];
    resetFx(); acc = 0; show('game');
  } else if (m.t === 'in' && mode === 'host') {
    remote.h = m.h | 0; remote.p |= m.p | 0;
  } else if (m.t === 'rematch' && mode === 'host') {
    rematch[1] = 1; checkRematch();
  }
}

function doJoin() {
  const code = $('joinCode').value.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const st = $('joinStatus');
  if (code.length !== 5) { st.textContent = 'Le code fait 5 caractères.'; st.classList.add('err'); return; }
  if (!Net.available()) { st.textContent = 'PeerJS n\'a pas pu être chargé : vérifie ta connexion Internet.'; st.classList.add('err'); return; }
  st.classList.remove('err'); st.textContent = 'Connexion à la partie ' + code + '…';
  $('joinCode').blur(); screen = 'join';
  Net.onError = e => { st.textContent = Net.errorText(e); st.classList.add('err'); if (mode === 'guest') toast(Net.errorText(e)); };
  Net.onOpen = () => { st.textContent = 'Connecté ! En attente du lancement…'; Net.send({ t: 'hello', suit: mySuit, v: GAME_VERSION }); };
  Net.onMsg = guestMsg;
  Net.onClose = () => onDisconnect();
  Net.join(code);
}

function checkVersion(v) {
  if (v !== GAME_VERSION) toast('Versions différentes (toi v' + GAME_VERSION + ', ton adversaire v' + (v || '?') + ') : rechargez tous les deux la page avec Ctrl+F5.', 7000);
}

function guestMsg(m) {
  if (m.t === 'hello') { checkVersion(m.v); return; }
  if (m.t === 's') {
    const st = m.s;
    if (mode !== 'guest') { mode = 'guest'; localIdx = 1; resetFx(); show('game'); }
    else if (S && S.ph === 'over' && st.ph !== 'over') { resetFx(); show('game'); $('endStatus').textContent = ''; }
    S = st;
    if (S.ev && S.ev.length) fxHandle(S.ev, true);
  } else if (m.t === 'rm') {
    if (screen === 'end') $('endStatus').textContent = m.r[0] && !m.r[1] ? 'Ton adversaire veut une revanche ! (Entrée)' : (m.r[1] ? 'En attente de ton adversaire…' : '');
  } else if (m.t === 'full') {
    $('joinStatus').textContent = 'Cette partie est déjà pleine.'; $('joinStatus').classList.add('err');
  }
}

function onDisconnect() {
  if (mode === 'host' || mode === 'guest') { toast('Ton adversaire s\'est déconnecté.', 4000); goMenu(); }
  else if (screen === 'join') { $('joinStatus').textContent = 'Connexion fermée.'; $('joinStatus').classList.add('err'); }
}

function showEnd() {
  const w = S.win;
  const title = $('endTitle'), sub = $('endSub');
  if (w === -2) { title.textContent = 'ÉGALITÉ !'; title.style.color = '#ffe14d'; sub.textContent = 'Double K.O. — personne ne gagne.'; }
  else if (w === localIdx) { title.textContent = 'VICTOIRE !'; title.style.color = col(S.p[localIdx].suit); sub.textContent = mode === 'local' ? 'Le bot est au tapis. Bien joué, ninja !' : 'Ton adversaire mord la poussière !'; }
  else { title.textContent = 'DÉFAITE…'; title.style.color = '#9a90b8'; sub.textContent = 'Le ' + SUITS[S.p[1 - localIdx].suit].name + ' a eu le dernier mot.'; }
  $('endStatus').textContent = '';
  $('btnRematch').innerHTML = (mode === 'local' ? 'Rejouer' : 'Revanche') + ' <kbd>Entrée</kbd>';
  show('end');
}

function askRematch() {
  if (mode === 'local') { startTraining(); return; }
  if (mode === 'host') { rematch[0] = 1; checkRematch(); if (!(rematch[0] && rematch[1])) $('endStatus').textContent = 'En attente de ton adversaire…'; }
  else if (mode === 'guest') { Net.send({ t: 'rematch' }); $('endStatus').textContent = 'En attente de ton adversaire…'; }
}

function checkRematch() {
  if (rematch[0] && rematch[1]) {
    S = newGame(S.p[0].suit, S.p[1].suit);
    rematch = [0, 0]; resetFx(); acc = 0; show('game');
  } else if (screen === 'end' && rematch[1] && !rematch[0]) $('endStatus').textContent = 'Ton adversaire veut une revanche ! (Entrée)';
  Net.send({ t: 'rm', r: rematch });
}

/* ---------------- bot ---------------- */
function makeBot(skill) { return { skill, moveDir: 0, moveT: 0, react: 0, lieT: 0, parryT: 0 }; }

function botInput(b, s, i, dt) {
  const me = s.p[i], foe = s.p[1 - i];
  if (!b || s.ph !== 'fight' || me.hp <= 0) return { h: 0, p: 0 };
  let h = 0, p = 0;
  const press = k => { p |= 1 << k; h |= 1 << k; };
  const R = Math.random, sk = b.skill;
  const dx = foe.x - me.x, dist = Math.abs(dx), dy = foe.y - me.y;
  b.moveT -= dt;
  if (b.moveT <= 0) {
    b.moveT = 0.25 + R() * 0.6;
    b.moveDir = dist > 520 ? Math.sign(dx) : dist < 230 ? -Math.sign(dx) : [0, 1, -1][Math.floor(R() * 3)];
    if (me.x < 80) b.moveDir = 1; if (me.x > W - 80) b.moveDir = -1;
  }
  // danger : projectile qui arrive ou attaque ultime visée sur moi
  let threat = false, danger = false;
  for (const q of s.pr) {
    if (q.o === i) continue;
    const ddx = me.x - q.x;
    if (Math.sign(ddx) === Math.sign(q.vx) && Math.abs(ddx) < 240 && Math.abs(q.y - (me.y - 55)) < 75) { threat = true; break; }
  }
  for (const z of s.z) if (z.o !== i && (z.type === 'bigspade' || z.type === 'vines' || z.type === 'tornado') && z.st !== 1 && Math.abs(z.x - me.x) < 120) danger = true;
  if (danger) { b.moveDir = me.x < W / 2 ? 1 : -1; if (me.cd[SLOT.DASH] <= 0 && R() < 0.08 * sk) press(K.DASH); }
  if (b.moveDir > 0) h |= 1 << K.RIGHT; else if (b.moveDir < 0) h |= 1 << K.LEFT;
  if (threat && R() < 0.14 * sk) {
    if (me.cd[SLOT.PARRY] <= 0 && R() < 0.45) b.parryT = 0.4 + R() * 0.6 * sk;
    else if (me.cd[SLOT.DASH] <= 0 && R() < 0.35) press(K.DASH);
    else if (me.onGround && R() < 0.5) b.lieT = 0.45;
    else if (me.onGround) press(K.UP);
  }
  if (b.lieT > 0) { b.lieT -= dt; h |= 1 << K.DOWN; }
  if (b.parryT > 0) { b.parryT -= dt; h |= 1 << K.PARRY; }
  if (me.root > 0 && me.cd[SLOT.DASH] <= 0 && R() < 0.04) press(K.DASH);
  const aligned = Math.abs(dy) < 60;
  if (aligned && R() < 0.07 * sk) {
    const ready = [0, 1, 2, 3, 4].filter(k => me.cd[k] <= 0);
    if (ready.length) press(K.C2 + ready[Math.floor(R() * ready.length)]);
  }
  if (dy < -90 && me.onGround && R() < 0.04) press(K.UP);
  if (!me.onGround && me.jumps === 1 && me.vy > -100 && dy < -60 && R() < 0.05) press(K.UP);
  if (dy > 90 && me.onGround && me.y < GROUND && R() < 0.03) { h |= 1 << K.DOWN; press(K.UP); }
  if (R() < 0.005 && me.onGround) press(K.UP);
  const near = Math.abs(dy) < 90;
  if (near && me.cd[SLOT.V] <= 0 && R() < 0.012 * sk) press(K.J);
  if (me.cd[SLOT.D] <= 0 && R() < 0.008 * sk) press(K.Q);
  if (me.cd[SLOT.R] <= 0 && R() < 0.006 * sk && (near || me.suit === 'coeur' || me.suit === 'pique')) press(K.KING);
  if (near && me.cd[SLOT.A] <= 0 && R() < 0.006 * sk) press(K.ACE);
  if (!me.lucky && s.t > 12 && R() < 0.003 * sk) press(K.LUCKY);
  if (aligned && me.cd[SLOT.BOOM] <= 0 && !me.boomOut && R() < 0.012 * sk) press(K.BOOM);
  return { h, p };
}

/* ---------------- boucle principale ---------------- */
function names() {
  if (mode === 'local') return ['TOI', S && S.dummy ? 'MANNEQUIN' : 'BOT ' + LEVELS[train.level].name.toUpperCase()];
  return localIdx === 0 ? ['TOI', 'ADVERSAIRE'] : ['ADVERSAIRE', 'TOI'];
}

function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  if (mode === 'attract' || mode === 'local' || mode === 'host') {
    if (!(paused && mode === 'local')) {
      acc += dt;
      let first = true, n = 0;
      while (acc >= STEP && n < 6) {
        const inp = [{ h: 0, p: 0 }, { h: 0, p: 0 }];
        if (mode === 'attract') { inp[0] = botInput(bots[0], S, 0, STEP); inp[1] = botInput(bots[1], S, 1, STEP); }
        else {
          const mine = screen === 'game' ? { h: held | (first ? pressed : 0), p: first ? pressed : 0 } : { h: 0, p: 0 };
          inp[0] = mine;
          inp[1] = mode === 'local' ? botInput(bots[1], S, 1, STEP) : { h: remote.h | (first ? remote.p : 0), p: first ? remote.p : 0 };
        }
        if (first) { pressed = 0; remote.p = 0; first = false; }
        step(S, inp, STEP);
        acc -= STEP; n++;
      }
      if (n >= 6) acc = 0;
    }
    const ev = S.ev; S.ev = [];
    fxHandle(ev, mode !== 'attract');
    if (mode === 'host') {
      for (const e of ev) pendingEv.push(e);
      if (now - lastSend >= 15) { S.ev = pendingEv; Net.send({ t: 's', s: S }); S.ev = []; pendingEv = []; lastSend = now; }
    }
    if (mode === 'attract' && S.ph === 'over') S = newAttract();
    if ((mode === 'local' || mode === 'host') && S.ph === 'over' && screen === 'game') showEnd();
  } else if (mode === 'guest') {
    if (now - lastSend >= 15) {
      const h = screen === 'game' ? held : 0, p = screen === 'game' ? pressed : 0;
      Net.send({ t: 'in', h, p }); pressed = 0; lastSend = now;
    }
    if (S && S.ph === 'over' && screen === 'game') showEnd();
  }
  // l'adversaire ne répond plus (onglet fermé, coupure…) ?
  if ((mode === 'host' || mode === 'guest') && Net.lastMsg && now - Net.lastMsg > 6000) { Net.lastMsg = 0; onDisconnect(); }
  render(S, dt, localIdx, mode !== 'attract', names());
  requestAnimationFrame(frame);
}

/* ---------------- démarrage ---------------- */
buildSuitUI();
detectKb();
setMenu(inviteCode ? 1 : 0);
if (inviteCode) { const iv = $('invite'); iv.textContent = 'Invitation à la partie ' + inviteCode + ' : choisis ta couleur puis « Rejoindre une partie ».'; iv.classList.remove('hidden'); }
S = newAttract();
addEventListener('beforeunload', () => Net.destroy());
requestAnimationFrame(frame);
