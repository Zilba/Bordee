'use strict';
// Réglages du jeu : c'est ici qu'on modifie l'équilibrage.
// Les scripts sont chargés dans l'ordre par index.html et partagent la même portée.

const WORLD = 16000;
const START = { x: 2200, y: 13800 };

// Du plus modeste au meilleur. guns = canons par bord à l'achat, maxGuns = maximum par bord, cargo = tonneaux en cale.
// rank : puissance de 0 à 5, dont dépendent les rencontres, l'expérience et les prix.
// loot : or transporté en moyenne. resale : prix d'une prise en bon état.
// Silhouette : width (demi-largeur), stern et bow (rondeur de la poupe et finesse de la proue), aft et fore (gaillards), decks (ponts de batterie).
// rig : un mât par élément. carre = voiles carrées (n étages), aurique, latine ou tiers = voiles dans l'axe.
// trade : navire de marchands seulement ; raid : jamais marchand ; navy : utilisé par la marine.
const SHIPS = [
  { name: 'Cotre', len: 112, hull: 100, guns: 5, maxGuns: 7, crew: 25, speed: 170, turn: 1.3, cargo: 20, price: 0, rank: 0, loot: 190, resale: 120, navy: true,
    note: 'Petit et maniable', width: 0.145, stern: 0.72, bow: 2.4, aft: -0.34, decks: 1, rig: [{ u: 0.1, type: 'aurique', size: 0.46 }], jibs: 2 },
  { name: 'Lougre', len: 126, hull: 130, guns: 6, maxGuns: 8, crew: 36, speed: 174, turn: 1.22, cargo: 28, price: 500, rank: 0.5, loot: 270, resale: 190,
    note: 'Voiles au tiers, bon premier achat', width: 0.138, stern: 0.6, bow: 2.2, aft: -0.36, decks: 1, sail: ['#8a4a2c', '#bf7444'], rig: [{ u: 0.24, type: 'tiers', size: 0.36 }, { u: -0.16, type: 'tiers', size: 0.4 }], jibs: 1 },
  { name: 'Goélette', len: 144, hull: 155, guns: 7, maxGuns: 9, crew: 45, speed: 186, turn: 1.16, cargo: 34, price: 1000, rank: 0.8, loot: 340, resale: 270, fem: true, navy: true,
    note: 'Très rapide, coque fine', width: 0.122, stern: 0.6, bow: 1.8, aft: -0.37, decks: 1, rig: [{ u: 0.18, type: 'aurique', size: 0.31 }, { u: -0.14, type: 'aurique', size: 0.38 }], jibs: 3 },
  { name: 'Chébec', len: 160, hull: 190, guns: 8, maxGuns: 11, crew: 75, speed: 188, turn: 1.1, cargo: 36, price: 1900, rank: 1.2, loot: 460, resale: 420, raid: true,
    note: "Voiles latines, taillé pour l'abordage", width: 0.118, stern: 0.4, bow: 1.5, aft: -0.3, decks: 1, sail: ['#b98f52', '#ecd09a'], rig: [{ u: 0.27, type: 'latine', size: 0.36 }, { u: 0.02, type: 'latine', size: 0.42 }, { u: -0.25, type: 'latine', size: 0.3 }], jibs: 0 },
  { name: 'Brigantin', len: 158, hull: 220, guns: 9, maxGuns: 12, crew: 65, speed: 168, turn: 1.06, cargo: 62, price: 2800, rank: 1.5, loot: 600, resale: 600,
    note: 'Polyvalent, bonne cale', width: 0.142, stern: 0.72, bow: 2.3, aft: -0.34, fore: 0.35, decks: 1, rig: [{ u: 0.2, type: 'carre', size: 0.25, n: 2 }, { u: -0.14, type: 'aurique', size: 0.36 }], jibs: 2 },
  { name: 'Brick', len: 170, hull: 265, guns: 10, maxGuns: 13, crew: 80, speed: 165, turn: 1, cargo: 60, price: 4200, rank: 1.9, loot: 800, resale: 900, navy: true,
    note: 'Deux mâts à voiles carrées, solide', width: 0.142, stern: 0.74, bow: 2.4, aft: -0.33, fore: 0.34, decks: 1, rig: [{ u: 0.21, type: 'carre', size: 0.24, n: 2 }, { u: -0.17, type: 'carre', size: 0.25, n: 2 }], jibs: 2 },
  { name: 'Flûte', len: 186, hull: 330, guns: 7, maxGuns: 10, crew: 60, speed: 148, turn: 0.86, cargo: 180, price: 5200, rank: 2, loot: 1000, resale: 1150, fem: true, trade: true,
    note: 'Cale énorme, peu de canons', width: 0.172, stern: 0.92, bow: 3.6, aft: -0.36, fore: 0.36, decks: 1, rig: [{ u: 0.25, type: 'carre', size: 0.21, n: 2 }, { u: -0.02, type: 'carre', size: 0.24, n: 2 }, { u: -0.3, type: 'latine', size: 0.2 }], jibs: 1 },
  { name: 'Corvette', len: 198, hull: 350, guns: 12, maxGuns: 16, crew: 110, speed: 168, turn: 0.94, cargo: 85, price: 7500, rank: 2.4, loot: 1200, resale: 1700, fem: true, raid: true, navy: true,
    note: 'Chasseuse rapide et bien armée', width: 0.13, stern: 0.7, bow: 2, aft: -0.34, fore: 0.36, decks: 1, rig: [{ u: 0.28, type: 'carre', size: 0.2, n: 2 }, { u: 0.03, type: 'carre', size: 0.23, n: 2 }, { u: -0.24, type: 'carre', size: 0.17, n: 1 }], jibs: 2 },
  { name: 'Frégate', len: 234, hull: 510, guns: 16, maxGuns: 21, crew: 170, speed: 161, turn: 0.8, cargo: 130, price: 13000, rank: 3, loot: 1800, resale: 2800, fem: true, raid: true, navy: true,
    note: "La meilleure allure pour sa puissance", width: 0.136, stern: 0.75, bow: 2.3, aft: -0.31, fore: 0.32, decks: 1, rig: [{ u: 0.28, type: 'carre', size: 0.22, n: 3 }, { u: 0.04, type: 'carre', size: 0.25, n: 3 }, { u: -0.25, type: 'carre', size: 0.19, n: 2 }], jibs: 3 },
  { name: 'Galion', len: 250, hull: 700, guns: 17, maxGuns: 24, crew: 230, speed: 140, turn: 0.66, cargo: 280, price: 20000, rank: 3.4, loot: 2700, resale: 4300, trade: true,
    note: 'Château à la poupe, coque épaisse, cale immense', width: 0.166, stern: 0.88, bow: 2.8, aft: -0.2, aft2: -0.34, fore: 0.28, decks: 2, gilt: true, sail: ['#b5a071', '#f0dfb2'], rig: [{ u: 0.29, type: 'carre', size: 0.2, n: 2 }, { u: 0.05, type: 'carre', size: 0.26, n: 2 }, { u: -0.2, type: 'latine', size: 0.22 }, { u: -0.37, type: 'latine', size: 0.15 }], jibs: 1 },
  { name: 'Vaisseau de ligne', len: 286, hull: 920, guns: 24, maxGuns: 32, crew: 320, speed: 143, turn: 0.62, cargo: 200, price: 34000, rank: 4, loot: 3800, resale: 7000, raid: true, navy: true,
    note: 'Deux ponts de canons', width: 0.15, stern: 0.8, bow: 2.7, aft: -0.27, aft2: -0.4, fore: 0.31, decks: 2, rig: [{ u: 0.28, type: 'carre', size: 0.22, n: 3 }, { u: 0.04, type: 'carre', size: 0.26, n: 3 }, { u: -0.25, type: 'carre', size: 0.19, n: 2 }], jibs: 3 },
  { name: 'Vaisseau amiral', len: 326, hull: 1280, guns: 32, maxGuns: 42, crew: 450, speed: 142, turn: 0.56, cargo: 240, price: 60000, rank: 4.7, loot: 5500, resale: 12000, raid: true,
    note: 'Trois ponts, doré à la feuille : rien de plus puissant', width: 0.156, stern: 0.84, bow: 2.9, aft: -0.23, aft2: -0.36, fore: 0.3, decks: 3, gilt: true, rig: [{ u: 0.29, type: 'carre', size: 0.22, n: 3 }, { u: 0.06, type: 'carre', size: 0.27, n: 3 }, { u: -0.2, type: 'carre', size: 0.21, n: 3 }, { u: -0.4, type: 'latine', size: 0.15 }], jibs: 3 },
];
// Plus grand navire vendu, selon l'importance du port
const PORT_STOCK = [0, 3, 6, 9, 11];
const KEEP_STEPS = 2; // une prise gardée dépasse votre navire de deux rangs au plus
const START_CREW = 15;
const START_GOLD = 100;

