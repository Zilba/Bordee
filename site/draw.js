'use strict';
// Affichage en mer : tout est dessiné par le code, sans image externe.

const canvas = document.getElementById('sea');
let ctx = canvas.getContext('2d'); // remplacé le temps de dessiner un navire dans une fenêtre
const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
const view = { w: 0, h: 0, zoom: 1, base: 1, user: 1, dpr: 1, quality: 1, x: START.x, y: START.y, ox: 0, oy: 0 };

function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
const shades = newCanvas(1, 1); // nuit et lanternes

const isTouch = () => document.body.classList.contains('touch');

function resize() {
  view.dpr = Math.min(isTouch() ? 1.5 : 2, window.devicePixelRatio || 1) * view.quality;
  view.w = window.innerWidth;
  view.h = window.innerHeight;
  canvas.width = Math.round(view.w * view.dpr);
  canvas.height = Math.round(view.h * view.dpr);
  shades.width = Math.ceil(view.w / 4);
  shades.height = Math.ceil(view.h / 4);
  Water.resize(view.w, view.h, view.quality);
  // Même étendue de mer visible sur tous les écrans, à peu de chose près
  view.base = isTouch() ? clamp(Math.sqrt((view.w * view.h) / (1300 * 880)), 0.5, 2) : clamp(Math.max(view.w / 1300, view.h / 880), 0.5, 2.5);
}
// Sur un petit écran la mer est vue de plus loin, mais les textes doivent rester lisibles
const textScale = () => Math.max(1, 0.8 / view.zoom);
window.addEventListener('resize', resize);
resize();

const toWorld = (sx, sy) => ({ x: view.x + (sx - view.w / 2) / view.zoom, y: view.y + (sy - view.h / 2) / view.zoom });
const visible = (o, margin) => Math.abs(o.x - view.x) < view.w / 2 / view.zoom + margin && Math.abs(o.y - view.y) < view.h / 2 / view.zoom + margin;

// spy : décalage de la vue demandé par la longue-vue, en pixels
function render({ aim, spy, spied }) {
  const p = G.player;
  const focus = p || { x: START.x - 100, y: START.y - 500 };
  // On recule un peu pour les grands navires, on s'approche à la longue-vue
  const zoom = view.base * view.user * (1 - (p ? p.def.rank : 0) * 0.065) * (spy ? 1.15 : 1);
  view.zoom += (zoom - view.zoom) * 0.08;
  view.ox += ((spy ? spy.x / view.zoom : 0) - view.ox) * 0.1;
  view.oy += ((spy ? spy.y / view.zoom : 0) - view.oy) * 0.1;
  view.x = focus.x + view.ox;
  view.y = focus.y + view.oy;
  const sx = G.shake ? rand(-G.shake, G.shake) : 0;
  const sy = G.shake ? rand(-G.shake, G.shake) : 0;
  const k = view.zoom * view.dpr;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (Water.ok) {
    Water.draw(view.x + sx, view.y + sy, view.zoom, G.time);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  } else {
    ctx.fillStyle = '#12505c';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.setTransform(k, 0, 0, k, canvas.width / 2 - (view.x + sx) * k, canvas.height / 2 - (view.y + sy) * k);
  ctx.lineJoin = ctx.lineCap = 'round';

  drawBorder();
  ISLANDS.forEach((i) => { if (visible(i, i.r * 1.6)) drawIsland(i); });
  FORTS.forEach((f) => { if (visible(f, 80)) drawFort(f); });
  Life.drawSea();
  G.ships.forEach((s) => { if (visible(s, 500)) drawWake(s); });
  G.crates.forEach(drawCrate);
  G.wrecks.forEach(drawWreck);
  if (aim) drawAim(aim);
  G.ships.forEach((s) => { if (visible(s, 250)) drawShip(s); });
  G.balls.forEach(drawBall);
  G.particles.forEach((q) => { if (q.type !== 'text' && visible(q, 60)) drawParticle(q); });
  Life.drawSky();
  drawWeather(k, sx, sy);
  G.particles.forEach((q) => { if (q.type === 'text') drawParticle(q); });
  if (G.mode !== 'menu') {
    ISLANDS.forEach((i) => { if (visible(i, i.r * 1.6)) drawName(i); });
    FORTS.forEach((f) => { if (visible(f, 80)) drawFortLabel(f); });
    G.ships.forEach((s) => { if (s !== p && visible(s, 100)) drawLabel(s, s === spied); });
  }
}

function drawBorder() {
  ctx.strokeStyle = 'rgba(255,255,255,.4)';
  ctx.lineWidth = 5;
  ctx.setLineDash([26, 22]);
  ctx.strokeRect(0, 0, WORLD, WORLD);
  ctx.setLineDash([]);
}

// --- Îles ---
// Chaque île est peinte une fois dans une image, gardée tant qu'elle sert.

const islandCache = new Map();

function islandPath(c, isl, scale, offset = 0) {
  c.beginPath();
  for (let k = 0; k <= 140; k++) {
    const a = (k / 140) * TAU;
    const d = shore(isl, a) * scale + offset;
    c.lineTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  c.closePath();
}

function drawIsland(isl) {
  let art = islandCache.get(isl.id);
  if (!art) {
    if (islandCache.size > 4) islandCache.delete(islandCache.keys().next().value);
    art = paintIsland(isl);
    islandCache.set(isl.id, art);
  }
  ctx.drawImage(art, isl.x - art.half, isl.y - art.half, art.half * 2, art.half * 2);
  // Ressac
  ctx.save();
  ctx.translate(isl.x, isl.y);
  for (let k = 0; k < 2; k++) {
    const t = (G.time * 0.16 + k / 2 + isl.seed) % 1;
    islandPath(ctx, isl, 1, 26 - t * 24);
    ctx.strokeStyle = `rgba(240,250,248,${0.5 * Math.sin(t * Math.PI)})`;
    ctx.lineWidth = 2 + t * 3;
    ctx.stroke();
  }
  ctx.restore();
}

function paintIsland(isl) {
  const half = isl.r * 1.36 + 110;
  const res = 1.5;
  const art = newCanvas(half * 2 * res, half * 2 * res);
  art.half = half;
  const c = art.getContext('2d');
  c.scale(res, res);
  c.translate(half, half);
  c.lineJoin = c.lineCap = 'round';
  const r = (k, n) => hash(isl.id * 31 + k, n);
  const spot = (k, n, scale) => {
    const a = r(k, n) * TAU;
    const d = shore(isl, a) * scale * Math.sqrt(r(k, n + 1));
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, a, d };
  };

  // Hauts-fonds, de plus en plus clairs vers le rivage
  for (let k = 14; k > 0; k--) {
    islandPath(c, isl, 1, k * 6);
    c.fillStyle = `rgba(86,186,172,${0.028 + (14 - k) * 0.004})`;
    c.fill();
  }
  // Sable mouillé puis sec
  islandPath(c, isl, 1);
  c.fillStyle = isl.bare ? '#55504a' : '#a88d5f';
  c.fill();
  islandPath(c, isl, 1, -7);
  const sand = c.createRadialGradient(-isl.r * 0.3, -isl.r * 0.3, 0, 0, 0, isl.r * 1.2);
  sand.addColorStop(0, isl.bare ? '#8b8378' : '#e2cd9b');
  sand.addColorStop(1, isl.bare ? '#6b645b' : '#cdb27c');
  c.fillStyle = sand;
  c.fill();

  c.save();
  islandPath(c, isl, 1, -7);
  c.clip();
  for (let k = 0; k < isl.r * 8; k++) { // grain du sable
    const s = spot(k, 1, 1);
    c.fillStyle = r(k, 3) > 0.5 ? 'rgba(90,66,34,.16)' : 'rgba(255,246,216,.2)';
    c.fillRect(s.x, s.y, 1.6, 1.6);
  }
  // Végétation rase
  islandPath(c, isl, 0.84);
  c.fillStyle = isl.bare ? '#4c4842' : '#66763a';
  c.fill();
  for (let k = 0; k < isl.r * 3; k++) {
    const s = spot(k, 5, 0.88);
    c.fillStyle = isl.bare ? `rgba(${r(k, 7) > 0.5 ? '130,122,110' : '40,36,34'},.22)` : `rgba(${r(k, 7) > 0.5 ? '138,146,74' : '46,70,32'},.3)`;
    c.beginPath();
    c.ellipse(s.x, s.y, 3 + r(k, 8) * 9, 2 + r(k, 9) * 5, r(k, 10) * 3, 0, TAU);
    c.fill();
  }
  c.restore();

  const dock = dockAngle(isl);
  const inTown = (s) => isl.port !== undefined && Math.abs(angleDiff(s.a, dock)) < 0.85 && s.d > isl.r * 0.15;

  // Relief : crêtes rocheuses éclairées au nord-ouest
  for (let k = 0; k < (isl.bare ? 46 : 12); k++) {
    const s = spot(k, 11, isl.bare ? 0.82 : 0.42);
    if (!inTown(s)) rock(c, s.x, s.y, (isl.bare ? 14 : 12) + r(k, 13) * isl.r * 0.11, isl.id * 50 + k);
  }
  for (let k = 0; k < 16; k++) { // rochers du rivage
    const a = r(k, 15) * TAU;
    if (isl.port !== undefined && Math.abs(angleDiff(a, dock)) < 0.5) continue;
    const d = shore(isl, a) - 4 + r(k, 16) * 12;
    rock(c, Math.cos(a) * d, Math.sin(a) * d, 4 + r(k, 17) * 9, isl.id * 70 + k);
  }
  if (isl.port !== undefined) paintPort(c, isl, dock);

  // Forêt, du fond vers l'avant
  const trees = [];
  for (let k = 0; k < (isl.bare ? 14 : isl.r * 0.95); k++) {
    const s = spot(k, 19, 0.82);
    if (!inTown(s)) trees.push({ ...s, size: 8 + r(k, 21) * 11, k, palm: s.d > shore(isl, s.a) * 0.62 });
  }
  trees.sort((u, v) => u.y - v.y);
  trees.forEach((t) => (t.palm ? palm(c, t) : tree(c, t)));
  return art;
}

function rock(c, x, y, size, seed) {
  const pts = [];
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU;
    const d = size * (0.7 + 0.45 * hash(seed, k));
    pts.push([x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85]);
  }
  const shape = (dx, dy, s) => {
    c.beginPath();
    pts.forEach(([u, v]) => c.lineTo(x + dx + (u - x) * s, y + dy + (v - y) * s));
    c.closePath();
  };
  shape(size * 0.3, size * 0.38, 1.02);
  c.fillStyle = 'rgba(15,20,20,.35)';
  c.fill();
  shape(0, 0, 1);
  c.fillStyle = '#5f5a53';
  c.fill();
  shape(-size * 0.12, -size * 0.14, 0.72);
  c.fillStyle = '#837b70';
  c.fill();
  shape(-size * 0.22, -size * 0.25, 0.38);
  c.fillStyle = '#a39a8c';
  c.fill();
}

