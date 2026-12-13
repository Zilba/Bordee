'use strict';
// Simulation : navires, vent, boulets, abordages, butin, pour un ou plusieurs capitaines.
// Le même code tourne sur le serveur (océan commun) et dans la page (jouer seul).
// Les capitaines envoient des ordres (command), le monde leur rend des vues (view).

// eslint-disable-next-line no-unused-vars
function createWorld({ solo = false, past = null } = {}) {
  const W = {
    time: 0, tick: 0, clock: 0.08,
    captains: [], ships: [], balls: [], crates: [], boards: [],
    wind: { a: -0.8, s: 1, toA: -0.8, toS: 1, timer: 30 },
    weather: { kind: 'clair', fog: 0, storm: 0, timer: 100 },
    market: {},      // écarts de prix, par port
    spawnTimer: 0, navyTimer: 45, bossTimer: 0,
    events: [],      // ce qui s'est passé pendant ce pas, avec sa position
    nextId: 1,
    convoy: null, convoyTimer: 150,  // le premier convoi ne se fait pas attendre
    king: null, kingTimer: 5,        // capitaine dont la tête est mise à prix
  };
  const SEA = { name: 'les flots', cap: null }; // quand personne n'est coupable
  const round = (n, d = 1) => Math.round(n * d) / d;

  // --- Messages ---

  const emit = (x, y, data) => W.events.push({ x, y, data });
  const tell = (cap, data) => { if (cap) cap.mail.push(data); };
  const toast = (cap, text) => tell(cap, { k: 'toast', text });
  const bark = (cap, kind, urgent = false) => tell(cap, { k: 'bark', kind, urgent });
  const announce = (text, except) => W.captains.forEach((c) => { if (!solo && c !== except) toast(c, text); });
  const floating = (cap, x, y, text) => tell(cap, { k: 'text', x, y, text });

  // --- Ciel ---

  function updateSky(dt) {
    W.clock = (W.clock + dt / 600) % 1;
    const w = W.wind;
    w.timer -= dt;
    if (w.timer <= 0) { w.timer = rand(40, 90); w.toA = w.a + rand(-1.1, 1.1); w.toS = rand(0.7, 1.25); }
    w.a += angleDiff(w.toA, w.a) * Math.min(1, dt * 0.06);
    w.s += (w.toS + W.weather.storm * 0.4 - w.s) * Math.min(1, dt * 0.15);

    const m = W.weather;
    m.timer -= dt;
    if (m.timer <= 0) {
      m.kind = m.kind === 'clair' ? pick(['brume', 'tempete', 'clair']) : 'clair';
      m.timer = m.kind === 'clair' ? rand(100, 200) : rand(50, 90);
      if (m.kind !== 'clair') {
        W.captains.forEach((c) => { toast(c, m.kind === 'brume' ? 'La brume se lève.' : 'Un grain approche !'); bark(c, m.kind); });
      }
    }
    m.fog += ((m.kind === 'brume' ? 1 : 0) - m.fog) * Math.min(1, dt * 0.12);
    m.storm += ((m.kind === 'tempete' ? 1 : 0) - m.storm) * Math.min(1, dt * 0.12);
    if (m.storm > 0.6 && Math.random() < dt * 0.1) W.captains.forEach((c) => tell(c, { k: 'flash' }));
  }
  const sight = () => sightAt(W.clock, W.weather.fog);

  // --- Navires ---

  function makeShip(kind, tier, x, y, extra = {}) {
    const def = SHIPS[tier];
    return {
      id: W.nextId++, kind, tier, def, x, y, cap: null,
      h: rand(0, TAU), v: 0,
      hull: def.hull, sails: 1, guns: def.guns, crew: def.crew, level: 1,
      reload: [0, 0], reloadMax: RELOAD, // bâbord, tribord
      queue: [],                         // coups à partir de la bordée en cours
      alarm: 0,                          // secondes pendant lesquelles un marchand se défend
      noBoard: 0, sinceHit: 99, sinceFire: 99,
      fire: 0, leak: 0, mast: 0, mending: false, kraken: null, // avaries, de 0 à 1
      name: def.name, loot: 0, cargo: null, food: 0, dest: null, prey: null, board: null,
      ...extra,
    };
  }

  const COMPANY = { merchant: ['marchand', 'marchande'], pirate: ['pirate', 'pirate'], navy: ['de la marine', 'de la marine'] };
  const shipName = (kind, def) => `${def.name} ${COMPANY[kind][def.fem ? 1 : 0]}`;
  const outlaw = (s) => s.kind === 'pirate' || s.kind === 'boss';
  const label = (s) => (s.cap ? s.cap.name : s.name);

  const atSea = (c) => c.ship && c.mode === 'sea';
  // Intouchable : en sortant du port, pendant le partage d'une prise, ou au calme dans une rade
  const safe = (s) => s.captured || Boolean(s.cap && (s.cap.shield > 0 || s.cap.mode === 'prize' || (s.sinceFire > CALM && nearPort(s))));

  // Navire le plus proche de la puissance voulue, parmi ceux que ce camp utilise
  function tierNear(rank, kind) {
    const list = SHIPS.map((d, tier) => ({ d, tier })).filter(({ d }) => (kind === 'merchant' ? !d.raid : kind === 'navy' ? d.navy : !d.trade));
    list.sort((a, b) => Math.abs(a.d.rank - rank) - Math.abs(b.d.rank - rank));
    return Math.random() < 0.75 || Math.abs(list[1].d.rank - rank) > 0.6 ? list[0].tier : list[1].tier;
  }

  function spawnPoint(p, min, max) {
    for (let k = 0; k < 8; k++) {
      const a = rand(0, TAU);
      const d = rand(min, max);
      const o = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      if (o.x < 200 || o.y < 200 || o.x > WORLD - 200 || o.y > WORLD - 200) continue;
      if (W.captains.some((c) => c.ship && dist(c.ship, o) < min)) continue; // personne ne doit le voir surgir
      if (ISLANDS.every((i) => dist(i, o) > i.r * 1.3 + 250)) return o;
    }
    return null;
  }

  function spawnShip(kind, at, rank) {
    if (!at) return null;
    const zone = danger(at.x, at.y);
    if (!kind) {
      const r = Math.random();
      const pirates = PIRATE_SHARE + PIRATE_EXTRA * zone;
      kind = r < pirates ? 'pirate' : r < pirates + 0.05 ? 'navy' : 'merchant';
    }
    const fighter = kind !== 'merchant';
    const tier = tierNear(rank ?? (zone < 0.2 ? rand(0, fighter ? 0.4 : 1) : clamp(zone * 4.4 + rand(-1, 0.6), 0, 4.6)), kind);
    const def = SHIPS[tier];
    const level = clamp(Math.round(1 + zone * 7 + rand(-1, 1)), 1, MAX_LEVEL);
    const ship = makeShip(kind, tier, at.x, at.y, {
      name: shipName(kind, def),
      level: fighter ? level : Math.max(1, level - 1),
      guns: fighter ? Math.max(3, Math.round(def.maxGuns * rand(0.4, 0.6 + zone * 0.3))) : Math.max(2, Math.round(def.maxGuns * rand(0.2, 0.4))),
      crew: Math.round(def.crew * (fighter ? rand(0.3, 0.55 + zone * 0.3) : rand(0.2, 0.4))),
      loot: Math.round(def.loot * (kind === 'navy' ? 0.5 : rand(0.7, 1.2))),
      cargo: kind === 'merchant' ? { good: pick(GOODS).id, n: Math.round(def.cargo * rand(0.3, 0.75)) } : null,
      food: Math.max(1, Math.round(def.cargo * (kind === 'merchant' ? rand(0.1, 0.25) : rand(0.05, 0.12)))),
      disguise: kind === 'pirate' && Math.random() < 0.3, // faux pavillon, trahi par la longue-vue
    });
    ship.v = def.speed * 0.5;
    W.ships.push(ship);
    return ship;
  }

  function spawnBoss() {
    W.ships.push(makeShip('boss', BOSS.tier, BOSS.x, BOSS.y, { name: BOSS.name, guns: BOSS.guns, crew: BOSS.crew, level: BOSS.level, loot: BOSS.loot }));
  }
  const boss = () => W.ships.find((s) => s.kind === 'boss' && !s.captured);

  const hungry = (s) => Boolean(s.cap && s.cap.food <= 0);
  const strength = (s) => power(s.level) * (hungry(s) ? HUNGER : 1) * (s.cap ? 1 + talent(s.cap, 'bretteur') : 1);

  function reloadTime(s) {
    // Deux hommes par canon d'un bord : en sous-effectif, on recharge lentement
    const manned = clamp(s.crew / (s.guns * 2), 0.35, 1);
    const master = s.cap && s.cap.officers.canonnier ? 0.8 : 1;
    return (RELOAD * master) / (hungry(s) ? HUNGER : 1) / (s.mending ? 0.6 : 1) / manned / (1 + 0.035 * (s.level - 1));
  }

  // side : -1 bâbord, 1 tribord. offset : angle par rapport au travers.
  function fire(s, side, offset = 0, ammo = 0) {
    const i = sideIndex(side);
    if (s.reload[i] > 0) return false;
    s.reload[i] = s.reloadMax = reloadTime(s);
    s.sinceFire = 0;
    for (let g = 0; g < s.guns; g++) {
      s.queue.push({ t: rand(0, 0.1 + s.guns * 0.018), gun: g, side, ammo, offset: clamp(offset, -AIM_ARC, AIM_ARC) });
    }
    if (s.cap) { s.cap.shield = 0; bark(s.cap, 'feu'); }
    return true;
  }

  function launchBall(s, shot) {
    const u = gunU(s, shot.gun);
    const { x, y } = toShipWorld(s, u * s.def.len, shot.side * (beam(s, u) + 6));
    const ammo = AMMO[shot.ammo];
    const spread = (0.045 + 0.05 * W.weather.storm) * (shot.ammo === 2 ? 1.8 : 1) * (s.cap ? (s.cap.officers.canonnier ? 0.6 : 1) * (1 - talent(s.cap, 'pointeur')) : 1);
    if (s.kraken && Math.random() < 0.45) s.kraken.hp--;
    const a = s.h + (shot.side * Math.PI) / 2 + shot.offset + rand(-spread, spread);
    const speed = BALL_SPEED * rand(0.96, 1.04);
    const wind = 1 + 0.1 * W.wind.s * Math.cos(a - W.wind.a); // on tire plus loin sous le vent
    const b = {
      id: W.nextId++, x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, t: 0,
      life: (BALL_RANGE * ammo.range * wind * rand(0.94, 1.03)) / speed, from: s, ammo: shot.ammo,
    };
    W.balls.push(b);
    emit(x, y, { k: 'shot', id: b.id, ship: s.id, gun: shot.gun, side: shot.side, x: round(x), y: round(y), vx: round(b.vx), vy: round(b.vy), life: round(b.life, 100), ammo: b.ammo });
  }

  function moveShip(s, turn, thrust, dt) {
    const ratio = { merchant: 0.76, pirate: 0.88, navy: 0.9, boss: 0.95 }[s.kind] || 1;
    const top = s.def.speed * ratio * windFactor(s.h, W.wind, s.cap && s.cap.officers.navigateur) * (0.35 + 0.65 * s.sails)
      * (s.mast > 0 ? 0.62 : 1) * (1 - 0.3 * s.leak) * (s.kraken ? 0.12 : 1) * (s.cap ? 1 + talent(s.cap, 'gabier') : 1);
    const target = thrust > 0 ? top * thrust : 0;
    const rate = thrust < 0 ? 1.2 : target > s.v ? 0.6 : 0.3;
    s.v += (target - s.v) * Math.min(1, rate * dt);
    s.h = (s.h + turn * s.def.turn * (0.35 + 0.65 * Math.min(1, s.v / s.def.speed)) * dt) % TAU;
    s.x = clamp(s.x + Math.cos(s.h) * s.v * dt, 60, WORLD - 60);
    s.y = clamp(s.y + Math.sin(s.h) * s.v * dt, 60, WORLD - 60);

    for (const isl of ISLANDS) {
      const d = dist(s, isl);
      if (d > isl.r * 1.35 + 100) continue;
      const a = angleTo(isl, s);
      const min = shore(isl, a) + s.def.len * 0.28;
      if (d < min) {
        s.x = isl.x + Math.cos(a) * min;
        s.y = isl.y + Math.sin(a) * min;
        s.v *= 1 - Math.min(1, 2.5 * dt);
      }
    }
  }

  // Ce qui continue même à l'arrêt ou pendant un abordage
  function workShip(s, dt) {
    for (const i of [0, 1]) s.reload[i] = Math.max(0, s.reload[i] - dt);
    for (const shot of s.queue) { shot.t -= dt; if (shot.t <= 0) launchBall(s, shot); }
    s.queue = s.queue.filter((q) => q.t > 0);
    s.alarm = Math.max(0, s.alarm - dt);
    s.noBoard = Math.max(0, s.noBoard - dt);
    s.sinceHit += dt;
    s.sinceFire += dt;
  }

  // --- Avaries ---

  // Un boulet peut ouvrir une voie d'eau ou mettre le feu, une chaîne peut abattre un mât
  function breakage(s, ammo) {
    const luck = Math.random() * (1 + s.def.rank * 0.5);
    if (ammo === 1) {
      if (s.sails < 0.6 && !s.mast && luck < MAST_CHANCE) {
        s.mast = 1;
        s.sails = Math.min(s.sails, 0.5);
        emit(s.x, s.y, { k: 'mast', ship: s.id });
        if (s.cap) { toast(s.cap, 'Un mât s\'abat ! Vous perdez de la vitesse.'); bark(s.cap, 'mat', true); }
      }
      return;
    }
    if (ammo !== 0) return;
    if (luck < FIRE_CHANCE) {
      if (s.cap && !s.fire) { toast(s.cap, 'Le feu à bord ! Envoyez des hommes aux avaries (X).'); bark(s.cap, 'incendie', true); }
      s.fire = Math.min(1, s.fire + 0.4);
    } else if (luck < FIRE_CHANCE + LEAK_CHANCE) {
      if (s.cap && !s.leak) { toast(s.cap, 'Une voie d\'eau ! Envoyez des hommes aux avaries (X).'); bark(s.cap, 'voiedeau', true); }
      s.leak = Math.min(1, s.leak + 0.35);
    }
  }

  function suffer(s, dt) {
    if (!s.fire && !s.leak && !s.mast) { s.mending = false; return; }
    const skill = s.cap ? (s.cap.officers.charpentier ? 1.5 : 1) * (1 + talent(s.cap, 'calfat')) : 1;
    const effort = (s.mending ? 0.13 : !s.cap ? 0.05 : s.sinceHit > 8 ? 0.04 : 0) * skill;
    if (s.fire) s.fire = clamp(s.fire + (effort ? -effort : 0.025) * dt, 0, 1);
    s.leak = Math.max(0, s.leak - effort * 0.8 * dt);
    if (s.mast) s.mast = Math.max(0, s.mast - effort * 0.22 * dt);
    if (safe(s)) return;
    s.hull -= s.def.hull * (s.leak * 0.012 + s.fire * 0.008) * dt;
    s.sails = Math.max(0.1, s.sails - s.fire * 0.015 * dt);
    if (s.crew > 3 && Math.random() < s.fire * dt * 0.15) loseMan(s, "dans l'incendie");
    if (s.hull <= 0) sink(s, s.foe && s.sinceHit < 60 ? s.foe : SEA);
  }

  // --- Matelots connus ---

  function loseMan(s, how) {
    s.crew--;
    const { cap } = s;
    if (cap && cap.hands.length && Math.random() < (cap.hands.length / (s.crew + 1)) * 0.5) buryHand(cap, pick(cap.hands), how);
  }
  function buryHand(cap, h, how) {
    cap.hands = cap.hands.filter((o) => o !== h);
    cap.lost = [{ name: h.name, how: `${GRADES[gradeOf(h)]} ${TALENTS[h.talent].name}, tombé ${how}` }, ...cap.lost].slice(0, 8);
    toast(cap, `${handTitle(h)}, est tombé ${how}.`);
    bark(cap, 'deuil', true);
  }
  const mourn = (cap, share, how) => { for (const h of [...cap.hands]) if (Math.random() < share) buryHand(cap, h, how); };
  function newHand(cap) {
    const taken = [...cap.hands, ...cap.lost].map((h) => h.name);
    let name;
    for (let k = 0; k < 10; k++) { name = `${pick(FIRST_NAMES)} ${pick(NICKNAMES)}`; if (!taken.includes(name)) break; }
    return { name, talent: pick(Object.keys(TALENTS)), wins: Math.random() < 0.2 ? HAND_WINS[1] : 0 };
  }

  // --- Convoi au trésor ---

  function updateConvoy(dt) {
    const c = W.convoy;
    if (!c) {
      W.convoyTimer -= dt;
      if (W.convoyTimer > 0) return;
      const from = pick(PORTS);
      const to = PORTS.filter((i) => dist(i, from) > 6000 && dist(i, from) < 11500);
      if (!to.length) return;
      W.convoy = { from, to: pick(to), wait: CONVOY_NOTICE, ship: null };
      W.captains.forEach((o) => { toast(o, `Un galion chargé d'or va quitter ${from.name} pour ${W.convoy.to.name}. Sa route est sur la carte.`); bark(o, 'convoi', true); });
      return;
    }
    if (!c.ship) {
      c.wait -= dt;
      if (c.wait > 0) return;
      const a = angleTo(c.from, c.to);
      const at = (d, side) => ({ x: c.from.x + Math.cos(a) * d - Math.sin(a) * side, y: c.from.y + Math.sin(a) * d + Math.cos(a) * side });
      const d = shore(c.from, a) + 320;
      const best = Math.max(...W.captains.map((o) => (o.ship ? o.ship.def.rank : 0)));
      const p = at(d, 0);
      c.ship = makeShip('merchant', 9, p.x, p.y, { h: a, name: 'Galion au trésor', convoy: true, guns: 14, crew: 85, level: 3, loot: Math.round(CONVOY_LOOT * (solo ? 0.6 : 1)), dest: c.to, food: 30 });
      W.ships.push(c.ship);
      [-210, 210].forEach((side, k) => {
        const tier = tierNear(clamp(best - 0.3 + k * 0.6, 1, 3), 'navy');
        const q = at(d - 60, side);
        W.ships.push(makeShip('navy', tier, q.x, q.y, { h: a, name: 'Escorte royale', level: 3, crew: Math.round(SHIPS[tier].crew * 0.45), loot: Math.round(SHIPS[tier].loot * 0.5), food: 4, escort: c.ship, side }));
      });
      announce('Le convoi au trésor a pris la mer !');
      return;
    }
    if (c.ship.captured || !W.ships.includes(c.ship)) endConvoy();
    else if (dist(c.ship, c.to) < shore(c.to, angleTo(c.to, c.ship)) + 260 && !c.ship.board) {
      W.ships = W.ships.filter((s) => s !== c.ship && s.escort !== c.ship);
      W.captains.forEach((o) => toast(o, `Le convoi au trésor est arrivé à ${c.to.name}. Trop tard !`));
      endConvoy();
    }
  }
  function endConvoy() {
    W.ships.forEach((s) => { if (s.escort) s.escort = null; });
    W.convoy = null;
    W.convoyTimer = CONVOY_EVERY;
  }

  // --- Tête du meilleur capitaine ---

  function updateKing(dt) {
    W.kingTimer -= dt;
    if (W.kingTimer > 0) return;
    W.kingTimer = 5;
    const list = solo || W.captains.length < 2 ? [] : W.captains.filter((c) => c.ship && c.stats.plunder >= KING_PLUNDER && !(c.spared > W.time));
    const best = list.sort((a, b) => b.stats.plunder - a.stats.plunder)[0] || null;
    if (best === W.king) return;
    W.king = best;
    if (!best) return;
    toast(best, `Vous êtes le meilleur capitaine : votre tête vaut ${fmt(kingPrice(best.stats.plunder))} or, et tous savent où vous êtes.`);
    announce(`La tête de ${best.name} est mise à prix : ${fmt(kingPrice(best.stats.plunder))} or.`, best);
  }

  // --- Forts ---

  W.forts = CONQUERABLE.map((isl) => {
    const old = past && past.forts && past.forts.find((f) => f.id === isl.id);
    return {
      isl, ...fortAt(isl), kind: 'fort', cap: null, level: 4, name: `le fort de ${isl.name}`, max: fortHull(isl), hull: fortHull(isl),
      owner: old ? old.owner : null, ownerName: old ? old.ownerName : '', flag: old ? old.flag : 0, emblem: old ? old.emblem : 0, coffer: old ? old.coffer : 0,
      down: 0, rest: 0, reload: 0, alarm: 0, foe: null,
    };
  });
  const fortOf = (isl) => W.forts.find((f) => f.isl === isl);
  const ownerOf = (f) => W.captains.find((c) => c.uid === f.owner);

  function updateForts(dt) {
    for (const f of W.forts) {
      f.rest = Math.max(0, f.rest - dt);
      f.alarm = Math.max(0, f.alarm - dt);
      f.reload = Math.max(0, f.reload - dt);
      if (f.owner) f.coffer = Math.min(COFFER, f.coffer + 0.15 * f.isl.port * dt);
      if (f.down > 0) {
        f.down -= dt;
        if (f.down <= 0) f.hull = f.max * 0.5; // personne n'a osé : la garnison relève les murs
        continue;
      }
      if (!f.alarm) { f.hull = Math.min(f.max, f.hull + f.max * 0.01 * dt); continue; }
      const s = f.foe;
      if (f.reload > 0 || !s || !s.cap || !W.ships.includes(s) || s.board || safe(s) || dist(f, s) > FORT_RANGE) continue;
      f.reload = 4;
      const t = dist(f, s) / BALL_SPEED;
      const to = angleTo(f, { x: s.x + Math.cos(s.h) * s.v * t, y: s.y + Math.sin(s.h) * s.v * t });
      for (let k = 0; k < 3 + f.isl.port * 2; k++) {
        const a = to + rand(-0.13, 0.13);
        const speed = BALL_SPEED * rand(0.93, 1.07);
        const b = { id: W.nextId++, x: f.x + Math.cos(a) * 46, y: f.y + Math.sin(a) * 46, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, t: 0, life: (FORT_RANGE * rand(0.96, 1.04)) / speed, from: f, ammo: 0 };
        W.balls.push(b);
        emit(b.x, b.y, { k: 'shot', id: b.id, ship: 0, gun: 0, side: 1, x: round(b.x), y: round(b.y), vx: round(b.vx), vy: round(b.vy), life: round(b.life, 100), ammo: 0 });
      }
    }
  }

  function hitFort(f, b) {
    emit(b.x, b.y, { k: 'dust', id: b.id, x: round(b.x), y: round(b.y) });
    const { cap } = b.from;
    if (!cap || f.owner === cap.uid || f.rest > 0 || f.down > 0) return;
    if (!f.alarm) {
      const owner = ownerOf(f);
      if (owner) toast(owner, `${cap.name} attaque ${f.name}, qui est à vous !`);
    }
    f.alarm = 15;
    f.foe = b.from;
    f.hull -= AMMO[b.ammo].hull * rand(0.8, 1.2);
    if (f.hull > 0) return;
    f.hull = 0;
    f.down = FORT_OPEN;
    W.captains.forEach((c) => { if (c === cap || !solo) toast(c, `${f.name.replace(/^l/, 'L')} est tombé ! Le premier à accoster y plante son pavillon.`); });
  }

  function capture(cap, f) {
    if (W.forts.filter((o) => o.owner === cap.uid).length >= MAX_FORTS) { toast(cap, `Vous tenez déjà ${MAX_FORTS} ports : vos hommes ne peuvent pas en garder plus.`); f.down = 0; f.hull = f.max * 0.5; return; }
    const loot = Math.round(f.coffer + 250 * f.isl.port);
    const old = ownerOf(f);
    if (old) toast(old, `${cap.name} vous a pris ${f.isl.name} !`);
    Object.assign(f, { owner: cap.uid, ownerName: cap.name, flag: cap.style.flag, emblem: cap.style.emblem, coffer: 0, down: 0, rest: FORT_REST, hull: f.max * 0.6, alarm: 0, foe: null });
    addGold(cap, loot);
    toast(cap, `${f.isl.name} est à vous : +${fmt(loot)} or. Vous toucherez une part de tout ce qui s'y échange.`);
    bark(cap, 'victoire', true);
    announce(`${cap.name} s'empare de ${f.isl.name}.`, cap);
    cap.dirty = true;
  }

  // --- Mer vivante : épaves, naufragés, kraken ---

  function spawnFind(cap) {
    const at = spawnPoint(cap.ship, 900, 2200);
    if (!at) return;
    const hulk = Math.random() < 0.5;
    W.crates.push({ id: W.nextId++, x: at.x, y: at.y, t: 0, life: 420, gold: 0, find: hulk ? 'hulk' : 'castaway', search: 0 });
  }

  function reachFind(cap, c, dt) {
    const p = cap.ship;
    const d = dist(c, p);
    if (c.find === 'castaway') {
      if (d > p.def.len * 0.4 + 30) return;
      c.t = c.life;
      const n = Math.min(Math.floor(rand(1, 4)), p.def.crew - p.crew);
      if (cap.hands.length < MAX_HANDS && n > 0 && Math.random() < 0.35) {
        const h = newHand(cap);
        cap.hands.push(h);
        recruit(cap, 1);
        toast(cap, `Naufragé repêché : ${handTitle(h)}, rejoint votre équipage.`);
      } else if (n > 0) { recruit(cap, n); floating(cap, round(c.x), round(c.y), n > 1 ? `+${n} naufragés` : '+1 naufragé'); } else floating(cap, round(c.x), round(c.y), 'Plus de place à bord');
      bark(cap, 'naufrage');
      return;
    }
    if (d > p.def.len * 0.4 + 90) { c.search = 0; return; }
    if (p.v > 45) { if (!c.told) { c.told = true; toast(cap, 'Une épave. Ralentissez à côté pour la fouiller.'); } return; }
    c.search += dt;
    if (c.search < 3) return;
    c.t = c.life;
    const gold = Math.round((120 + 900 * danger(c.x, c.y)) * rand(0.6, 1.4));
    addGold(cap, gold);
    const good = pick(GOODS);
    const n = addCargo(cap, good.id, Math.round(rand(3, 12)));
    floating(cap, round(c.x), round(c.y), `+${fmt(gold)} or${n ? `, +${n} ${good.name.toLowerCase()}` : ''}`);
    if (cap.treasure === null && Math.random() < 0.3) { cap.treasure = pick(DESERTS).id; toast(cap, 'Dans la cabine, une carte au trésor !'); }
  }

  function startKraken(cap) {
    cap.ship.kraken = { hp: 8 + Math.round(cap.ship.def.rank * 9), t: 0 };
    toast(cap, 'Quelque chose vous retient... Feu de tous bords !');
    bark(cap, 'kraken', true);
    tell(cap, { k: 'roar' });
  }
  function updateKraken(cap, dt) {
    const p = cap.ship;
    const q = p.kraken;
    q.t += dt;
    if (p.hull > p.def.hull * 0.2) p.hull -= p.def.hull * 0.014 * dt; // il abîme, il ne coule pas
    if (p.crew > 8 && Math.random() < dt * 0.3) loseMan(p, 'emporté par la bête');
    if (q.hp <= 0) {
      p.kraken = null;
      const gold = Math.round(1200 + 900 * p.def.rank);
      addGold(cap, gold);
      addXp(cap, 60);
      toast(cap, `La bête lâche prise et vomit un coffre : +${fmt(gold)} or. Personne ne vous croira.`);
      announce(`${cap.name} jure avoir vaincu un kraken.`, cap);
      bark(cap, 'victoire', true);
    } else if (q.t > 40) { p.kraken = null; toast(cap, 'La bête replonge. Mieux vaut ne pas traîner.'); }
  }

  // --- Navires non joueurs ---

  function findTarget(s) {
    if (s.escort) { // l'escorte ne s'occupe que de qui attaque le convoi
      const foe = [s, s.escort].map((o) => (o.alarm > 0 ? o.foe : null)).find((o) => o && o !== s.escort && W.ships.includes(o) && dist(o, s.escort) < 1100 && !o.captured);
      s.prey = foe && foe.cap && atSea(foe.cap) && !safe(foe) ? foe.cap : null;
      return s.prey ? foe : foe && !foe.cap ? foe : null;
    }
    const range = s.kind === 'boss' ? 1000 : sight();
    const old = s.prey;
    s.prey = null;
    if (s.noBoard <= 0) {
      let near = range;
      for (const c of W.captains) {
        if (!atSea(c) || safe(c.ship) || nearPort(c.ship)) continue;
        const d = dist(s, c.ship);
        if (d >= near) continue;
        if (s.kind === 'navy' && starsOf(c) < 2 && !(s.alarm > 0 && s.foe === c.ship)) continue;
        if (s.kind !== 'boss' && old !== c && (c.respite > 0 || W.ships.filter((o) => o.prey === c).length >= MAX_HUNTERS)) continue;
        s.prey = c;
        near = d;
      }
    }
    if (s.prey) return s.prey.ship;
    let best = null;
    let bestD = 560;
    for (const o of W.ships) {
      if (o.cap || o.captured || (s.kind === 'navy' ? !outlaw(o) : o.kind !== 'merchant')) continue;
      const d = dist(s, o);
      if (d < bestD) { best = o; bestD = d; }
    }
    return best;
  }

  function think(s, dt) {
    let want = s.h;
    let thrust = 0.8;
    let foe = null;

    if (s.kind === 'merchant') {
      if (s.convoy) thrust = 0.62;
      else if (!s.dest || dist(s, s.dest) < s.dest.r + 380) s.dest = pick(PORTS.filter((i) => i !== s.dest));
      want = angleTo(s, s.dest);
      if (s.alarm > 0 && s.foe && W.ships.includes(s.foe)) {
        foe = s.foe;
        if (!s.convoy) {
          thrust = 1;
          if (dist(s, foe) < 650) want = angleTo(foe, s);
        }
      }
    } else {
      foe = findTarget(s);
      if (foe) {
        const d = dist(s, foe);
        const to = angleTo(s, foe);
        s.stronger = Boolean(foe.cap) && s.crew * power(s.level) > 1.35 * foe.crew * power(foe.level);
        if (foe.cap) s.disguise = false; // il hisse ses vraies couleurs pour attaquer
        thrust = 1;
        if (d > 460 || s.stronger) want = to;
        else { // se mettre de travers, à bonne distance
          const side = angleDiff(to, s.h) > 0 ? -1 : 1;
          want = to + side * (Math.PI / 2 + (d < 250 ? 0.5 : d > 370 ? -0.4 : 0));
        }
      } else if (s.escort) { // à côté du galion, un peu en avant
        const c = s.escort;
        const post = { x: c.x + Math.cos(c.h) * 120 - Math.sin(c.h) * s.side, y: c.y + Math.sin(c.h) * 120 + Math.cos(c.h) * s.side };
        want = dist(s, post) > 60 ? angleTo(s, post) : c.h;
        thrust = clamp(dist(s, post) / 160, 0.45, 1);
      } else if (s.kind === 'boss') {
        want = dist(s, BOSS) > 700 ? angleTo(s, BOSS) : s.h + 0.3;
        thrust = 0.5;
      } else {
        if (!s.dest || dist(s, s.dest) < 250) {
          const c = s.contract || s; // un pirate mis à prix reste dans son repaire
          const reach = s.contract ? 600 : 2500;
          s.dest = { x: clamp(c.x + rand(-reach, reach), 400, WORLD - 400), y: clamp(c.y + rand(-reach, reach), 400, WORLD - 400) };
        }
        want = angleTo(s, s.dest);
      }
    }

    // Contourner les îles
    for (const isl of ISLANDS) {
      if (dist(s, isl) > isl.r * 1.25 + 280 || (s.convoy && isl === s.dest)) continue;
      const a = angleTo(s, isl);
      const off = angleDiff(want, a);
      if (Math.abs(off) < 1.4) want = a + (off < 0 ? -1.5 : 1.5);
      if (s.dest && !s.convoy && dist(s.dest, isl) < isl.r * 1.2 + 100 && s.dest !== isl) s.dest = null;
    }

    moveShip(s, clamp(angleDiff(want, s.h) * 2, -1, 1), thrust, dt);
    if (foe && !safe(foe) && !foe.board) tryFire(s, foe);
  }

  // Tire en anticipant le déplacement de la cible, d'autant mieux que l'équipage est aguerri
  function tryFire(s, foe) {
    const d = dist(s, foe);
    const ammo = s.stronger && foe.sails > 0.5 && d > 250 ? 1 : s.stronger && d < 260 ? 2 : 0;
    if (d > BALL_RANGE * AMMO[ammo].range * 0.92) return;
    const t = d / BALL_SPEED;
    const aim = { x: foe.x + Math.cos(foe.h) * foe.v * t, y: foe.y + Math.sin(foe.h) * foe.v * t };
    const to = angleTo(s, aim);
    for (const side of [-1, 1]) {
      const off = angleDiff(to, s.h + (side * Math.PI) / 2);
      if (s.reload[sideIndex(side)] <= 0 && Math.abs(off) < AIM_ARC * 0.8) {
        const error = 0.36 / (1 + 0.25 * s.level);
        fire(s, side, off + rand(-error, error), ammo);
        s.reload[sideIndex(side)] += rand(0.3, 1.6); // évite les salves à cadence parfaite
      }
    }
  }

  function separate() { // les navires non joueurs se repoussent entre eux
    const list = W.ships.filter((s) => !s.cap && !s.board && !s.captured);
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i];
        const b = list[j];
        const min = (a.def.len + b.def.len) * 0.4;
        const d = dist(a, b);
        if (d >= min || d === 0) continue;
        const push = (min - d) / 2 / d;
        const dx = (b.x - a.x) * push;
        const dy = (b.y - a.y) * push;
        a.x -= dx; a.y -= dy; b.x += dx; b.y += dy;
      }
    }
  }

  // --- Boulets ---

  function insideHull(s, x, y) {
    if (Math.abs(x - s.x) + Math.abs(y - s.y) > s.def.len) return false;
    const l = toLocal(s, x, y);
    const u = l.x / s.def.len;
    return Math.abs(u) < 0.5 && Math.abs(l.y) < beam(s, u) + 4;
  }
  const allies = (a, b) => !a.cap && !b.cap && outlaw(a) === outlaw(b);

  function updateBalls(dt) {
    for (const b of W.balls) {
      b.t += dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      for (const s of W.ships) {
        if (s === b.from || !insideHull(s, b.x, b.y) || allies(s, b.from)) continue;
        b.dead = true;
        hitShip(s, b);
        break;
      }
      if (b.dead) continue;
      const fort = W.forts.find((f) => f !== b.from && Math.abs(f.x - b.x) < 36 && Math.abs(f.y - b.y) < 36);
      if (fort) { b.dead = true; hitFort(fort, b); continue; }
      if (nearIsland(b, ISLANDS, -15)) {
        b.dead = true;
        emit(b.x, b.y, { k: 'dust', id: b.id, x: round(b.x), y: round(b.y) });
      } else if (b.t >= b.life) {
        b.dead = true;
        emit(b.x, b.y, { k: 'splash', id: b.id, x: round(b.x), y: round(b.y), ammo: b.ammo });
        // Un tir qui tombe tout près met le marchand en alerte
        if (b.from.cap) W.ships.forEach((s) => { if (s.kind === 'merchant' && dist(s, b) < 220) alarm(s, b.from); });
      }
    }
    W.balls = W.balls.filter((b) => !b.dead);
  }

  function alarm(s, foe) { s.alarm = 16; s.foe = foe; }

  function hitShip(s, b) {
    const ammo = AMMO[b.ammo];
    const l = toLocal(s, b.x, b.y);
    const event = { k: 'hit', id: b.id, ship: s.id, x: round(b.x), y: round(b.y), ammo: b.ammo, lx: round(l.x), ly: round(l.y), dead: 0 };
    emit(b.x, b.y, event);
    if (safe(s)) { event.safe = 1; return; }
    const soft = s.cap ? (b.from.cap ? DUEL_DAMAGE : ENEMY_DAMAGE) : 1;
    s.hull -= ammo.hull * rand(0.8, 1.2) * soft;
    s.sails = Math.max(0.1, s.sails - (ammo.sails * rand(0.7, 1.3) * soft) / (1 + s.def.rank * 0.45));
    s.sinceHit = 0;
    breakage(s, b.ammo);
    if (s.crew > 1 && Math.random() < ammo.men * (s.cap ? (s.cap.officers.chirurgien ? 0.4 : 0.6) : 1)) {
      loseMan(s, `sous le feu de ${b.from.cap ? b.from.cap.name : b.from.name}`);
      event.dead = 1;
      if (s.board) { const side = s.board.sides.find((o) => o.ship === s); side.n = Math.max(0.5, side.n - 1); }
    }
    alarm(s, b.from);
    bark(s.cap, 'touche');
    if (s.hull <= 0 && W.ships.includes(s)) sink(s, b.from);
  }

  // --- Victoires et défaites ---

  function wreck(s) {
    W.ships = W.ships.filter((o) => o !== s);
    emit(s.x, s.y, { k: 'wreck', ship: s.id });
  }

  function sink(s, from) {
    const by = from.cap;
    if (s.board) { // l'autre équipage se dégage à temps
      const other = s.board.sides.find((o) => o.ship !== s).ship;
      endBoard(s.board);
      if (other.cap) toast(other.cap, 'Coulé par un tiers : vos hommes regagnent le bord.');
    }
    const victim = s.cap;
    if (victim) shipwreck(victim, s, by ? `Coulé par ${by.name}.` : from === SEA ? 'Votre navire a sombré, rongé par ses avaries.' : `Coulé au canon par : ${from.name}.`, by);
    wreck(s);
    // Le butin flotte, à aller repêcher
    const n = s.convoy ? 14 : 3 + Math.round(s.def.rank);
    const scatter = s.convoy ? 1.4 : 0.6;
    for (let k = 0; k < n; k++) {
      const a = rand(0, TAU);
      const d = rand(15, s.def.len * scatter);
      const crate = { id: W.nextId++, x: s.x + Math.cos(a) * d, y: s.y + Math.sin(a) * d, t: 0, life: CRATE_LIFE, gold: Math.round((s.loot * (s.kind === 'boss' ? 0 : 0.75)) / n) };
      if (s.cargo && k % 2) { crate.good = s.cargo.good; crate.n = Math.max(1, Math.round((s.cargo.n * 0.6) / Math.floor(n / 2))); }
      if (k === 0 && s.food) crate.food = Math.ceil(s.food / 2);
      W.crates.push(crate);
    }
    if (!by || !by.ship) { if (s.kind === 'boss') W.bossTimer = BOSS_RETURN; return; }
    by.stats.sunk++;
    bark(by, 'coule', true);
    toast(by, `${victim ? victim.name : s.name} par le fond ! Repêchez les caisses.`);
    if (victim) announce(`${by.name} a coulé ${victim.name}.`, by);
    if (s.convoy) announce(`${by.name} a coulé le galion au trésor : son or flotte !`, by);
    reward(by, s, 1, victim);
    if (s.kind === 'boss') { addGold(by, s.loot); beatBoss(by); }
    by.dirty = true;
  }

  function beatBoss(cap) {
    cap.won = true;
    W.bossTimer = BOSS_RETURN;
    tell(cap, { k: 'victory' });
    announce(`${cap.name} a vaincu ${BOSS.name} !`, cap);
  }

  // Expérience, réputation et prime, communes au canon et à l'abordage
  function reward(cap, s, factor, victim = null) {
    for (const h of cap.hands) {
      const before = gradeOf(h);
      h.wins++;
      if (gradeOf(h) > before) toast(cap, `${h.name} passe ${GRADES[gradeOf(h)]}.`);
    }
    if (victim && victim === W.king) {
      const price = kingPrice(victim.stats.plunder);
      addGold(cap, price);
      toast(cap, `Tête mise à prix : +${fmt(price)} or !`);
      announce(`${cap.name} touche la prime sur ${victim.name}.`, cap);
      victim.spared = W.time + KING_REST;
      W.king = null;
      W.kingTimer = 15;
    }
    addXp(cap, 10 * (s.def.rank + 1) ** 1.3 * (s.kind === 'merchant' ? 0.5 : 1) * factor);
    const before = starsOf(cap);
    let fame = { merchant: 8, navy: 20, pirate: -6, boss: -20 }[s.kind] || 0;
    if (victim) {
      cap.stats.duels++;
      // S'en prendre à bien plus petit que soi attire la marine ; abattre un hors-la-loi l'apaise
      fame = starsOf(victim) >= 2 ? -10 : s.def.rank < cap.ship.def.rank - 1 ? 60 : 12;
    }
    cap.infamy = Math.max(0, cap.infamy + (s.def.rank + 1) * fame);
    if (starsOf(cap) > before && starsOf(cap) >= 2) toast(cap, `Recherché, niveau ${starsOf(cap)} : la marine royale vous traque.`);
    if (s.contract && cap.contract === s.contract) {
      addGold(cap, cap.contract.reward);
      toast(cap, `Prime encaissée : +${fmt(cap.contract.reward)} or`);
      cap.contract = null;
    }
  }

  function addGold(cap, n) { cap.gold += n; cap.stats.plunder += n; if (n > 0) tell(cap, { k: 'coin' }); }
  const roomOf = (cap) => cap.ship.def.cargo - cargoOf(cap);
  function addCargo(cap, good, n) { // rend la quantité qui tient en cale
    const taken = Math.floor(Math.max(0, Math.min(n, roomOf(cap))));
    cap.cargo[good] += taken;
    return taken;
  }
  function addFood(cap, n) {
    const taken = Math.max(0, Math.min(n, roomOf(cap)));
    cap.food += taken;
    return taken;
  }

  // Les vivres diminuent avec le temps ; à zéro, l'équipage s'affaiblit puis fond
  function eat(cap, dt) {
    const p = cap.ship;
    const rate = appetite(cap, p.crew);
    const before = cap.food / rate;
    cap.food = Math.max(0, cap.food - rate * dt);
    const after = cap.food / rate;
    if (before > 90 && after <= 90) { toast(cap, 'Plus que 90 secondes de vivres. Cherchez un port, ou pillez.'); bark(cap, 'faim', true); }
    if (cap.food > 0) { cap.starve = 0; return; }
    if (before > 0) { toast(cap, 'Plus rien à manger : vos hommes sont affaiblis et vont vous quitter.'); bark(cap, 'famine', true); }
    cap.starve += dt;
    if (cap.starve >= STARVE_TIME) {
      cap.starve = 0;
      if (p.crew > 5) { p.crew--; toast(cap, 'La faim vous a coûté un homme.'); }
    }
  }

  function setLevel(cap) { cap.ship.level = levelOf(cap.xp); }
  function addXp(cap, n) {
    const before = levelOf(cap.xp);
    cap.xp += n;
    setLevel(cap);
    if (cap.ship.level > before) { toast(cap, `Votre équipage passe au niveau ${cap.ship.level} !`); tell(cap, { k: 'win' }); }
  }
  function recruit(cap, n) { // les nouveaux font baisser l'expérience moyenne
    const p = cap.ship;
    if (n <= 0) return;
    cap.xp = (cap.xp * p.crew) / (p.crew + n);
    p.crew += n;
    cap.roster = Math.max(cap.roster, p.crew);
    setLevel(cap);
  }

  // Le capitaine perd son navire, qui emporte son butin ; un plus petit l'attend au port
  function shipwreck(cap, s, reason, by = null) {
    const lost = Math.round(cap.gold * GOLD_LOST);
    if (by && by.revenge && by.revenge.uid === cap.uid) { // il reprend son dû, en plus du butin
      const back = Math.min(by.revenge.gold, cap.gold - lost);
      cap.gold -= back;
      addGold(by, back);
      toast(by, `Vengeance ! Vous reprenez ${fmt(back)} or à ${cap.name}.`);
      by.revenge = null;
    }
    if (by) cap.revenge = { uid: by.uid, name: by.name, left: REVENGE_TIME, gold: Math.round(lost * REVENGE_SHARE) };
    mourn(cap, 0.35, 'dans le naufrage');
    const main = GOODS.slice().sort((a, b) => cap.cargo[b.id] - cap.cargo[a.id])[0].id;
    Object.assign(s, { loot: lost, cargo: cap.cargo[main] > 0 ? { good: main, n: cap.cargo[main] } : null, food: cap.food, cap: null, style: cap.style, name: `${s.def.name} de ${cap.name}` });
    const tier = Math.floor(s.tier / 2);
    const def = SHIPS[tier];
    cap.gold -= lost;
    cap.xp *= 0.5;
    cap.infamy *= 0.5;
    cap.cargo = freshProgress().cargo;
    cap.food = START_FOOD;
    cap.next = { tier, guns: def.guns, crew: Math.max(START_CREW, Math.round(def.crew * 0.4)), hull: def.hull, sails: 1 };
    cap.focus = { x: s.x, y: s.y };
    cap.ship = null;
    cap.mode = 'over';
    cap.over = { reason, lost, next: tier };
    cap.dirty = true;
  }

  // --- Abordage ---
  // Deux côtés ; le premier est toujours un capitaine. Contre un navire non joueur, son intention est
  // annoncée et le capitaine y répond. Entre capitaines, chacun choisit en secret.

  function checkBoarding() {
    for (const c of W.captains) {
      const p = c.ship;
      if (!atSea(c) || p.noBoard > 0 || safe(p)) continue;
      for (const s of W.ships) {
        if (s === p || p.kraken || s.noBoard > 0 || s.board || s.captured || (s.cap && (!atSea(s.cap) || safe(s)))) continue;
        if (dist(s, p) > (s.def.len + p.def.len) * 0.55 || !touching(s, p)) continue;
        startBoard(p, s);
        break;
      }
    }
  }

  // Chaque coque est approchée par cinq cercles alignés
  function touching(a, b) {
    const pts = (s) => [-0.36, -0.18, 0, 0.18, 0.36].map((k) => toShipWorld(s, s.def.len * k, 0));
    const reach = (a.def.len + b.def.len) * 0.15;
    const pb = pts(b);
    return pts(a).some((u) => pb.some((w) => dist(u, w) < reach));
  }

  function startBoard(p, s) {
    const b = {
      id: W.nextId++, duel: Boolean(s.cap), phase: 'intro', timer: 1.8, luck: rand(0.85, 1.18),
      sides: [p, s].map((ship) => ({ ship, n: ship.crew, start: ship.crew, order: null, hurt: 1, outcome: '', message: 'Les grappins volent !' })),
    };
    W.boards.push(b);
    for (const { ship } of b.sides) {
      Object.assign(ship, { v: 0, queue: [], board: b, disguise: false });
      if (ship.cap) { ship.cap.mode = 'board'; bark(ship.cap, 'abordage', true); }
    }
    p.cap.known.add(s.id);
    if (s.cap) s.cap.known.add(p.id);
  }

  function nextRound(b) {
    b.phase = 'choose';
    b.timer = CHOOSE_TIME;
    for (const o of b.sides) Object.assign(o, { order: null, hurt: 1, outcome: '', message: 'Choisissez votre ordre en secret' });
    if (!b.duel) {
      b.sides[1].order = pick(Object.keys(ORDERS));
      b.sides[0].message = INTENTS[b.sides[1].order];
    }
  }

  function giveOrder(ship, order) {
    const b = ship.board;
    if (!b || b.phase !== 'choose' || !Object.hasOwn(ORDERS, order)) return;
    const me = b.sides.find((o) => o.ship === ship);
    if (me.order) return;
    me.order = order;
    me.message = 'Ordre donné. Que prépare l\'adversaire ?';
    if (b.sides.every((o) => o.order)) resolve(b);
  }

  function resolve(b) {
    b.phase = 'effect';
    b.timer = EFFECT_TIME;
    const [p, s] = b.sides;
    const set = (o, hurt, outcome, message) => Object.assign(o, { hurt, outcome, message });
    const wins = (x, y) => x && y && ORDERS[x].beats === y;
    const pairs = [[p, s], [s, p]];
    if (!p.order && !s.order) pairs.forEach(([o]) => set(o, 1, 'even', 'Personne n\'ordonne rien : mêlée confuse.'));
    for (const [o, other] of pairs) {
      if (!o.order && other.order) { set(o, 1.2, 'bad', 'Sans ordre, vos hommes hésitent.'); set(other, 0.85, 'good', 'En face, ils hésitent !'); }
      if (wins(o.order, other.order)) { set(o, 0.5, 'good', 'Bien joué, ils reculent !'); set(other, 1.9, 'bad', 'Mauvais choix, vos hommes tombent !'); }
    }
    if (p.order && p.order === s.order) pairs.forEach(([o]) => set(o, 1, 'even', 'Les deux lignes se valent.'));
    // Un navire non joueur ne punit pas aussi durement une erreur
    if (!b.duel && p.outcome === 'bad' && p.order) { p.hurt = 1.5; s.hurt = 0.75; }
  }

  function updateBoard(b, dt) {
    b.timer -= dt;
    if (b.timer <= 0) { if (b.phase === 'choose') resolve(b); else nextRound(b); }
    if (b.phase === 'intro') return;
    // Les pertes suivent le nombre et le niveau de l'adversaire, avec une part de chance
    const [p, s] = b.sides;
    const toP = ((s.n + 3) * strength(s.ship) * MELEE_RATE * p.hurt * rand(0.3, 1.7) * dt) / b.luck;
    const toS = (p.n + 3) * strength(p.ship) * MELEE_RATE * s.hurt * b.luck * rand(0.3, 1.7) * dt;
    p.n -= toP;
    s.n -= toS;
    for (const o of b.sides) o.ship.crew = Math.max(0, Math.ceil(o.n));
    if (p.n > 0 && s.n > 0) return;
    const winner = p.n >= s.n || (!b.duel && s.n <= 0) ? p : s; // en cas d'égalité, l'avantage va au capitaine
    const loser = winner === p ? s : p;
    endBoard(b);
    winner.ship.crew = Math.max(1, winner.ship.crew);
    const victim = loser.ship.cap;
    if (winner.ship.cap) mourn(winner.ship.cap, (1 - winner.ship.crew / winner.start) * 0.3, `à l'abordage de ${label(loser.ship)}`);
    if (victim) shipwreck(victim, loser.ship, `Équipage vaincu à l'abordage par : ${label(winner.ship)}.`, winner.ship.cap);
    if (winner.ship.cap) takePrize(winner, loser, victim);
    else wreck(loser.ship);
  }

  function endBoard(b) {
    W.boards = W.boards.filter((o) => o !== b);
    for (const { ship } of b.sides) {
      ship.board = null;
      if (ship.cap) ship.cap.mode = 'sea';
    }
  }

  // Pillage immédiat, puis le vainqueur décide du sort du navire
  function takePrize(winner, loser, victim) {
    const p = winner.ship;
    const { cap } = p;
    const s = loser.ship;
    const saved = cap.officers.chirurgien ? Math.round((winner.start - p.crew) / 3) : 0;
    p.crew += saved;
    cap.stats.boarded++;
    addGold(cap, s.loot);
    const lines = [`${fmt(s.loot)} or`];
    if (s.cargo) {
      const n = addCargo(cap, s.cargo.good, s.cargo.n);
      const good = GOODS.find((g) => g.id === s.cargo.good).name.toLowerCase();
      lines.push(n ? `${n} tonneaux, ${good}` : `Cale pleine : cargaison abandonnée (${good})`);
    }
    const food = Math.round(addFood(cap, s.food || 0));
    if (food > 0) lines.push(`Vivres : +${food} tonneaux`);
    if (cap.treasure === null && !victim && Math.random() < 0.22) { cap.treasure = pick(DESERTS).id; lines.push('Une carte au trésor'); }
    // Une partie des vaincus préfère changer de camp
    const joined = Math.min(Math.round(loser.start * 0.25), p.def.crew - p.crew);
    if (joined > 0) { recruit(cap, joined); lines.push(`Matelots ralliés : ${joined}`); }
    if (!victim && cap.hands.length < MAX_HANDS && joined > 0 && Math.random() < 0.15) {
      const h = newHand(cap);
      cap.hands.push(h);
      lines.push(`${handTitle(h)}, se rallie à vous`);
    }
    if (s.convoy) announce(`${cap.name} s'est emparé du galion au trésor !`, cap);
    if (saved > 0) lines.push(`Blessés sauvés par le chirurgien : ${saved}`);
    reward(cap, s, 1.5, victim);
    if (victim) announce(`${cap.name} a pris le navire de ${victim.name} à l'abordage.`, cap);
    Object.assign(s, { captured: true, crew: 0, prey: null });
    cap.mode = 'prize';
    cap.prize = { ship: s, lines, timer: PRIZE_TIME };
    cap.dirty = true;
    bark(cap, 'victoire', true);
  }

  function settlePrize(cap, choice) {
    if (cap.mode !== 'prize') return;
    const s = cap.prize.ship;
    const p = cap.ship;
    if (choice === 'sell' && canSell(cap, p.crew, s)) {
      const men = prizeCrew(s);
      p.crew -= men;
      cap.roster -= men;
      cap.prizes.push({ name: s.name, value: prizeValue(s), men });
      W.ships = W.ships.filter((o) => o !== s);
      toast(cap, 'La prise fait voile vers un port. Vous toucherez la vente à votre prochaine escale.');
    } else if (choice === 'keep' && canKeep(p.tier, p.crew, s)) {
      cap.prizes.push({ name: p.def.name, value: prizeValue(p), men: 0 });
      Object.assign(p, {
        tier: s.tier, def: s.def, hull: Math.max(s.hull, s.def.hull * 0.25), sails: s.sails, guns: s.guns,
        x: s.x, y: s.y, h: s.h, reload: [0, 0], fire: 0, leak: s.leak, mast: s.mast, rev: (p.rev || 0) + 1,
      });
      W.ships = W.ships.filter((o) => o !== s);
      toast(cap, `Vous commandez désormais : ${s.def.name}. Votre ancien navire part se faire vendre.`);
    } else wreck(s);
    cap.prize = null;
    cap.mode = 'sea';
    p.noBoard = 3;
    if (s.kind === 'boss') beatBoss(cap);
    cap.dirty = true;
  }

  function retreat(cap) {
    const p = cap.ship;
    if (cap.mode !== 'board') return;
    const s = p.board.sides.find((o) => o.ship !== p).ship;
    p.crew = Math.max(1, Math.floor(p.crew * 0.85));
    endBoard(p.board);
    const a = angleTo(s, p);
    const gap = (s.def.len + p.def.len) * 0.55 + 40;
    Object.assign(p, { x: s.x + Math.cos(a) * gap, y: s.y + Math.sin(a) * gap, h: a, v: p.def.speed, noBoard: 6 });
    s.noBoard = 8;
    toast(cap, 'Grappins coupés, filez !');
    if (s.cap) toast(s.cap, `${cap.name} a coupé les grappins.`);
  }

  // --- Escale ---

  function openPort(cap) {
    const isl = nearPort(cap.ship);
    if (!isl) return;
    const p = cap.ship;
    if (p.sinceHit < 3 && !solo) { toast(cap, 'Impossible d\'accoster sous le feu.'); return; }
    cap.mode = 'port';
    W.ships = W.ships.filter((s) => s !== p); // à quai, hors de portée
    cap.focus = { x: p.x, y: p.y };
    Object.assign(p, { queue: [], fire: 0, leak: 0, mast: 0, mending: false, kraken: null });
    const news = [];
    const fort = fortOf(isl);
    if (fort && fort.owner === cap.uid && fort.coffer >= 1) {
      const tax = Math.floor(fort.coffer);
      fort.coffer = 0;
      addGold(cap, tax);
      news.push(`Votre port vous a rapporté ${fmt(tax)} or.`);
    }
    if (cap.prizes.length) {
      const total = cap.prizes.reduce((n, q) => n + q.value, 0);
      addGold(cap, total);
      p.crew = Math.min(p.def.crew, p.crew + cap.prizes.reduce((n, q) => n + q.men, 0));
      cap.prizes = [];
      news.push(`Vos prises sont vendues : +${fmt(total)} or.`);
    }
    if (p.crew < VOLUNTEERS) {
      recruit(cap, VOLUNTEERS - p.crew);
      news.push('Des volontaires embarquent pour remplacer vos morts.');
    }
    if (cap.food < FREE_FOOD && addFood(cap, FREE_FOOD - cap.food) > 0) news.push('Le port vous donne quelques vivres de secours.');
    cap.roster = p.crew;
    p.sails = 1;
    cap.lastPort = isl.id;
    const shifts = shiftsOf(isl);
    cap.prices[isl.id] = Object.fromEntries(GOODS.map((g) => [g.id, Math.round(goodPrice(isl, shifts, g))]));
    cap.port = { isl, news, hands: [newHand(cap), newHand(cap)], offer: cap.contract ? null : makeContract(cap, isl) };
    cap.dirty = true;
    bark(cap, 'port');
  }

  const shiftsOf = (isl) => W.market[isl.id] || (W.market[isl.id] = {});

  function leavePort(cap) {
    if (cap.mode !== 'port') return;
    const { isl } = cap.port;
    const p = cap.ship;
    cap.port = null;
    cap.mode = 'sea';
    // Un plus grand navire a besoin de plus d'eau sous la coque
    const a = angleTo(isl, p);
    const d = Math.max(dist(isl, p), shore(isl, a) + p.def.len * 0.5);
    Object.assign(p, { x: isl.x + Math.cos(a) * d, y: isl.y + Math.sin(a) * d, noBoard: 3, v: 0 });
    cap.shield = solo ? 3 : SHIELD;
    W.ships.push(p);
    cap.dirty = true;
  }

  function makeContract(cap, isl) {
    for (let k = 0; k < 30; k++) {
      const a = rand(0, TAU);
      const d = rand(2200, 4500);
      const o = { x: isl.x + Math.cos(a) * d, y: isl.y + Math.sin(a) * d };
      if (o.x < 700 || o.y < 700 || o.x > WORLD - 700 || o.y > WORLD - 700 || ISLANDS.some((i) => dist(i, o) < i.r * 1.3 + 500)) continue;
      const tier = tierNear(cap.ship.def.rank + (Math.random() < 0.3 ? 0.9 : 0), 'pirate');
      return { x: round(o.x), y: round(o.y), tier, name: pick(PIRATE_NAMES), reward: Math.round(SHIPS[tier].loot * rand(1.2, 1.7)), from: isl.name, dir: directionName(a) };
    }
    return null;
  }

  // Achats : tout est revérifié ici, la page ne fait que proposer
  const SHOP = {
    repair(cap, p) {
      const missing = Math.ceil(p.def.hull - p.hull);
      const points = Math.min(missing, Math.floor(cap.gold / REPAIR_PRICE));
      if (points > 0 && pay(cap, Math.ceil(points * REPAIR_PRICE))) p.hull = Math.min(p.def.hull, p.hull + points);
    },
    food(cap, p, { n }) { if (count(n) && n <= roomOf(cap) && pay(cap, n * FOOD_PRICE)) addFood(cap, n); },
    gun(cap, p) { if (p.guns < p.def.maxGuns && pay(cap, gunPrice(p.tier))) p.guns++; },
    ship(cap, p, { tier }) {
      if (!Number.isInteger(tier) || tier <= p.tier || !SHIPS[tier] || !soldAt(cap.port.isl, tier) || !pay(cap, shipPrice(p.tier, tier))) return;
      const def = SHIPS[tier];
      Object.assign(p, { tier, def, hull: def.hull, sails: 1, guns: Math.max(def.guns, Math.min(p.guns, def.maxGuns)), reload: [0, 0], rev: (p.rev || 0) + 1 });
    },
    recruit(cap, p, { n }) { if (count(n) && n <= p.def.crew - p.crew && pay(cap, n * RECRUIT_PRICE)) { recruit(cap, n); cap.roster = p.crew; } },
    train(cap, p) { if (p.level < MAX_LEVEL && pay(cap, trainPrice(p.crew, p.level))) { cap.xp = xpFor(p.level + 1); setLevel(cap); } },
    officer(cap) { const o = officerAt(cap.port.isl); if (!cap.officers[o.id] && pay(cap, o.price)) cap.officers[o.id] = true; },
    trade(cap, p, { good, n }) { // n > 0 : vendre, n < 0 : acheter
      const g = GOODS.find((o) => o.id === good);
      if (!g || !count(Math.abs(n)) || n > cap.cargo[g.id] || -n > roomOf(cap)) return;
      const shifts = shiftsOf(cap.port.isl);
      const value = tradeValue(cap.port.isl, shifts, g, n);
      if (n < 0 && !pay(cap, value)) return;
      if (n > 0) cap.gold += value;
      cap.cargo[g.id] -= n;
      shifts[g.id] = clamp((shifts[g.id] || 0) - n * MARKET_STEP, -0.6, 0.6);
    },
    accept(cap) { if (cap.port.offer && !cap.contract) { cap.contract = cap.port.offer; cap.port.offer = null; } },
    drop(cap) { cap.contract = null; },
    map(cap) { if (cap.treasure === null && pay(cap, TREASURE_PRICE)) cap.treasure = pick(DESERTS).id; },
    hand(cap, p, { n }) {
      const h = cap.port.hands[n === 1 ? 1 : 0];
      if (!h || cap.hands.length >= MAX_HANDS || !pay(cap, handPrice(h))) return;
      cap.hands.push(h);
      cap.port.hands = cap.port.hands.filter((o) => o !== h);
    },
    style(cap, p, { part, n }) {
      if (!Object.hasOwn(STYLES, part) || !Number.isInteger(n) || !STYLES[part].options[n] || cap.style[part] === n) return;
      if (!pay(cap, n === 0 ? 0 : STYLES[part].price)) return;
      cap.style = { ...cap.style, [part]: n };
      W.forts.forEach((f) => { if (f.owner === cap.uid) { f.flag = cap.style.flag; f.emblem = cap.style.emblem; } });
    },
    christen(cap, p, { name }) { cap.style = { ...cap.style, name: cleanName(typeof name === 'string' ? name : '') }; },
    bribe(cap) { if (cap.infamy > 0 && pay(cap, bribePrice(cap))) cap.infamy = 0; },
  };
  const count = (n) => Number.isInteger(n) && n > 0 && n <= 1000;
  function pay(cap, price) {
    if (!(price <= cap.gold)) return false;
    cap.gold -= price;
    return true;
  }

  function dig(cap) {
    const p = cap.ship;
    const gold = Math.round((700 + 5500 * danger(p.x, p.y)) * rand(0.8, 1.3));
    cap.treasure = null;
    bark(cap, 'tresor', true);
    tell(cap, { k: 'dig' });
    addGold(cap, gold);
    toast(cap, `Le coffre était bien là : +${fmt(gold)} or !`);
    cap.dirty = true;
  }

  function identify(cap, s) {
    cap.known.add(s.id);
    if (s.disguise) toast(cap, 'Faux pavillon : ce marchand est un pirate !');
  }

  // --- Ordres des capitaines ---
  // Les valeurs viennent du réseau : rien n'est cru sur parole.

  const num = (n, lo, hi) => (Number.isFinite(n) ? clamp(n, lo, hi) : 0);
  const COMMANDS = {
    steer(cap, m) { cap.input = { turn: num(m.turn, -1, 1), thrust: num(m.thrust, -1, 1) }; },
    fire(cap, m) { if (atSea(cap)) fire(cap.ship, m.side < 0 ? -1 : 1, num(m.offset, -AIM_ARC, AIM_ARC), cap.ammo); },
    ammo(cap, m) { if (AMMO[m.n] && Number.isInteger(m.n)) cap.ammo = m.n; },
    spy(cap, m) {
      const s = atSea(cap) && W.ships.find((o) => o.id === m.id);
      if (s && !cap.known.has(s.id) && dist(s, cap.ship) < 1700) identify(cap, s);
    },
    order(cap, m) { if (cap.mode === 'board') giveOrder(cap.ship, String(m.order)); },
    retreat(cap) { retreat(cap); },
    action(cap) {
      if (!atSea(cap)) return;
      const isl = nearPort(cap.ship);
      const fort = isl && fortOf(isl);
      if (atTreasure(cap.ship, cap.treasure)) dig(cap);
      else if (fort && fort.down > 0) capture(cap, fort);
      else openPort(cap);
    },
    mend(cap) { const s = cap.ship; if (atSea(cap)) s.mending = !s.mending && Boolean(s.fire || s.leak || s.mast); },
    leave(cap) { leavePort(cap); },
    settle(cap, m) { settlePrize(cap, m.choice); },
    buy(cap, m) {
      if (cap.mode !== 'port' || !Object.hasOwn(SHOP, m.what)) return;
      const before = cap.gold;
      SHOP[m.what](cap, cap.ship, m);
      const fort = fortOf(cap.port.isl);
      if (fort && fort.owner && fort.owner !== cap.uid) fort.coffer = Math.min(COFFER, fort.coffer + Math.abs(cap.gold - before) * TAX);
      cap.dirty = true;
    },
    again(cap) { if (cap.mode === 'over') launch(cap, cap.next); },
  };
  function command(cap, m) {
    if (m && typeof m === 'object' && Object.hasOwn(COMMANDS, m.k)) COMMANDS[m.k](cap, m);
  }

  // --- Boucle ---

  function updateCaptain(cap, dt) {
    cap.shield = Math.max(0, cap.shield - dt);
    if (cap.mode !== 'port') cap.infamy = Math.max(0, cap.infamy - dt / 15);
    if (cap.mode === 'prize') { cap.prize.timer -= dt; if (cap.prize.timer <= 0 && !solo) settlePrize(cap, 'sink'); }
    if (cap.revenge && (cap.revenge.left -= dt) <= 0) cap.revenge = null;
    const p = cap.ship;
    if (!p || cap.mode !== 'sea') return;
    if (p.kraken) updateKraken(cap, dt);
    moveShip(p, cap.input.turn, cap.input.thrust, dt);
    // Loin des combats, l'équipage répare ce qu'il peut
    if (p.sinceHit > 8 && !p.kraken && !p.fire && !p.leak) {
      const pro = cap.officers.charpentier;
      const top = p.def.hull * (pro ? 0.85 : 0.5);
      if (p.hull < top) p.hull = Math.min(top, p.hull + p.def.hull * (pro ? 0.025 : 0.012) * dt);
      const sailTop = p.mast > 0 ? 0.5 : pro ? 1 : 0.85;
      if (p.sails < sailTop) p.sails = Math.min(sailTop, p.sails + (pro ? 0.04 : 0.02) * dt);
    }
    eat(cap, dt);
    cap.respite = W.ships.some((s) => s.prey === cap) ? RESPITE : Math.max(0, cap.respite - dt);
    for (const s of W.ships) if (s !== p && !s.cap && !cap.known.has(s.id) && dist(s, p) < 260 * (1 + talent(cap, 'vigie'))) identify(cap, s);
    for (const c of W.crates) {
      if (c.find) { if (c.t < c.life) reachFind(cap, c, dt); continue; }
      if (c.t < c.life && dist(c, p) < p.def.len * 0.4 + 24) {
        c.t = c.life;
        addGold(cap, c.gold);
        const n = c.good ? addCargo(cap, c.good, c.n) : 0;
        const food = c.food ? Math.round(addFood(cap, c.food)) : 0;
        const good = n ? GOODS.find((g) => g.id === c.good).name.toLowerCase() : '';
        floating(cap, round(c.x), round(c.y), `+${fmt(c.gold)} or${n ? `, +${n} ${good}` : ''}${food ? `, +${food} vivres` : ''}`);
      }
    }
  }

  function populate() {
    const caps = W.captains.filter((c) => c.ship || c.focus);
    const spot = (c) => (c.mode === 'port' || !c.ship ? c.focus : c.ship);
    W.ships = W.ships.filter((s) => s.cap || s.captured || s.board || s.convoy || s.escort || s.kind === 'boss' || caps.some((c) => dist(s, spot(c)) < 3800));
    for (const c of caps) {
      if (!atSea(c)) continue;
      const npc = W.ships.filter((s) => !s.cap);
      if (npc.length < MAX_NPC && npc.filter((s) => s.kind !== 'boss' && dist(s, c.ship) < 3500).length < MAX_SHIPS) spawnShip(null, spawnPoint(c.ship, 1600, 3200));
      const finds = W.crates.filter((o) => o.find);
      if (finds.length < MAX_FINDS && Math.random() < 0.02 && finds.filter((o) => dist(o, c.ship) < 3000).length < 2) spawnFind(c);
      const p = c.ship;
      const gloomy = nightAt(W.clock) > 0.6 || W.weather.storm > 0.5 || W.weather.fog > 0.6;
      if (gloomy && p.def.rank >= 1 && p.sinceHit > 30 && !p.kraken && !safe(p) && !nearIsland(p, ISLANDS, 500) && Math.random() < KRAKEN_ODDS) startKraken(c);
      const q = c.contract;
      if (q && dist(q, c.ship) < 2400 && dist(q, c.ship) > 900 && !W.ships.some((s) => s.contract === q)) {
        const s = spawnShip('pirate', q, SHIPS[q.tier].rank);
        Object.assign(s, { contract: q, name: q.name, disguise: false });
        c.known.add(s.id);
      }
    }
  }

  function sendNavy() { // la marine envoie parfois un navire à la recherche d'un capitaine trop connu
    for (const c of W.captains) {
      const n = starsOf(c);
      if (!atSea(c) || n < 2 || Math.random() > 0.13 * n || W.ships.some((s) => s.kind === 'navy' && dist(s, c.ship) < 3000)) continue;
      const s = spawnShip('navy', spawnPoint(c.ship, 1500, 2000), c.ship.def.rank + (n >= 4 ? 0.8 : 0));
      if (s) s.dest = { x: c.ship.x, y: c.ship.y };
    }
  }

  function step(dt = TICK) {
    W.time += dt;
    W.tick++;
    W.events = [];
    if (!W.captains.length) return; // personne en mer : le monde attend
    updateSky(dt);
    for (const m of Object.values(W.market)) for (const k in m) m[k] -= Math.sign(m[k]) * Math.min(Math.abs(m[k]), 0.002 * dt);
    for (const c of W.captains) updateCaptain(c, dt);
    for (const s of [...W.ships]) {
      if (s.captured) continue;
      if (!s.cap && !s.board) think(s, dt);
      workShip(s, dt);
      if (!s.board && W.ships.includes(s)) suffer(s, dt);
    }
    for (const b of [...W.boards]) if (W.boards.includes(b)) updateBoard(b, dt);
    separate();
    updateForts(dt);
    updateBalls(dt);
    updateConvoy(dt);
    updateKing(dt);
    checkBoarding();
    W.crates.forEach((c) => { c.t += dt; });
    W.crates = W.crates.filter((c) => c.t < c.life);

    W.spawnTimer -= dt;
    if (W.spawnTimer <= 0) { W.spawnTimer = 1.5; populate(); }
    W.navyTimer -= dt;
    if (W.navyTimer <= 0) { W.navyTimer = 45; sendNavy(); }
    if (!boss() && !W.ships.some((s) => s.kind === 'boss')) {
      W.bossTimer -= dt;
      if (W.bossTimer <= 0 && !(solo && W.captains[0].won)) { spawnBoss(); if (W.time > 60) announce(`${BOSS.name} est de retour dans le nord-est.`); }
    }
  }

  // --- Arrivées et départs ---

  function launch(cap, ship) { // met le capitaine à l'eau devant son dernier port
    const isl = ISLANDS[cap.lastPort];
    const a = dockAngle(isl) + rand(-0.4, 0.4);
    const def = SHIPS[ship.tier];
    const d = shore(isl, a) + 90 + def.len * 0.5;
    cap.ship = makeShip('player', ship.tier, isl.x + Math.cos(a) * d, isl.y + Math.sin(a) * d, {
      cap, h: a, name: cap.name, guns: clamp(ship.guns, 1, def.maxGuns), crew: clamp(ship.crew, 1, def.crew),
      hull: clamp(ship.hull, 1, def.hull), sails: clamp(ship.sails ?? 1, 0.1, 1), level: levelOf(cap.xp), noBoard: 3,
    });
    Object.assign(cap, { mode: 'sea', roster: cap.ship.crew, shield: solo ? 3 : SHIELD, respite: 20, next: null, over: null, input: { turn: 0, thrust: 0 }, focus: null });
    W.ships.push(cap.ship);
  }

  // uid : identité durable du capitaine, jamais envoyée aux joueurs
  function join(name, save, uid = solo ? 'solo' : `anonyme${W.nextId}`) {
    const base = freshProgress();
    const old = save ? save.progress : {};
    const cap = {
      ...base, ...old, stats: { ...base.stats, ...old.stats }, cargo: { ...base.cargo, ...old.cargo }, style: { ...base.style, ...old.style },
      uid, revenge: null, spared: 0,
      id: W.nextId++, name, ship: null, mode: 'sea', input: { turn: 0, thrust: 0 },
      mail: [], known: new Set(), seen: new Map(), port: null, prize: null, over: null, next: null, focus: null,
      respite: 20, starve: 0, shield: 0, roster: 0, dirty: true,
    };
    if (!save && !solo) cap.lastPort = pick(FIRST_PORTS); // les nouveaux ne partent pas tous du même quai
    launch(cap, save ? save.ship : freshShip());
    W.captains.push(cap);
    W.forts.forEach((f) => { if (f.owner === uid) f.ownerName = name; });
    if (!solo) announce(`${name} prend la mer.`, cap);
    if (W.captains.length === 1) W.spawnTimer = 0;
    return cap;
  }

  function leave(cap) {
    if (cap.mode === 'prize') settlePrize(cap, 'sink');
    if (cap.mode === 'board') endBoard(cap.ship.board);
    W.captains = W.captains.filter((c) => c !== cap);
    if (W.king === cap) W.king = null;
    W.ships = W.ships.filter((s) => s !== cap.ship);
    W.ships.forEach((s) => { if (s.prey === cap) s.prey = null; });
  }

  function exportCaptain(cap) {
    const from = cap.ship || cap.next;
    const ship = Object.fromEntries(['tier', 'guns', 'crew', 'hull', 'sails'].map((k) => [k, from[k]]));
    return { v: 3, ship, progress: Object.fromEntries(Object.keys(freshProgress()).map((k) => [k, cap[k]])) };
  }

  const exportWorld = () => ({ forts: W.forts.filter((f) => f.owner).map((f) => ({ id: f.isl.id, owner: f.owner, ownerName: f.ownerName, flag: f.flag, emblem: f.emblem, coffer: Math.round(f.coffer) })) });

  // --- Ce qu'un capitaine voit ---

  function view(cap) {
    const eye = (cap.mode === 'port' ? cap.focus : cap.ship) || cap.focus;
    const near = (o) => Math.abs(o.x - eye.x) < VIEW && Math.abs(o.y - eye.y) < VIEW;
    const out = {
      t: round(W.time, 1000),
      w: [round(W.wind.a, 1000), round(W.wind.s, 1000), round(W.weather.fog, 100), round(W.weather.storm, 100), round(W.clock, 100000)],
      s: [],
      e: W.events.filter(near).map((e) => e.data).concat(cap.mail),
    };
    cap.mail = [];
    const infos = [];
    const seen = new Map();
    for (const s of W.ships) {
      const mine = s === cap.ship;
      if (!mine && !near(s)) continue;
      const known = mine || Boolean(s.cap) || s.kind === 'boss' || s.kind === 'player' || Boolean(s.convoy || s.escort) || cap.known.has(s.id);
      const kind = s.disguise && !known ? 'merchant' : s.kind;
      const style = s.cap ? s.cap.style : s.style || null;
      const key = `${kind}${s.tier}${known}${s.level}${s.name}${style ? JSON.stringify(style) : ''}`;
      seen.set(s.id, key);
      if (cap.seen.get(s.id) !== key) infos.push({ id: s.id, kind, tier: s.tier, known, level: known ? s.level : 0, name: known ? label(s) : '', captain: Boolean(s.cap), style, convoy: Boolean(s.convoy) });
      out.s.push([s.id, round(s.x, 10), round(s.y, 10), round(s.h, 1000), round(s.v), round(s.hull), round(s.sails, 100), s.crew, s.guns,
        round(s.reload[0], 100), round(s.reload[1], 100), round(s.reloadMax, 100), (s.prey === cap ? 1 : 0) + (s.board ? 2 : 0) + (safe(s) ? 4 : 0) + (s.captured ? 8 : 0)
        + (s.mast > 0 ? 16 : 0) + (s.mending ? 32 : 0) + (s.kraken ? 64 : 0), round(s.fire, 100), round(s.leak, 100)]);
    }
    cap.seen = seen;
    if (infos.length) out.n = infos;
    const crates = W.crates.filter(near);
    if (crates.length) out.c = crates.map((c) => [c.id, round(c.x), round(c.y), round(c.life - c.t, 10), c.find === 'hulk' ? 3 : c.find ? 2 : c.good ? 1 : 0, round(c.search || 0, 10)]);

    if (cap.mode === 'board') {
      const b = cap.ship.board;
      const me = b.sides.find((o) => o.ship === cap.ship);
      const foe = b.sides.find((o) => o !== me);
      const reveal = b.phase === 'effect' || !b.duel;
      out.b = {
        id: b.id, foe: foe.ship.id, kind: foe.ship.kind, tier: foe.ship.tier, name: label(foe.ship), level: foe.ship.level, power: strength(foe.ship), duel: b.duel,
        phase: b.phase, timer: round(b.timer, 100), mine: round(me.n, 100), theirs: round(foe.n, 100), startMine: me.start, startTheirs: foe.start,
        order: me.order, intent: reveal ? foe.order : null, message: me.message, outcome: me.outcome,
      };
    }
    const own = JSON.stringify(ownState(cap));
    if (own !== cap.lastOwn) { cap.lastOwn = own; out.me = JSON.parse(own); }
    if (W.tick % 20 === 1 || !cap.hasRoster) { cap.hasRoster = true; out.r = roster(cap); }
    return out;
  }

  function ownState(cap) {
    const me = { mode: cap.mode, ship: cap.ship ? cap.ship.id : 0, roster: cap.roster, shield: Math.ceil(cap.shield) };
    for (const k of Object.keys(freshProgress())) me[k] = cap[k];
    Object.assign(me, { food: round(cap.food, 20), xp: round(cap.xp, 10), infamy: round(cap.infamy, 10) });
    if (!cap.ship || cap.mode === 'port') me.at = [round(cap.focus.x), round(cap.focus.y)];
    if (cap.mode === 'port') me.own = exportCaptain(cap).ship; // à quai, le navire n'est plus dans la vue
    if (cap.mode === 'port') me.port = { id: cap.port.isl.id, shifts: rounded(shiftsOf(cap.port.isl)), offer: cap.port.offer, news: cap.port.news, hands: cap.port.hands };
    if (cap.revenge) me.revenge = { name: cap.revenge.name, gold: cap.revenge.gold, left: Math.ceil(cap.revenge.left) };
    if (cap.mode === 'prize') {
      const s = cap.prize.ship;
      me.prize = { name: s.name, tier: s.tier, guns: s.guns, hull: round(s.hull), lines: cap.prize.lines, timer: solo ? 0 : Math.ceil(cap.prize.timer) };
    }
    if (cap.mode === 'over') me.over = cap.over;
    return me;
  }
  const rounded = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, round(v, 1000)]));

  // Les autres capitaines, avec une position volontairement vague : ce sont des rumeurs de port
  function roster(cap) {
    const b = boss();
    const fuzzy = (n, grid = 1600) => (Math.floor(n / grid) + 0.5) * grid;
    const v = W.convoy;
    return {
      boss: b ? [round(b.x), round(b.y)] : null,
      convoy: v ? { from: v.from.id, to: v.to.id, wait: Math.ceil(Math.max(0, v.wait)), x: v.ship ? round(v.ship.x) : 0, y: v.ship ? round(v.ship.y) : 0 } : null,
      forts: W.forts.map((f) => ({ id: f.isl.id, hull: round(f.hull / f.max, 100), owner: f.ownerName, mine: f.owner === cap.uid, flag: f.flag, emblem: f.emblem, down: Math.ceil(Math.max(0, f.down)), rest: f.rest > 0, coffer: f.owner === cap.uid ? Math.floor(f.coffer) : 0 })),
      captains: solo ? [] : W.captains.map((c) => {
        const o = c.ship || c.focus;
        const king = c === W.king;
        const foe = Boolean(cap.revenge && cap.revenge.uid === c.uid);
        const grid = foe ? 200 : king ? 500 : 1600; // plus on est recherché, plus les rumeurs sont précises
        return {
          bounty: king ? kingPrice(c.stats.plunder) : 0, foe, size: grid / 2, name: c.name, me: c === cap, tier: c.ship ? c.ship.tier : c.next.tier, plunder: c.stats.plunder, duels: c.stats.duels, stars: starsOf(c), x: fuzzy(o.x, grid), y: fuzzy(o.y, grid), port: c.mode === 'port' };
      }).sort((a, z) => z.plunder - a.plunder),
    };
  }

  // Après une coupure, le client repart de zéro : tout lui est renvoyé
  function refresh(cap) { cap.seen = new Map(); cap.lastOwn = ''; cap.hasRoster = false; cap.mail = []; }

  return { W, step, join, leave, command, view, refresh, exportCaptain, exportWorld, spawnShip, startBoard, startKraken };
}
