'use strict';
// Commandes, interface, sauvegarde et boucle principale.

const $ = (id) => document.getElementById(id);
let overlay = null; // fenêtre ouverte par-dessus la mer : map, pause ou victory
const sailing = () => G.mode === 'sea' && overlay !== 'pause' && overlay !== 'victory' && !G.paused;
const shoot = (side, offset = 0) => { if (sailing()) Link.send({ k: 'fire', side, offset }); };

// --- Commandes ---
// event.code désigne la position des touches : ZQSD sur AZERTY, WASD sur QWERTY.

const keys = new Set();
const pointer = { x: 0, y: 0, mouse: false, aim: null }; // aim : doigt qui vise, à droite de l'écran
// Manche tactile : apparaît sous le pouce gauche. held : cap gardé quand on lève le doigt.
const stick = { id: null, x: 0, y: 0, a: 0, pull: 0, held: null };
let spying = false;
const down = (...codes) => codes.some((c) => keys.has(c));
const ORDER_KEYS = { Digit1: 'salve', Digit2: 'charge', Digit3: 'garde', Numpad1: 'salve', Numpad2: 'charge', Numpad3: 'garde' };
const AMMO_KEYS = { Digit1: 0, Digit2: 1, Digit3: 2, Numpad1: 0, Numpad2: 1, Numpad3: 2 };

function releaseAll() {
  keys.clear();
  spying = false;
  pointer.aim = null;
  Object.assign(stick, { id: null, pull: 0, held: null });
  showStick();
}

const STICK_REACH = 46;
function showStick() {
  const el = $('stick');
  el.hidden = stick.id === null && stick.held === null;
  el.classList.toggle('held', stick.id === null);
  el.style.left = `${stick.x}px`;
  el.style.top = `${stick.y}px`;
  const a = stick.pull ? stick.a : stick.held || 0;
  const d = stick.pull || (stick.held !== null ? 1 : 0);
  $('stick-knob').style.transform = `translate(${Math.cos(a) * d * STICK_REACH}px, ${Math.sin(a) * d * STICK_REACH}px)`;
}

// Premier contact : l'affichage passe en version tactile
function goTouch() {
  if (isTouch()) return;
  document.body.classList.add('touch');
  resize();
}

// Un bouton réagit dès que le doigt se pose, même si un autre doigt tient déjà la barre
// (dans ce cas, les navigateurs n'envoient pas de clic)
function press(el, act) {
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'touch' && !el.disabled) { goTouch(); act(); } });
  el.addEventListener('touchend', (e) => e.preventDefault()); // pas de second clic
  el.addEventListener('click', act);
}

window.addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || G.mode === 'menu' || e.target.tagName === 'INPUT') return;
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (overlay === 'map') toggleMap();
    else if (G.mode === 'port') leavePort();
    else togglePause();
    return;
  }
  if (sailing() && (e.code.startsWith('Arrow') || e.code === 'Space')) e.preventDefault();
  if (e.repeat) return;
  if (e.key.toLowerCase() === 'm') { toggleMap(); return; } // la lettre, pas la position : M bouge d'un clavier à l'autre
  if (e.code === 'KeyC') { singSong(); return; }
  if (e.code === 'KeyF') {
    if (G.mode === 'board') Link.send({ k: 'retreat' });
    else if (sailing()) action();
    return;
  }
  if (G.mode === 'board' && ORDER_KEYS[e.code]) giveOrder(ORDER_KEYS[e.code]);
  if (!sailing()) return;
  keys.add(e.code);
  if (e.code in AMMO_KEYS) setAmmo(AMMO_KEYS[e.code]);
  if (e.code === 'KeyX') mend();
  if (e.code === 'KeyR') spying = true;
  if (e.code === 'KeyQ') shoot(-1);
  if (e.code === 'KeyE') shoot(1);
  if (e.code === 'Space') { const a = currentAim(); if (a) shoot(a.side, a.offset); }
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyR') spying = false; });
window.addEventListener('blur', () => { releaseAll(); if (!G.online && G.mode === 'sea' && !overlay) togglePause(); });

canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'touch') { Object.assign(pointer, { x: e.clientX, y: e.clientY, mouse: true }); return; }
  if (pointer.aim === e.pointerId) { pointer.x = e.clientX; pointer.y = e.clientY; }
  if (stick.id !== e.pointerId) return;
  const dx = e.clientX - stick.x;
  const dy = e.clientY - stick.y;
  stick.pull = Math.min(1, Math.hypot(dx, dy) / STICK_REACH);
  if (stick.pull > 0.3) stick.a = Math.atan2(dy, dx); else stick.pull = 0;
  showStick();
});
canvas.addEventListener('pointerdown', (e) => {
  if (!sailing()) return;
  if (e.pointerType === 'touch') {
    goTouch();
    pointer.mouse = false;
    if (stick.id === null && e.clientX < view.w * 0.5) { Object.assign(stick, { id: e.pointerId, x: e.clientX, y: e.clientY, pull: 0 }); showStick(); }
    else if (pointer.aim === null) Object.assign(pointer, { aim: e.pointerId, x: e.clientX, y: e.clientY });
    return;
  }
  Object.assign(pointer, { x: e.clientX, y: e.clientY, mouse: true });
  if (e.button === 2) { spying = true; return; }
  const a = currentAim();
  shoot(a.side, a.offset);
});
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, (e) => {
    if (e.pointerType === 'touch' && e.pointerId === stick.id) { // lever le doigt garde le cap, un simple appui arrête
      if (type === 'pointerup' || stick.pull) stick.held = stick.pull ? stick.a : null;
      Object.assign(stick, { id: null, pull: 0 });
      showStick();
      if (stick.held !== null && !stick.told) { stick.told = true; toast('Cap gardé. Touchez la mer à gauche pour ralentir.'); }
    }
    if (e.pointerType === 'touch' && e.pointerId === pointer.aim) {
      const a = currentAim();
      pointer.aim = null;
      if (a && type === 'pointerup') shoot(a.side, a.offset);
    }
    if (e.pointerType !== 'touch' && e.button === 2) spying = false;
  });
}
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
canvas.addEventListener('wheel', (e) => { view.user = clamp(view.user * (e.deltaY > 0 ? 0.92 : 1.08), 0.7, 1.9); }, { passive: true });
if (window.matchMedia('(pointer: coarse)').matches) goTouch();
document.addEventListener('gesturestart', (e) => e.preventDefault()); // pas de zoom de page sur iPhone

