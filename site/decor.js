'use strict';
// Décor : pavillons, figures de proue, forts, épaves, kraken, et les bêtes qui vivent en mer.
// Les dauphins, baleines et mouettes ne sont que pour l'œil : chaque page a les siens.

// --- Pavillons ---

const EMBLEM_INK = '#e9e4d8';
function drawEmblem(c, x, y, r, emblem, ink = EMBLEM_INK) {
  c.save();
  c.translate(x, y);
  c.fillStyle = c.strokeStyle = ink;
  c.lineWidth = r * 0.42;
  c.beginPath();
  if (emblem === 0) { // crâne
    c.arc(0, -r * 0.2, r * 0.8, 0, TAU);
    c.rect(-r * 0.42, r * 0.3, r * 0.84, r * 0.6);
    c.fill();
    c.fillStyle = 'rgba(15,12,14,.85)';
    c.beginPath();
    c.arc(-r * 0.3, -r * 0.2, r * 0.2, 0, TAU);
    c.arc(r * 0.3, -r * 0.2, r * 0.2, 0, TAU);
    c.fill();
  } else if (emblem === 1) { // croix
    c.moveTo(-r, 0); c.lineTo(r, 0); c.moveTo(0, -r); c.lineTo(0, r);
    c.stroke();
  } else if (emblem === 2) { // étoile
    for (let k = 0; k < 10; k++) c.lineTo(Math.sin((k * TAU) / 10) * r * (k % 2 ? 0.45 : 1.1), -Math.cos((k * TAU) / 10) * r * (k % 2 ? 0.45 : 1.1));
    c.fill();
  } else if (emblem === 3) { // sabres croisés
    c.lineWidth = r * 0.3;
    for (const side of [-1, 1]) { c.moveTo(-side * r, r * 0.9); c.quadraticCurveTo(side * r * 0.5, r * 0.3, side * r, -r); }
    c.stroke();
  } else if (emblem === 4) { // cœur
    c.moveTo(0, r);
    c.bezierCurveTo(-r * 1.7, -r * 0.3, -r * 0.7, -r * 1.4, 0, -r * 0.4);
    c.bezierCurveTo(r * 0.7, -r * 1.4, r * 1.7, -r * 0.3, 0, r);
    c.fill();
  } else if (emblem === 'bande') c.fillRect(-9, -1, 18, 2); // marine royale
  c.restore();
}

// Pavillon de 22 sur 9, hampe à l'origine, porté vers la droite
function drawFlag(c, colour, emblem) {
  const wave = (x) => Math.sin(G.time * 8 - x * 0.35) * x * 0.09;
  c.fillStyle = colour;
  c.beginPath();
  c.moveTo(0, -4.5);
  for (let x = 0; x <= 22; x += 3) c.lineTo(x, -4.5 + wave(x));
  for (let x = 21; x >= 0; x -= 3) c.lineTo(x, 4.5 + wave(x));
  c.fill();
  drawEmblem(c, 10, wave(10), 3, emblem, colour === STYLES.flag.options[6][1] ? '#2a2326' : EMBLEM_INK);
}

// --- Figures de proue, peintes avec la coque ---

function paintFigure(c, figure, x, f) {
  const colour = STYLES.figure.options[figure][1];
  c.save();
  c.translate(x, 0);
  c.scale(f, f);
  c.fillStyle = colour;
  c.strokeStyle = 'rgba(25,14,6,.75)';
  c.lineWidth = 0.7;
  const blob = (u, v, a, b, r = 0) => { c.beginPath(); c.ellipse(u, v, a, b, r, 0, TAU); c.fill(); c.stroke(); };
  if (figure === 1) { // sirène
    c.fillStyle = '#4f8f86';
    blob(-3, 0, 5, 2.2);
    c.fillStyle = colour;
    blob(3, 0, 3.2, 2);
    c.fillStyle = '#8c3f22';
    blob(5.6, 0, 2.3, 2.3);
  } else if (figure === 2) { // lion
    c.fillStyle = '#a8752a';
    blob(2, 0, 4.6, 4.4);
    c.fillStyle = colour;
    blob(4, 0, 3, 2.6);
  } else if (figure === 3) { // aigle, ailes ouvertes
    for (const side of [-1, 1]) blob(-1, side * 4.5, 5.5, 2, side * -0.5);
    blob(2, 0, 4.5, 2);
    c.fillStyle = '#e0b04a';
    blob(6.6, 0, 1.6, 0.9);
  } else { // dragon
    for (const side of [-1, 1]) blob(-1.5, side * 2.8, 3.6, 0.9, side * -0.5);
    blob(2, 0, 5.2, 2.6);
    blob(6.4, 0, 2.8, 1.6);
    c.fillStyle = '#d8452e';
    for (const side of [-1, 1]) { c.beginPath(); c.arc(3.8, side * 1.4, 0.7, 0, TAU); c.fill(); }
  }
  c.restore();
}

