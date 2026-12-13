'use strict';
// L'abordage vu de côté. La simulation (world.js) décide des pertes ;
// ici, les figurants se battent et tombent pour les illustrer.
// Repère : 1000 unités de large, pont vers y = 400, les deux navires se touchent à x = 500.

const Battle = (() => {
  const MAX = 22; // figurants par camp
  const LANES = 9; // duels menés de front
  const rowY = (z) => 378 + z * 62;
  let men = [];
  let sparks = [];
  let backdrop = null;
  let shown = null;  // l'abordage en cours d'affichage
  let per = { mine: 1, foe: 1 };
  let lastPhase = '';
  let front = 500;

  function start() {
    const b = G.board;
    shown = b;
    men = [];
    sparks = [];
    lastPhase = '';
    front = 500;
    for (const [side, total, kind] of [['mine', b.startMine, 'player'], ['foe', b.startTheirs, b.foe.kind]]) {
      per[side] = Math.max(1, total / MAX);
      const n = Math.min(MAX, total);
      const dir = side === 'mine' ? 1 : -1;
      for (let k = 0; k < n; k++) {
        const gunner = k % 5 === 1 || k % 5 === 3;
        const z = hash(k, side === 'mine' ? 11 : 12);
        men.push({
          side, kind, dir, k, z, gunner,
          x: 500 - dir * (gunner ? 190 + hash(k, 13) * 190 : 70 + hash(k, 14) * 190),
          home: gunner ? 170 + hash(k, 15) * 170 : 0,
          state: 'walk', t: rand(0, 2), step: rand(0, 6), swing: rand(0, 6), tempo: rand(0.8, 1.25), fall: 0, lean: 0,
        });
      }
    }
    paintBackdrop(b);
  }

  // --- Mouvements ---

  function update(dt) {
    const b = G.board;
    if (!b) return;
    if (b !== shown) start();
    const a = Math.max(0.1, b.mine) * crewPower();
    const z = Math.max(0.1, b.theirs) * b.power;
    const push = b.phase === 'effect' ? (b.order === 'charge' ? 55 : 0) - (b.intent === 'charge' ? 55 : 0) : 0;
    front += (500 + (a / (a + z) - 0.5) * 230 + push - front) * Math.min(1, dt * 1.6);

    if (b.phase !== lastPhase) {
      lastPhase = b.phase;
      if (b.phase === 'effect') { // une salve fait tirer tous les mousquets à la fois
        men.forEach((m) => {
          if (m.state === 'dead' || !m.gunner) return;
          if ((m.side === 'mine' ? b.order : b.intent) === 'salve') { m.state = 'aim'; m.t = rand(0, 0.25); }
        });
      }
    }

    for (const side of ['mine', 'foe']) {
      const alive = men.filter((m) => m.side === side && m.state !== 'dead');
      const want = Math.ceil(Math.max(0, side === 'mine' ? b.mine : b.theirs) / per[side]);
      for (let n = alive.length; n > want; n--) {
        // Les hommes de première ligne tombent plus souvent
        alive.sort((u, v) => Math.abs(u.x - front) - Math.abs(v.x - front));
        strike(alive.splice(Math.floor(Math.random() ** 2 * alive.length), 1)[0]);
      }
      if (alive.length && !alive.some((m) => !m.gunner)) alive[0].gunner = false;
    }

    placeDuels();
    for (const m of men) {
      m.t += dt;
      m.step += dt * 9 * m.tempo;
      m.swing += dt * 6.5 * m.tempo;
      if (m.state === 'dead') { m.fall = Math.min(1, m.fall + dt * 2.4); continue; }
      const order = b.phase === 'effect' ? (m.side === 'mine' ? b.order : b.intent) : null;
      m.guard = order === 'garde';
      if (m.gunner) {
        if (m.state === 'aim') {
          if (m.t > 0.75) { shoot(m); m.state = 'load'; m.t = 0; }
          continue;
        }
        const goal = 500 - m.dir * m.home;
        if (Math.abs(goal - m.x) > 6) { m.x += Math.sign(goal - m.x) * 55 * dt; m.state = 'walk'; m.t = Math.min(m.t, 1); }
        else if (m.state !== 'load') { m.state = 'load'; m.t = rand(0, 1.5); }
        else if (m.t > 3.1 * m.tempo && b.phase !== 'intro') { m.state = 'aim'; m.t = 0; }
      } else {
        const goal = b.phase === 'intro' ? 500 - m.dir * (60 + hash(m.k, 14) * 170) : m.goal - (m.guard ? m.dir * 7 : 0);
        const gap = goal - m.x;
        m.z += (m.lane - m.z) * Math.min(1, dt * 2.5);
        if (Math.abs(gap) > 7) { m.x += Math.sign(gap) * Math.min(Math.abs(gap) * 4, order === 'charge' ? 170 : 85) * dt; m.state = 'walk'; } else m.state = b.phase === 'intro' || m.waiting ? 'wait' : 'fight';
        if (m.state === 'fight' && Math.random() < dt * 0.5) spark(m.x + m.dir * 25, rowY(m.z) - 44);
      }
    }
    for (const s of sparks) { s.t += dt; s.x += s.vx * dt; s.y += s.vy * dt; s.vy += (s.g || 0) * dt; }
    sparks = sparks.filter((s) => s.t < s.life);
  }

  // Les sabreurs se font face deux à deux, en duels répartis sur les deux ponts
  function placeDuels() {
    const squads = ['mine', 'foe'].map((side) => men.filter((m) => m.side === side && !m.gunner && m.state !== 'dead'));
    const fronts = Math.min(LANES, Math.max(1, squads[0].length, squads[1].length));
    for (const squad of squads) {
      squad.forEach((m, n) => {
        const lane = n % fronts;
        const other = squads[squad === squads[0] ? 1 : 0].length;
        const duel = other ? lane % Math.min(fronts, other) : lane; // à plusieurs contre un s'il le faut
        m.lane = ((duel * 4) % LANES + 0.5) / LANES + (lane === duel ? 0 : 0.05);
        const place = front + ((duel + 0.5) / fronts - 0.5) * 300;
        const rank = Math.floor(n / fronts) * 30 + (lane === duel ? 0 : 20);
        m.waiting = rank >= 30 || !other;
        m.goal = place - m.dir * (19 + rank);
      });
    }
  }

  function strike(m) {
    m.state = 'dead';
    m.fall = 0;
    m.back = Math.random() < 0.7 ? -1 : 1; // à la renverse ou face contre terre
    for (let k = 0; k < 5; k++) sparks.push({ type: 'blood', x: m.x, y: rowY(m.z) - 42, vx: -m.dir * rand(10, 70), vy: rand(-70, 10), g: 260, t: 0, life: rand(0.25, 0.5) });
  }
  function shoot(m) {
    const x = m.x + m.dir * 46;
    const y = rowY(m.z) - 47;
    sparks.push({ type: 'fire', x, y, vx: 0, vy: 0, t: 0, life: 0.1, dir: m.dir });
    for (let k = 0; k < 5; k++) sparks.push({ type: 'smoke', x, y, vx: m.dir * rand(10, 80), vy: rand(-22, 3), t: 0, life: rand(0.9, 2.2), size: rand(7, 15) });
    sparks.push({ type: 'smoke', x: m.x + m.dir * 10, y: y - 3, vx: 0, vy: -14, t: 0, life: 0.9, size: 6 });
    if (Math.random() < 0.6) Sound.musket(0.5);
  }
  function spark(x, y) {
    for (let k = 0; k < 4; k++) sparks.push({ type: 'spark', x, y, vx: rand(-80, 80), vy: rand(-80, 30), g: 200, t: 0, life: rand(0.12, 0.28) });
  }

  // --- Décor, peint une fois par abordage ---

  function wood(c, x, y, w, h, color, plank, seed) {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
    for (let v = 0, row = 0; v < h; v += plank, row++) {
      for (let u = -hash(row, seed) * 90; u < w; u += 95) {
        const t = hash(row * 7 + Math.round(u), seed);
        c.fillStyle = t > 0.5 ? `rgba(0,0,0,${(t - 0.5) * 0.4})` : `rgba(255,220,170,${t * 0.16})`;
        c.fillRect(x + Math.max(0, u), y + v, Math.min(95, w - Math.max(0, u)), Math.min(plank, h - v));
        if (u > 0) { c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x + u, y + v, 1, Math.min(plank, h - v)); }
      }
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.fillRect(x, y + v, w, 1.1);
    }
  }

  function paintBackdrop(b) {
    const W = 1500; // déborde de chaque côté pour les écrans larges
    const H = 900;
    const res = 1.6;
    backdrop = newCanvas(W * res, H * res);
    const c = backdrop.getContext('2d');
    c.scale(res, res);
    c.translate(250, 250); // origine du repère de la scène
    const night = nightLevel();
    const { fog, storm } = G.weather;
    const dusk = (1 - night) * (1 - smooth(0.1, 0.55, Math.sin(TAU * G.clock)));
    const tone = (day, dark) => `rgb(${day.map((v, i) => Math.round(lerp(v, dark[i], Math.max(night, storm * 0.55)))).join(',')})`;

    const sky = c.createLinearGradient(0, -250, 0, 300);
    sky.addColorStop(0, tone([74, 118, 152], [8, 13, 30]));
    sky.addColorStop(0.65, tone([150, 184, 198], [20, 30, 52]));
    sky.addColorStop(1, tone([214 + dusk * 25, 214 - dusk * 50, 196 - dusk * 95], [42, 54, 78]));
    c.fillStyle = sky;
    c.fillRect(-250, -250, W, 560);
    for (let k = 0; k < 46; k++) { // nuages
      const x = -250 + hash(k, 1) * W;
      const y = -190 + hash(k, 2) * 400;
      const r = 40 + hash(k, 3) * 120;
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      const light = Math.round(lerp(246, 46, Math.max(night, storm * 0.7)));
      g.addColorStop(0, `rgba(${light},${light},${light + 6},${0.14 + storm * 0.2})`);
      g.addColorStop(1, `rgba(${light},${light},${light + 6},0)`);
      c.fillStyle = g;
      c.save();
      c.translate(0, y * 0.62);
      c.scale(1, 0.38);
      c.fillRect(x - r, y - r, r * 2, r * 2);
      c.restore();
    }
    const sea = c.createLinearGradient(0, 290, 0, 650);
    sea.addColorStop(0, tone([86, 134, 142], [20, 34, 52]));
    sea.addColorStop(1, tone([18, 62, 74], [6, 14, 26]));
    c.fillStyle = sea;
    c.fillRect(-250, 290, W, 400);
    for (let k = 0; k < 260; k++) {
      const t = hash(k, 5) ** 1.6;
      c.fillStyle = `rgba(230,242,240,${(0.05 + hash(k, 6) * 0.14) * (1 - night * 0.6)})`;
      c.fillRect(-250 + hash(k, 4) * W, 292 + t * 340, 10 + t * 60, 0.8 + t * 1.6);
    }
    if (fog > 0.05) { c.fillStyle = `rgba(190,200,202,${fog * 0.6})`; c.fillRect(-250, -250, W, 650); }

    const foe = G.ships.find((o) => o.id === b.foe.id);
    shipSide(c, 'player', G.player.tier, G.style, -1);
    shipSide(c, b.foe.kind, b.foe.tier, foe && foe.style, 1);

    // Planches et cordages d'abordage
    c.strokeStyle = '#b09468';
    c.lineWidth = 1.6;
    for (let k = 0; k < 6; k++) {
      const x = 395 + k * 12;
      c.beginPath();
      c.moveTo(x, 343);
      c.quadraticCurveTo(500, 375 + k * 5, 612 - k * 9, 343);
      c.stroke();
    }
    for (const [x, y] of [[458, 388], [446, 424]]) {
      c.fillStyle = 'rgba(0,0,0,.4)';
      c.fillRect(x + 3, y + 6, 100, 7);
      wood(c, x, y, 100, 8, '#8d6b42', 8, 3);
    }
    const shade = Math.max(night * 0.5, storm * 0.22);
    if (shade > 0.02) {
      c.fillStyle = `rgba(8,12,32,${shade})`;
      c.fillRect(-250, -250, W, H);
      if (night > 0.2) { // fanaux
        c.globalCompositeOperation = 'lighter';
        for (const x of [205, 420, 580, 795]) {
          const g = c.createRadialGradient(x, 318, 0, x, 318, 170);
          g.addColorStop(0, `rgba(255,196,110,${night * 0.75})`);
          g.addColorStop(0.08, `rgba(255,150,60,${night * 0.36})`);
          g.addColorStop(1, 'rgba(255,130,40,0)');
          c.fillStyle = g;
          c.fillRect(x - 170, 148, 340, 340);
        }
        c.globalCompositeOperation = 'source-over';
      }
    }
  }

  // dir : -1 pour le navire de gauche, 1 pour celui de droite
  function shipSide(c, kind, tier, style, dir) {
    const base = lookFor({ kind, tier, def: SHIPS[tier], style });
    const look = { ...base, sail: base.cloth };
    const x0 = dir < 0 ? -250 : 512;
    const w = 738;
    const mastX = 500 + dir * 235;

    // Voilure carguée, en partie visible en haut
    for (const [y, half] of [[-40, 190], [-200, 150]]) {
      const g = c.createLinearGradient(0, y, 0, y + 150);
      g.addColorStop(0, look.sail[1]);
      g.addColorStop(1, look.sail[0]);
      c.fillStyle = g;
      c.beginPath();
      c.moveTo(mastX - half, y);
      c.lineTo(mastX + half, y);
      c.quadraticCurveTo(mastX + half + 8, y + 80, mastX + half * 0.9, y + 118);
      for (let k = 1; k <= 4; k++) c.quadraticCurveTo(mastX + half * (0.9 - k * 0.45 + 0.22), y + 90, mastX + half * (0.9 - k * 0.45), y + 118);
      c.quadraticCurveTo(mastX - half - 8, y + 80, mastX - half, y);
      c.fill();
      c.strokeStyle = 'rgba(40,30,18,.22)';
      c.lineWidth = 1;
      for (let k = -3; k <= 3; k++) { c.beginPath(); c.moveTo(mastX + (k * half) / 4, y); c.lineTo(mastX + (k * half) / 4.2, y + 108); c.stroke(); }
      c.strokeStyle = '#3b2716';
      c.lineWidth = 8;
      c.beginPath(); c.moveTo(mastX - half - 18, y); c.lineTo(mastX + half + 18, y); c.stroke();
    }
    // Mât et haubans
    const mast = c.createLinearGradient(mastX - 11, 0, mastX + 11, 0);
    mast.addColorStop(0, '#8a6540');
    mast.addColorStop(0.4, '#6b4a2b');
    mast.addColorStop(1, '#2e1d10');
    c.strokeStyle = 'rgba(28,20,12,.85)';
    c.lineWidth = 1.6;
    for (const s of [-1, 1]) {
      c.beginPath();
      for (let k = 0; k < 5; k++) { c.moveTo(mastX, -130); c.lineTo(mastX + s * (74 + k * 17), 345); }
      for (let y = -40; y < 340; y += 17) {
        const t = (y + 130) / 475;
        c.moveTo(mastX + s * 74 * t, y); c.lineTo(mastX + s * 142 * t, y);
      }
      c.stroke();
    }
    c.fillStyle = mast;
    c.fillRect(mastX - 11, -260, 22, 650);

    // Pavois du fond, avec sa lisse et ses canons
    wood(c, x0, 318, w, 52, look.hull[1], 13, 4 + dir);
    c.fillStyle = 'rgba(0,0,0,.25)';
    c.fillRect(x0, 356, w, 14);
    c.fillStyle = look.hull[2];
    c.fillRect(x0 - 2, 311, w + 4, 9);
    c.fillStyle = 'rgba(255,225,180,.3)';
    c.fillRect(x0 - 2, 311, w + 4, 2);
    for (let k = 0; k < 4; k++) {
      const x = 500 + dir * (110 + k * 125);
      c.fillStyle = '#0f0b08';
      c.fillRect(x - 15, 329, 30, 24);
      c.fillStyle = '#4e3119';
      c.fillRect(x - 17, 352, 34, 15);
      c.fillStyle = '#1b1d20';
      c.beginPath(); c.ellipse(x, 346, 12, 12, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(190,205,215,.22)';
      c.beginPath(); c.ellipse(x - 4, 341, 4, 3, 0, 0, TAU); c.fill();
    }

    // Pont, éclairé au fond et plus sombre devant
    wood(c, x0, 368, w, 86, look.deck, 10, 8 + dir);
    const light = c.createLinearGradient(0, 368, 0, 454);
    light.addColorStop(0, 'rgba(0,0,0,.42)');
    light.addColorStop(0.3, 'rgba(0,0,0,0)');
    light.addColorStop(1, 'rgba(0,0,0,.16)');
    c.fillStyle = light;
    c.fillRect(x0, 368, w, 86);
    c.fillStyle = mast;
    c.fillRect(mastX - 12, 340, 24, 62);
    c.fillStyle = 'rgba(0,0,0,.35)';
    c.beginPath(); c.ellipse(mastX + 14, 403, 34, 6, 0, 0, TAU); c.fill();
    for (const [dx, y] of [[40, 396], [66, 400], [330, 394]]) barrel(c, mastX + dir * dx, y);

    // Flanc vers le spectateur
    wood(c, x0, 452, w, 250, look.hull[0], 17, 12 + dir);
    c.fillStyle = look.hull[2];
    c.fillRect(x0 - 2, 448, w + 4, 11);
    c.fillStyle = look.stripe;
    c.fillRect(x0, 480, w, 9);
    c.fillStyle = 'rgba(255,225,180,.22)';
    c.fillRect(x0 - 2, 448, w + 4, 2);
    for (let k = 0; k < (SHIPS[tier].decks > 1 ? 14 : 7); k++) { // sabords, sur deux rangs pour les plus grands
      const x = 500 + dir * (70 + (k % 7) * 100 + (k > 6 ? 50 : 0));
      const y = k > 6 ? 578 : 508;
      c.fillStyle = '#0d0907';
      c.fillRect(x - 19, y, 38, 32);
      c.strokeStyle = look.hull[2];
      c.lineWidth = 4;
      c.strokeRect(x - 19, y, 38, 32);
      c.fillStyle = '#24272b';
      c.beginPath(); c.arc(x, y + 17, 10, 0, TAU); c.fill();
      c.fillStyle = '#050505';
      c.beginPath(); c.arc(x, y + 17, 5.5, 0, TAU); c.fill();
    }
  }

  function barrel(c, x, y) {
    const g = c.createLinearGradient(x - 12, 0, x + 12, 0);
    g.addColorStop(0, '#95683b');
    g.addColorStop(0.45, '#7a5230');
    g.addColorStop(1, '#3a2514');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - 9, y - 30); c.quadraticCurveTo(x - 15, y - 15, x - 9, y); c.lineTo(x + 9, y); c.quadraticCurveTo(x + 15, y - 15, x + 9, y - 30);
    c.fill();
    c.fillStyle = '#26211d';
    c.fillRect(x - 12, y - 24, 24, 2.5);
    c.fillRect(x - 12, y - 8, 24, 2.5);
  }

  // --- Figurants ---

  const darker = (hex, f) => `rgb(${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * f)).join(',')})`;

  // Membre en deux segments
  function limb(points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }

  // Dessiné tourné vers la droite, les pieds en (0, 0)
  function drawFighter(m) {
    const size = 0.92 + m.z * 0.2;
    const dead = m.state === 'dead';
    const y = rowY(m.z);
    ctx.save();
    ctx.translate(m.x, y);
    ctx.fillStyle = 'rgba(10,6,2,.38)';
    ctx.beginPath();
    ctx.ellipse(dead ? -m.dir * -m.back * m.fall * 22 : 2, 1, dead ? 15 + m.fall * 18 : 14, 4.2, 0, 0, TAU);
    ctx.fill();
    if (dead && m.fall >= 1) {
      ctx.fillStyle = `rgba(92,12,8,${Math.min(0.55, m.t * 0.12)})`;
      ctx.beginPath();
      ctx.ellipse(m.dir * m.back * 24, 1, Math.min(22, 6 + m.t * 5), 4, 0, 0, TAU);
      ctx.fill();
    }
    ctx.scale(m.dir * size, size);
    if (dead) { ctx.translate(0, -4 * m.fall); ctx.rotate(m.back * m.fall ** 2 * 1.5); }

    const shirt = SHIRTS[m.kind][m.k % SHIRTS[m.kind].length];
    const skin = SKINS[m.k % SKINS.length];
    const hat = HATS[m.kind][m.k % HATS[m.kind].length];
    const trousers = ['#4d4335', '#3a3d42', '#6a5a41', '#57452f'][(m.k * 3) % 4];
    const navy = m.kind === 'navy';
    const walking = m.state === 'walk' && !dead;
    const fighting = m.state === 'fight';
    const s = walking ? Math.sin(m.step) : 0;
    const lunge = fighting ? Math.max(0, Math.sin(m.swing)) : 0;
    const bob = walking ? Math.abs(Math.cos(m.step)) * 1.6 : fighting ? Math.sin(m.swing) : Math.sin(m.step * 0.2) * 0.5;
    const hip = -26 + bob;
    const neck = [3 + lunge * 5 + (m.guard ? -1 : 0), hip - 22 + (m.guard ? 2.5 : 0)];
    const shoulder = [neck[0] - 1, neck[1] + 4];

    // Jambe, bras arrière
    const stance = fighting || m.state === 'aim' || m.guard ? 8 : 3;
    const leg = (dx, lift, color, width) => {
      limb([[0, hip], [dx * 0.6 + 2.5, hip / 2 - lift * 0.4], [dx, -5 - lift]], color, width);
      limb([[dx, -9 - lift], [dx, -2 - lift], [dx + 4.5, -2 - lift]], '#1d1510', width * 0.85);
    };
    leg(-stance - s * 9, Math.max(0, -Math.cos(m.step)) * (walking ? 4 : 0), darker(trousers, 0.65), 5.6);

    let back; // coude et main arrière
    let front; // coude et main avant
    let weapon = null;
    if (dead) {
      back = [[-6, neck[1] + 12], [-13, neck[1] + 4]];
      front = [[9, neck[1] + 10], [15, neck[1] + 1]];
    } else if (m.gunner && m.state === 'aim') {
      front = [[12, shoulder[1] + 6], [21, shoulder[1] - 2]];
      back = [[6, shoulder[1] + 7], [8, shoulder[1] - 1]];
      weapon = () => musket(2, shoulder[1] - 2, -0.02);
    } else if (m.gunner && m.state === 'load') { // refouler la charge, crosse au sol
      const ram = Math.sin(m.t * 7) * 5;
      front = [[12, shoulder[1] + 4], [12, shoulder[1] - 6 + ram]];
      back = [[6, shoulder[1] + 12], [11, shoulder[1] + 12]];
      weapon = () => { musket(11.5, -6, -1.5); limb([[14, shoulder[1] - 24 + ram], [14, shoulder[1] + 2 + ram]], '#c9c3b4', 1); };
    } else if (m.gunner) {
      front = [[9, shoulder[1] + 11], [15, shoulder[1] + 8]];
      back = [[0, shoulder[1] + 12], [5, shoulder[1] + 15]];
      weapon = () => musket(0, shoulder[1] + 17, -0.5);
    } else {
      // Sabre : il s'arme en arrière puis s'abat vers l'avant ; en garde, il barre le corps
      const c = fighting ? (1 - Math.cos(m.swing)) / 2 : 0.15;
      const a = m.guard ? -1.25 : walking ? -1.15 : lerp(-2.15, 0.15, c);
      const hand = m.guard ? [15, shoulder[1] + 5] : [shoulder[0] + 10 + c * 9, shoulder[1] + lerp(-13, 5, c)];
      front = [[shoulder[0] + 7, shoulder[1] + lerp(-2, 8, c)], hand];
      back = [[-5, shoulder[1] + 9], [-9 - lunge * 4, shoulder[1] + 13 - lunge * 8]];
      weapon = () => sabre(hand, a, fighting && Math.cos(m.swing - 1.6) > 0.55 ? c : 0);
    }
    limb([[shoulder[0] - 2, shoulder[1]], ...back], darker(shirt, 0.6), 4.6);
    limb([back[1], [back[1][0] + 0.5, back[1][1]]], darker(skin, 0.75), 4.4);

    leg(stance + s * 9, Math.max(0, Math.cos(m.step)) * (walking ? 4 : 0), trousers, 6);

    // Buste : chemise ou veste, ceinture et baudrier
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.moveTo(-5, hip + (navy ? 9 : 3));
    ctx.quadraticCurveTo(-7 + neck[0] * 0.4, hip - 12, neck[0] - 6.5, neck[1] + 3);
    ctx.quadraticCurveTo(neck[0], neck[1] - 2, neck[0] + 5.5, neck[1] + 3.5);
    ctx.quadraticCurveTo(neck[0] + 6, hip - 11, 5.5, hip + (navy ? 7 : 3));
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = 'rgba(0,0,0,.26)'; // ombre du dos
    ctx.fillRect(-14, neck[1] - 4, neck[0] + 10, 44);
    ctx.fillStyle = navy ? '#e9e4d4' : m.k % 2 ? '#8c2f26' : '#2b2019';
    ctx.fillRect(-9, hip - 3, 20, 4.5);
    ctx.strokeStyle = navy ? '#f1ecdc' : '#2b1b10';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.moveTo(neck[0] + 5, neck[1] + 2); ctx.lineTo(-5, hip - 1); ctx.stroke();
    ctx.restore();

    // Tête
    const hx = neck[0] + 1.5;
    const hy = neck[1] - 6.5;
    limb([[neck[0] - 0.5, neck[1] + 1], [hx - 0.5, hy + 2]], darker(skin, 0.8), 4.4);
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.ellipse(hx, hy, 4.9, 6, 0, 0, TAU);
    ctx.fill();
    ctx.fillRect(hx + 4, hy - 0.5, 2, 2.4); // nez
    const hair = ['#2a1a10', '#6b4520', '#14100e', '#8b8178', '#7a3518'][(m.k * 3) % 5];
    ctx.fillStyle = hair;
    ctx.beginPath();
    ctx.ellipse(hx - 2.7, hy + 0.5, 3, 5.5, 0.15, 0, TAU);
    ctx.fill();
    if (m.k % 2 === 0) { ctx.beginPath(); ctx.ellipse(hx + 1.8, hy + 4.4, 3.2, 2.9, 0, 0, TAU); ctx.fill(); }
    ctx.fillStyle = '#17110d';
    ctx.fillRect(hx + 2.4, hy - 1.3, 1.3, 1.4);
    ctx.fillStyle = hat;
    ctx.beginPath();
    if (m.k % 3 === 0 || navy) { // tricorne
      ctx.moveTo(hx - 9, hy - 2.5); ctx.quadraticCurveTo(hx - 6, hy - 10, hx, hy - 9.5); ctx.quadraticCurveTo(hx + 6, hy - 9, hx + 9.5, hy - 3.5); ctx.quadraticCurveTo(hx, hy - 5.5, hx - 9, hy - 2.5);
      ctx.fill();
      if (navy) { ctx.strokeStyle = '#d9c27a'; ctx.lineWidth = 0.9; ctx.stroke(); }
    } else { // foulard noué
      ctx.moveTo(hx - 5.6, hy - 1); ctx.quadraticCurveTo(hx - 5, hy - 7.5, hx, hy - 7.2); ctx.quadraticCurveTo(hx + 5, hy - 7, hx + 5.2, hy - 2.6); ctx.quadraticCurveTo(hx, hy - 4, hx - 5.6, hy - 1);
      ctx.lineTo(hx - 10.5, hy + 3); ctx.lineTo(hx - 7, hy - 2.5);
      ctx.fill();
    }

    if (weapon) weapon();
    limb([[shoulder[0] + 1, shoulder[1]], ...front], darker(shirt, 1.06), 5);
    limb([front[1], [front[1][0] + 0.5, front[1][1]]], skin, 4.6);
    ctx.restore();
  }

  function musket(x, y, a) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.fillStyle = '#5b3719';
    ctx.beginPath();
    ctx.moveTo(-5, -0.5); ctx.lineTo(-4, 5); ctx.lineTo(8, 2); ctx.lineTo(34, 1.2); ctx.lineTo(34, -0.8); ctx.lineTo(6, -1.4);
    ctx.fill();
    ctx.fillStyle = '#8f979d';
    ctx.fillRect(7, -2.2, 38, 1.6);
    ctx.fillStyle = '#b58f43';
    ctx.fillRect(8, -2.8, 4, 3);
    ctx.restore();
  }

  function sabre([x, y], a, trail) {
    ctx.save();
    ctx.translate(x, y);
    if (trail > 0) { // traînée du coup
      ctx.fillStyle = 'rgba(240,246,250,.2)';
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, 29, a - 0.9, a);
      ctx.fill();
    }
    ctx.rotate(a);
    ctx.fillStyle = '#d4dbe0';
    ctx.beginPath();
    ctx.moveTo(2, -1.4); ctx.quadraticCurveTo(18, -4.8, 30, 0.8); ctx.quadraticCurveTo(17, -1.2, 2, 1.4);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40,52,62,.55)';
    ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.strokeStyle = '#c29a45';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(0.5, 0, 3.8, -1.2, 1.5); ctx.stroke();
    ctx.restore();
  }

  // --- Image ---

  function draw() {
    if (G.board !== shown) start();
    const k = Math.max(view.w / 960, view.h / 720) * view.dpr;
    const sway = Math.sin(G.time * 0.8) * (2 + G.weather.storm * 5);
    // Sur un écran étroit, la vue suit la mêlée
    const half = canvas.width / 2 / k;
    const cx = half > 480 ? 500 : clamp(front, half - 240, 1240 - half);
    ctx.setTransform(k, 0, 0, k, canvas.width / 2 - cx * k, canvas.height * (view.h > view.w ? 0.4 : 0.49) - (345 + sway) * k);
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.drawImage(backdrop, -250, -250, 1500, 900);

    men.filter((m) => m.state === 'dead' && m.fall >= 1).forEach(drawFighter);
    men.filter((m) => !(m.state === 'dead' && m.fall >= 1)).sort((u, v) => u.z - v.z).forEach(drawFighter);

    for (const s of sparks) {
      const t = s.t / s.life;
      if (s.type === 'smoke') {
        const r = s.size * (1 + t * 2.4);
        ctx.globalAlpha = (1 - t) * 0.7;
        ctx.drawImage(puffArt, s.x - r, s.y - r, r * 2, r * 2);
      } else if (s.type === 'fire') {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = '#ffdf8a';
        ctx.beginPath();
        ctx.moveTo(s.x - s.dir * 2, s.y - 3); ctx.lineTo(s.x + s.dir * 26, s.y); ctx.lineTo(s.x - s.dir * 2, s.y + 3);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,170,60,.45)';
        ctx.beginPath(); ctx.arc(s.x, s.y, 15, 0, TAU); ctx.fill();
      } else {
        ctx.globalAlpha = 1 - t;
        ctx.fillStyle = s.type === 'blood' ? '#7a120c' : '#ffeeb0';
        ctx.fillRect(s.x, s.y, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  return { update, draw };
})();