$('fire-left').addEventListener('pointerdown', () => shoot(-1, isTouch() ? (assist(-1) ?? 0) : 0));
$('fire-right').addEventListener('pointerdown', () => shoot(1, isTouch() ? (assist(1) ?? 0) : 0));
press($('spy'), () => { if (G.mode === 'sea') spying = !spying; });
press($('song-button'), singSong);
press($('map-button'), () => toggleMap());
press($('map'), () => toggleMap());
press($('action'), action);
press($('mend'), mend);
$('status').addEventListener('click', () => { if (isTouch()) $('status').classList.toggle('open'); });
$('pause-song').addEventListener('click', () => { togglePause(); singSong(); });
document.querySelectorAll('[data-ammo]').forEach((el) => press(el, () => setAmmo(Number(el.dataset.ammo))));
document.querySelectorAll('[data-order]').forEach((el) => press(el, () => giveOrder(el.dataset.order)));

function setAmmo(n) { G.ammo = n; Link.send({ k: 'ammo', n }); }
function giveOrder(order) { Link.send({ k: 'order', order }); Sound.order(); }

let nextSong = 0;
function singSong() { // en mer seulement ; rappuyer fait taire tout le monde
  if (G.mode !== 'sea') return;
  if (Music.song) { Music.song = null; return; }
  if (Music.wanted > 0) { toast("Ce n'est pas le moment de chanter !"); return; }
  if (Music.startSong(nextSong)) nextSong = (nextSong + 1) % SONGS.length;
}

// Des hommes quittent les canons pour les avaries ; rappuyer les y renvoie
function mend() { Link.send({ k: 'mend' }); }

// La touche d'action sert au port, au fort tombé et à l'île au trésor
function action() { Link.send({ k: 'action' }); }

// La souris choisit le bord et oriente les canons, dans la limite de leur débattement
function currentAim() {
  if (!pointer.mouse && pointer.aim === null) return null;
  const p = G.player;
  const a = angleTo(p, toWorld(pointer.x, pointer.y));
  const side = angleDiff(a, p.h) >= 0 ? 1 : -1;
  return { side, offset: clamp(angleDiff(a, p.h + (side * Math.PI) / 2), -AIM_ARC, AIM_ARC) };
}

// Au doigt, les boutons de bordée visent le navire à portée le plus proche. null : rien de ce côté.
function assist(side) {
  const p = G.player;
  let best = null;
  let near = BALL_RANGE * AMMO[G.ammo].range;
  for (const s of G.ships) {
    const d = dist(s, p);
    if (s === p || s.safe || s.captured || d >= near) continue;
    const t = d / BALL_SPEED;
    const off = angleDiff(angleTo(p, { x: s.x + Math.cos(s.h) * s.v * t, y: s.y + Math.sin(s.h) * s.v * t }), p.h + (side * Math.PI) / 2);
    if (Math.abs(off) < AIM_ARC + 0.08) { best = clamp(off, -AIM_ARC, AIM_ARC); near = d; }
  }
  return best;
}

function readInput() {
  if (!sailing()) return { turn: 0, thrust: 0 };
  const want = stick.pull ? stick.a : stick.held;
  if (want !== null) return { turn: clamp(angleDiff(want, G.player.h) * 2, -1, 1), thrust: 1 };
  return {
    turn: (down('KeyD', 'ArrowRight') ? 1 : 0) - (down('KeyA', 'ArrowLeft') ? 1 : 0),
    thrust: down('KeyW', 'ArrowUp') ? 1 : down('KeyS', 'ArrowDown') ? -1 : 0,
  };
}

// --- Longue-vue ---

function spyTarget() {
  const reach = 1500 * (1 - 0.5 * G.weather.fog) * (1 - 0.3 * nightLevel());
  const list = G.ships.filter((s) => s !== G.player && dist(s, G.player) < reach);
  if (pointer.mouse) {
    const m = toWorld(pointer.x, pointer.y);
    return list.filter((s) => dist(s, m) < s.def.len * 0.6 + 70).sort((a, b) => dist(a, m) - dist(b, m))[0];
  }
  return list.filter((s) => !s.known).sort((a, b) => dist(a, G.player) - dist(b, G.player))[0];
}

function updateSpy(dt) {
  if (!spying) return null;
  const s = spyTarget();
  if (!s && isTouch()) { spying = false; toast('Aucune voile inconnue à portée.'); return null; }
  if (s && !s.known) {
    s.scan += dt / 1.1;
    if (s.scan >= 1) { s.scan = 0; Link.send({ k: 'spy', id: s.id }); }
  }
  return s;
}

function spyOffset(s) { // où déplacer la vue, en pixels
  if (!spying) return null;
  let x = pointer.x - view.w / 2;
  let y = pointer.y - view.h / 2;
  if (!pointer.mouse) {
    if (!s) return { x: 0, y: 0 };
    x = (s.x - G.player.x) * view.zoom;
    y = (s.y - G.player.y) * view.zoom;
  }
  const limit = Math.min(1, (700 * view.zoom) / (Math.hypot(x, y) || 1));
  return { x: x * limit, y: y * limit };
}

