'use strict';
// Ce que la page sait du monde (G), et le lien avec la simulation :
// dans la page pour jouer seul, sur le serveur pour l'océan commun. Les deux parlent le même langage.

const G = {
  mode: 'menu', // menu, sea, board, prize, port, over : décidé par la simulation
  online: false,
  paused: false, // possible seulement en solo
  time: 0,      // temps d'affichage
  player: null,
  ships: [], balls: [], crates: [], wrecks: [], particles: [],
  board: null,
  shake: 0,
  flash: 0,
  clock: 0.08,
  wind: { a: -0.8, s: 1 },
  weather: { fog: 0, storm: 0 },
  shield: 0,
  roster: 0,    // équipage à la dernière escale
  boss: null,
  captains: [],
  port: null, prize: null, over: null,
  convoy: null, // galion au trésor annoncé ou en mer
  forts: [],
  revenge: null, // capitaine qui nous a coulé, et l'or à lui reprendre
  ...freshProgress(),
};

const nightLevel = () => nightAt(G.clock);
const sightRange = () => sightAt(G.clock, G.weather.fog);
const stars = () => starsOf(G);
const cargoLoad = () => cargoOf(G);
const crewPower = () => power(G.player.level) * (G.food > 0 ? 1 : HUNGER);
const outlaw = (s) => s.kind === 'pirate' || s.kind === 'boss';
const nearness = (o) => (G.player ? clamp(1 - dist(o, G.player) / 1300, 0, 1) : 0);

// Rempli par main.js
const Events = { toast() {}, mode() {}, boardStart() {}, boardEnd() {}, victory() {}, bark() {}, refresh() {} };

// --- Effets ---