// --- Rencontres ---
const MAX_SHIPS = 6;        // navires présents autour du joueur
const PIRATE_SHARE = 0.18;  // part de pirates près du départ...
const PIRATE_EXTRA = 0.22;  // ...et ce qui s'y ajoute au plus loin
const MAX_HUNTERS = 1;      // ennemis qui peuvent chasser le joueur en même temps
const RESPITE = 75;         // secondes de répit entre deux poursuites
const SIGHT = 800;          // portée de vue des ennemis, de jour et par temps clair

// --- Canons ---
const BALL_SPEED = 390;     // plus c'est bas, plus il faut anticiper
const BALL_RANGE = 510;
const ENEMY_DAMAGE = 0.6;   // les boulets reçus par le joueur font moins mal
const DUEL_DAMAGE = 0.75;  // entre capitaines, un combat dure un peu
const AIM_ARC = 0.5;        // débattement des canons autour du travers, en radians
const RELOAD = 3.6;
// hull : dégâts à la coque, sails : dégâts aux voiles, men : chance de tuer un homme
const AMMO = [
  { name: 'Boulet',    hint: 'perce la coque',     hull: 7,   sails: 0.004, men: 0.25, range: 1 },
  { name: 'Chaîne',    hint: 'déchire les voiles', hull: 1.5, sails: 0.075, men: 0.1,  range: 0.82 },
  { name: 'Mitraille', hint: "fauche l'équipage",  hull: 1,   sails: 0.012, men: 0.85, range: 0.62 },
];