// --- Fenêtres ---

const SCREENS = ['menu', 'pause', 'port', 'over', 'prize', 'chart', 'wait'];
function showScreen(id) {
  SCREENS.forEach((s) => { $(s).hidden = s !== id; });
  $('hud').hidden = id === 'menu' || !G.player;
  if (id) $(id).focus();
  else if (document.activeElement) document.activeElement.blur();
}
// L'écran qui correspond à la situation
function currentScreen() {
  if (G.mode === 'menu') return 'menu';
  if (overlay) return { map: 'chart', pause: 'pause', victory: 'over' }[overlay];
  return { port: 'port', prize: 'prize', over: 'over' }[G.mode] || null;
}
function setOverlay(name) {
  overlay = name;
  G.paused = Boolean(name) && !G.online; // en ligne, la mer n'attend pas
  if (!(name === 'map' && G.online)) releaseAll();
  showScreen(currentScreen());
}

function togglePause() {
  if (overlay === 'pause') setOverlay(null);
  else if (G.mode === 'sea' && !overlay) {
    $('pause-title').textContent = G.online ? 'Réglages' : 'Pause';
    $('pause-text').textContent = G.online ? 'La mer n\'attend pas : votre navire reste en jeu.' : 'La partie est sauvegardée au port et à chaque prise.';
    setOverlay('pause');
  }
}

function toggleMap() {
  if (overlay === 'map') { setOverlay(null); return; }
  if (G.mode !== 'sea' || overlay) return;
  setOverlay('map');
  renderChart();
  $('treasure').hidden = G.treasure === null;
  if (G.treasure !== null) {
    drawTreasureMap($('treasure-map'));
    $('treasure-text').textContent = treasureClue();
  }
  $('contract').hidden = !G.contract;
  if (G.contract) $('contract-text').textContent = contractText(G.contract);
}

function renderChart() {
  const talk = rumours();
  setText('map-rumours', talk);
  $('map-news').hidden = !talk;
  drawMap($('big-map'), true);
  $('captains').hidden = !G.online;
  $('captain-list').replaceChildren(...G.captains.slice(0, 12).map((c) => {
    const li = document.createElement('li');
    const name = document.createElement('strong');
    const text = document.createElement('span');
    name.textContent = c.me ? `${c.name} (vous)` : c.name;
    name.style.color = captainColour(c.name);
    text.textContent = `${SHIPS[c.tier].name}${c.port ? ', au port' : ''}. Butin ${fmt(c.plunder)} or, ${c.duels} ${c.duels > 1 ? 'duels gagnés' : 'duel gagné'}${c.stars ? `, ${'★'.repeat(c.stars)}` : ''}`;
    li.append(name, text);
    const note = [c.bounty ? `Tête mise à prix : ${fmt(c.bounty)} or` : '', c.foe ? 'Vous a coulé' : ''].filter(Boolean).join('. ');
    if (note) { const b = document.createElement('b'); b.textContent = note; li.append(b); }
    return li;
  }));
  const mine = G.forts.filter((f) => f.mine);
  $('forts').hidden = !mine.length;
  $('fort-list').replaceChildren(...mine.map((f) => { const li = document.createElement('li'); li.textContent = `${ISLANDS[f.id].name} : ${fmt(f.coffer)} or en caisse`; return li; }));
}

// Ce qui se passe en ce moment sur l'océan, en deux ou trois lignes
function rumours() {
  const list = [];
  const v = G.convoy;
  if (v) list.push(v.x ? `Convoi au trésor en route vers ${ISLANDS[v.to].name}` : `Convoi au trésor : départ de ${ISLANDS[v.from].name} dans ${v.wait} s`);
  const r = G.revenge;
  if (r) list.push(`Vengeance : ${fmt(r.gold)} or à reprendre à ${r.name}, encore ${Math.ceil(r.left / 60)} min`);
  const king = G.captains.find((c) => c.bounty);
  if (king) list.push(king.me ? `Votre tête vaut ${fmt(king.bounty)} or` : `${king.name} vaut ${fmt(king.bounty)} or`);
  return list.join('\n');
}

function treasureClue() {
  const isl = ISLANDS[G.treasure];
  const near = PORTS.slice().sort((a, b) => dist(a, isl) - dist(b, isl))[0];
  return `« ${directionName(angleTo(near, isl)).replace(/^./, (c) => c.toUpperCase())} de ${near.name}, une île déserte de cette forme. »`;
}
const contractText = (c) => `${c.name}, ${SHIPS[c.tier].name.toLowerCase()} pirate, vu ${c.dir} de ${c.from}. Récompense : ${fmt(c.reward)} or.`;

let toastTimer = 0;
function toast(text) {
  $('toast').textContent = isTouch() ? text.replace(/ \([A-Z]\)/g, '') : text; // sans les touches du clavier
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3800);
}

function setText(id, text) { // n'écrit que si ça change : appelé à chaque image
  const el = $(id);
  if (el.textContent !== text) el.textContent = text;
}
const setBar = (id, ratio) => { $(id).style.transform = `scaleX(${clamp(ratio, 0, 1)})`; };

