'use strict';
// L'océan commun : fait tourner la simulation du jeu et relie les capitaines entre eux.
// Les règles sont celles de site/data.js, site/rules.js et site/world.js, sans copie.

const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const vm = require('node:vm');
const { createHash } = require('node:crypto');
const { accept } = require('./websocket.js');

const PORT = Number(process.env.PORT || 9000);
const SITE = process.env.SITE || path.join(__dirname, '../site');
const DATA = process.env.DATA || path.join(__dirname, 'data');
const FILE = path.join(DATA, 'capitaines.json');
const OCEAN = path.join(DATA, 'ocean.json'); // ports conquis

const MAX_PLAYERS = 40;
const MAX_PER_ADDRESS = 8;       // connexions ouvertes depuis une même adresse
const NEW_PER_HOUR = 30;         // nouveaux capitaines par adresse et par heure
const RATE = 60;                 // messages par seconde, au-delà on coupe
const LINGER = 25;               // secondes pendant lesquelles un navire abandonné en plein combat reste en jeu
const KEEP_DAYS = 90;            // un capitaine absent plus longtemps est oublié
const MAX_SAVED = 5000;

for (const name of ['data.js', 'rules.js', 'world.js']) {
  vm.runInThisContext(fs.readFileSync(path.join(SITE, name), 'utf8'), { filename: name });
}
const { createWorld, cleanName, TICK, SHIPS, ISLANDS, VERSION } = vm.runInThisContext('({ createWorld, cleanName, TICK, SHIPS, ISLANDS, VERSION })');

const log = (...args) => console.log(new Date().toISOString(), ...args);

// --- Capitaines enregistrés ---
// Chacun est reconnu par un jeton tiré au hasard par son navigateur ; seule son empreinte est gardée.

const saved = new Map();
fs.mkdirSync(DATA, { recursive: true });
if (fs.existsSync(FILE)) {
  const limit = Date.now() - KEEP_DAYS * 86400000;
  for (const [id, c] of Object.entries(JSON.parse(fs.readFileSync(FILE, 'utf8')))) {
    if (c.seen > limit && SHIPS[c.save.ship.tier] && ISLANDS[c.save.progress.lastPort]) saved.set(id, c);
  }
  log(`${saved.size} capitaines relus`);
}
// Un port dont le maître n'est plus enregistré redevient libre
const uidOf = (id) => id.slice(0, 16);
let past = null;
if (fs.existsSync(OCEAN)) {
  const known = new Set([...saved.keys()].map(uidOf));
  past = { forts: JSON.parse(fs.readFileSync(OCEAN, 'utf8')).forts.filter((f) => known.has(f.owner)) };
  log(`${past.forts.length} ports tenus par des capitaines`);
}
const world = createWorld({ past });

function write(file, data) { // jamais de fichier à moitié écrit
  fs.writeFileSync(`${file}.tmp`, data);
  fs.renameSync(`${file}.tmp`, file);
}
let changed = false;
let lastOcean = '';
function writeAll() {
  for (const p of players.values()) if (p.cap.dirty) record(p);
  if (changed) { changed = false; write(FILE, JSON.stringify(Object.fromEntries(saved))); }
  const ocean = JSON.stringify(world.exportWorld());
  if (ocean !== lastOcean) { lastOcean = ocean; write(OCEAN, ocean); }
}
function record(p) {
  p.cap.dirty = false;
  changed = true;
  saved.set(p.id, { name: p.name, seen: Date.now(), save: world.exportCaptain(p.cap) });
  if (saved.size <= MAX_SAVED) return;
  const online = new Set(players.keys());
  const oldest = [...saved].filter(([id]) => !online.has(id)).sort((a, b) => a[1].seen - b[1].seen)[0];
  if (oldest) saved.delete(oldest[0]);
}

// --- Connexions ---

const players = new Map();   // empreinte du jeton -> { id, name, cap, ws, gone }
const addresses = new Map(); // adresse -> connexions ouvertes
const arrivals = new Map();  // adresse -> nouveaux capitaines depuis une heure
setInterval(() => arrivals.clear(), 3600000).unref();

const server = http.createServer((req, res) => {
  if (req.method === 'GET' && req.url === '/status') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ captains: [...players.values()].filter((p) => p.ws).length, max: MAX_PLAYERS }));
    return;
  }
  res.writeHead(404).end();
});
server.headersTimeout = 10000;
server.requestTimeout = 10000;

function sameOrigin(req) { // un autre site ne doit pas pouvoir jouer à la place du visiteur
  try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; }
}