// Mât abattu : la toile traîne sur le pont et dans l'eau
function drawFallenMast(L, mast, cloth, lee) {
  ctx.save();
  ctx.translate(mast.u * L, 0);
  ctx.rotate(lee * 1.95);
  const len = L * 0.4;
  ctx.globalAlpha *= 0.85;
  ctx.fillStyle = cloth[0];
  ctx.beginPath();
  ctx.moveTo(len * 0.2, 0);
  for (let k = 0; k <= 8; k++) ctx.lineTo(len * (0.2 + k * 0.1), -lee * len * (0.16 + 0.1 * hash(k, 3)) * Math.sin(0.5 + k * 0.28));
  ctx.lineTo(len, 0);
  ctx.fill();
  ctx.globalAlpha /= 0.85;
  ctx.strokeStyle = '#4a311c';
  ctx.lineWidth = 2 + L * 0.008;
  ctx.beginPath();
  ctx.moveTo(4, 0); ctx.lineTo(len + 5, 0);
  ctx.moveTo(len * 0.55, -len * 0.22); ctx.lineTo(len * 0.5, len * 0.22);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#c79a62'; // bois frais de la cassure
  ctx.beginPath();
  for (let k = 0; k < 9; k++) ctx.lineTo(mast.u * L + Math.cos(k * 0.7) * (2 + hash(k, 4) * 3), Math.sin(k * 0.7) * (2 + hash(k, 5) * 3));
  ctx.fill();
}

// --- Forts ---

const FORTS = CONQUERABLE.map((isl) => ({ isl, ...fortAt(isl), a: dockAngle(isl) + 0.55 }));
const fortState = (isl) => G.forts.find((f) => f.id === isl.id);

function drawFort({ isl, x, y, a }) {
  const f = fortState(isl) || { hull: 1, owner: '', down: 0 };
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const star = (r, inner) => {
    ctx.beginPath();
    for (let k = 0; k < 10; k++) { const b = ((k + 0.5) / 10) * TAU; const d = k % 2 ? r : inner; ctx.lineTo(Math.cos(b) * d, Math.sin(b) * d); }
    ctx.closePath();
  };
  ctx.save();
  ctx.translate(5, 6);
  star(46, 34);
  ctx.fillStyle = 'rgba(10,16,18,.35)';
  ctx.fill();
  ctx.restore();
  star(46, 34);
  ctx.fillStyle = '#6d675c';
  ctx.fill();
  star(40, 29);
  ctx.fillStyle = '#978f7f';
  ctx.fill();
  star(32, 23);
  ctx.fillStyle = f.down > 0 ? '#4b443a' : '#b7a67e';
  ctx.fill();
  for (let k = 0; k < (1 - f.hull) * 14; k++) { // brèches
    const b = hash(k, 71) * TAU;
    ctx.fillStyle = k % 2 ? '#2b2620' : '#5c554a';
    ctx.beginPath();
    ctx.arc(Math.cos(b) * 37, Math.sin(b) * 37, 3 + hash(k, 72) * 5, 0, TAU);
    ctx.fill();
  }
  ctx.strokeStyle = '#17191c'; // pièces tournées vers le large
  ctx.lineWidth = 4;
  ctx.beginPath();
  if (!f.down) for (let k = -2; k <= 2; k++) { const b = k * 0.42; ctx.moveTo(Math.cos(b) * 27, Math.sin(b) * 27); ctx.lineTo(Math.cos(b) * 45, Math.sin(b) * 45); }
  ctx.stroke();
  ctx.fillStyle = '#6a5136'; // logis
  ctx.fillRect(-16, -11, 15, 22);
  ctx.fillStyle = '#85684a';
  ctx.fillRect(-16, -11, 7.5, 22);
  ctx.restore();
  if (!f.down) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(G.wind.a);
    ctx.scale(1.7, 1.7);
    if (f.owner) drawFlag(ctx, STYLES.flag.options[f.flag][1], f.emblem); else drawFlag(ctx, '#e6e0d0', 1);
    ctx.restore();
  }
}