const POINTS = ['vent arrière', 'grand largue', 'vent de travers', 'au près', 'vent debout'];
function updateHud() {
  const p = G.player;
  setText('ship-name', G.style.name || p.def.name);
  setText('gold', fmt(G.gold));
  setText('crew', `${p.crew} / ${p.def.crew}`);
  setText('level', p.level >= MAX_LEVEL ? `${p.level} (max)` : String(p.level));
  setText('hull-text', `${Math.max(0, Math.ceil(p.hull))} / ${p.def.hull}`);
  setText('sails-text', `${Math.round(p.sails * 100)} %`);
  const left = G.food / appetite(G, p.crew);
  setText('food', G.food <= 0 ? 'épuisés' : left < 90 ? `${Math.ceil(left)} s` : `${Math.floor(left / 60)} min`);
  $('food').classList.toggle('low', left < 90);
  setText('speech', Crew.caption());
  const damage = [p.fire > 0 ? `Feu à bord ${Math.ceil(p.fire * 100)} %` : '', p.leak > 0 ? `Voie d'eau ${Math.ceil(p.leak * 100)} %` : '', p.broken ? 'Mât abattu' : '', p.kraken ? 'Un kraken vous tient' : ''].filter(Boolean);
  setText('damage', damage.join('\n'));
  $('mend').hidden = !sailing() || !(p.fire > 0 || p.leak > 0 || p.broken);
  $('mend').setAttribute('aria-pressed', String(Boolean(p.mending)));
  setText('mend-text', p.mending ? 'Réparation en cours' : 'Réparer les avaries');
  const talk = rumours();
  setText('rumours', talk);
  $('rumours').hidden = !talk;
  setText('cargo', `${cargoLoad()} / ${p.def.cargo}`);
  setBar('hull-bar', p.hull / p.def.hull);
  setBar('sails-bar', p.sails);
  const base = xpFor(p.level);
  setBar('xp-bar', p.level >= MAX_LEVEL ? 1 : (G.xp - base) / (xpFor(p.level + 1) - base));
  const dead = G.roster - p.crew;
  setText('losses', dead > 0 ? `${dead} ${dead > 1 ? 'pertes' : 'perte'} depuis l'escale` : '');
  const per = menPerFace(G.roster);
  setText('face-scale', per > 1 ? `1 portrait = ${per} hommes` : '');
  drawFaces($('faces'), 'player', Math.max(1, G.roster), p.crew, 10);
  setText('shield', G.shield > 0 && G.mode === 'sea' ? `Protégé encore ${G.shield} s, sauf si vous tirez` : p.safe && G.online && G.mode === 'sea' ? 'À l\'abri dans la rade' : '');
  setText('online', G.online ? `${G.captains.length} ${G.captains.length > 1 ? 'capitaines' : 'capitaine'} en mer` : '');

  const n = stars();
  setText('wanted', n ? `Recherché ${'★'.repeat(n)}${'☆'.repeat(5 - n)}` : '');
  const d = Math.abs(angleDiff(p.h, G.wind.a));
  setText('wind-name', POINTS[d < 0.4 ? 0 : d < 1.2 ? 1 : d < 1.95 ? 2 : d < 2.65 ? 3 : 4]);
  setText('wind-speed', `vitesse ${Math.round(windFactor(p.h, G.wind, G.officers.navigateur) * 100)} %`);

  [['left', 0], ['right', 1]].forEach(([id, i]) => {
    const full = p.reload[i] <= 0;
    $(`fire-${id}`).classList.toggle('ready', full);
    $(`fire-${id}`).classList.toggle('aligned', isTouch() && sailing() && assist(i ? 1 : -1) !== null);
    setBar(`reload-${id}`, full ? 1 : 1 - p.reload[i] / (p.reloadMax || RELOAD));
  });
  document.querySelectorAll('[data-ammo]').forEach((el) => el.setAttribute('aria-pressed', String(Number(el.dataset.ammo) === G.ammo)));
  $('spy').setAttribute('aria-pressed', String(spying));
  document.body.classList.toggle('spying', spying);

  const treasure = sailing() && atTreasure(p, G.treasure);
  const harbour = sailing() && !treasure && nearPort(p);
  $('action').hidden = !treasure && !harbour;
  if (treasure) setText('action-text', 'Déterrer le trésor');
  else if (harbour) {
    const f = fortState(harbour);
    setText('action-text', f && f.down > 0 ? `Planter votre pavillon à ${harbour.name}` : `Accoster à ${harbour.name}`);
  }
}

// --- Abordage ---

function updateBoardPanel() {
  const b = G.board;
  if (!b) return;
  setText('mine-count', String(G.player.crew));
  setText('foe-count', String(b.foe.crew));
  const columns = view.w < 720 ? 8 : 15;
  drawFaces($('mine-faces'), 'player', b.startMine, G.player.crew, columns);
  drawFaces($('foe-faces'), b.foe.kind, b.startTheirs, b.foe.crew, columns);
  setText('intent', b.message);
  $('intent').dataset.outcome = b.outcome;
  setBar('order-time', b.phase === 'choose' ? b.timer / CHOOSE_TIME : 0);
  setText('foe-order', b.duel && b.phase === 'effect' ? `En face : ${b.intent || 'aucun ordre'}` : '');
  document.querySelectorAll('[data-order]').forEach((el) => {
    el.disabled = b.phase !== 'choose' || Boolean(b.duel && b.order);
    el.classList.toggle('chosen', b.order === el.dataset.order);
  });
}

Events.boardStart = () => {
  releaseAll();
  const s = G.board.foe;
  $('mine-level').textContent = `niveau ${G.player.level}`;
  $('foe-level').textContent = `niveau ${s.level}`;
  $('foe-name').textContent = s.name;
  $('board').hidden = false;
  document.body.classList.add('boarding');
};
Events.boardEnd = () => { $('board').hidden = true; document.body.classList.remove('boarding'); };
press($('retreat'), () => Link.send({ k: 'retreat' }));

// --- Prise ---