const Fx = {
  particle(type, x, y, extra = {}) {
    if (G.particles.length > 900) return;
    G.particles.push({ type, x, y, vx: 0, vy: 0, t: 0, life: 0.6, size: 4, ...extra });
  },

  shot(e) {
    const s = G.ships.find((o) => o.id === e.ship);
    const speed = Math.hypot(e.vx, e.vy) || 1;
    const cx = e.vx / speed;
    const cy = e.vy / speed;
    G.balls.push({ id: e.id, x: e.x, y: e.y, vx: e.vx, vy: e.vy, t: 0, life: e.life, ammo: e.ammo, spin: rand(0, TAU) });
    if (s) s.fired[sideIndex(e.side)][e.gun] = G.time;
    this.particle('flash', e.x + cx * 8, e.y + cy * 8, { life: 0.1, size: 13 });
    for (let k = 0; k < 4; k++) {
      const push = rand(20, 130);
      this.particle('smoke', e.x + cx * 6, e.y + cy * 6, { vx: cx * push + rand(-12, 12), vy: cy * push + rand(-12, 12), life: rand(1.2, 2.8), size: rand(7, 14) });
    }
    Sound.cannon(nearness(e));
  },

  hit(e) {
    const s = G.ships.find((o) => o.id === e.ship);
    G.balls = G.balls.filter((b) => b.id !== e.id);
    const bits = e.ammo === 0 ? 8 : 3;
    for (let k = 0; k < bits; k++) this.particle('wood', e.x, e.y, { vx: rand(-110, 110), vy: rand(-110, 110), life: rand(0.4, 1.1), size: rand(2, 6), spin: rand(0, TAU) });
    if (e.ammo === 1) for (let k = 0; k < 4; k++) this.particle('cloth', e.x, e.y, { vx: rand(-50, 50), vy: rand(-50, 50), life: rand(0.8, 1.6), size: rand(3, 7), spin: rand(0, TAU) });
    this.particle('smoke', e.x, e.y, { life: 0.7, size: 7 });
    Sound.hit(nearness(e));
    if (!s || e.safe) return;
    s.sinceHit = 0;
    if (e.dead) {
      s.fallen.push({ x: e.lx, y: e.ly * rand(0.1, 0.7), t: G.time, a: rand(0, TAU), k: Math.floor(rand(0, 50)) });
      if (s.fallen.length > 14) s.fallen.shift();
    }
    if (s !== G.player) return;
    G.shake = Math.min(9, G.shake + 2);
    if (isTouch() && navigator.vibrate) navigator.vibrate(20);
  },

  splash(e) {
    G.balls = G.balls.filter((b) => b.id !== e.id);
    this.particle('splash', e.x, e.y, { life: 0.9, size: e.ammo === 2 ? 7 : 15 });
    Sound.splash(nearness(e));
  },

  dust(e) {
    G.balls = G.balls.filter((b) => b.id !== e.id);
    for (let k = 0; k < 4; k++) this.particle('dust', e.x, e.y, { vx: rand(-40, 40), vy: rand(-40, 40), size: rand(4, 9), life: 0.9 });
  },

  wreck(e) {
    const s = G.ships.find((o) => o.id === e.ship);
    if (!s) return;
    G.ships = G.ships.filter((o) => o !== s);
    G.wrecks.push({ ship: s, t: 0 });
    Sound.sink();
    for (let k = 0; k < 22; k++) this.particle('smoke', s.x + rand(-50, 50), s.y + rand(-50, 50), { vx: rand(-30, 30), vy: rand(-30, 30), life: rand(1.2, 3), size: rand(12, 28) });
  },

  mast(e) {
    const s = G.ships.find((o) => o.id === e.ship);
    if (!s) return;
    Sound.crack(nearness(s));
    for (let k = 0; k < 16; k++) this.particle(k % 2 ? 'wood' : 'cloth', s.x, s.y, { vx: rand(-90, 90), vy: rand(-90, 90), life: rand(0.8, 1.8), size: rand(3, 8), spin: rand(0, TAU) });
    if (s === G.player) G.shake = 8;
  },

  // Messages privés
  roar() { Sound.roar(); G.shake = 9; },
  toast(e) { Events.toast(e.text); },
  bark(e) { Events.bark(e.kind, e.urgent); },
  text(e) { this.particle('text', e.x, e.y, { text: e.text, vy: -35, life: 1.6 }); },
  coin() { Sound.coin(); },
  win() { Sound.win(); },
  dig() { Sound.dig(); },
  flash() { G.flash = 1; Sound.thunder(); },
  victory() { Events.victory(); },

  update(dt) {
    G.time += dt;
    G.shake = Math.max(0, G.shake - 18 * dt);
    G.flash = Math.max(0, G.flash - dt * 3);
    for (const b of G.balls) { b.t += dt; b.x += b.vx * dt; b.y += b.vy * dt; }
    G.balls = G.balls.filter((b) => b.t < b.life + 0.25);
    for (const s of G.ships) {
      s.sinceHit += dt;
      if (s.melee && s !== G.player && Math.random() < dt * 5) { // abordage voisin : fumée de mousquets
        this.particle('smoke', s.x + rand(-1, 1) * s.def.len * 0.3, s.y + rand(-1, 1) * s.def.len * 0.3, { life: rand(0.8, 1.6), size: rand(4, 8) });
        Sound.musket(0.4 * nearness(s));
      }
      if (s.fire > 0 && Math.random() < dt * (6 + s.fire * 22)) { // l'incendie court sur le pont
        const at = toShipWorld(s, rand(-0.32, 0.3) * s.def.len, rand(-0.6, 0.6) * s.def.len * s.def.width);
        this.particle('fire', at.x, at.y, { vy: rand(-26, -8), life: rand(0.35, 0.8), size: rand(7, 13) + s.fire * 9 });
        if (Math.random() < 0.5) this.particle('soot', at.x, at.y, { vy: -14, life: rand(1.5, 3), size: rand(8, 16) });
        if (s === G.player && Math.random() < 0.4) Ambience.crackle();
      }
      if ((s.leak > 0 && Math.random() < dt * 4 * s.leak) || (s.kraken && Math.random() < dt * 7)) {
        const u = rand(-0.4, 0.35);
        const at = toShipWorld(s, u * s.def.len, pick([-1, 1]) * (beam(s, u) + (s.kraken ? 18 : 3)));
        this.particle('splash', at.x, at.y, { life: 0.8, size: s.kraken ? 14 : 6 });
      }
      s.wakeTimer -= dt;
      if (s.wakeTimer <= 0) {
        s.wakeTimer = 0.14;
        const stern = toShipWorld(s, -s.def.len * 0.46, 0);
        s.wake.push({ x: stern.x, y: stern.y, a: s.h, v: s.v / s.def.speed });
        if (s.wake.length > 30) s.wake.shift();
      }
    }
    const wx = Math.cos(G.wind.a) * G.wind.s * 26;
    const wy = Math.sin(G.wind.a) * G.wind.s * 26;
    for (const q of G.particles) {
      q.t += dt;
      const drift = ['smoke', 'soot', 'cloth'].includes(q.type) ? 1 : 0; // la fumée part avec le vent
      q.x += (q.vx + wx * drift) * dt;
      q.y += (q.vy + wy * drift) * dt;
      if (q.type !== 'text') { q.vx *= 1 - 1.8 * dt; q.vy *= 1 - 1.8 * dt; }
    }
    G.particles = G.particles.filter((q) => q.t < q.life);
    for (const w of G.wrecks) w.t += dt;
    G.wrecks = G.wrecks.filter((w) => w.t < 5);
  },
};