server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => socket.destroy());
  if (req.url !== '/ws' || !sameOrigin(req)) { socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n'); return; }
  const address = String(req.headers['x-real-ip'] || req.socket.remoteAddress); // posé par Caddy
  const open = addresses.get(address) || 0;
  const ws = accept(req, socket, head);
  if (!ws) return;
  if (open >= MAX_PER_ADDRESS) { ws.close(4003, 'Trop de connexions depuis votre réseau.'); return; }
  addresses.set(address, open + 1);

  let player = null;
  let budget = RATE;
  let since = Date.now();
  const patience = setTimeout(() => { if (!player) ws.close(4008, 'Trop lent à se présenter.'); }, 10000);

  ws.onmessage = (text) => {
    const now = Date.now();
    budget = Math.min(RATE, budget + ((now - since) / 1000) * RATE);
    since = now;
    if (--budget < 0) { ws.close(4009, 'Trop de messages.'); return; }
    let m;
    try { m = JSON.parse(text); } catch { ws.close(4007, 'Message illisible.'); return; }
    if (!m || typeof m !== 'object') return;
    if (player) { if (player.ws === ws) world.command(player.cap, m); return; }
    if (m.k === 'join') { clearTimeout(patience); player = join(ws, address, m); }
  };
  ws.onclose = () => {
    clearTimeout(patience);
    const left = addresses.get(address) - 1;
    if (left > 0) addresses.set(address, left); else addresses.delete(address);
    if (!player || player.ws !== ws) return;
    player.ws = null;
    player.gone = world.W.time;
    world.command(player.cap, { k: 'steer', turn: 0, thrust: 0 });
    changed = true;
    log(`${player.name} se déconnecte`);
  };
});

function join(ws, address, m) {
  if (m.v !== VERSION) { ws.close(4010, 'Le jeu a été mis à jour : rechargez la page.'); return null; }
  const name = cleanName(m.name);
  if (!name || typeof m.token !== 'string' || !/^[0-9a-f]{32}$/.test(m.token)) { ws.close(4001, 'Nom ou identifiant refusé.'); return null; }
  const id = createHash('sha256').update(m.token).digest('hex');

  const old = players.get(id); // retour après une coupure, ou second onglet
  if (old) {
    if (old.ws) { const before = old.ws; old.ws = null; before.close(4002, 'Votre capitaine joue dans un autre onglet.'); }
    old.ws = ws;
    world.refresh(old.cap);
    log(`${old.name} revient`);
    return old;
  }
  if (players.size >= MAX_PLAYERS) { ws.close(4004, "L'océan est plein. Réessayez dans un moment."); return null; }
  const known = saved.get(id);
  if (!known) {
    const n = (arrivals.get(address) || 0) + 1;
    if (n > NEW_PER_HOUR) { ws.close(4005, 'Trop de nouveaux capitaines depuis votre réseau.'); return null; }
    arrivals.set(address, n);
  }
  const taken = new Set([...players.values()].map((p) => p.name.toLowerCase()));
  let unique = name;
  for (let n = 2; taken.has(unique.toLowerCase()); n++) unique = `${name.slice(0, 15)} ${n}`;
  const player = { id, name: unique, cap: world.join(unique, known && known.save, uidOf(id)), ws, gone: 0 };
  players.set(id, player);
  log(`${unique} prend la mer (${players.size} en jeu)`);
  return player;
}

// Un capitaine déconnecté quitte la mer, sauf en plein combat : on n'échappe pas à un abordage en fermant la page
function sweep() {
  for (const p of players.values()) {
    if (p.ws) continue;
    const { cap } = p;
    const busy = cap.mode === 'board' || (cap.mode === 'sea' && (cap.ship.sinceHit < 20 || cap.ship.sinceFire < 10));
    if (busy ? cap.mode !== 'board' && world.W.time - p.gone > LINGER : world.W.time - p.gone > 5) {
      world.leave(cap);
      record(p);
      players.delete(p.id);
    }
  }
}

// --- Horloge ---

let due = performance.now();
let slow = 0;
function tick() {
  const now = performance.now();
  if (now - due > 500) { slow++; due = now; } // après un blocage, on repart de maintenant
  while (due <= now) {
    due += TICK * 1000;
    world.step(TICK);
    for (const p of players.values()) {
      if (p.ws) p.ws.send(JSON.stringify(world.view(p.cap)));
      else p.cap.mail = [];
    }
  }
  setTimeout(tick, Math.max(1, due - performance.now()));
}
tick();
setInterval(sweep, 1000);
setInterval(writeAll, 15000);
setInterval(() => { if (players.size || slow) log(`${players.size} capitaines, ${world.W.ships.length} navires, ${slow} blocages`); slow = 0; }, 300000);

function stop() {
  log('Arrêt : sauvegarde des capitaines');
  for (const p of players.values()) record(p);
  writeAll();
  for (const p of players.values()) if (p.ws) p.ws.close(1012);
  server.close();
  setTimeout(() => process.exit(0), 300);
}
process.on('SIGTERM', stop);
process.on('SIGINT', stop);

server.listen(PORT, () => log(`Océan ouvert sur le port ${PORT}`));