function renderPrize() {
  const s = G.prize;
  const p = G.player;
  const def = SHIPS[s.tier];
  const keep = canKeep(p.tier, p.crew, s);
  const sell = canSell(G, p.crew, s);
  $('prize-title').textContent = `Navire pris : ${s.name}`;
  $('prize-loot').replaceChildren(...s.lines.map((text) => { const li = document.createElement('li'); li.textContent = text; return li; }));
  $('prize-keep').disabled = !keep;
  $('prize-sell').disabled = !sell;
  $('keep-text').textContent = s.tier < p.tier ? 'Il est plus petit que le vôtre.'
    : s.tier > p.tier + KEEP_STEPS ? 'Trop grand pour vos hommes : commandez d\'abord un navire intermédiaire.'
    : !keep ? 'Votre équipage ne tiendrait pas à bord.'
      : `${s.guns} canons par bord, coque ${Math.ceil(Math.max(s.hull, def.hull * 0.25))} / ${def.hull}. Votre navire actuel sera vendu.`;
  $('sell-text').textContent = G.prizes.length >= 3 ? 'Vous avez déjà trois prises en route.'
    : !sell ? `Il faut au moins ${prizeCrew(s) + 5} hommes pour en détacher ${prizeCrew(s)}.`
      : `${prizeCrew(s)} hommes le mènent au port : +${fmt(prizeValue(s))} or à la prochaine escale.`;
  renderPrizeTimer();
}
const renderPrizeTimer = () => setText('prize-timer', G.prize.timer ? `Sans décision, il sera coulé dans ${G.prize.timer} s.` : '');
for (const choice of ['keep', 'sell', 'sink']) $(`prize-${choice}`).addEventListener('click', () => Link.send({ k: 'settle', choice }));

// --- Port ---

let port = null;   // l'île où l'on est à quai
let shifts = {};   // écarts de prix de son marché
let tab = 'yard';
function leavePort() { Link.send({ k: 'leave' }); }
const buy = (what, extra = {}) => () => Link.send({ k: 'buy', what, ...extra });

document.querySelectorAll('[data-tab]').forEach((el) => el.addEventListener('click', () => { tab = el.dataset.tab; renderPort(); }));

// price : nombre (coût), null (gratuit) ; gain : somme reçue au lieu d'être payée ; swatch : pastille de couleur
function offer(list, title, detail, buttons) {
  const li = document.createElement('li');
  const text = document.createElement('div');
  const h = document.createElement('strong');
  const d = document.createElement('span');
  h.textContent = title;
  d.textContent = detail;
  text.append(h, d);
  const group = document.createElement('div');
  group.className = 'buttons';
  for (const { label, price = null, gain = null, enabled = true, swatch, chosen, act } of buttons) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = price !== null ? `${label} · ${fmt(price)} or` : gain !== null ? `${label} · +${fmt(gain)} or` : label;
    button.disabled = !enabled || (price !== null && price > G.gold);
    if (chosen !== undefined) button.setAttribute('aria-pressed', String(chosen));
    if (swatch) { const i = document.createElement('i'); i.className = 'swatch'; i.style.background = swatch; button.prepend(i); }
    button.addEventListener('click', () => { act(); Sound.coin(); });
    group.append(button);
  }
  li.append(text, group);
  list.append(li);
  return li;
}

// La liste est refaite à chaque changement, mais jamais pendant un clic
let pressing = false;
let pressTimer = 0;
const endPress = (delay) => {
  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => { if (pressing) { pressing = false; if (G.port) renderPort(); } }, delay);
};
$('offers').addEventListener('pointerdown', () => { clearTimeout(pressTimer); pressing = true; });
// Au doigt, le clic arrive un peu après le lever ; et faire défiler la liste annule l'appui
window.addEventListener('pointerup', (e) => endPress(e.pointerType === 'touch' ? 400 : 0));
window.addEventListener('pointercancel', () => endPress(0));
$('offers').addEventListener('click', () => endPress(0));

function renderPort() {
  if (pressing) return;
  port = ISLANDS[G.port.id];
  shifts = G.port.shifts;
  $('news').textContent = G.port.news.join(' ');
  $('news').hidden = !G.port.news.length;
  $('port-name').textContent = port.name;
  $('port-gold').textContent = `${fmt(G.gold)} or`;
  const fort = fortState(port);
  $('port-owner').textContent = !fort ? 'Port franc : personne ne peut s\'en emparer.'
    : fort.mine ? 'Ce port est à vous : vous touchez une part de ce que les autres y achètent et y vendent.'
      : `${fort.owner ? `Port tenu par ${fort.owner}, qui prélève sa part sur vos échanges.` : 'Ce port n\'a pas de maître.'} Bombardez le fort, puis accostez pour le prendre.`;
  $('christen').hidden = tab !== 'style';
  if (document.activeElement !== $('vessel')) $('vessel').value = G.style.name;
  document.querySelectorAll('[data-tab]').forEach((el) => el.setAttribute('aria-pressed', String(el.dataset.tab === tab)));
  const list = $('offers');
  const focused = [...list.querySelectorAll('button')].indexOf(document.activeElement);
  const fresh = document.createElement('ul');
  ({ yard: renderYard, crew: renderCrew, market: renderMarket, tavern: renderTavern, style: renderStyle })[tab](fresh, G.player);
  list.replaceChildren(...fresh.children);
  if (focused >= 0) { const b = list.querySelectorAll('button')[focused]; (b && !b.disabled ? b : $('port')).focus(); }
}