// --- Équipage ---
const RECRUIT_PRICE = 15;
const VOLUNTEERS = 10;      // équipage minimum, complété gratuitement au port
const REPAIR_PRICE = 1.2;   // par point de coque
const MAX_LEVEL = 10;
const trainPrice = (crew, level) => crew * 12 * level;
const gunPrice = (tier) => Math.round(120 + SHIPS[tier].rank * 150);
const levelOf = (xp) => Math.min(MAX_LEVEL, 1 + Math.floor(Math.sqrt(xp / 30)));
const xpFor = (level) => 30 * (level - 1) ** 2;
const power = (level) => 1 + 0.18 * (level - 1);

// --- Abordage ---
const MELEE_RATE = 0.06;    // vitesse des pertes
const CHOOSE_TIME = 3;      // secondes pour répondre à l'ennemi
const EFFECT_TIME = 2.4;    // durée d'un ordre
// Chaque ordre en bat un autre : la salve fauche la charge, la charge enfonce la garde, la garde encaisse la salve
const ORDERS = { salve: { beats: 'charge' }, charge: { beats: 'garde' }, garde: { beats: 'salve' } };
const INTENTS = { salve: "L'ennemi épaule ses mousquets", charge: "L'ennemi va charger", garde: "L'ennemi resserre les rangs" };

// --- Officiers ---
const OFFICERS = [
  { id: 'canonnier',   name: 'Maître canonnier', effect: 'Recharge 20 % plus vite, tirs plus groupés', price: 700 },
  { id: 'chirurgien',  name: 'Chirurgien',       effect: "Sauve un tiers des blessés à l'abordage",    price: 600 },
  { id: 'charpentier', name: 'Charpentier',      effect: 'Répare plus vite et bien mieux en mer',      price: 500 },
  { id: 'navigateur',  name: 'Navigateur',       effect: 'Remonte mieux au vent, 5 % plus rapide',     price: 800 },
];

