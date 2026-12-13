'use strict';
// Musique, chœur et voix de l'équipage. Rien n'est enregistré : tout est synthétisé.

// Une mélodie est une suite de [note MIDI, durée] ; chords donne un accord par mesure.
const MINOR = [0, 3, 7];
const MAJOR = [0, 4, 7];
const TUNES = {
  mer: { // air lent, original
    unit: 0.62, bar: 3, rest: 14, drum: [], lead: 'concertina', level: 0.8,
    notes: [[62, 2], [65, 1], [69, 2], [67, 1], [65, 2], [64, 1], [62, 3], [60, 2], [64, 1], [67, 2], [65, 1], [64, 3], [64, 3],
      [62, 2], [65, 1], [69, 2], [71, 1], [72, 2], [71, 1], [69, 3], [67, 2], [65, 1], [64, 1], [62, 1], [60, 1], [62, 3], [62, 3],
      [74, 2], [72, 1], [69, 3], [72, 2], [71, 1], [67, 3], [69, 1], [71, 1], [72, 1], [69, 2], [65, 1], [67, 1], [65, 1], [64, 1], [62, 3]],
    chords: [[50, MINOR], [50, MINOR], [53, MAJOR], [50, MINOR], [48, MAJOR], [48, MAJOR], [45, MINOR], [45, MINOR],
      [50, MINOR], [50, MINOR], [48, MAJOR], [45, MINOR], [48, MAJOR], [48, MAJOR], [50, MINOR], [50, MINOR],
      [50, MINOR], [53, MAJOR], [48, MAJOR], [55, MAJOR], [45, MINOR], [53, MAJOR], [48, MAJOR], [50, MINOR]],
  },
  combat: { // original
    unit: 0.42, bar: 4, rest: 0, drum: [0, 0.75, 1.5, 2, 2.75, 3.5], lead: 'violon', level: 0.85,
    notes: [[62, 0.5], [62, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [64, 0.5], [65, 0.5], [62, 0.5],
      [60, 0.5], [60, 0.5], [67, 0.5], [65, 0.5], [64, 0.5], [62, 0.5], [64, 0.5], [60, 0.5],
      [62, 0.5], [62, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [64, 0.5], [65, 0.5], [62, 0.5],
      [69, 1], [70, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [64, 1],
      [74, 1], [72, 0.5], [70, 0.5], [69, 1], [65, 1], [72, 1], [70, 0.5], [69, 0.5], [67, 1], [64, 1],
      [70, 0.5], [69, 0.5], [67, 0.5], [65, 0.5], [64, 0.5], [61, 0.5], [64, 0.5], [67, 0.5], [62, 2], [62, 1], [62, 1]],
    chords: [[50, MINOR], [48, MAJOR], [50, MINOR], [45, MAJOR], [46, MAJOR], [48, MAJOR], [45, MAJOR], [50, MINOR]],
  },
  port: { // gigue, originale
    unit: 0.19, bar: 6, rest: 3, drum: [0, 2, 3, 5], lead: 'concertina', level: 0.7,
    notes: [[67, 1], [71, 1], [74, 1], [74, 1], [71, 1], [67, 1], [69, 1], [72, 1], [76, 1], [76, 2], [74, 1],
      [74, 1], [71, 1], [67, 1], [69, 1], [71, 1], [72, 1], [71, 2], [69, 1], [67, 3],
      [79, 2], [78, 1], [76, 1], [74, 1], [71, 1], [72, 1], [74, 1], [76, 1], [74, 2], [71, 1],
      [69, 1], [71, 1], [72, 1], [74, 1], [72, 1], [69, 1], [67, 3], [67, 3]],
    chords: [[43, MAJOR], [45, MINOR], [43, MAJOR], [43, MAJOR], [43, MAJOR], [48, MAJOR], [50, MAJOR], [43, MAJOR]],
  },
};

// --- Chansons : une syllabe par note ---

const DRUNK_VERSE = [[69, 0.5], [69, 0.25], [69, 0.25], [69, 0.5], [69, 0.25], [69, 0.25], [69, 0.5], [62, 0.5], [65, 0.5], [69, 0.5]];
const DRUNK_HO = [[69, 1.5], [69, 0.5], [69, 0.5], [62, 0.5], [65, 0.5], [69, 0.5]];
const DRUNK_END = [[72, 0.5], [69, 0.5], [67, 0.5], [64, 0.5], [62, 1], [62, 1]];
const down2 = (line) => line.map(([n, d]) => [{ 69: 67, 62: 60, 65: 64 }[n], d]);
const climb = (line) => [...line.slice(0, -4), [69, 0.5], [71, 0.5], [72, 0.5], [74, 0.5]];
const drunken = (line, text, end) => [[line, text], [down2(line), text], [climb(line), text], [DRUNK_END, end]];

const SAIL = [[69, 1], [74, 2], [74, 1], [74, 2], [76, 1], [78, 2], [76, 1], [74, 3], [71, 2], [71, 1], [74, 3], [69, 5]];
const SAIL_HO = [[78, 1], [78, 3], [78, 2], [76, 1], [74, 2], [76, 1], [78, 3], [79, 3], [78, 3], [76, 6]];
const SAIL_END = [[78, 3], [78, 2], [76, 1], [74, 2], [71, 1], [69, 2], [69, 1], [71, 2], [74, 1], [76, 2], [73, 1], [74, 5]];
const DAWN = 'dès le le ver du jour';

const SONGS = [
  { // air traditionnel « Drunken Sailor », paroles écrites pour le jeu
    title: 'Le matelot qui a bu', unit: 0.56, bar: 2, pickup: 0, drum: [0, 1, 1.5],
    lines: [
      ...drunken(DRUNK_VERSE, "Qu'est c'qu'on fait d'un ma te lot qui a bu", DAWN),
      ...drunken(DRUNK_HO, 'Ho ! hisse et haut les voiles', DAWN),
      ...drunken(DRUNK_VERSE, "On l'en ferme dans la cale a vec les rats", DAWN),
      ...drunken(DRUNK_HO, 'Ho ! hisse et haut les voiles', DAWN),
      ...drunken(DRUNK_VERSE, 'On lui fait bri quer tout le grand pont seul', DAWN),
      ...drunken(DRUNK_HO, 'Ho ! hisse et haut les voiles', DAWN),
    ],
    chords: [[50, MINOR], [50, MINOR], [48, MAJOR], [48, MAJOR], [50, MINOR], [50, MINOR], [48, MAJOR], [50, MINOR]],
  },
  { // paroles et musique originales
    title: 'La Veuve Noire', unit: 0.21, bar: 6, pickup: 1, drum: [0, 3, 5],
    lines: [
      [SAIL, "Nous é tions quinze à bord quand le vent s'est le vé"],
      [SAIL, 'Le ca non gron dait fort sous la lune en co lère'],
      [SAIL_HO, "Et ho ! hisse ! ti rez les gars c'est pour le"],
      [SAIL_END, 'rhum ! La Veuve nous at tend et nous on rentre au port'],
      [SAIL, 'Le coq a fait la soupe a vec un vieux sou lier'],
      [SAIL, "Le mousse en a re pris il n'a plus ja mais faim"],
      [SAIL_HO, "Et ho ! hisse ! ti rez les gars c'est pour le"],
      [SAIL_END, 'rhum ! La Veuve nous at tend et nous on rentre au port'],
    ],
    chords: [[50, MAJOR], [50, MAJOR], [43, MAJOR], [50, MAJOR], [50, MAJOR], [50, MAJOR], [43, MAJOR], [50, MAJOR], [50, MAJOR], [50, MAJOR], [43, MAJOR], [45, MAJOR], [50, MAJOR], [50, MAJOR], [45, MAJOR], [50, MAJOR]],
  },
];

// Formants (Hz) des voyelles d'une voix d'homme
const VOWELS = {
  a: [700, 1200, 2500], o: [420, 780, 2400], on: [480, 850, 2300], an: [620, 980, 2400], in: [560, 1550, 2450],
  ou: [310, 720, 2250], u: [290, 1750, 2200], i: [290, 2150, 2900], 'é': [390, 1950, 2600], 'è': [540, 1750, 2500], e: [460, 1350, 2350],
};
function vowelOf(syllable) {
  const s = syllable.toLowerCase();
  const rules = [[/oi/, 'a'], [/eu|œu/, 'e'], [/ou/, 'ou'], [/eau|au/, 'o'], [/o[nm](?![aeiouyé])/, 'on'], [/[ae][nm](?![aeiouyé])/, 'an'], [/i[nm](?![aeiouyé])|un/, 'in'],
    [/ai|è|ê|est|ec/, 'è'], [/é|er$|ez$|et$|es$/, 'é'], [/o|hum/, 'o'], [/[aà]/, 'a'], [/[iy]/, 'i'], [/u/, 'u']];
  return (rules.find(([r]) => r.test(s)) || [0, 'e'])[1];
}

const Music = {
  track: null,     // { name, gain, next, queue... }
  song: null,
  songTimer: 100,  // l'équipage entonne un chant de temps en temps
  wanted: 0,       // secondes restantes d'ambiance de combat
  captions: [],
  bus: null, voices: null, reverb: null,

  setup() { // appelé quand Sound a créé son contexte
    const { ctx } = Sound;
    this.bus = ctx.createGain();
    this.voices = ctx.createGain();
    this.reverb = ctx.createConvolver();
    const n = Math.floor(ctx.sampleRate * 1.8);
    const impulse = ctx.createBuffer(2, n, ctx.sampleRate);
    for (const c of [0, 1]) { const d = impulse.getChannelData(c); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    this.reverb.buffer = impulse;
    const wet = ctx.createGain();
    wet.gain.value = 0.22;
    for (const node of [this.bus, this.voices]) { node.connect(Sound.master); node.connect(this.reverb); }
    this.reverb.connect(wet).connect(Sound.master);
    this.applyVolumes();
  },

  applyVolumes() {
    if (!Sound.ctx) return;
    const t = Sound.ctx.currentTime;
    Sound.out.gain.setTargetAtTime(Sound.muted ? 0 : Sound.volume.effets, t, 0.05);
    this.bus.gain.setTargetAtTime(Sound.muted ? 0 : Sound.volume.musique, t, 0.05);
    this.voices.gain.setTargetAtTime(Sound.muted ? 0 : Sound.volume.voix, t, 0.05);
    Ambience.bus.gain.setTargetAtTime(Sound.muted ? 0 : Sound.volume.ambiance, t, 0.05);
  },

  // --- Instruments ---

  note(kind, midi, t, duration, volume, out) {
    const { ctx } = Sound;
    const f = 440 * 2 ** ((midi - 69) / 12);
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.connect(gain).connect(out);
    const long = kind === 'concertina' || kind === 'violon';
    const end = long ? t + duration * 0.96 : t + Math.min(1.6, duration + 0.7);
    gain.gain.setValueAtTime(0, t);
    if (long) {
      const attack = Math.min(kind === 'violon' ? 0.05 : 0.03, duration / 3);
      gain.gain.linearRampToValueAtTime(volume, t + attack);
      gain.gain.setValueAtTime(volume, Math.max(t + attack, end - 0.05));
      gain.gain.linearRampToValueAtTime(0, end);
      filter.frequency.value = kind === 'violon' ? 2600 : 1900;
    } else {
      gain.gain.linearRampToValueAtTime(volume, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0008, end);
      filter.frequency.setValueAtTime(kind === 'basse' ? 600 : 2800, t);
      filter.frequency.exponentialRampToValueAtTime(kind === 'basse' ? 250 : 700, end);
    }
    const layers = { concertina: [['square', -5, 0.32], ['sawtooth', 6, 0.4]], violon: [['sawtooth', 0, 0.6]], corde: [['triangle', 0, 1], ['sawtooth', 4, 0.22]], basse: [['triangle', 0, 1]] }[kind];
    for (const [type, detune, level] of layers) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = type;
      osc.frequency.value = f;
      osc.detune.value = detune;
      g.gain.value = level;
      osc.connect(g).connect(filter);
      if (kind === 'violon' && duration > 0.3) this.vibrato(osc, 5.6, 12, t + 0.12, end);
      osc.start(t);
      osc.stop(end + 0.02);
    }
  },

  vibrato(osc, rate, cents, t, end) {
    if (t >= end) return;
    const lfo = Sound.ctx.createOscillator();
    const depth = Sound.ctx.createGain();
    lfo.frequency.value = rate;
    depth.gain.value = cents;
    lfo.connect(depth).connect(osc.detune);
    lfo.start(t);
    lfo.stop(end);
  },

  drum(t, strong, out) {
    const { ctx } = Sound;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.frequency.setValueAtTime(strong ? 120 : 165, t);
    osc.frequency.exponentialRampToValueAtTime(strong ? 52 : 90, t + 0.14);
    g.gain.setValueAtTime(strong ? 0.42 : 0.17, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (strong ? 0.28 : 0.14));
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + 0.3);
  },

  // Quelques gaillards à l'unisson : une source riche passée dans les résonances de la voyelle
  sing(syllable, midi, t, duration, volume, out) {
    const { ctx } = Sound;
    const formants = VOWELS[vowelOf(syllable)];
    const end = t + duration * 0.97;
    const body = ctx.createGain();
    const attack = Math.min(0.06, duration * 0.3);
    body.gain.setValueAtTime(0, t);
    body.gain.linearRampToValueAtTime(volume, t + attack);
    body.gain.setValueAtTime(volume * 0.9, Math.max(t + attack, end - 0.06));
    body.gain.linearRampToValueAtTime(0, end);
    body.connect(out);
    const source = ctx.createGain();
    formants.forEach((f, i) => {
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();
      filter.type = 'bandpass';
      filter.frequency.value = f;
      filter.Q.value = [7, 9, 10][i];
      g.gain.value = [1.5, 1, 0.45][i];
      source.connect(filter).connect(g).connect(body);
    });
    const f0 = 440 * 2 ** ((midi - 69) / 12);
    for (const [octave, detune, late] of [[1, -11, 0], [1, 9, 0.018], [1, 2, 0.03], [0.5, -4, 0.012]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f0 * octave * 0.97, t); // la voix glisse vers la note
      osc.frequency.linearRampToValueAtTime(f0 * octave, t + 0.07);
      osc.detune.value = detune + rand(-4, 4);
      g.gain.value = octave === 1 ? 0.3 : 0.22;
      osc.connect(g).connect(source);
      this.vibrato(osc, rand(4.6, 5.6), 14, t + 0.15, end);
      osc.start(t + Math.min(late, duration * 0.1));
      osc.stop(end);
    }
    // Attaque de la consonne
    const c = syllable.toLowerCase()[0];
    const hiss = { s: 5200, c: 3200, f: 4200, j: 2600, v: 2200, t: 3600, d: 1800, p: 1200, b: 700, q: 2100, g: 1300, r: 1500, h: 1600 }[c];
    if (!hiss) return;
    const src = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const g = ctx.createGain();
    const length = 'sfcjvr'.includes(c) ? 0.07 : 0.025;
    src.buffer = Sound.noise;
    filter.type = 'bandpass';
    filter.frequency.value = hiss;
    g.gain.setValueAtTime(volume * 0.3, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + length);
    src.connect(filter).connect(g).connect(out);
    src.start(t, Math.random() * 0.5, length);
  },

  // Cri de groupe : « ho », « hourra »...
  shout(syllables, volume = 0.5) {
    if (!Sound.ctx || Sound.muted) return;
    let t = Sound.ctx.currentTime + 0.02;
    for (const [s, midi, d] of syllables) { this.sing(s, midi, t, d, volume, this.voices); t += d; }
  },

  // --- Partition ---

  // Aplatit un air en événements triés, en secondes depuis le début
  score(name) {
    if (this.scores[name]) return this.scores[name];
    const song = name.startsWith('chant') ? SONGS[Number(name.slice(5))] : null;
    const tune = song || TUNES[name];
    const events = [];
    const u = tune.unit;
    let at = 0;
    if (song) {
      at = song.bar - song.pickup; // une mesure d'introduction, moins la levée
      for (const [notes, text] of song.lines) {
        const words = text.split(' ').filter((w) => w !== '!');
        const readable = this.readable(text);
        const start = at;
        notes.forEach(([midi, d], i) => {
          events.push({ t: at * u, kind: 'sing', syllable: words[i] || 'ho', midi: midi - 12, d: d * u });
          events.push({ t: at * u, kind: 'concertina', midi, d: d * u, v: 0.035 });
          at += d;
        });
        events.push({ t: start * u, kind: 'caption', text: readable, d: (at - start) * u });
      }
    } else {
      for (const [midi, d] of tune.notes) {
        events.push({ t: at * u, kind: tune.lead, midi, d: d * u, v: tune.lead === 'violon' ? 0.085 : 0.075 });
        at += d;
      }
    }
    const bars = Math.ceil(at / tune.bar);
    for (let b = 0; b < bars; b++) {
      const [root, shape] = tune.chords[(song ? Math.max(0, b - 1) : b) % tune.chords.length];
      const t = b * tune.bar * u;
      events.push({ t, kind: 'basse', midi: root, d: tune.bar * u * 0.6, v: 0.26 });
      const strums = tune.bar === 6 ? [1, 2, 4, 5] : tune.bar === 3 ? [1, 2] : tune.bar === 4 ? [1, 2, 3] : [0.5, 1, 1.5];
      strums.forEach((s) => shape.forEach((n, i) => events.push({ t: t + s * u + i * 0.012, kind: 'corde', midi: root + 12 + n, d: 0.35, v: 0.045 })));
      tune.drum.forEach((s, i) => events.push({ t: t + s * u, kind: 'drum', strong: i === 0 }));
    }
    events.sort((a, b) => a.t - b.t);
    const length = bars * tune.bar * u;
    return (this.scores[name] = { events, length, rest: song ? 0 : tune.rest, level: song ? 1 : tune.level });
  },
  scores: {},

  readable(text) { // recolle les syllabes pour le sous-titre
    const joins = [["Qu'est c'qu'on", "Qu'est-c'qu'on"], ['ma te lot', 'matelot'], ['le le ver', 'le lever'], ["l'en ferme", "l'enferme"], ['a vec', 'avec'], ['bri quer', 'briquer'],
      ['é tions', 'étions'], ['le vé', 'levé'], ['ca non gron dait', 'canon grondait'], ['co lère', 'colère'], ['ti rez', 'tirez'], ['at tend', 'attend'], ['sou lier', 'soulier'], ['re pris', 'repris'], ['ja mais', 'jamais']];
    return joins.reduce((s, [a, b]) => s.replace(a, b), text);
  },

  emit(e, t, out) {
    if (e.kind === 'sing') this.sing(e.syllable, e.midi, t, e.d, 0.34, out.voice);
    else if (e.kind === 'drum') this.drum(t, e.strong, out.music);
    else if (e.kind === 'caption') this.captions.push({ from: t, to: t + e.d, text: e.text });
    else this.note(e.kind, e.midi, t, e.d, e.v, out.music);
  },

  play(name) {
    if (this.track && this.track.name === name) return;
    const { ctx } = Sound;
    this.stop();
    if (!name) return;
    const score = this.score(name);
    const music = ctx.createGain();
    const voice = ctx.createGain();
    music.gain.value = score.level;
    music.connect(this.bus);
    voice.connect(this.voices);
    this.track = { name, score, out: { music, voice }, start: ctx.currentTime + 0.35, index: 0 };
  },

  stop() {
    if (!this.track) return;
    const t = Sound.ctx.currentTime;
    const { music, voice } = this.track.out;
    for (const g of [music, voice]) {
      g.gain.setTargetAtTime(0, t, 0.25);
      setTimeout(() => g.disconnect(), 2500);
    }
    this.captions = [];
    this.track = null;
  },

  startSong(index = Math.floor(Math.random() * SONGS.length)) {
    if (!Sound.ctx || this.song) return false;
    this.song = `chant${index}`;
    return true;
  },

  // Choisit l'air selon la situation et programme les notes un peu en avance
  update(dt) {
    const { ctx } = Sound;
    if (!ctx || ctx.state !== 'running') return;
    const p = G.player;
    const fight = G.mode === 'board' || (G.mode === 'sea' && (G.ships.some((s) => s.hunting) || p.sinceHit < 6 || p.reload.some((r) => r > 0)));
    this.wanted = fight ? 7 : Math.max(0, this.wanted - dt);
    if (this.wanted > 0) this.song = null; // plus personne ne chante quand ça tire
    else if (G.mode === 'sea') {
      this.songTimer -= dt;
      if (this.songTimer <= 0 && G.food > 0) { this.songTimer = rand(210, 330); this.startSong(); }
    }
    if (G.mode === 'port') this.song = null;
    this.play(G.mode === 'menu' ? null : G.mode === 'port' ? 'port' : this.wanted > 0 ? 'combat' : this.song || 'mer');

    const k = this.track;
    if (k) {
      const horizon = ctx.currentTime + 0.4;
      for (;;) {
        if (k.index >= k.score.events.length) {
          const end = k.start + k.score.length;
          if (this.song === k.name) { if (ctx.currentTime > end + 0.5) this.song = null; break; }
          if (horizon < end + k.score.rest) break;
          k.start = end + k.score.rest;
          k.index = 0;
        }
        const e = k.score.events[k.index];
        const t = k.start + e.t;
        if (t > horizon) break;
        // Après un ralentissement de la page, on saute les notes en retard au lieu de les jouer en rafale
        if (t > ctx.currentTime - 0.05) this.emit(e, Math.max(t, ctx.currentTime), k.out);
        k.index++;
      }
    }
    this.captions = this.captions.filter((c) => c.to > ctx.currentTime);
  },

  lyric() {
    const now = Sound.ctx ? Sound.ctx.currentTime : 0;
    const c = this.captions.find((o) => o.from <= now && o.to > now);
    return c ? `♪ ${c.text}` : '';
  },
};

// --- Voix de l'équipage ---
// Les mots passent par la synthèse vocale de l'appareil, quand une voix française y est installée.

const LINES = {
  feu: ['Feu !', 'Envoyez la bordée !', 'Feu à volonté !'],
  touche: ['On est touchés !', 'Une voie d\'eau !', 'Colmatez-moi ça !', 'Tenez bon, les gars !'],
  coule: ['Il coule ! Hourra !', 'Par le fond !', 'Encore un pour les crabes !'],
  abordage: ["À l'abordage !", 'Pas de quartier !', 'Sabre au clair !'],
  victoire: ['Le navire est à nous !', 'Hourra pour le capitaine !', 'À nous le butin !'],
  chasse: ['Voile hostile, capitaine !', 'Ils nous prennent en chasse !', 'Branle-bas de combat !'],
  port: ['Enfin la terre !', 'Je paie ma tournée !', 'Terre ! Terre !'],
  brume: ["On n'y voit plus rien.", 'Ouvrez l\'œil, la brume est traître.'],
  tempete: ['Réduisez la toile !', 'Accrochez-vous, ça va secouer !'],
  nuit: ['Allumez les fanaux.', 'Belle nuit pour un mauvais coup.'],
  faim: ["Capitaine, on n'a presque plus rien à manger.", 'La cambuse est presque vide.', 'Il ne reste que des biscuits, et ils bougent.'],
  famine: ["On crève de faim, capitaine !", "J'ai mangé ma ceinture.", 'Du pain, ou on débarque !'],
  tresor: ['De l\'or ! De l\'or !', 'Le vieux ne mentait pas !'],
  mat: ['Gare dessous, le mât tombe !', 'Coupez les haubans, vite !'],
  incendie: ['Au feu ! Les seaux !', 'Ça brûle ! Écartez la poudre !'],
  voiedeau: ['Voie d\'eau ! Aux pompes !', 'La mer rentre, capitaine !'],
  deuil: ['Il chantait faux, mais il va nous manquer.', 'Que la mer lui soit douce.', 'Chapeau bas, les gars.'],
  convoi: ['Un galion plein d\'or, capitaine !', 'On va le laisser passer, celui-là ?'],
  kraken: ['Par tous les diables, des tentacules !', 'La bête ! C\'est la bête !'],
  naufrage: ['Un homme à la mer ! Hissez-le !', 'Donnez-lui du rhum, il revient de loin.'],
  libre: ['Beau temps pour naviguer, capitaine.', 'Quelqu\'un a vu ma jambe de bois ?', 'Ma mère voulait que je sois boulanger.', 'Le perroquet a encore insulté le coq.',
    'J\'ai connu une sirène, une fois. Enfin, un lamantin.', 'Le vent tourne, capitaine.', 'On est payés quand, déjà ?', 'Qui a fini le rhum ?'],
};

const Crew = {
  gap: 0, idle: 50, text: '', until: 0, voices: null, wasNight: false, wasHunted: false,

  findVoices() { // seulement des voix installées sur l'appareil : rien n'est envoyé sur Internet
    if (!window.speechSynthesis) return [];
    const local = speechSynthesis.getVoices().filter((v) => v.localService && v.lang.toLowerCase().startsWith('fr'));
    const men = local.filter((v) => /paul|claude|henri|thomas|guillaume|nicolas|jacques|daniel|male/i.test(v.name));
    return men.length ? men : local;
  },

  // urgent : passe devant le délai entre deux répliques
  say(kind, urgent = false) {
    if (this.gap > 0 && !urgent) return;
    const line = pick(LINES[kind]);
    const sailor = G.hands.length && Math.random() < 0.5 ? `${pick(G.hands).name} : ` : ''; // ceux qu'on connaît par leur nom
    this.gap = 7;
    this.text = `${sailor}« ${line} »`;
    this.until = G.time + 3.2;
    if (Sound.muted || Sound.volume.voix === 0) return;
    if (['coule', 'victoire', 'tresor'].includes(kind)) Music.shout([['hou', 52, 0.22], ['ra', 59, 0.6]]);
    if (kind === 'abordage') Music.shout([['a', 55, 0.5], ['a', 57, 0.5]]);
    const voices = this.findVoices();
    if (!voices.length) { if (kind === 'feu') Music.shout([['feu', 55, 0.45]]); return; }
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(line);
    u.voice = pick(voices);
    u.lang = u.voice.lang;
    u.pitch = rand(0.35, 1);
    u.rate = rand(1, 1.2);
    u.volume = clamp(Sound.volume.voix, 0, 1);
    speechSynthesis.speak(u);
  },

  update(dt) {
    this.gap = Math.max(0, this.gap - dt);
    if (G.mode !== 'sea') return;
    const night = nightLevel() > 0.5;
    if (night && !this.wasNight) this.say('nuit');
    this.wasNight = night;
    const hunted = G.ships.some((s) => s.hunting);
    if (hunted && !this.wasHunted) this.say('chasse', true);
    this.wasHunted = hunted;
    this.idle -= dt;
    if (this.idle <= 0) {
      this.idle = rand(55, 110);
      if (!Music.song && Music.wanted <= 0) this.say(G.food <= 0 ? 'famine' : 'libre');
    }
  },

  caption() { return G.time < this.until ? this.text : Music.lyric(); },
};