function drawFortLabel({ isl, x, y }) {
  const f = fortState(isl);
  if (!f) return;
  ctx.textAlign = 'center';
  ctx.font = `bold ${15 * textScale()}px ${FONT}`;
  if (f.down > 0) caption(`Fort tombé : accostez pour le prendre (${f.down} s)`, x, y - 62, '#f3c969');
  else if (f.owner) caption(f.mine ? 'Votre fort' : `Fort de ${f.owner}`, x, y - 62, f.mine ? '#b5e0a6' : '#fff');
  if (f.hull >= 1 || f.down > 0) return;
  ctx.fillStyle = 'rgba(4,14,22,.75)';
  ctx.fillRect(x - 41, y - 56, 82, 7);
  ctx.fillStyle = '#cf5440';
  ctx.fillRect(x - 40, y - 55, 80 * f.hull, 5);
}

// --- Naufragés et épaves ---

function drawFind(c) {
  ctx.save();
  ctx.translate(c.x, c.y + Math.sin(G.time * 1.5 + c.x) * 1.5);
  ctx.rotate((c.x % 6) + Math.sin(G.time * 0.6 + c.y) * 0.12);
  ctx.strokeStyle = 'rgba(225,240,238,.3)';
  ctx.lineWidth = 2;
  if (c.type === 2) { // radeau
    ctx.beginPath();
    ctx.arc(0, 0, 21 + Math.sin(G.time * 2) * 2, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#6b4c2c';
    for (let y = -11; y < 11; y += 5.6) ctx.fillRect(-14 + hash(y, 2) * 4, y, 27, 4.8);
    ctx.fillStyle = '#e2d8bf';
    ctx.fillRect(-12, -8, 9, 12);
    drawMan(3, 0, G.time * 0.4, 'merchant', Math.round(c.x) % 5, 0.5 + 0.5 * Math.sin(G.time * 7));
  } else { // coque éventrée, à demi noyée
    ctx.beginPath();
    ctx.ellipse(0, 0, 62, 24, 0, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = 'rgba(16,30,34,.55)';
    ctx.beginPath();
    ctx.ellipse(4, 2, 56, 19, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#3c2a1b';
    ctx.beginPath();
    ctx.moveTo(-46, -9); ctx.quadraticCurveTo(0, -21, 20, -13); ctx.lineTo(12, -6); ctx.lineTo(24, 0); ctx.lineTo(10, 5); ctx.lineTo(17, 13); ctx.quadraticCurveTo(-10, 18, -46, 9);
    ctx.fill();
    ctx.strokeStyle = '#7a5a38';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let x = -40; x < 12; x += 7) { ctx.moveTo(x, -11); ctx.lineTo(x + 2, 11); }
    ctx.moveTo(-18, 0); ctx.lineTo(44, -16);
    ctx.stroke();
  }
  ctx.restore();
  if (c.search > 0) {
    ctx.strokeStyle = '#f3c969';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 70, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, c.search / 3));
    ctx.stroke();
  }
}

// --- Kraken ---