// --- Commerce ---
const GOODS = [
  { id: 'rhum',   name: 'Rhum',   base: 13 },
  { id: 'sucre',  name: 'Sucre',  base: 9 },
  { id: 'epices', name: 'Épices', base: 26 },
];
const BUY_MARKUP = 1.2;
const MARKET_STEP = 0.008;  // chaque tonneau vendu fait baisser le prix d'autant

// --- Vivres ---
const START_FOOD = 8;       // tonneaux, ils prennent de la place en cale
const FOOD_PRICE = 6;       // le tonneau
const FREE_FOOD = 3;        // donnés au port quand la cale est vide, pour ne jamais être bloqué
const STARVE_TIME = 18;     // sans vivres, un homme perdu toutes les n secondes
const HUNGER = 0.75;        // force des hommes affamés au combat
const foodRate = (crew) => crew ** 0.6 / 300; // tonneaux par seconde : 8 tonneaux tiennent 8 min à 15 hommes

// --- Marine royale ---
const WANTED = [15, 40, 90, 170, 300]; // seuils des cinq niveaux de recherche
const BRIBE_PRICE = 8;                 // par point de mauvaise réputation
const TREASURE_PRICE = 350;

// port = importance du port, de 1 à 4 (absent : île déserte), bare = île rocheuse
const ISLANDS = [
  { name: 'Port-Ratafia',       x: 1800,  y: 13400, r: 330, port: 1 },
  { name: 'Île aux Crabes',     x: 4000,  y: 14700, r: 220 },
  { name: 'Anse-au-Rhum',       x: 5000,  y: 12000, r: 320, port: 1 },
  { name: 'Tortue-Édentée',     x: 1800,  y: 10200, r: 270 },
  { name: 'Fort-Sardine',       x: 7800,  y: 14000, r: 360, port: 2 },
  { name: 'Îlot du Pendu',      x: 7000,  y: 10400, r: 200 },
  { name: 'Santa-Carambola',    x: 3400,  y: 7400,  r: 370, port: 2 },
  { name: 'Les Trois Dents',    x: 10400, y: 11600, r: 260 },
  { name: 'Port-Mistral',       x: 8600,  y: 8000,  r: 390, port: 3 },
  { name: 'Cap-Brûlé',          x: 13400, y: 13200, r: 350, port: 3 },
  { name: 'Île Sans Nom',       x: 5800,  y: 5000,  r: 270 },
  { name: 'Havre-Noir',         x: 2400,  y: 3000,  r: 350, port: 3 },
  { name: 'Baie des Soupirs',   x: 12600, y: 8800,  r: 240 },
  { name: 'Roche-Couronne',     x: 9400,  y: 3400,  r: 400, port: 4 },
  { name: 'Récif du Borgne',    x: 12400, y: 5400,  r: 200 },
  { name: "L'Enclume",          x: 14400, y: 1800,  r: 290, bare: true },
  { name: 'La Boucanière',      x: 11000, y: 14600, r: 340, port: 2 },
  { name: 'Saint-Brendan',      x: 14600, y: 7200,  r: 370, port: 4 },
  { name: 'Île du Cambusier',   x: 5900,  y: 14700, r: 180 },
  { name: 'Les Deux Sœurs',     x: 5900,  y: 8600,  r: 230 },
  { name: 'Pointe-aux-Fous',    x: 1000,  y: 8300,  r: 210 },
  { name: 'Caye Morte',         x: 1100,  y: 5400,  r: 190 },
  { name: 'Île du Sextant',     x: 4400,  y: 1300,  r: 240 },
  { name: 'Le Chaudron',        x: 7000,  y: 1600,  r: 220, bare: true },
  { name: 'Mangrove-Grise',     x: 7900,  y: 5800,  r: 210 },
  { name: 'Île aux Cabris',     x: 10900, y: 7000,  r: 230 },
  { name: 'Banc des Noyés',     x: 14900, y: 10700, r: 220 },
  { name: 'La Galoche',         x: 11700, y: 1500,  r: 250 },
  { name: 'Île du Guetteur',    x: 14900, y: 4500,  r: 210, bare: true },
  { name: 'Caye aux Tortues',   x: 3500,  y: 9700,  r: 170 },
];