// --- Lien ---

const SAVE_KEY = 'pirates-save';
const TOKEN_KEY = 'bordee-capitaine';

const Link = {
  queue: [],     // vues reçues, pas encore affichées
  infos: new Map(),
  local: null,   // monde dans la page
  socket: null,
  clock: 0,      // instant affiché, dans le temps de la simulation
  offset: null,
  last: 0,       // date de la vue affichée
  spare: 0,
  name: '',
  retry: 0,
  steerKey: '',
  steerTimer: 0,

  send(m) {
    if (this.local) this.local.world.command(this.local.cap, JSON.parse(JSON.stringify(m)));
    else if (this.socket && this.socket.readyState === 1) this.socket.send(JSON.stringify(m));
  },

  // La barre n'est envoyée que lorsqu'elle change, avec un rappel régulier
  steer(input, dt) {
    const m = { k: 'steer', turn: Math.round(input.turn * 20) / 20, thrust: input.thrust };
    const key = `${m.turn}|${m.thrust}`;
    this.steerTimer -= dt;
    if (key === this.steerKey && this.steerTimer > 0) return;
    if (key !== this.steerKey && this.steerTimer > 0.95) return; // au plus vingt par seconde
    this.steerKey = key;
    this.steerTimer = 1;
    this.send(m);
  },

  reset() {
    this.queue = [];
    this.infos = new Map();
    this.offset = null;
    this.last = 0;
    this.steerKey = '';
    this.steerTimer = 0;
    Object.assign(G, { ships: [], balls: [], crates: [], wrecks: [], particles: [], player: null, board: null, port: null, prize: null, over: null, captains: [], boss: null, convoy: null, forts: [], revenge: null, paused: false });
  },

  // --- Jouer seul ---

  startSolo(save) {
    this.close();
    this.reset();
    const world = createWorld({ solo: true, past: save && save.world });
    this.local = { world, cap: world.join('Votre navire', save) };
    this.spare = 0;
    G.online = false;
    this.tickLocal();
    this.saveSolo();
    this.apply(this.queue.shift());
  },

  tickLocal() {
    const { world, cap } = this.local;
    world.step(TICK);
    this.queue.push(JSON.parse(JSON.stringify(world.view(cap))));
    if (cap.dirty) this.saveSolo();
  },

  saveSolo() {
    const { world, cap } = this.local;
    cap.dirty = false;
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...world.exportCaptain(cap), world: world.exportWorld() })); } catch { /* navigation privée : on joue sans sauvegarde */ }
  },

  // --- Océan commun ---

  get token() {
    let token = null;
    try { token = localStorage.getItem(TOKEN_KEY); } catch { /* navigation privée */ }
    if (!/^[0-9a-f]{32}$/.test(token || '')) {
      token = this.spareToken || Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
      this.spareToken = token;
      try { localStorage.setItem(TOKEN_KEY, token); } catch { /* un capitaine le temps de la visite */ }
    }
    return token;
  },

  // status(état, texte) : 'ok', 'retry' (nouvel essai en cours) ou 'stop'
  connect(name, status) {
    this.close();
    this.reset();
    this.name = name;
    this.status = status;
    G.online = true;
    this.open();
  },

  open() {
    const url = new URL('ws', location.href);
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url);
    this.socket = socket;
    let welcome = false;
    socket.onopen = () => socket.send(JSON.stringify({ k: 'join', v: VERSION, name: this.name, token: this.token }));
    socket.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (!welcome) { welcome = true; this.retry = 0; this.reset(); this.receive(m); this.apply(this.queue.shift()); this.status('ok'); return; }
      this.receive(m);
    };
    socket.onclose = (e) => {
      if (this.socket !== socket) return;
      this.socket = null;
      // 4000 et plus : le serveur refuse, inutile d'insister
      if (e.code >= 4000) { this.status('stop', e.reason); return; }
      this.retry++;
      if (this.retry > 12) { this.status('stop', "L'océan ne répond pas. Réessayez plus tard."); return; }
      this.status('retry');
      this.timer = setTimeout(() => this.open(), Math.min(8000, 700 * this.retry));
    };
  },

  receive(m) {
    this.queue.push(m);
    const gap = m.t - performance.now() / 1000;
    // L'écart le plus grand correspond au trajet le plus court ; il se relâche doucement
    this.offset = this.offset === null ? gap : Math.max(gap, this.offset - 0.002);
  },

  close() {
    clearTimeout(this.timer);
    const { socket } = this;
    this.socket = null;
    if (socket) socket.close();
    if (this.local) this.saveSolo();
    this.local = null;
    this.retry = 0;
  },

  // --- Affichage des vues ---

  update(dt) {
    if (this.local) {
      if (G.paused) return;
      this.spare += dt;
      while (this.spare >= TICK) { this.spare -= TICK; this.tickLocal(); }
      this.clock = this.local.world.W.time + this.spare - TICK;
    } else {
      if (this.offset === null) return;
      this.clock = performance.now() / 1000 + this.offset - 0.11; // un léger retard absorbe les irrégularités du réseau
    }
    while (this.queue.length && this.queue[0].t <= this.clock + 1e-6) this.apply(this.queue.shift());
    const next = this.queue[0];
    if (!next) return;
    const k = clamp((this.clock - this.last) / (next.t - this.last), 0, 1);
    for (const row of next.s) {
      const s = G.ships.find((o) => o.id === row[0]);
      if (!s) continue;
      if (Math.hypot(row[1] - s.at.x, row[2] - s.at.y) > 120) continue; // déplacement soudain : pas de glissade
      s.x = lerp(s.at.x, row[1], k);
      s.y = lerp(s.at.y, row[2], k);
      s.h = s.at.h + angleDiff(row[3], s.at.h) * k;
    }
  },

  apply(m) {
    const late = !this.local && m.t < this.clock - 1; // rattrapage après une absence : sans effets
    this.last = m.t;
    [G.wind.a, G.wind.s, G.weather.fog, G.weather.storm, G.clock] = m.w;
    for (const i of m.n || []) this.infos.set(i.id, i);

    // Les effets d'abord : ils parlent de navires qui viennent peut-être de disparaître
    const loud = ['toast', 'victory'];
    for (const e of m.e) if (!late || loud.includes(e.k)) Fx[e.k](e);

    const before = new Map(G.ships.map((s) => [s.id, s]));
    if (G.player) before.set(G.player.id, G.player);
    G.ships = m.s.map(([id, x, y, h, v, hull, sails, crew, guns, r0, r1, reloadMax, flags, fire, leak]) => {
      const i = this.infos.get(id);
      let s = before.get(id);
      if (!s) s = { id, fired: [[], []], fallen: [], wake: [], wakeTimer: 0, sinceHit: 99, scan: 0 };
      if (s.tier !== i.tier) Object.assign(s, { tier: i.tier, def: SHIPS[i.tier], fired: [[], []], wake: [] });
      return Object.assign(s, {
        kind: i.kind, name: i.name, level: i.level, known: i.known, captain: i.captain, style: i.style, fire, leak,
        x, y, h, v, hull, sails, crew, guns, reload: [r0, r1], reloadMax, at: { x, y, h },
        hunting: Boolean(flags & 1), melee: Boolean(flags & 2), safe: Boolean(flags & 4), captured: Boolean(flags & 8), broken: Boolean(flags & 16), mending: Boolean(flags & 32), kraken: Boolean(flags & 64),
      });
    });
    const old = new Map(G.crates.map((c) => [c.id, c]));
    // type : 0 caisse, 1 tonneau, 2 naufragé, 3 épave ; search : secondes de fouille
    G.crates = (m.c || []).map(([id, x, y, left, type, search]) => Object.assign(old.get(id) || { id }, { x, y, left, type, search }));

    if (m.r) { G.boss = m.r.boss && { x: m.r.boss[0], y: m.r.boss[1] }; Object.assign(G, { captains: m.r.captains, convoy: m.r.convoy, forts: m.r.forts }); }
    if (m.me) this.applyOwn(m.me);
    const mine = G.ships.find((s) => s.id === this.shipId);
    if (mine) G.player = mine;
    else if (!G.player) { // retour en jeu à quai, ou après un naufrage
      const [x, y] = m.me.at;
      G.player = { id: 0, kind: 'player', tier: 0, def: SHIPS[0], x, y, at: { x, y, h: 0 }, h: 0, v: 0, hull: 0, sails: 1, crew: 0, guns: 1, level: 1, reload: [0, 0], fired: [[], []], fallen: [], wake: [], wakeTimer: 0, sinceHit: 99 };
    }
    if (m.me && m.me.own) Object.assign(G.player, m.me.own, { def: SHIPS[m.me.own.tier], level: levelOf(G.xp), reload: [0, 0], fired: [[], []], fallen: [], wake: [] });

    if (m.b) {
      const fresh = !G.board || G.board.id !== m.b.id;
      if (fresh) G.board = { id: m.b.id };
      Object.assign(G.board, m.b, { foe: { id: m.b.foe, kind: m.b.kind, tier: m.b.tier, name: m.b.name, level: m.b.level, crew: Math.max(0, Math.ceil(m.b.theirs)) } });
      if (fresh) Events.boardStart();
      if (G.board.phase === 'effect' && G.board.heard !== m.b.intent + m.b.order) {
        G.board.heard = m.b.intent + m.b.order;
        if (m.b.intent === 'salve' || m.b.order === 'salve') Sound.musket(2);
      } else if (G.board.phase !== 'effect') G.board.heard = '';
      if (G.board.phase !== 'intro' && Math.random() < 0.3) Sound.clash();
    } else if (G.board) { G.board = null; Events.boardEnd(); }

    if (m.me) {
      const changed = m.me.mode !== G.mode;
      G.mode = m.me.mode;
      if (changed) Events.mode(G.mode); else Events.refresh();
    }
  },

  applyOwn(me) {
    this.shipId = me.ship;
    for (const k of Object.keys(freshProgress())) G[k] = me[k];
    Object.assign(G, { roster: me.roster, shield: me.shield, port: me.port || null, prize: me.prize || null, over: me.over || null, revenge: me.revenge || null });
  },
};

// --- Sauvegarde solo ---

function readSave() {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (s.v < 3) { // les cinq navires d'avant ont pris d'autres rangs
      const ranks = [0, 5, 7, 8, 10];
      const was = s.v === 1 ? { tier: s.tier, guns: s.guns, crew: s.crew, hull: s.hull } : s.ship;
      const progress = s.v === 1 ? { gold: s.gold, xp: s.xp, stats: s.stats, won: s.won, lastPort: s.port } : s.progress;
      return { v: 3, ship: { ...was, tier: ranks[was.tier] }, progress: { ...progress, contract: null } };
    }
    return s.v === 3 && SHIPS[s.ship.tier] && ISLANDS[s.progress.lastPort] ? s : null;
  } catch { return null; }
}