function drawKrakenShadow(s) {
  const r = s.def.len * 0.75;
  const g = ctx.createRadialGradient(s.x, s.y, r * 0.2, s.x, s.y, r);
  g.addColorStop(0, 'rgba(18,6,20,.75)');
  g.addColorStop(1, 'rgba(18,6,20,0)');
  ctx.fillStyle = g;
  ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
}
function drawKraken(s) { // des bras sortent de l'eau et s'enroulent sur le pont
  const L = s.def.len;
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(s.h);
  for (let k = 0; k < 7; k++) {
    const side = k % 2 ? 1 : -1;
    const u = -0.38 + k * 0.125;
    const thick = 5 + L * 0.022;
    for (let n = 0; n <= 16; n++) {
      const t = n / 16;
      const sway = Math.sin(G.time * 1.7 + k * 1.9 + t * 4) * L * 0.035 * t;
      const x = u * L + sway + Math.sin(t * 3 + k) * L * 0.05;
      const y = side * (L * 0.27 - t * L * 0.36) + Math.cos(G.time * 1.3 + k) * 3 * t;
      const r = thick * (1 - t * 0.78);
      ctx.fillStyle = n % 2 ? '#5b2a3e' : '#6d3550';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      if (n % 3 === 1) { ctx.fillStyle = '#c99aa8'; ctx.beginPath(); ctx.arc(x + r * 0.35, y, r * 0.25, 0, TAU); ctx.fill(); }
    }
  }
  ctx.restore();
}

// --- Dauphins, baleines, mouettes ---