const BOSS = { name: 'La Veuve Noire', x: 13500, y: 2700, tier: 10, guns: 28, crew: 240, level: 8, loot: 25000 };

// --- Océan commun ---
const TICK = 0.05;          // pas de la simulation, en secondes
const MAX_NPC = 90;         // navires non joueurs, en tout
const SHIELD = 20;          // secondes de protection en quittant un port
const CALM = 10;            // dans une rade, on est intouchable si l'on n'a pas tiré depuis n secondes
const CRATE_LIFE = 90;      // secondes avant qu'une caisse coule
const GOLD_LOST = 0.5;      // part de la bourse perdue dans un naufrage
const BOSS_RETURN = 900;    // secondes avant le retour de La Veuve Noire
const PRIZE_TIME = 25;      // secondes pour décider du sort d'une prise
const VIEW = 2600;          // ce qu'un capitaine reçoit de la mer autour de lui
const FIRST_PORTS = [0, 2, 4]; // rangs dans ISLANDS ; ports francs, impossibles à conquérir
const VERSION = 2;          // à augmenter quand les messages entre page et serveur changent

// --- Convoi au trésor ---
const CONVOY_EVERY = 900;   // secondes entre deux convois
const CONVOY_NOTICE = 60;   // annoncé à l'avance
const CONVOY_LOOT = 8000;

// --- Tête du meilleur capitaine ---
const KING_PLUNDER = 1500;  // butin amassé pour être mis à prix
const KING_REST = 1200;     // secondes de répit après avoir été vaincu
const kingPrice = (plunder) => Math.round(clamp(plunder * 0.1, 300, 5000));

// --- Vengeance ---
const REVENGE_TIME = 600;
const REVENGE_SHARE = 0.5;  // part de l'or perdu que l'on peut reprendre

// --- Forts ---
const fortHull = (isl) => 350 + isl.port * 150;
const FORT_RANGE = 620;
const FORT_OPEN = 90;       // secondes pour planter son pavillon quand le fort est tombé
const FORT_REST = 120;      // un fort conquis est intouchable quelque temps
const MAX_FORTS = 3;        // par capitaine
const TAX = 0.1;            // part des échanges versée au maître du port
const COFFER = 3000;        // contenu maximal de la caisse

// --- Avaries --- (chances par boulet reçu, pour un cotre)
const LEAK_CHANCE = 0.07;
const FIRE_CHANCE = 0.04;
const MAST_CHANCE = 0.09;   // par chaîne, quand les voiles sont déjà abîmées

// --- Matelots connus par leur nom ---
const MAX_HANDS = 6;
const HAND_PRICE = 180;
const HAND_WINS = [0, 4, 12]; // victoires pour chaque grade
const GRADES = ['matelot', 'quartier-maître', 'maître'];
const TALENTS = {
  gabier: { name: 'gabier', effect: 'navire plus rapide', value: 0.02 },
  pointeur: { name: 'pointeur', effect: 'tirs plus groupés', value: 0.07 },
  bretteur: { name: 'bretteur', effect: "plus fort à l'abordage", value: 0.04 },
  calfat: { name: 'calfat', effect: 'répare plus vite les avaries', value: 0.15 },
  vigie: { name: 'vigie', effect: 'reconnaît les navires de plus loin', value: 0.3 },
  coq: { name: 'coq', effect: 'fait durer les vivres', value: 0.06 },
};
const FIRST_NAMES = ['Yann', 'Gaspard', 'Mathurin', 'Corentin', 'Jeanne', 'Louison', 'Barnabé', 'Perrine', 'Anselme', 'Guénolé', 'Margot', 'Tibère', 'Honoré', 'Maëlle', 'Firmin', 'Achille', 'Zélie', 'Côme'];
const NICKNAMES = ['le Borgne', 'Tête-de-Bois', 'Six-Doigts', 'la Tempête', 'Pied-Marin', 'Bois-sans-Soif', 'le Discret', "l'Anguille", 'Cœur-Sec', 'la Mouette', 'Trompe-la-Mort', 'Vent-Debout', 'Main-Froide', 'Casse-Noix', 'la Chance', 'Gueule-de-Raie'];