const previews = new Map();
function preview(tier) { // dessiné une fois par navire et par décor
  const id = `${tier}${JSON.stringify(G.style)}`;
  if (!previews.has(id)) {
    if (previews.size > 40) previews.clear();
    const c = document.createElement('canvas');
    c.width = 300;
    c.height = 150;
    c.className = 'ship';
    c.setAttribute('aria-hidden', 'true');
    drawPreview(c, tier, G.style);
    previews.set(id, c);
  }
  return previews.get(id);
}

function renderStyle(list, p) {
  const head = offer(list, G.style.name ? `« ${G.style.name} »` : p.def.name, 'Votre décor vous suit d\'un navire à l\'autre, et les autres capitaines le voient.', []);
  head.prepend(preview(p.tier));
  head.classList.add('for-sale');
  for (const [part, { name, price, options }] of Object.entries(STYLES)) {
    const li = offer(list, name, price ? `${fmt(price)} or le changement` : 'Gratuit', options.map(([label, a, b], n) => ({
      label, swatch: part === 'sails' ? b : part === 'hull' ? b : a, chosen: G.style[part] === n, enabled: G.style[part] === n || n === 0 || price <= G.gold, act: G.style[part] === n ? () => {} : buy('style', { part, n }),
    })));
    li.classList.add('swatches');
  }
}
$('christen').addEventListener('submit', (e) => {
  e.preventDefault();
  $('vessel').blur();
  Link.send({ k: 'buy', what: 'christen', name: $('vessel').value });
});

function renderYard(list, p) {
  // Réparation, partielle si la bourse est trop légère
  const missing = Math.ceil(p.def.hull - p.hull);
  const points = Math.min(missing, Math.floor(G.gold / REPAIR_PRICE));
  offer(list, 'Réparer la coque', missing > 0 ? `${Math.max(0, Math.floor(p.hull))} / ${p.def.hull} points. Les voiles sont recousues gratuitement.` : 'Coque en parfait état', missing > 0
    ? [{ label: points > 0 && points < missing ? 'Réparer en partie' : 'Réparer', price: Math.ceil((points || missing) * REPAIR_PRICE), act: buy('repair') }] : []);
  // Vivres : la quantité proposée tient compte de la place en cale et de la bourse
  const room = Math.floor(p.def.cargo - cargoLoad());
  const most = Math.min(room, Math.floor(G.gold / FOOD_PRICE));
  const minutes = (n) => Math.floor(n / appetite(G, p.crew) / 60);
  offer(list, 'Vivres', `${Math.ceil(G.food)} tonneaux, soit ${minutes(G.food)} min pour ${p.crew} hommes.${room <= 0 ? ' Cale pleine.' : ''}`,
    [...new Set([5, 10, most])].filter((n) => n > 0 && n <= room).sort((a, b) => a - b)
      .map((n) => ({ label: `+${n}`, price: n * FOOD_PRICE, act: buy('food', { n }) })));
  const full = p.guns >= p.def.maxGuns;
  offer(list, 'Un canon de plus par bord', `${p.guns} / ${p.def.maxGuns} par bord${full ? ', plus de place' : ''}`, full ? [] : [{ label: 'Acheter', price: gunPrice(p.tier), act: buy('gun') }]);
  SHIPS.forEach((def, tier) => {
    if (tier <= p.tier) return;
    const sold = soldAt(port, tier);
    const li = offer(list, def.name, `${def.note}. ${def.guns} à ${def.maxGuns} canons par bord, ${def.crew} hommes, coque ${def.hull}, cale ${def.cargo}, vitesse ${def.speed}.${sold ? '' : ' Introuvable ici : cherchez un plus grand port.'}`,
      sold ? [{ label: 'Acheter', price: shipPrice(p.tier, tier), act: buy('ship', { tier }) }] : []);
    li.prepend(preview(tier));
    li.classList.add('for-sale');
  });
}
function renderCrew(list, p) {
  const room = p.def.crew - p.crew;
  const amounts = [...new Set([1, 10, Math.min(room, Math.floor(G.gold / RECRUIT_PRICE))])].filter((n) => n > 0 && n <= room);
  offer(list, 'Recruter des matelots', `${p.crew} / ${p.def.crew} hommes à bord. Les nouveaux font baisser le niveau moyen.`,
    amounts.map((n) => ({ label: `+${n}`, price: n * RECRUIT_PRICE, act: buy('recruit', { n }) })));
  const top = p.level >= MAX_LEVEL;
  offer(list, "Entraîner l'équipage", top ? 'Niveau maximum atteint' : `Passer du niveau ${p.level} au niveau ${p.level + 1}`,
    top ? [] : [{ label: 'Entraîner', price: trainPrice(p.crew, p.level), act: buy('train') }]);
  const local = officerAt(port);
  OFFICERS.forEach((o) => {
    if (G.officers[o.id]) offer(list, `${o.name} (à bord)`, o.effect, []);
    else if (o === local) offer(list, o.name, o.effect, [{ label: 'Engager', price: o.price, act: buy('officer') }]);
  });
  // Matelots connus par leur nom : ils progressent, et peuvent mourir
  const full = G.hands.length >= MAX_HANDS;
  const effect = (h) => TALENTS[h.talent].effect;
  (G.port.hands || []).forEach((h, n) => offer(list, handTitle(h), `Cherche un bord. Talent : ${effect(h)}.${full ? ' Vous avez déjà six hommes de confiance.' : ''}`, full ? [] : [{ label: 'Engager', price: handPrice(h), act: buy('hand', { n }) }]));
  G.hands.forEach((h) => {
    const next = HAND_WINS[gradeOf(h) + 1];
    offer(list, `${handTitle(h)} (à bord)`, `Talent : ${effect(h)}. ${h.wins} ${h.wins > 1 ? 'victoires' : 'victoire'}${next ? `, prochain grade à ${next}` : ''}.`, []);
  });
  if (G.lost.length) offer(list, 'À leur mémoire', G.lost.map((h) => `${h.name}, ${h.how}`).join('. ') + '.', []);
}