function tree(c, t) {
  c.fillStyle = 'rgba(12,24,12,.35)';
  c.beginPath();
  c.ellipse(t.x + t.size * 0.45, t.y + t.size * 0.5, t.size, t.size * 0.85, 0, 0, TAU);
  c.fill();
  const tint = hash(t.k, 31);
  const green = (l) => `rgb(${Math.round((34 + tint * 26) * l)},${Math.round((62 + tint * 22) * l)},${Math.round((28 + tint * 8) * l)})`;
  for (let k = 0; k < 9; k++) { // touffes, les plus claires vers la lumière
    const a = hash(t.k, k) * TAU;
    const d = t.size * 0.5 * (1 - k / 12);
    c.fillStyle = green(0.8 + k * 0.085);
    c.beginPath();
    c.arc(t.x + Math.cos(a) * d - k * t.size * 0.035, t.y + Math.sin(a) * d - k * t.size * 0.04, t.size * (0.62 - k * 0.045), 0, TAU);
    c.fill();
  }
}

function palm(c, t) {
  const fronds = (dx, dy, color, width) => {
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    for (let k = 0; k < 9; k++) {
      const a = t.a + (k / 9) * TAU + hash(t.k, k) * 0.4;
      const l = t.size * (0.95 + hash(t.k, k + 20) * 0.4);
      c.moveTo(t.x + dx, t.y + dy);
      c.quadraticCurveTo(t.x + dx + Math.cos(a + 0.25) * l * 0.65, t.y + dy + Math.sin(a + 0.25) * l * 0.65, t.x + dx + Math.cos(a) * l, t.y + dy + Math.sin(a) * l);
    }
    c.stroke();
  };
  fronds(t.size * 0.6, t.size * 0.7, 'rgba(15,24,10,.3)', 3);
  fronds(0, 0, '#3c5524', 3.4);
  fronds(-0.6, -0.8, '#728a3c', 1.3);
}

function paintPort(c, isl, a) {
  c.save();
  c.rotate(a);
  const edge = shore(isl, a);
  // Place de terre battue et chemin
  c.fillStyle = '#a58a5c';
  c.beginPath();
  c.ellipse(edge * 0.62, 0, edge * 0.28, 92 + isl.port * 18, 0, 0, TAU);
  c.fill();
  c.fillRect(edge * 0.5, -9, edge * 0.5, 18);
  // Ponton
  const pier = (x, y, w, h) => {
    c.fillStyle = 'rgba(5,20,25,.35)';
    c.fillRect(x + 5, y + 6, w, h);
    c.fillStyle = '#6f5334';
    c.fillRect(x, y, w, h);
    c.strokeStyle = 'rgba(30,18,8,.5)';
    c.lineWidth = 1;
    c.beginPath();
    for (let u = x; u < x + w; u += 5) { c.moveTo(u, y); c.lineTo(u, y + h); }
    c.stroke();
  };
  pier(edge * 0.9, -11, edge * 0.1 + 82, 22);
  pier(edge + 56, -52, 22, 104);
  for (let k = 0; k < 5; k++) { // ballots sur le quai
    c.fillStyle = ['#8d6a3d', '#a98450', '#5f4a30'][k % 3];
    c.fillRect(edge + 5 + k * 9, -8 + hash(k, 4) * 8, 7, 7);
  }
  // Maisons à deux pentes, orientées au hasard
  const n = 7 + isl.port * 3;
  for (let k = 0; k < n; k++) {
    const row = k % 3;
    c.save();
    c.translate(edge * (0.78 - row * 0.14) + hash(k, 2) * 10, ((k - (n - 1) / 2) * (150 + isl.port * 36)) / n + (hash(k, 3) - 0.5) * 12);
    c.rotate((hash(k, isl.id) - 0.5) * 0.5 + (k % 2 ? Math.PI / 2 : 0));
    const w = 30 + hash(k, 5) * 16;
    const h = 21 + hash(k, 6) * 7;
    const roof = [['#8c4a33', '#a96146'], ['#6b5b49', '#867461'], ['#7c3f2f', '#9b5640']][k % 3];
    c.fillStyle = 'rgba(20,15,8,.4)';
    c.fillRect(-w / 2 + 5, -h / 2 + 6, w, h);
    c.fillStyle = roof[1];
    c.fillRect(-w / 2, -h / 2, w, h / 2);
    c.fillStyle = roof[0];
    c.fillRect(-w / 2, 0, w, h / 2);
    c.strokeStyle = 'rgba(35,14,8,.35)';
    c.lineWidth = 0.8;
    c.beginPath();
    for (let u = -w / 2 + 3; u < w / 2; u += 3.5) { c.moveTo(u, -h / 2); c.lineTo(u, h / 2); }
    c.stroke();
    c.fillStyle = '#d9c4a0';
    c.fillRect(-w / 2, -0.7, w, 1.4);
    c.fillStyle = '#4a3a30';
    c.fillRect(w * 0.2, -h * 0.32, 5, 5);
    c.restore();
  }
  c.restore();
}

// --- Marins vus du ciel ---

const SKINS = ['#e0ac85', '#c98d63', '#8d5a3a', '#f0c3a0', '#6b432c'];
const SHIRTS = {
  player: ['#d8cbb0', '#b9a582', '#7d8c8f', '#9b5a48'],
  merchant: ['#c9bda4', '#8f8a78', '#6f7f90'],
  pirate: ['#4b3a36', '#6d2f2b', '#3b3f47', '#7a6a50'],
  navy: ['#2d4a7c', '#2d4a7c', '#35558c'],
  boss: ['#2a2228', '#5c1f28', '#3a3038'],
};
const HATS = { player: ['#a3362a', '#3b2a20', '#5a4a34'], merchant: ['#5a4630', '#857150'], pirate: ['#1d1a1c', '#8a2b22'], navy: ['#141a28'], boss: ['#120f14', '#7d1f2d'] };