// --- Décor du navire ---
const STYLES = {
  flag: { name: 'Pavillon', price: 0, options: [['Rouge', '#a3291f'], ['Noir', '#111114'], ['Bleu', '#234f9c'], ['Vert', '#1f6b43'], ['Or', '#c8922c'], ['Violet', '#6a3a8c'], ['Blanc', '#e6e0d0'], ['Turquoise', '#1f8a8c']] },
  emblem: { name: 'Emblème', price: 0, options: [['Crâne'], ['Croix'], ['Étoile'], ['Sabres croisés'], ['Cœur'], ['Sans emblème']] },
  sails: { name: 'Voiles', price: 150, options: [['Écrues'], ['Noires', '#26262b', '#4d4c52'], ['Rouges', '#5f1a18', '#a5382f'], ['Bleues', '#1e3556', '#456c9c'], ['Vertes', '#23452f', '#4c7d58'], ['Safran', '#a4661c', '#e0a045'], ['Violettes', '#3d2753', '#75519a']] },
  hull: { name: 'Coque', price: 250, options: [['Chêne'], ['Ébène', '#16110f', '#2e2420', '#4a3b32', '#a98a4a'], ['Rouge sang', '#34100e', '#64201a', '#8c382c', '#d9b25a'], ['Bleu nuit', '#121c30', '#25375a', '#3f5a86', '#d8cfae'], ['Vert bouteille', '#10231a', '#1f4332', '#386650', '#d8b45c'], ['Blanc cassé', '#8f8772', '#c9c0a6', '#e9e2cc', '#2f5a86']] },
  figure: { name: 'Figure de proue', price: 400, options: [['Aucune'], ['Sirène', '#d7b48a'], ['Lion doré', '#e0b04a'], ['Aigle', '#c9c4b6'], ['Dragon', '#4f9a5a']] },
};

// --- Mer vivante ---
const MAX_FINDS = 14;       // épaves et naufragés en même temps
const KRAKEN_ODDS = 0.0008; // toutes les 1,5 s, de nuit ou par gros temps seulement
const NAME_RULE = /[^\p{L}\p{N} '\-]/gu;

const PIRATE_NAMES = ['Barbe-Cuite', 'Anne la Balafre', 'Jacquot Sans-Dents', 'Le Baron Moisi', 'Marie Poudre', 'Gros-Louis', 'La Murène', "Crochet d'Étain", 'Le Curé', 'Rosalie Tempête'];

// --- Petits outils ---
const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const angleTo = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
const angleDiff = (a, b) => { // de b vers a, entre -PI et PI
  let d = (a - b) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
};
const fmt = (n) => Math.round(n).toLocaleString('fr-FR');
// Hasard reproductible, pour que le décor ne change pas d'une partie à l'autre
const hash = (a, b = 0) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};

ISLANDS.forEach((isl, i) => { isl.id = i; isl.seed = hash(i + 1) * 10; });
const PORTS = ISLANDS.filter((i) => i.port !== undefined);
const DESERTS = ISLANDS.filter((i) => i.port === undefined);
const officerAt = (isl) => OFFICERS[PORTS.indexOf(isl) % OFFICERS.length];

// Distance du centre au rivage dans une direction donnée
const shore = (isl, a) => isl.r * (1 + 0.15 * Math.sin(2 * a + isl.seed) + 0.1 * Math.sin(3 * a + 2 * isl.seed)
  + 0.045 * Math.sin(5 * a + 3 * isl.seed) + 0.02 * Math.sin(11 * a + isl.seed) + 0.012 * Math.sin(19 * a));

// Le ponton est tourné vers le centre de la carte
const dockAngle = (isl) => Math.atan2(WORLD / 2 - isl.y, WORLD / 2 - isl.x);

// 0 près du port de départ, 1 dans le coin opposé
const danger = (x, y) => clamp(Math.hypot(x - START.x, y - START.y) / 16400, 0, 1);

const DIRECTIONS = ["à l'est", 'au sud-est', 'au sud', 'au sud-ouest', "à l'ouest", 'au nord-ouest', 'au nord', 'au nord-est'];
const directionName = (a) => DIRECTIONS[((Math.round(a / (TAU / 8)) % 8) + 8) % 8];