const Life = {
  pod: null, podTimer: 20, whale: null, whaleTimer: 60, gulls: [],

  update(dt) {
    const p = G.player;
    if (G.mode !== 'sea' || !p.def) return;
    const open = !nearIsland(p, ISLANDS, 450);
    const calm = p.sinceHit > 15 && G.weather.storm < 0.4;

    if (!this.pod) {
      this.podTimer -= dt;
      if (this.podTimer <= 0) {
        this.podTimer = rand(45, 110);
        if (open && calm && p.v > 40) {
          const side = pick([-1, 1]);
          const at = toShipWorld(p, -p.def.len * 1.5, side * (p.def.len * 0.4 + 110));
          this.pod = { ...at, h: p.h, t: 0, list: Array.from({ length: Math.floor(rand(3, 7)) }, () => ({ x: rand(-70, 70), y: rand(-34, 34), phase: rand(0, 1), up: false })) };
        }
      }
    } else {
      const q = this.pod;
      q.t += dt;
      if (q.t < 22) q.h += angleDiff(p.h, q.h) * Math.min(1, dt * 0.6); else q.h += dt * 0.25;
      const v = q.t < 22 ? p.v + 14 : 150;
      q.x += Math.cos(q.h) * v * dt;
      q.y += Math.sin(q.h) * v * dt;
      if (q.t > 34 || dist(q, p) > 1800 || nearIsland(q, ISLANDS, 60)) this.pod = null;
    }

    if (!this.whale) {
      this.whaleTimer -= dt;
      if (this.whaleTimer <= 0) {
        this.whaleTimer = rand(120, 240);
        const a = p.h + rand(-0.9, 0.9);
        const at = { x: p.x + Math.cos(a) * 620, y: p.y + Math.sin(a) * 620 };
        if (open && calm && !nearIsland(at, ISLANDS, 350)) this.whale = { ...at, h: rand(0, TAU), t: 0, spout: 5 };
      }
    } else {
      const w = this.whale;
      w.t += dt;
      w.x += Math.cos(w.h) * 22 * dt;
      w.y += Math.sin(w.h) * 22 * dt;
      w.spout -= dt;
      if (w.spout <= 0) {
        w.spout = rand(6, 9);
        const head = { x: w.x + Math.cos(w.h) * 52, y: w.y + Math.sin(w.h) * 52 };
        for (let k = 0; k < 9; k++) Fx.particle('smoke', head.x, head.y, { vx: rand(-16, 16), vy: rand(-70, -25), life: rand(1, 2), size: rand(5, 11) });
        Ambience.spout(nearness(w));
      }
      if (w.t > 42 || nearIsland(w, ISLANDS, 80)) this.whale = null;
    }

    this.gulls = this.gulls.filter((g) => Math.hypot(g.x - p.x, g.y - p.y) < 1700);
    const coast = nightLevel() < 0.5 && G.weather.storm < 0.6 ? nearIsland(p, ISLANDS, 700) : null;
    if (coast && this.gulls.length < 7 && Math.random() < dt) {
      const a = rand(0, TAU);
      this.gulls.push({ cx: coast.x + Math.cos(a) * coast.r, cy: coast.y + Math.sin(a) * coast.r, r: rand(90, 260), a: rand(0, TAU), w: rand(0.16, 0.34) * pick([-1, 1]), k: rand(0, 9), x: coast.x, y: coast.y });
    }
    for (const g of this.gulls) {
      g.a += g.w * dt;
      g.x = g.cx + Math.cos(g.a) * g.r;
      g.y = g.cy + Math.sin(g.a) * g.r * 0.8;
    }
  },

  drawSea() { // sous les navires
    if (this.whale) this.drawWhale(this.whale);
    if (!this.pod) return;
    const q = this.pod;
    for (const d of q.list) {
      const o = { x: q.x + d.x * Math.cos(q.h) - d.y * Math.sin(q.h), y: q.y + d.x * Math.sin(q.h) + d.y * Math.cos(q.h) };
      if (!visible(o, 60)) continue;
      const t = (G.time * 0.42 + d.phase) % 1;
      const up = t < 0.34;
      if (up !== d.up) { d.up = up; Fx.particle('splash', o.x, o.y, { life: 0.7, size: 9 }); }
      const z = up ? Math.sin((t / 0.34) * Math.PI) * 17 : 0;
      ctx.save();
      ctx.translate(o.x, o.y - z);
      ctx.rotate(q.h);
      ctx.globalAlpha = up ? 1 : 0.32;
      ctx.fillStyle = up ? '#56707e' : '#0d2c38';
      ctx.beginPath();
      ctx.moveTo(17, 0); ctx.quadraticCurveTo(6, -6.5, -12, -1.5); ctx.lineTo(-19, -6); ctx.lineTo(-16, 0); ctx.lineTo(-19, 6); ctx.lineTo(-12, 1.5); ctx.quadraticCurveTo(6, 6.5, 17, 0);
      ctx.fill();
      if (up) { ctx.fillStyle = '#b9ccd2'; ctx.beginPath(); ctx.ellipse(2, 1.6, 9, 1.5, 0, 0, TAU); ctx.fill(); }
      ctx.restore();
    }
  },

  drawWhale(w) {
    if (!visible(w, 150)) return;
    ctx.save();
    ctx.translate(w.x, w.y);
    ctx.rotate(w.h);
    ctx.globalAlpha = clamp(Math.min(w.t / 4, (42 - w.t) / 5), 0, 1) * 0.85;
    const beat = Math.sin(G.time * 1.1) * 0.18;
    ctx.fillStyle = '#152b36';
    ctx.beginPath();
    ctx.moveTo(72, 0);
    ctx.bezierCurveTo(60, -26, 0, -27, -54, -5);
    ctx.lineTo(-82, -22 + beat * 40); ctx.lineTo(-72, 0); ctx.lineTo(-82, 22 + beat * 40); ctx.lineTo(-54, 5);
    ctx.bezierCurveTo(0, 27, 60, 26, 72, 0);
    ctx.fill();
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.ellipse(18, side * 27, 19, 6, side * -0.7, 0, TAU); ctx.fill(); }
    ctx.fillStyle = 'rgba(120,155,165,.45)';
    ctx.beginPath();
    ctx.ellipse(16, -4, 42, 9, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  },

  drawSky() { // au-dessus de tout
    for (const g of this.gulls) {
      if (!visible(g, 60)) continue;
      const flap = Math.sin(G.time * 7 + g.k) * (Math.sin(G.time * 0.7 + g.k) > 0 ? 1 : 0.15);
      const bird = (x, y, colour) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(g.a + (g.w > 0 ? Math.PI / 2 : -Math.PI / 2));
        ctx.strokeStyle = colour;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(-3, -13 - flap * 2); ctx.quadraticCurveTo(4, -6, 0, 0); ctx.quadraticCurveTo(4, 6, -3, 13 + flap * 2);
        ctx.moveTo(5, 0); ctx.lineTo(-6, 0);
        ctx.stroke();
        ctx.restore();
      };
      bird(g.x + 26, g.y + 34, 'rgba(4,20,28,.22)');
      bird(g.x, g.y, '#f2f1ea');
    }
  },
};