function renderMarket(list, p) {
  const room = p.def.cargo - cargoLoad();
  GOODS.forEach((g) => {
    const n = G.cargo[g.id];
    const best = Object.entries(G.prices).filter(([id]) => Number(id) !== port.id).sort((a, b) => b[1][g.id] - a[1][g.id])[0];
    const known = best ? ` Meilleur prix connu ailleurs : ${best[1][g.id]} or à ${ISLANDS[best[0]].name}.` : '';
    const buttons = [];
    if (n > 10) buttons.push({ label: 'Vendre 10', gain: tradeValue(port, shifts, g, 10), act: buy('trade', { good: g.id, n: 10 }) });
    if (n > 0) buttons.push({ label: `Vendre ${n}`, gain: tradeValue(port, shifts, g, n), act: buy('trade', { good: g.id, n }) });
    const lot = Math.min(10, room);
    if (lot > 0) {
      const cost = tradeValue(port, shifts, g, -lot);
      buttons.push({ label: `Acheter ${lot} · ${fmt(cost)} or`, enabled: cost <= G.gold, act: buy('trade', { good: g.id, n: -lot }) });
    }
    offer(list, `${g.name} : ${Math.round(goodPrice(port, shifts, g))} or le tonneau`, `${n} en cale.${known}`, buttons);
  });
  offer(list, `Cale : ${cargoLoad()} / ${p.def.cargo}`, 'Vendre beaucoup d\'un coup fait baisser le prix. Il remonte avec le temps.', []);
}

function renderTavern(list) {
  if (G.contract) offer(list, 'Prime en cours', contractText(G.contract), [{ label: 'Abandonner', act: buy('drop') }]);
  else if (G.port.offer) offer(list, 'Tête mise à prix', contractText(G.port.offer), [{ label: 'Accepter', act: buy('accept') }]);
  else offer(list, 'Aucune prime à afficher', 'Revenez à votre prochaine escale.', []);
  if (G.treasure !== null) offer(list, 'Votre carte au trésor', `${treasureClue()} Le croquis est sur votre carte (M).`, []);
  else offer(list, 'Carte au trésor', "Un vieux marin jure qu'elle est vraie.", [{ label: 'Acheter', price: TREASURE_PRICE, act: buy('map') }]);
  const n = stars();
  const cost = bribePrice(G);
  if (cost > 0) offer(list, 'Graisser la patte du gouverneur', n ? `Recherché, niveau ${n} sur 5. À partir du niveau 2, la marine vous attaque.` : 'Votre nom commence à circuler.', [{ label: 'Payer', price: cost, act: buy('bribe') }]);
}

$('leave').addEventListener('click', leavePort);

// --- Fin de partie ---

const statsText = () => `${G.online ? `Capitaines vaincus : ${G.stats.duels}. ` : ''}Navires coulés au canon : ${G.stats.sunk}. Pris à l'abordage : ${G.stats.boarded}. Or amassé : ${fmt(G.stats.plunder)}.`;

Events.toast = toast;
Events.bark = (kind, urgent) => Crew.say(kind, urgent);
Events.mode = (mode) => { // la simulation change la situation : l'écran suit
  if (overlay && mode !== 'sea') { overlay = null; G.paused = false; }
  releaseAll();
  if (mode === 'port') renderPort();
  if (mode === 'prize') renderPrize();
  if (mode === 'over') renderOver();
  showScreen(currentScreen());
};
Events.refresh = () => {
  if (G.mode === 'port') renderPort();
  if (G.mode === 'prize') renderPrizeTimer();
};

function renderOver() {
  $('over-title').textContent = 'Naufrage';
  $('over-text').textContent = `${G.over.reason} Vous perdez votre navire, sa cargaison et ${fmt(G.over.lost)} or. Nouveau navire au dernier port visité : ${SHIPS[G.over.next].name.toLowerCase()}. Vos officiers s'en sont sortis.${G.revenge ? ` ${G.revenge.name} est sur votre carte pendant dix minutes : reprenez-lui ${fmt(G.revenge.gold)} or.` : ''}`;
  $('over-stats').textContent = statsText();
  $('over-button').textContent = 'Reprendre la mer';
  Sound.lose();
}
Events.victory = () => {
  $('over-title').textContent = 'Roi des pirates';
  $('over-text').textContent = G.online ? `${BOSS.name} est vaincue, et tout l'océan le sait. Elle reviendra : gardez votre rang.` : `${BOSS.name} ne règne plus sur ces eaux. Plus personne ne vous les dispute.`;
  $('over-stats').textContent = statsText();
  $('over-button').textContent = 'Continuer à naviguer';
  Sound.win();
  setOverlay('victory');
};
$('over-button').addEventListener('click', () => {
  if (overlay === 'victory') setOverlay(null);
  else Link.send({ k: 'again' });
});

// --- Menu ---

const NAME_KEY = 'bordee-nom';
const canOnline = location.protocol.startsWith('http');

function showMenu(message = '') {
  Link.close();
  Link.reset();
  overlay = null;
  G.mode = 'menu';
  G.online = false;
  const saved = readSave();
  $('continue').hidden = !saved;
  $('new').textContent = saved ? 'Nouvelle partie seul' : 'Jouer seul';
  delete $('new').dataset.sure;
  $('menu-error').textContent = message;
  $('menu-error').hidden = !message;
  showScreen('menu');
  countCaptains();
}

