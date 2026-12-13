'use strict';
// Règles partagées par la simulation (world.js) et l'affichage : que des calculs, aucun état.

// --- Coque ---

// Demi-largeur le long du navire : u va de -0.5 (poupe) à 0.5 (proue)
function beam(s, u) {
  const { stern, bow, width, len } = s.def;
  const k = u < 0.08 ? stern + (1 - stern) * Math.sin(((u + 0.5) / 0.58) * (Math.PI / 2)) : Math.max(0, 1 - ((u - 0.08) / 0.42) ** bow) ** 0.75;
  return k * len * width;
}
const gunU = (s, i) => -0.3 + 0.56 * (s.guns === 1 ? 0.5 : i / (s.guns - 1));
const sideIndex = (side) => (side < 0 ? 0 : 1);

// Passage entre le repère du navire et celui du monde
const toShipWorld = (s, lx, ly) => ({ x: s.x + lx * Math.cos(s.h) - ly * Math.sin(s.h), y: s.y + lx * Math.sin(s.h) + ly * Math.cos(s.h) });
function toLocal(s, x, y) {
  const dx = x - s.x;
  const dy = y - s.y;
  return { x: dx * Math.cos(s.h) + dy * Math.sin(s.h), y: -dx * Math.sin(s.h) + dy * Math.cos(s.h) };
}

// --- Ciel et vent ---

const nightAt = (clock) => 1 - smooth(-0.4, 0.12, Math.sin(TAU * clock));
const sightAt = (clock, fog) => SIGHT * (1 - 0.35 * nightAt(clock)) * (1 - 0.5 * fog);

// Part de la vitesse maximale permise par le vent, selon le cap
function windFactor(h, wind, navigator) {
  const d = Math.abs(angleDiff(h, wind.a)); // 0 = vent arrière, PI = vent debout
  let f = d < 2 ? 0.9 + 0.15 * Math.sin(d * 0.9) : lerp(1.04, 0.34, (d - 2) / (Math.PI - 2));
  if (navigator) f = (f < 1 ? f + (1 - f) * 0.35 : f) * 1.05;
  return f * (0.75 + 0.25 * wind.s);
}

// --- Lieux ---

const nearIsland = (o, list, margin) => list.find((i) => dist(o, i) < shore(i, angleTo(i, o)) + margin);
const nearPort = (o) => nearIsland(o, PORTS, 230);
const atTreasure = (o, id) => id !== null && Boolean(nearIsland(o, [ISLANDS[id]], 200));

// Le fort garde l'entrée du port, sur le rivage à côté du ponton
const CONQUERABLE = PORTS.filter((i) => !FIRST_PORTS.includes(i.id));
function fortAt(isl) {
  const a = dockAngle(isl) + 0.55;
  const d = shore(isl, a) - 12;
  return { x: isl.x + Math.cos(a) * d, y: isl.y + Math.sin(a) * d };
}

// --- Matelots connus ---

const gradeOf = (hand) => HAND_WINS.filter((n) => hand.wins >= n).length - 1;
const handPrice = (hand) => HAND_PRICE * [1, 2, 4][gradeOf(hand)];
// Somme des talents à bord : 0 sans personne
const talent = (c, id) => Math.min(0.6, c.hands.reduce((n, h) => n + (h.talent === id ? TALENTS[id].value * [1, 1.6, 2.2][gradeOf(h)] : 0), 0));
const appetite = (c, crew) => foodRate(crew) * (1 - talent(c, 'coq'));
const handTitle = (h) => `${h.name}, ${GRADES[gradeOf(h)]} ${TALENTS[h.talent].name}`;

// --- Capitaine : c porte sa bourse, sa cale, sa réputation ---

const starsOf = (c) => WANTED.filter((w) => c.infamy >= w).length;
const cargoOf = (c) => GOODS.reduce((n, g) => n + c.cargo[g.id], 0) + Math.ceil(c.food);

// --- Prises ---

const prizeCrew = (s) => Math.round(3 + SHIPS[s.tier].rank * 4);
const prizeValue = (s) => Math.round(SHIPS[s.tier].resale * (0.4 + 0.6 * clamp(s.hull / SHIPS[s.tier].hull, 0, 1)));
const canSell = (c, crew, s) => c.prizes.length < 3 && crew >= prizeCrew(s) + 5;
const canKeep = (tier, crew, s) => s.tier >= tier && s.tier <= tier + KEEP_STEPS && crew <= SHIPS[s.tier].crew;

// --- Commerce : shifts contient les écarts de prix du port ---

const basePrice = (isl, good) => good.base * (0.55 + 1.2 * hash(isl.id * 7 + 3, GOODS.indexOf(good) * 13 + 1));
const goodPrice = (isl, shifts, good) => basePrice(isl, good) * (1 + (shifts[good.id] || 0));
// Montant d'une vente (n > 0) ou d'un achat (n < 0), le prix bougeant à chaque tonneau
function tradeValue(isl, shifts, good, n) {
  const base = basePrice(isl, good);
  let total = 0;
  for (let k = 0; k < Math.abs(n); k++) total += base * clamp(1 + (shifts[good.id] || 0) - Math.sign(n) * k * MARKET_STEP, 0.4, 1.6);
  return n > 0 ? Math.floor(total) : Math.ceil(total * BUY_MARKUP);
}
const shipPrice = (from, to) => Math.max(0, SHIPS[to].price - Math.round(SHIPS[from].price / 2));
const bribePrice = (c) => Math.ceil(c.infamy * BRIBE_PRICE);
const soldAt = (isl, tier) => tier <= PORT_STOCK[isl.port];

// --- Capitaine neuf ---

function freshProgress() {
  return {
    gold: START_GOLD,
    xp: 0,            // expérience moyenne de l'équipage
    lastPort: 0,
    stats: { sunk: 0, boarded: 0, plunder: 0, duels: 0 },
    won: false,
    infamy: 0,
    cargo: { rhum: 0, sucre: 0, epices: 0 },
    food: START_FOOD, // tonneaux de vivres
    prices: {},       // derniers prix relevés, par port
    officers: {},
    treasure: null,   // île indiquée par la carte au trésor
    contract: null,   // prime en cours
    prizes: [],       // navires capturés, en route pour être vendus
    ammo: 0,
    hands: [],        // matelots connus par leur nom : { name, talent, wins }
    lost: [],         // ceux qu'on regrette
    style: { flag: 0, emblem: 0, sails: 0, hull: 0, figure: 0, name: '' },
  };
}
const freshShip = () => ({ tier: 0, guns: SHIPS[0].guns, crew: START_CREW, hull: SHIPS[0].hull, sails: 1 });

function cleanName(text) {
  const name = String(text).normalize('NFC').replace(NAME_RULE, '').replace(/\s+/g, ' ').trim().slice(0, 18).trim();
  return name.length >= 2 ? name : '';
}