// pose : 0 au repos, 1 bras tendus devant
function drawMan(x, y, a, kind, k, pose = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = 'rgba(20,12,5,.35)';
  ctx.beginPath();
  ctx.ellipse(1, 1.4, 3, 2.6, 0, 0, TAU);
  ctx.fill();
  ctx.rotate(a);
  const skin = SKINS[k % SKINS.length];
  ctx.strokeStyle = skin;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -2.4); ctx.lineTo(1.5 + pose * 2.6, -2 + pose);
  ctx.moveTo(0, 2.4); ctx.lineTo(1.5 + pose * 2.6, 2 - pose);
  ctx.stroke();
  ctx.fillStyle = SHIRTS[kind][k % SHIRTS[kind].length];
  ctx.beginPath();
  ctx.ellipse(0, 0, 1.9, 3.1, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(0.5, 0, 1.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = HATS[kind][k % HATS[kind].length];
  ctx.beginPath();
  if (k % 3 === 0) ctx.ellipse(0, 0, 1.5, 2.3, 0, 0, TAU); // chapeau
  else ctx.arc(-0.1, 0, 1.45, 0.9, TAU - 0.9);
  ctx.fill();
  ctx.restore();
}

function drawFallen(f, kind) {
  const age = G.time - f.t;
  if (age > 40) return;
  ctx.save();
  ctx.globalAlpha *= clamp((40 - age) / 5, 0, 1);
  ctx.translate(f.x, f.y);
  ctx.scale(1.3, 1.3);
  ctx.fillStyle = 'rgba(88,14,10,.5)';
  ctx.beginPath();
  ctx.ellipse(0, 0, Math.min(4, age * 2), Math.min(3, age * 1.5), f.a, 0, TAU);
  ctx.fill();
  ctx.rotate(f.a);
  ctx.strokeStyle = '#3a2c22';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-1, -0.8); ctx.lineTo(-6, -1.8);
  ctx.moveTo(-1, 0.8); ctx.lineTo(-6, 2.2);
  ctx.stroke();
  ctx.fillStyle = SHIRTS[kind][f.k % SHIRTS[kind].length];
  ctx.beginPath();
  ctx.ellipse(1, 0, 3.2, 2, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = SKINS[f.k % SKINS.length];
  ctx.beginPath();
  ctx.arc(5, 0.4, 1.5, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// --- Navires ---

const LOOKS = {
  player:   { hull: ['#3d2616', '#6d4526', '#8b5c34'], stripe: '#a3362a', deck: '#a5835a', sail: ['#b9ab8a', '#efe5cb'], flag: '#a3291f' },
  merchant: { hull: ['#38291c', '#654a30', '#83633f'], stripe: '#c0a35c', deck: '#ad8d63', sail: ['#bfb59c', '#f4eedd'], flag: '#2f6db0' },
  pirate:   { hull: ['#1d1613', '#3a2b23', '#54402f'], stripe: '#5b1c18', deck: '#80664a', sail: ['#26262b', '#4d4c52'], flag: '#0d0d10' },
  navy:     { hull: ['#1b2331', '#2f3f58', '#4a5f7e'], stripe: '#d9c27a', deck: '#b59468', sail: ['#c4c2b8', '#fbf9f0'], flag: '#1f3f8a' },
  boss:     { hull: ['#0c0a0d', '#1f1a20', '#37303a'], stripe: '#7d1f2d', deck: '#5f4e40', sail: ['#2b0d13', '#6a1d28'], flag: '#b98a2a' },
};
const hullCache = new Map();

function hullPath(c, s, inset) {
  const L = s.def.len;
  const lo = -0.5 + inset / L;
  const hi = 0.5 - (inset * 1.7) / L;
  c.beginPath();
  for (const side of [-1, 1]) {
    for (let k = 0; k <= 40; k++) {
      const u = lerp(lo, hi, side < 0 ? k / 40 : 1 - k / 40);
      c.lineTo(u * L, side * Math.max(0, beam(s, u) - inset));
    }
  }
  c.closePath();
}

// Coque et pont, peints une fois par type de navire
function paintHull(s, look) {
  const L = s.def.len;
  const res = 3;
  const pad = 22;
  const art = newCanvas((L + pad * 2) * res, (L * s.def.width + pad) * 2 * res);
  art.halfW = L / 2 + pad;
  art.halfH = L * s.def.width + pad;
  const c = art.getContext('2d');
  c.scale(res, res);
  c.translate(art.halfW, art.halfH);
  c.lineJoin = c.lineCap = 'round';
  const W = beam(s, 0.08);

  // Beaupré
  c.strokeStyle = '#4a3320';
  c.lineWidth = 2 + L * 0.008;
  c.beginPath();
  c.moveTo(L * 0.4, 0);
  c.lineTo(L * 0.5 + 18, 0);
  c.stroke();

  // Flancs : bandes du plus sombre au plus clair vers le plat-bord
  [[0, look.hull[0]], [1.6, look.hull[1]], [3, look.stripe], [4, look.hull[1]], [5, look.hull[2]]].forEach(([inset, color]) => {
    hullPath(c, s, inset);
    c.fillStyle = color;
    c.fill();
  });
  hullPath(c, s, 7.2);
  c.fillStyle = '#1c120a';
  c.fill();

  // Pont en planches
  c.save();
  hullPath(c, s, 8);
  c.clip();
  c.fillStyle = look.deck;
  c.fillRect(-L, -W, L * 2, W * 2);
  for (let y = -W, row = 0; y < W; y += 2.6, row++) {
    for (let x = -L / 2 - hash(row, 1) * 30; x < L / 2; x += 34) {
      c.fillStyle = hash(row, Math.round(x)) > 0.5 ? `rgba(60,36,14,${hash(Math.round(x), row) * 0.2})` : `rgba(255,232,190,${hash(Math.round(x), row) * 0.13})`;
      c.fillRect(x, y, 34, 2.6);
      c.fillStyle = 'rgba(40,24,10,.4)';
      c.fillRect(x, y, 0.5, 2.6);
    }
    c.fillStyle = 'rgba(40,24,10,.32)';
    c.fillRect(-L / 2, y, L, 0.45);
  }
  // Ombre portée du bordage, lumière venant du nord-ouest
  hullPath(c, s, 8);
  c.strokeStyle = 'rgba(15,8,2,.4)';
  c.lineWidth = 6;
  c.stroke();

  // Gaillards surélevés, avec leurs marches
  const raised = (u0, u1) => {
    c.fillStyle = 'rgba(15,8,2,.45)';
    c.fillRect(u0 * L - 2, -W, (u1 - u0) * L + 6, W * 2);
    c.fillStyle = look.deck;
    c.fillRect(u0 * L, -W, (u1 - u0) * L, W * 2);
    c.fillStyle = 'rgba(255,236,200,.12)';
    c.fillRect(u0 * L, -W, (u1 - u0) * L, W * 2);
    c.fillStyle = 'rgba(40,24,10,.35)';
    for (let y = -W; y < W; y += 2.6) c.fillRect(u0 * L, y, (u1 - u0) * L, 0.45);
    c.fillStyle = look.hull[2];
    c.fillRect((u0 < -0.3 ? u1 : u0) * L - 1.2, -W, 2.4, W * 2);
  };
  raised(-0.5, s.def.aft);
  if (s.def.aft2) raised(-0.5, s.def.aft2);
  if (s.def.fore) raised(s.def.fore, 0.5);

  // Panneaux de cale à caillebotis
  const masts = s.def.rig.map((m) => m.u);
  const hatches = [-0.16, -0.08, 0, 0.08, 0.15, 0.22].filter((u) => u > s.def.aft + 0.06 && masts.every((m) => Math.abs(m - u) > 0.05)).slice(0, 4);
  hatches.forEach((u) => {
    const h = W * 0.36;
    c.fillStyle = '#4a3018';
    c.fillRect(u * L - h, -h, h * 2, h * 2);
    c.fillStyle = '#1a1009';
    c.fillRect(u * L - h + 1, -h + 1, h * 2 - 2, h * 2 - 2);
    c.strokeStyle = '#6b4a28';
    c.lineWidth = 0.6;
    c.beginPath();
    for (let g = -h + 2.5; g < h; g += 2.5) { c.moveTo(u * L + g, -h); c.lineTo(u * L + g, h); c.moveTo(u * L - h, g); c.lineTo(u * L + h, g); }
    c.stroke();
  });
  // Barre à roue
  c.strokeStyle = '#3a2413';
  c.lineWidth = 1.3;
  c.beginPath();
  c.moveTo(L * -0.36, -4); c.lineTo(L * -0.36, 4);
  c.stroke();
  c.restore();

  if (s.def.gilt) { // dorures : lisse, galerie de poupe et figure de proue
    hullPath(c, s, 3.4);
    c.strokeStyle = '#d8aa45';
    c.lineWidth = 1.5;
    c.stroke();
    const half = beam(s, -0.5);
    for (let y = -half + 3; y <= half - 3; y += 5.5) { c.fillStyle = '#e6c067'; c.fillRect(-L / 2 - 3, y - 1.6, 5.5, 3.2); c.fillStyle = '#3a2a12'; c.fillRect(-L / 2 - 1.6, y - 0.8, 2, 1.6); }
    c.fillStyle = '#e6c067';
    if (!look.figure) { c.beginPath(); c.ellipse(L / 2 + 1, 0, 6, 2.6, 0, 0, TAU); c.fill(); }
  }
  if (look.figure) paintFigure(c, look.figure, L / 2 + 1, 0.8 + L / 320);

  // Reflet sur le plat-bord éclairé
  hullPath(c, s, 5.8);
  c.strokeStyle = 'rgba(255,230,190,.22)';
  c.lineWidth = 0.8;
  c.stroke();
  return art;
}

const lookOf = (s) => s.kind;
const styleOf = (s) => (s === G.player ? G.style : s.style);

// Couleurs du navire : celles de son camp, ou celles que son capitaine a choisies
function lookFor(s) {
  const kind = lookOf(s);
  const look = LOOKS[kind];
  const style = kind === 'player' && styleOf(s);
  if (!style) return { ...look, emblem: { merchant: 5, navy: 'bande' }[kind] ?? 0, cloth: ['player', 'merchant'].includes(kind) && s.def.sail ? s.def.sail : look.sail, paint: 0, figure: 0 };
  const hull = STYLES.hull.options[style.hull];
  const sails = STYLES.sails.options[style.sails];
  return {
    ...look, hull: style.hull ? hull.slice(1, 4) : look.hull, stripe: style.hull ? hull[4] : look.stripe, cloth: style.sails ? sails.slice(1) : s.def.sail || look.sail,
    flag: STYLES.flag.options[style.flag][1], emblem: style.emblem, paint: style.hull, figure: style.figure,
  };
}

function drawShip(s) {
  const L = s.def.len;
  const look = lookFor(s);
  const id = `${lookOf(s)}${s.tier}-${look.paint}-${look.figure}`;
  if (!hullCache.has(id)) {
    if (hullCache.size > 40) hullCache.delete(hullCache.keys().next().value);
    hullCache.set(id, paintHull(s, look));
  }
  const art = hullCache.get(id);
  if (s.kraken) drawKrakenShadow(s);

  ctx.save();
  ctx.translate(s.x, s.y);
  // Ombre de la coque et de la voilure sur l'eau
  ctx.save();
  ctx.translate(9, 12);
  ctx.rotate(s.h);
  ctx.fillStyle = 'rgba(2,14,22,.34)';
  hullPath(ctx, s, 0);
  ctx.fill();
  ctx.restore();

  ctx.rotate(s.h + Math.sin(G.time * 0.9 + s.def.len) * 0.008);
  // Écume le long de la coque
  const foam = clamp(s.v / s.def.speed, 0, 1);
  hullPath(ctx, s, -2.5);
  ctx.strokeStyle = `rgba(225,240,238,${0.04 + foam * 0.3})`;
  ctx.lineWidth = 2.5 + foam * 2;
  ctx.stroke();
  ctx.drawImage(art, -art.halfW, -art.halfH, art.halfW * 2, art.halfH * 2);

  const hurt = 1 - clamp(s.hull / s.def.hull, 0, 1);
  for (let k = 0; k < Math.floor(hurt * (9 + s.def.rank * 3)); k++) drawHole(s, k);
  if (s.leak > 0) { // l'eau monte sur le pont
    hullPath(ctx, s, 8);
    ctx.fillStyle = `rgba(52,118,132,${0.12 + s.leak * 0.38})`;
    ctx.fill();
  }
  s.fallen.forEach((f) => drawFallen(f, s.kind));
  drawGuns(s);
  if (s.crew > 0) drawCrew(s);
  drawRig(s, L, look);
  ctx.restore();
  if (s.kraken) drawKraken(s);
}

function drawHole(s, k) {
  const u = -0.42 + 0.8 * hash(k, 7);
  const side = hash(k, 8) > 0.5 ? 1 : -1;
  const x = u * s.def.len;
  const y = side * (beam(s, u) - 3 - hash(k, 9) * 8);
  const size = 3 + hash(k, 10) * 3.5;
  ctx.fillStyle = '#120b06';
  ctx.beginPath();
  for (let n = 0; n < 9; n++) ctx.lineTo(x + Math.cos((n / 9) * TAU) * size * (0.6 + hash(k, n + 20) * 0.7), y + Math.sin((n / 9) * TAU) * size * (0.6 + hash(k, n + 40) * 0.6));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#c09a66';
  ctx.lineWidth = 0.7;
  ctx.stroke();
}

// Où en est un canon : recul juste après le tir, remise en batterie à la fin du chargement
function gunState(s, i, g) {
  const since = G.time - (s.fired[i][g] ?? -99);
  const total = s.reloadMax || RELOAD;
  if (since >= total || s.reload[i] <= 0) return { recoil: 0, step: 3 };
  const back = since < 0.15 ? since / 0.15 : since > total - 0.6 ? Math.max(0, (total - since) / 0.6) : 1;
  return { recoil: back, step: Math.min(2, Math.floor((since / total) * 3)) };
}

function drawGuns(s) {
  for (const side of [-1, 1]) {
    const i = sideIndex(side);
    for (let g = 0; g < s.guns; g++) {
      const u = gunU(s, g);
      const { recoil } = gunState(s, i, g);
      if (g % s.def.decks) { // batterie basse : seule la bouche dépasse du flanc
        const out = side * (beam(s, u) + 3.5 - recoil * 5);
        ctx.strokeStyle = '#15171a';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(u * s.def.len, side * (beam(s, u) - 1.5));
        ctx.lineTo(u * s.def.len, out);
        ctx.stroke();
        continue;
      }
      const y = side * (beam(s, u) - 5 - recoil * 5.5);
      const x = u * s.def.len;
      ctx.fillStyle = '#5c3a20'; // affût
      ctx.fillRect(x - 2, y - 2.6 - side * 1.6, 4, 5.2);
      ctx.strokeStyle = '#15171a';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(x, y - side * 3);
      ctx.lineTo(x, y + side * 7.5);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(190,200,210,.4)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      ctx.moveTo(x - 0.6, y - side * 2);
      ctx.lineTo(x - 0.6, y + side * 7);
      ctx.stroke();
    }
  }
}

function drawCrew(s) {
  const L = s.def.len;
  const shown = Math.min(s.crew, Math.round(25 + s.def.rank * 11));
  let k = 0;
  // Un homme à la barre
  drawMan(L * -0.385, 0, 0, s.kind, 0, 1);
  k++;
  // Puis un servant par canon, deux quand il y a du monde ; le bord qui recharge d'abord
  const order = s.reload[0] > s.reload[1] ? [-1, 1] : [1, -1];
  for (const crewman of [0, 1]) {
    for (const side of order) {
      const i = sideIndex(side);
      for (let g = 0; g < s.guns && k < shown; g++) {
        if (g % s.def.decks || (s.guns > 12 && s.def.decks === 1 && (g + crewman) % 2)) continue; // sinon le pont est illisible
        const u = gunU(s, g);
        const { recoil, step } = gunState(s, i, g);
        const inner = beam(s, u) - 13.5 - recoil * 4;
        if (inner < 2) continue;
        let x = u * L + (crewman ? 3.6 : -3.6);
        let y = side * inner;
        let a = (side * Math.PI) / 2;
        let pose = 0;
        if (step < 3) { // écouvillonner, charger, refouler : va-et-vient vers la bouche
          const push = Math.sin(G.time * (6 + step) + g * 1.7 + crewman * 2);
          y += side * (3.5 + push * 2.2);
          pose = 0.5 + push * 0.5;
        } else {
          a += Math.sin(G.time * 0.7 + g + crewman) * 0.4;
        }
        if (!s.sinceHit) x += rand(-0.5, 0.5);
        drawMan(x, y, a, s.kind, k + 1, pose);
        k++;
      }
    }
  }
  // Le reste va et vient sur le pont
  const speed = s.sinceHit < 6 ? 2.2 : 1;
  for (let n = 0; k < shown; n++, k++) {
    const t = G.time * speed * (0.1 + hash(n, 60) * 0.12) + hash(n, 61) * 9;
    const u = -0.3 + 0.62 * (0.5 + 0.5 * Math.sin(t));
    const lane = (hash(n, 62) - 0.5) * 0.9 * Math.max(0, beam(s, u) - 15);
    drawMan(u * L, lane + Math.sin(t * 5) * 1.5, Math.cos(t) > 0 ? 0 : Math.PI, s.kind, n + 3);
  }
}

function drawRig(s, L, look) {
  const { rig, jibs } = s.def;
  const rel = angleDiff(G.wind.a, s.h);
  const trim = clamp(Math.abs(rel) > Math.PI / 2 ? (Math.sign(rel) * Math.PI - rel) * -0.5 : rel * 0.5, -0.65, 0.65); // vergues brassées selon le vent
  const puff = (0.4 + G.wind.s * windFactor(s.h, G.wind)) * (s.v > 4 ? 1 : 0.45);
  const lee = Math.sin(rel) >= 0 ? 1 : -1;
  // Les voiles d'axe s'ouvrent au vent arrière et se bordent en remontant au vent
  const boom = lee * lerp(1.05, 0.2, Math.abs(rel) / Math.PI);
  const { cloth } = look;
  const broken = s.broken ? Math.floor(rig.length / 2) : -1;

  // Haubans
  ctx.strokeStyle = 'rgba(25,18,10,.7)';
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  rig.forEach(({ u }) => {
    for (const side of [-1, 1]) for (const d of [-0.045, -0.015, 0.015]) { ctx.moveTo(u * L, 0); ctx.lineTo((u + d) * L, side * Math.max(0, beam(s, u + d) - 2)); }
  });
  ctx.moveTo(rig[0].u * L, 0);
  ctx.lineTo(L / 2 + 16, 0);
  ctx.stroke();

  // Focs, en éventail entre le premier mât et le beaupré
  const front = rig[0].u * L;
  ctx.globalAlpha *= 0.9;
  for (let k = 0; k < jibs; k++) {
    const tip = lerp(L / 2 + 15, L * 0.43, k / Math.max(1, jibs));
    const foot = front + L * (0.02 + k * 0.012);
    const belly = lee * L * (0.085 - k * 0.012) * s.sails;
    ctx.fillStyle = cloth[k % 2 ? 0 : 1];
    ctx.beginPath();
    ctx.moveTo(tip, 0);
    ctx.quadraticCurveTo(lerp(foot, tip, 0.45), belly, foot, belly * 0.62);
    ctx.quadraticCurveTo(lerp(foot, tip, 0.5), belly * 0.2, tip, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,18,.3)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  ctx.globalAlpha /= 0.9;

  rig.forEach((mast, m) => {
    if (m === broken) { drawFallenMast(L, mast, cloth, lee); return; }
    ctx.save();
    ctx.translate(mast.u * L, 0);
    if (mast.type === 'carre') {
      ctx.rotate(trim);
      for (let n = 0; n < mast.n; n++) { // une voile par étage, plus étroite en montant
        sail(s, cloth, L * mast.size * (1 - n * 0.27), L * 0.035 * puff * (1 - n * 0.14), m * 10 + n * 5);
        ctx.translate(-1.5, -1);
      }
    } else axisSail(s, cloth, mast, L * mast.size, boom, lee, puff, m * 10);
    ctx.restore();
    // Tête de mât
    ctx.fillStyle = '#2d1d10';
    ctx.beginPath();
    ctx.arc(mast.u * L, 0, 1.6 + L * 0.008, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#8a6740';
    ctx.beginPath();
    ctx.arc(mast.u * L - 0.6, -0.6, 0.9 + L * 0.005, 0, TAU);
    ctx.fill();
  });

  // Pavillon, porté par le vent
  ctx.save();
  ctx.translate(-L * 0.47, 0);
  ctx.rotate(rel);
  const size = 1 + s.def.rank * 0.13;
  ctx.scale(size, size);
  drawFlag(ctx, look.flag, look.emblem);
  ctx.restore();
}

// Chaque capitaine a sa couleur, tirée de son nom
function captainColour(name) {
  let n = 0;
  for (const c of name) n = (n * 31 + c.codePointAt(0)) % 360;
  return `hsl(${n} 62% 52%)`;
}

// Voile dans l'axe : aurique (bôme et corne), au tiers (vergue qui dépasse du mât), latine (longue antenne oblique)
function axisSail(s, cloth, mast, len, boom, lee, puff, seed) {
  const [from, to] = { aurique: [0, -1], tiers: [0.28, -0.8], latine: [0.52, -0.86] }[mast.type];
  ctx.rotate(-boom * (mast.type === 'latine' ? 0.6 : 0.8));
  const at = (t) => lerp(from, to, t) * len;
  // Largeur vue du ciel : la toile gonfle sous le vent de son espar
  const wide = {
    aurique: (t) => 0.3 * Math.sin(t * Math.PI * 0.62 + 0.25),
    tiers: (t) => 0.2 + 0.2 * Math.sin(t * Math.PI),
    latine: (t) => 0.44 * Math.sin(Math.PI * t ** 0.8),
  }[mast.type];
  const edge = (t) => lee * wide(t) * len * (0.5 + 0.5 * puff);
  const bands = 7;
  for (let k = 0; k < bands; k++) {
    if (hash(seed, k) > s.sails + 0.05) continue;
    const a = k / bands;
    const b = (k + 1) / bands;
    const g = ctx.createLinearGradient(0, 0, 0, lee * len * 0.36);
    g.addColorStop(0, cloth[0]);
    g.addColorStop(0.8, cloth[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(at(a), 0);
    ctx.lineTo(at(a), edge(a));
    ctx.quadraticCurveTo(at((a + b) / 2), edge((a + b) / 2) * 1.04, at(b), edge(b));
    ctx.lineTo(at(b), 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,18,.28)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  ctx.strokeStyle = '#3f2a18';
  ctx.lineWidth = mast.type === 'latine' ? 2.6 : 2.2;
  ctx.beginPath();
  ctx.moveTo(at(0) + (mast.type === 'aurique' ? 0 : 4), 0);
  ctx.lineTo(at(1) - 4, 0);
  ctx.stroke();
}
// Voile carrée vue du ciel : un croissant de plusieurs laizes, qui manquent quand elle est déchirée
function sail(s, cloth, half, puff, seed) {
  const bands = 8;
  const bulge = (t) => puff * 2 * (1 - t * t);
  for (let k = 0; k < bands; k++) {
    if (hash(seed, k) > s.sails + 0.05) continue;
    const a = -1 + (2 * k) / bands;
    const b = a + 2 / bands;
    const g = ctx.createLinearGradient(0, 0, puff * 2 + 3, 0);
    g.addColorStop(0, cloth[0]);
    g.addColorStop(0.75, cloth[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-1, a * half);
    ctx.lineTo(bulge(a) + 1.5, a * half);
    ctx.quadraticCurveTo(bulge((a + b) / 2) + 2.4, ((a + b) / 2) * half, bulge(b) + 1.5, b * half);
    ctx.lineTo(-1, b * half);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,18,.28)';
    ctx.lineWidth = 0.6;
    ctx.stroke();
  }
  ctx.strokeStyle = '#3f2a18'; // vergue
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-1, -half - 3);
  ctx.lineTo(-1, half + 3);
  ctx.stroke();
}

function drawWake(s) {
  const n = s.wake.length;
  for (const side of [-1, 1]) { // deux sillons qui s'écartent
    for (let k = 1; k < n; k++) {
      const a = s.wake[k - 1];
      const b = s.wake[k];
      const age = 1 - k / n;
      const off = (w, t) => ({ x: w.x - Math.sin(w.a) * side * s.def.len * (0.05 + t * 0.17), y: w.y + Math.cos(w.a) * side * s.def.len * (0.05 + t * 0.17) });
      const u = off(a, age + 1 / n);
      const v = off(b, age);
      ctx.strokeStyle = `rgba(222,238,236,${0.34 * (1 - age) ** 1.5 * b.v})`;
      ctx.lineWidth = 2 + age * 7;
      ctx.beginPath();
      ctx.moveTo(u.x, u.y);
      ctx.lineTo(v.x, v.y);
      ctx.stroke();
    }
  }
  for (let k = Math.floor(n / 2); k < n; k++) {
    const w = s.wake[k];
    ctx.fillStyle = `rgba(225,240,238,${0.13 * ((k * 2) / n - 1) * w.v})`;
    ctx.beginPath();
    ctx.arc(w.x, w.y, s.def.len * 0.09, 0, TAU);
    ctx.fill();
  }
}

function drawWreck(w) {
  const t = w.t / 5;
  ctx.save();
  ctx.globalAlpha = clamp(1 - t * 1.15, 0, 1);
  ctx.translate(w.ship.x, w.ship.y);
  ctx.scale(1 - t * 0.14, 1 - t * 0.14);
  ctx.translate(-w.ship.x, -w.ship.y);
  drawShip({ ...w.ship, crew: 0, v: 0, sails: Math.min(w.ship.sails, 1 - t) });
  ctx.restore();
  ctx.strokeStyle = `rgba(225,240,238,${0.45 * (1 - t)})`;
  ctx.lineWidth = 5;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(w.ship.x, w.ship.y, w.ship.def.len * (0.2 + t * 0.5) * (1 + k * 0.28), 0, TAU);
    ctx.stroke();
  }
}

// --- Textes en mer ---

function caption(text, x, y, color) {
  ctx.fillStyle = 'rgba(4,14,22,.8)';
  ctx.fillText(text, x + 1.2, y + 1.6);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawName(isl) {
  ctx.font = 'italic 27px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  const y = isl.y + isl.r * 1.2 + 64;
  caption(isl.name, isl.x, y, isl.port !== undefined ? '#f3d999' : '#e6ecea');
  const f = fortState(isl);
  if (!f || !f.owner) return;
  ctx.font = `15px ${FONT}`;
  caption(f.mine ? 'sous votre pavillon' : `sous le pavillon de ${f.owner}`, isl.x, y + 22, '#fff');
}

function drawLabel(s, spied) {
  if (s.captured || (!s.known && !spied)) return;
  const f = textScale();
  // L'étiquette reste à l'écran quand le navire touche le bord supérieur
  const y = Math.max(s.y - s.def.len * 0.42 - 34 * f, view.y - view.h / 2 / view.zoom + 24 * f);
  ctx.save();
  ctx.translate(s.x, y);
  ctx.scale(f, f);
  ctx.translate(-s.x, -y);
  labelAt(s, y);
  ctx.restore();
}

function labelAt(s, y) {
  ctx.textAlign = 'center';
  if (!s.known) {
    ctx.font = `15px ${FONT}`;
    caption('Observation…', s.x, y, '#fff');
    ctx.fillStyle = 'rgba(4,14,22,.7)';
    ctx.fillRect(s.x - 34, y + 8, 68, 5);
    ctx.fillStyle = '#e3b04b';
    ctx.fillRect(s.x - 34, y + 8, 68 * s.scan, 5);
    return;
  }
  const color = s.captain ? captainColour(s.name).replace('52%', '74%') : { merchant: '#bcdcf5', pirate: '#f5a191', navy: '#a9bdf0', boss: '#f3c969' }[s.kind] || '#fff';
  ctx.font = `bold 17px ${FONT}`;
  caption(s.name, s.x, y, color);
  ctx.font = `14px ${FONT}`;
  const ship = s.captain ? (s.style && s.style.name ? `« ${s.style.name} », ${s.def.name.toLowerCase()}` : s.def.name) : '';
  caption(s.captain && s.safe ? `${ship} · protégé` : `${ship ? `${ship} · ` : ''}${s.guns} canons/bord · ${s.crew} hommes · niv. ${s.level}`, s.x, y + 18, '#fff');
  const gauge = (ratio, dy, c) => {
    ctx.fillStyle = 'rgba(4,14,22,.75)';
    ctx.fillRect(s.x - 36, y + dy, 72, 5);
    ctx.fillStyle = c;
    ctx.fillRect(s.x - 35, y + dy + 1, 70 * clamp(ratio, 0, 1), 3);
  };
  if (s.hull < s.def.hull) gauge(s.hull / s.def.hull, 25, '#cf5440');
  if (s.sails < 0.97) gauge(s.sails, 32, '#e8dfc8');
}

// --- Tir ---

// Montre la zone couverte par la bordée ; plus vive quand les canons sont prêts
function drawAim({ side, offset }) {
  const p = G.player;
  const ready = p.reload[sideIndex(side)] <= 0;
  const a = p.h + (side * Math.PI) / 2 + offset;
  const range = BALL_RANGE * AMMO[G.ammo].range * (1 + 0.1 * G.wind.s * Math.cos(a - G.wind.a));
  const edge = (gun) => toShipWorld(p, gunU(p, gun) * p.def.len, side * beam(p, gunU(p, gun)));
  const u = edge(0);
  const v = edge(p.guns - 1);
  const dx = Math.cos(a) * range;
  const dy = Math.sin(a) * range;
  const g = ctx.createLinearGradient(p.x, p.y, p.x + dx, p.y + dy);
  g.addColorStop(0, 'rgba(255,244,214,0)');
  g.addColorStop(1, `rgba(255,244,214,${ready ? 0.2 : 0.06})`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(u.x, u.y);
  ctx.lineTo(u.x + dx, u.y + dy);
  ctx.lineTo(v.x + dx, v.y + dy);
  ctx.lineTo(v.x, v.y);
  ctx.fill();
  ctx.strokeStyle = `rgba(255,244,214,${ready ? 0.75 : 0.25})`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(u.x + dx, u.y + dy);
  ctx.lineTo(v.x + dx, v.y + dy);
  ctx.stroke();
}

function drawBall(b) {
  const z = Math.sin((b.t / b.life) * Math.PI) * 18;
  ctx.fillStyle = 'rgba(2,14,22,.35)';
  ctx.beginPath();
  ctx.arc(b.x + 4, b.y + 5 + z * 0.5, 3, 0, TAU);
  ctx.fill();
  const ball = (x, y, r) => {
    ctx.fillStyle = '#14171a';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(200,210,215,.6)';
    ctx.beginPath();
    ctx.arc(x - r * 0.3, y - r * 0.35, r * 0.35, 0, TAU);
    ctx.fill();
  };
  if (b.ammo === 1) {
    const a = b.spin + b.t * 16;
    const dx = Math.cos(a) * 7;
    const dy = Math.sin(a) * 7;
    ctx.strokeStyle = '#2a2d30';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.x - dx, b.y - z - dy);
    ctx.lineTo(b.x + dx, b.y - z + dy);
    ctx.stroke();
    ball(b.x - dx, b.y - z - dy, 3);
    ball(b.x + dx, b.y - z + dy, 3);
  } else if (b.ammo === 2) {
    for (let k = 0; k < 5; k++) ball(b.x + Math.cos(b.spin + k * 1.3) * (2 + b.t * 9), b.y - z + Math.sin(b.spin + k * 1.3) * (2 + b.t * 9), 1.4);
  } else ball(b.x, b.y - z, 4);
}

function drawCrate(c) {
  if (c.left < 12 && Math.sin(c.left * 8) > 0.3) return; // clignote avant de couler
  if (c.type > 1) { drawFind(c); return; }
  ctx.save();
  ctx.translate(c.x, c.y + Math.sin(G.time * 1.8 + c.x) * 1.5);
  ctx.strokeStyle = 'rgba(225,240,238,.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 15 + Math.sin(G.time * 2 + c.y) * 2, 0, TAU);
  ctx.stroke();
  ctx.rotate(Math.sin(G.time * 0.7 + c.y) * 0.3 + c.x);
  if (c.type === 1) { // tonneau
    const g = ctx.createLinearGradient(0, -8, 0, 8);
    g.addColorStop(0, '#a8794a');
    g.addColorStop(1, '#4e331c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 8, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#2d2a28';
    for (const x of [-7, 5]) ctx.fillRect(x, -7, 2, 14);
  } else {
    ctx.fillStyle = '#5a3c20';
    ctx.fillRect(-11, -8, 22, 16);
    ctx.fillStyle = '#8f6537';
    for (let y = -7; y < 7; y += 3.6) ctx.fillRect(-10, y, 20, 2.9);
    ctx.fillStyle = '#c39a3e';
    ctx.fillRect(-8, -8, 2, 16);
    ctx.fillRect(6, -8, 2, 16);
  }
  ctx.restore();
}

// Bouffées dégradées, dessinées une fois : fumée de poudre, suie, flamme
const paintPuff = (...stops) => {
  const c = newCanvas(64, 64);
  const g = c.getContext('2d');
  const r = g.createRadialGradient(28, 26, 2, 32, 32, 31);
  stops.forEach((colour, k) => r.addColorStop([0, 0.5, 1][k], colour));
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return c;
};
const puffArt = paintPuff('rgba(244,240,232,.85)', 'rgba(205,202,196,.4)', 'rgba(180,180,178,0)');
const sootArt = paintPuff('rgba(48,42,40,.8)', 'rgba(58,52,50,.42)', 'rgba(70,64,62,0)');
const flameArt = paintPuff('rgba(255,244,190,1)', 'rgba(255,140,40,.75)', 'rgba(220,50,10,0)');

function drawParticle(q) {
  const t = q.t / q.life;
  ctx.globalAlpha = 1 - t;
  if (q.type === 'text') {
    ctx.font = `bold ${21 * textScale()}px ${FONT}`;
    ctx.textAlign = 'center';
    caption(q.text, q.x, q.y, '#f3c969');
  } else if (q.type === 'smoke' || q.type === 'soot') {
    const r = q.size * (0.8 + t * 2.4);
    ctx.globalAlpha = (1 - t) ** 1.4 * 0.75;
    ctx.drawImage(q.type === 'soot' ? sootArt : puffArt, q.x - r, q.y - r, r * 2, r * 2);
  } else if (q.type === 'fire') {
    const r = q.size * (1.2 - t * 0.7);
    ctx.drawImage(flameArt, q.x - r, q.y - r, r * 2, r * 2);
  } else if (q.type === 'splash') {
    ctx.strokeStyle = '#e6f2f0';
    ctx.lineWidth = 3 * (1 - t) + 0.5;
    ctx.beginPath();
    ctx.arc(q.x, q.y, q.size * (0.3 + t), 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(235,246,245,.8)'; // gerbe
    for (let k = 0; k < 6; k++) {
      const d = q.size * 0.6 * t;
      ctx.beginPath();
      ctx.arc(q.x + Math.cos(k * 1.05) * d, q.y + Math.sin(k * 1.05) * d - Math.sin(t * Math.PI) * q.size, q.size * 0.16 * (1 - t), 0, TAU);
      ctx.fill();
    }
  } else if (q.type === 'wood' || q.type === 'cloth') {
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(q.spin + t * 5);
    ctx.fillStyle = q.type === 'wood' ? '#7c5a37' : '#e2d8bf';
    ctx.fillRect(-q.size, -1, q.size * 2, q.type === 'wood' ? 1.8 : q.size);
    ctx.restore();
  } else {
    const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.size);
    g.addColorStop(0, q.type === 'flash' ? '#fffbe0' : 'rgba(205,180,130,.7)');
    g.addColorStop(0.4, q.type === 'flash' ? 'rgba(255,186,70,.9)' : 'rgba(205,180,130,.4)');
    g.addColorStop(1, 'rgba(255,120,20,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(q.x, q.y, q.size, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// --- Nuit, brume et pluie ---

function drawWeather(k, sx, sy) {
  const p = G.player;
  const dark = clamp(nightLevel() * 0.72 + G.weather.storm * 0.28, 0, 0.8) * (1 - G.flash * 0.8);
  const { fog, storm } = G.weather;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (dark > 0.02) {
    const c = shades.getContext('2d');
    const q = view.zoom / 4;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, shades.width, shades.height);
    c.fillStyle = `rgba(6,12,34,${dark})`;
    c.fillRect(0, 0, shades.width, shades.height);
    c.globalCompositeOperation = 'destination-out';
    const glow = (o, radius, strength) => {
      const x = shades.width / 2 + (o.x - view.x - sx) * q;
      const y = shades.height / 2 + (o.y - view.y - sy) * q;
      const r = radius * q;
      if (x < -r || y < -r || x > shades.width + r || y > shades.height + r) return;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${strength})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    G.ships.forEach((s) => {
      glow(toShipWorld(s, -s.def.len * 0.42, 0), s === p ? 330 : 170, s === p ? 0.8 : 0.65);
      glow(toShipWorld(s, s.def.len * 0.3, 0), 140, 0.45);
      if (s.fire > 0) glow(s, 200 + s.fire * 160 + Math.sin(G.time * 13) * 14, 0.85);
    });
    PORTS.forEach((i) => glow({ x: i.x + Math.cos(dockAngle(i)) * i.r * 0.75, y: i.y + Math.sin(dockAngle(i)) * i.r * 0.75 }, i.r * 1.3, 0.75));
    G.particles.forEach((e) => { if (e.type === 'flash') glow(e, 190, 0.7 * (1 - e.t / e.life)); });
    ctx.drawImage(shades, 0, 0, canvas.width, canvas.height);
    // Lueur chaude des lanternes
    ctx.globalCompositeOperation = 'lighter';
    G.ships.forEach((s) => {
      if (!visible(s, 200)) return;
      const o = toShipWorld(s, -s.def.len * 0.46, 0);
      const x = canvas.width / 2 + (o.x - view.x - sx) * k;
      const y = canvas.height / 2 + (o.y - view.y - sy) * k;
      const r = 70 * k;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(255,180,80,${dark * 0.75})`);
      g.addColorStop(0.15, `rgba(255,150,50,${dark * 0.28})`);
      g.addColorStop(1, 'rgba(255,130,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
    ctx.globalCompositeOperation = 'source-over';
  }
  if (fog > 0.02) {
    const x = canvas.width / 2 - view.ox * k;
    const y = canvas.height / 2 - view.oy * k;
    const g = ctx.createRadialGradient(x, y, 150 * k, x, y, 620 * k);
    const tone = Math.round(lerp(196, 70, nightLevel()));
    g.addColorStop(0, `rgba(${tone},${tone + 8},${tone + 10},${fog * 0.14})`);
    g.addColorStop(1, `rgba(${tone},${tone + 8},${tone + 10},${fog * 0.94})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  if (storm > 0.05) { // pluie couchée par le vent
    ctx.strokeStyle = `rgba(205,222,230,${storm * 0.3})`;
    ctx.lineWidth = view.dpr;
    const dx = Math.cos(G.wind.a) * 16 * view.dpr;
    ctx.beginPath();
    for (let n = 0; n < 170; n++) {
      const x = ((hash(n, 1) + G.time * Math.cos(G.wind.a) * 0.5) % 1 + 1) % 1 * canvas.width;
      const y = ((hash(n, 2) + G.time * (1.5 + hash(n, 3))) % 1) * canvas.height;
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + 26 * view.dpr);
    }
    ctx.stroke();
  }
  if (G.flash > 0) {
    ctx.fillStyle = `rgba(225,232,255,${G.flash * 0.35})`;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.restore();
}

// --- Cartes ---

const seaGradient = (c, size) => {
  const g = c.createLinearGradient(0, size, size, 0);
  g.addColorStop(0, '#2b7480');
  g.addColorStop(1, '#122c47');
  return g;
};

// big : grande carte avec les noms ; sinon la vignette du coin
function drawMap(target, big) {
  const c = target.getContext('2d');
  const size = target.width;
  const k = size / WORLD;
  const p = G.player;
  // Plus la carte est petite à l'écran, plus les repères grossissent
  const f = big ? clamp((size / (target.clientWidth || size)) * 0.6, 1, 2) : clamp(150 / (target.clientWidth || 180), 1, 1.8);
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = seaGradient(c, size);
  c.fillRect(0, 0, size, size);
  c.save();
  c.scale(k, k);
  if (big) { // quadrillage
    c.strokeStyle = 'rgba(255,255,255,.08)';
    c.lineWidth = 1 / k;
    for (let n = 2000; n < WORLD; n += 2000) { c.beginPath(); c.moveTo(n, 0); c.lineTo(n, WORLD); c.moveTo(0, n); c.lineTo(WORLD, n); c.stroke(); }
  }
  ISLANDS.forEach((i) => {
    c.save();
    c.translate(i.x, i.y);
    islandPath(c, i, 1.15, big ? 0 : 30);
    c.fillStyle = i.bare ? '#857c70' : '#cdb98a';
    c.fill();
    c.restore();
  });
  c.restore();
  const dot = (o, r, color) => { c.fillStyle = color; c.beginPath(); c.arc(o.x * k, o.y * k, r * f, 0, TAU); c.fill(); };
  const cross = (o, r, color) => {
    c.strokeStyle = color;
    c.lineWidth = r * 0.55;
    c.beginPath();
    c.moveTo(o.x * k - r, o.y * k - r); c.lineTo(o.x * k + r, o.y * k + r);
    c.moveTo(o.x * k + r, o.y * k - r); c.lineTo(o.x * k - r, o.y * k + r);
    c.stroke();
  };
  const v = G.convoy;
  if (v) { // route du convoi, et galion s'il est en mer
    const [from, to] = [ISLANDS[v.from], ISLANDS[v.to]];
    c.strokeStyle = '#f3c969';
    c.lineWidth = big ? 4 : 2.5;
    c.setLineDash(big ? [14, 12] : [7, 6]);
    c.beginPath();
    c.moveTo(from.x * k, from.y * k); c.lineTo(to.x * k, to.y * k);
    c.stroke();
    c.setLineDash([]);
    if (v.x) { dot(v, big ? 11 : 7, '#3a2a10'); dot(v, big ? 8 : 5, '#ffd76a'); }
  }
  PORTS.forEach((i) => {
    const f = fortState(i);
    const held = f && f.owner;
    if (held) dot(i, big ? 11 : 8, f.mine ? '#f3c969' : '#f4f1e6');
    dot(i, big ? 7 : 5, held ? STYLES.flag.options[f.flag][1] : '#b23a2a');
  });
  if (big) {
    c.font = `italic ${21 * f}px Georgia, serif`;
    c.textAlign = 'center';
    ISLANDS.forEach((i) => {
      if (f > 1.6 && i.port === undefined) return; // sur téléphone, seulement les ports
      c.fillStyle = i.port !== undefined ? '#f3d999' : '#d5dedd';
      const half = c.measureText(i.name).width / 2 + 6; // le nom reste dans le cadre
      c.fillText(i.name, clamp(i.x * k, half, c.canvas.width - half), (i.y + i.r * 1.4) * k + 22 * f);
    });
  }
  const mark = (big ? 13 : 8) * f;
  if (G.contract) cross(G.contract, mark, '#ff8d6b');
  if (G.boss) cross(G.boss, mark, '#f3c969');
  G.captains.filter((o) => !o.me).forEach((o) => { // rumeurs : la zone, pas la position
    c.globalAlpha = 0.22;
    dot(o, (o.size * k) / f, captainColour(o.name));
    c.globalAlpha = 1;
    if (o.foe || o.bounty) { // vengeance et tête mise à prix : cercle net
      c.strokeStyle = o.foe ? '#ff6a4d' : '#f3c969';
      c.lineWidth = big ? 4 : 3;
      c.beginPath();
      c.arc(o.x * k, o.y * k, Math.max(big ? 16 : 10, o.size * k), 0, TAU);
      c.stroke();
    }
    if (big) { c.textAlign = 'center'; c.font = `bold ${20 * f}px ${FONT}`; c.fillStyle = '#fff'; c.fillText(o.name, o.x * k, o.y * k + 6); }
  });
  G.ships.forEach((s) => { // seulement ce qu'on aperçoit depuis la hune
    if (s !== p && s.kind !== 'boss' && dist(s, p) < sightRange() * 1.7) dot(s, s.captain ? 7 : big ? 5 : 4, s.captain ? captainColour(s.name) : s.known && outlaw(s) ? '#1a1014' : s.known && s.kind === 'navy' ? '#8fa8f0' : '#f4f1e6');
  });
  c.save();
  c.translate(p.x * k, p.y * k);
  c.rotate(p.h);
  c.scale((big ? 1.4 : 1) * f, (big ? 1.4 : 1) * f);
  c.fillStyle = '#fff';
  c.strokeStyle = '#0c1a26';
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(12, 0); c.lineTo(-8, -8); c.lineTo(-4, 0); c.lineTo(-8, 8);
  c.closePath();
  c.stroke();
  c.fill();
  c.restore();
}

// Croquis de l'île au trésor : il faut la reconnaître à sa forme
function drawTreasureMap(target) {
  const c = target.getContext('2d');
  const isl = ISLANDS[G.treasure];
  const size = target.width;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#d9c291';
  c.fillRect(0, 0, size, size);
  for (let k = 0; k < 260; k++) { c.fillStyle = `rgba(90,60,20,${hash(k, 3) * 0.1})`; c.beginPath(); c.arc(hash(k, 1) * size, hash(k, 2) * size, hash(k, 4) * 14, 0, TAU); c.fill(); }
  c.translate(size / 2, size / 2);
  const s = (size * 0.33) / isl.r;
  c.scale(s, s);
  islandPath(c, isl, 1);
  c.strokeStyle = '#4a2f16';
  c.lineWidth = 3 / s;
  c.stroke();
  c.setLineDash([6 / s, 6 / s]);
  c.lineWidth = 2 / s;
  islandPath(c, isl, 1, 12 / s);
  c.stroke();
  const r = 10 / s;
  c.setLineDash([]);
  c.strokeStyle = '#a3291f';
  c.lineWidth = 5 / s;
  c.beginPath();
  c.moveTo(-r, -r); c.lineTo(r, r); c.moveTo(r, -r); c.lineTo(-r, r);
  c.stroke();
}

// Rose des vents : d'où vient le vent, par rapport au cap
function drawCompass(target) {
  const c = target.getContext('2d');
  const R = target.width / 2;
  const p = G.player;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, R * 2, R * 2);
  c.translate(R, R);
  c.strokeStyle = 'rgba(236,229,214,.35)';
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, R - 3, 0, TAU);
  c.stroke();
  c.save(); // le navire
  c.rotate(p.h);
  c.fillStyle = 'rgba(236,229,214,.55)';
  c.beginPath();
  c.moveTo(R * 0.5, 0); c.quadraticCurveTo(0, R * 0.32, -R * 0.42, R * 0.17); c.lineTo(-R * 0.42, -R * 0.17); c.quadraticCurveTo(0, -R * 0.32, R * 0.5, 0);
  c.fill();
  c.restore();
  c.rotate(G.wind.a); // la flèche entre dans le cercle du côté d'où souffle le vent
  c.strokeStyle = c.fillStyle = '#e3b04b';
  c.lineWidth = 3 + G.wind.s * 2;
  c.beginPath();
  c.moveTo(-R + 5, 0); c.lineTo(-R * 0.42, 0);
  c.stroke();
  c.beginPath();
  c.moveTo(-R * 0.2, 0); c.lineTo(-R * 0.5, -R * 0.2); c.lineTo(-R * 0.5, R * 0.2);
  c.fill();
}

// --- Portraits de l'équipage ---

const FACE = 34;
const faceCache = new Map();

function paintFace(kind, k, dead) {
  const art = newCanvas(FACE, FACE);
  const c = art.getContext('2d');
  const shirt = SHIRTS[kind][k % SHIRTS[kind].length];
  const hat = HATS[kind][k % HATS[kind].length];
  c.fillStyle = dead ? '#2c2f33' : '#39474f';
  c.fillRect(0, 0, FACE, FACE);
  c.fillStyle = shirt; // épaules
  c.beginPath();
  c.ellipse(17, 36, 14, 10, 0, 0, TAU);
  c.fill();
  const skin = c.createRadialGradient(14, 14, 2, 17, 17, 12);
  skin.addColorStop(0, SKINS[k % SKINS.length]);
  skin.addColorStop(1, '#4e2f1e');
  c.fillStyle = SKINS[k % SKINS.length];
  c.fillRect(14, 22, 6, 7);
  c.fillStyle = skin;
  c.beginPath();
  c.ellipse(17, 17, 7.4, 9.2, 0, 0, TAU);
  c.fill();
  const hair = ['#2a1a10', '#6b4520', '#14100e', '#8b8178', '#7a3518'][(k * 3) % 5];
  if (k % 2 === 0) { // barbe
    c.fillStyle = hair;
    c.beginPath();
    c.moveTo(9.7, 18); c.quadraticCurveTo(10, 29, 17, 29); c.quadraticCurveTo(24, 29, 24.3, 18); c.quadraticCurveTo(21, 21, 17, 20.5); c.quadraticCurveTo(13, 21, 9.7, 18);
    c.fill();
  }
  c.strokeStyle = '#5c2a1e';
  c.lineWidth = 1.2;
  c.beginPath(); c.moveTo(14.5, 23.2); c.lineTo(19.5, 23.2); c.stroke();
  c.fillStyle = '#17110d';
  c.fillRect(13, 15.5, 2.2, 2);
  if (k % 5 === 1) { // bandeau sur l'œil
    c.beginPath(); c.arc(20, 16.5, 2.5, 0, TAU); c.fill();
    c.lineWidth = 1; c.strokeStyle = '#17110d';
    c.beginPath(); c.moveTo(10, 12); c.lineTo(24, 18); c.stroke();
  } else c.fillRect(19, 15.5, 2.2, 2);
  c.fillStyle = hat;
  if (k % 3 === 0) { // tricorne
    c.beginPath();
    c.moveTo(4, 12); c.quadraticCurveTo(10, 2, 17, 5); c.quadraticCurveTo(24, 2, 30, 12); c.quadraticCurveTo(17, 8, 4, 12);
    c.fill();
  } else { // foulard
    c.beginPath();
    c.moveTo(9, 13); c.quadraticCurveTo(10, 5.5, 17, 5.5); c.quadraticCurveTo(24, 5.5, 25, 13); c.quadraticCurveTo(17, 9.5, 9, 13);
    c.fill();
    c.beginPath(); c.moveTo(24, 12); c.lineTo(29, 17); c.lineTo(25.5, 16); c.fill();
  }
  if (dead) {
    c.globalCompositeOperation = 'saturation';
    c.fillStyle = '#555';
    c.fillRect(0, 0, FACE, FACE);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = 'rgba(14,18,22,.55)';
    c.fillRect(0, 0, FACE, FACE);
    c.strokeStyle = '#c8412e';
    c.lineWidth = 3;
    c.beginPath(); c.moveTo(6, 6); c.lineTo(28, 28); c.moveTo(28, 6); c.lineTo(6, 28); c.stroke();
  }
  return art;
}

const menPerFace = (total) => (total <= 30 ? 1 : total <= 60 ? 2 : total <= 150 ? 5 : 10);

// Un portrait par homme (ou par groupe) ; les derniers sont barrés quand il y a des morts
function drawFaces(target, kind, total, alive, columns) {
  const key = `${kind}|${total}|${alive}|${columns}`;
  if (target.dataset.key === key) return;
  target.dataset.key = key;
  const per = menPerFace(total);
  const n = Math.ceil(total / per);
  const living = Math.ceil(alive / per);
  target.width = columns * (FACE + 4) - 4;
  target.height = Math.max(1, Math.ceil(n / columns)) * (FACE + 4) - 4;
  const c = target.getContext('2d');
  for (let k = 0; k < n; k++) {
    const id = `${kind}${k % 30}${k >= living ? 'x' : ''}`;
    if (!faceCache.has(id)) faceCache.set(id, paintFace(kind, k % 30, k >= living));
    c.drawImage(faceCache.get(id), (k % columns) * (FACE + 4), Math.floor(k / columns) * (FACE + 4));
  }
}

// Navire vu du ciel, pour le chantier naval
function drawPreview(target, tier, style) {
  const def = SHIPS[tier];
  const sea = ctx;
  const wind = G.wind;
  ctx = target.getContext('2d');
  G.wind = { a: -0.9, s: 1 };
  const k = target.width / 360;
  ctx.setTransform(k, 0, 0, k, target.width / 2, target.height / 2);
  ctx.lineJoin = ctx.lineCap = 'round';
  drawShip({
    kind: 'player', tier, def, x: 0, y: 0, h: 0, v: def.speed * 0.4, hull: def.hull, sails: 1, guns: def.guns, crew: 0,
    reload: [0, 0], fired: [[], []], fallen: [], sinceHit: 99, style,
  });
  ctx = sea;
  G.wind = wind;
}