async function countCaptains() {
  if (!canOnline) { $('join').hidden = true; return; }
  try {
    const { captains } = await (await fetch('status')).json();
    $('sea-count').textContent = captains === 0 ? "L'océan est désert pour l'instant : soyez le premier." : captains === 1 ? 'Un capitaine est déjà en mer.' : `${captains} capitaines sont en mer.`;
  } catch { $('sea-count').textContent = "L'océan commun ne répond pas. Vous pouvez jouer seul."; }
}

try { $('name').value = localStorage.getItem(NAME_KEY) || ''; } catch { /* sans importance */ }
$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  const name = cleanName($('name').value);
  if (!name) { $('menu-error').textContent = 'Choisissez un nom d\'au moins deux lettres.'; $('menu-error').hidden = false; $('name').focus(); return; }
  try { localStorage.setItem(NAME_KEY, name); } catch { /* sans importance */ }
  Sound.start();
  $('wait-text').textContent = 'Vous rejoignez l\'océan…';
  showScreen('wait');
  Link.connect(name, (state, text) => {
    if (state === 'ok') { overlay = null; showScreen(currentScreen()); if (G.mode === 'port') renderPort(); if (G.mode === 'over') renderOver(); if (G.mode === 'prize') renderPrize(); }
    else if (state === 'retry') { releaseAll(); $('wait-text').textContent = 'Connexion perdue, nouvelle tentative…'; showScreen('wait'); } else showMenu(text);
  });
});
$('give-up').addEventListener('click', () => showMenu());
$('quit').addEventListener('click', () => showMenu());
$('continue').addEventListener('click', () => { Sound.start(); Link.startSolo(readSave()); });
$('new').addEventListener('click', () => {
  if (readSave() && !$('new').dataset.sure) { // évite d'effacer une partie par mégarde
    $('new').dataset.sure = '1';
    $('new').textContent = 'Effacer la partie en cours ?';
    return;
  }
  Sound.start();
  Link.startSolo(null);
  toast('Une voile au loin ? Observez-la à la longue-vue avant de vous approcher.');
});
// Plein écran, quand l'appareil le permet (pas sur iPhone)
$('fullscreen').hidden = !document.fullscreenEnabled;
$('fullscreen').addEventListener('click', () => { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen().catch(() => {}); });

// L'écran ne s'éteint pas en pleine partie
let awake = null;
async function keepAwake() {
  if (awake || G.mode === 'menu' || document.hidden || !navigator.wakeLock) return;
  try {
    awake = await navigator.wakeLock.request('screen');
    awake.addEventListener('release', () => { awake = null; });
  } catch { /* batterie faible ou refus */ }
}
window.addEventListener('pointerup', keepAwake);
document.addEventListener('visibilitychange', keepAwake);

$('resume').addEventListener('click', togglePause);
$('pause-button').addEventListener('click', togglePause);
$('close-map').addEventListener('click', () => toggleMap());
$('mute').addEventListener('click', () => {
  Sound.muted = !Sound.muted;
  $('mute').textContent = Sound.muted ? 'Son coupé' : 'Son activé';
  $('mute').setAttribute('aria-pressed', String(Sound.muted));
  if (Sound.muted && window.speechSynthesis) speechSynthesis.cancel();
  Music.applyVolumes();
});

// Volumes, retenus d'une visite à l'autre
const VOLUME_KEY = 'pirates-volumes';
try { Object.assign(Sound.volume, JSON.parse(localStorage.getItem(VOLUME_KEY))); } catch { /* réglages par défaut */ }
for (const name of Object.keys(Sound.volume)) {
  const slider = $(`volume-${name}`);
  slider.value = Math.round(Sound.volume[name] * 100);
  slider.addEventListener('input', () => {
    Sound.volume[name] = slider.value / 100;
    Music.applyVolumes();
    try { localStorage.setItem(VOLUME_KEY, JSON.stringify(Sound.volume)); } catch { /* sans importance */ }
  });
}
document.addEventListener('visibilitychange', () => { // silence quand l'onglet est caché
  if (!Sound.ctx) return;
  if (document.hidden) { Sound.ctx.suspend(); if (window.speechSynthesis) speechSynthesis.cancel(); } else Sound.ctx.resume();
});
if (window.speechSynthesis) speechSynthesis.getVoices(); // lance le chargement des voix

// --- Boucle principale ---

let last = performance.now();
let mapTimer = 0;
let pace = 16;    // durée moyenne d'une image, en millisecondes
let nextTune = 0;
function tune(now, spent) { // un appareil qui peine dessine moins finement
  if (spent < 250) pace += (spent - pace) * 0.02;
  if (pace < 40 || now < nextTune || view.quality <= 0.5) return;
  view.quality -= 0.2;
  pace = 16;
  nextTune = now + 4000;
  resize();
}

function frame(now) {
  if (G.player) tune(now, now - last);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  let spied = null;
  if (G.mode !== 'menu') {
    Link.steer(readInput(), dt);
    Link.update(dt);
  }
  if (!G.paused) Fx.update(dt);
  if (!G.paused && G.player) Life.update(dt);
  const live = G.player && sailing();
  if (live) spied = updateSpy(dt);

  if (G.player) Ambience.update(dt);
  if (G.player) Music.update(dt);
  if (G.player) Crew.update(dt);

  if (G.board && G.player) {
    Battle.update(dt);
    Battle.draw();
  } else render({ aim: live && !spying ? currentAim() : null, spy: live ? spyOffset(spied) : null, spied });

  if (G.player) {
    updateHud();
    updateBoardPanel();
    drawCompass($('compass'));
    mapTimer -= dt;
    if (mapTimer <= 0) { mapTimer = 0.2; drawMap($('map'), false); if (overlay === 'map') renderChart(); }
  }
  requestAnimationFrame(frame);
}
showMenu();
requestAnimationFrame(frame);
