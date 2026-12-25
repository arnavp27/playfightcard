// The rules of both games, with no drawing or sound, so the balance script can run the same code.

export const VILLAIN_SLOTS = ['strength', 'speed', 'combat', 'power', 'magic', 'tech', 'intelligence'];
export const REROLLS = 2; // for each fight against a villain
export const BUILD_SLOTS = ['strength', 'speed', 'durability', 'regeneration', 'combat', 'magic', 'intelligence', 'x-gene', 'leadership', 'power', 'weapons', 'technology'];

const ALIAS = { tech: 'technology' };

/** Turn stats.json and characters.json into one list, keeping only characters that appear in both. */
export function buildRoster(characters, data) {
  const out = [];
  // Where the face is in pictures that have none marked. A hint only counts for the picture size it was made for,
  // so it stops applying by itself when that picture is replaced.
  const hint = (c) => { const f = (data.framing || {})[c.id]; return f && f[0] === c.w && f[1] === c.h ? f[2] : null; };
  for (const c of characters) {
    const extra = (c.role === 'villain' ? data.villains : data.heroes)[c.id];
    if (!extra || !c.image) continue;
    const stats = {};
    data.stats.forEach((k, i) => { stats[k] = extra.s[i]; });
    out.push({ id: c.id, name: c.name, role: c.role, src: c.image, w: c.w, h: c.h, face: c.face || hint(c), stats, field: extra.field, mash: extra.mash, threat: extra.threat, color: extra.color, win: extra.win, lose: extra.lose, fx: extra.fx || 'smash', nick: extra.nick || '', glow: extra.glow || extra.color, sig: extra.sig || 'blade' });
  }
  return out;
}

/** How exciting it is to roll somebody: judged by their best three stats. */
export const RARITY = [[90, 'LEGENDARY', '#FFC91F'], [84, 'EPIC', '#B25CFF'], [79, 'RARE', '#3FA9FF'], [0, 'UNDERDOG', '#B9B2A6']];
export const rarity = (who) => { const best = VILLAIN_SLOTS.map((k) => statOf(who, k)).sort((a, b) => b - a), v = (best[0] + best[1] + best[2]) / 3; return RARITY.findIndex(([min]) => Math.round(v) >= min); };

export const statOf = (who, slot) => who.stats[ALIAS[slot] || slot];

/** Your power: the average of what each hero is worth in the slot you gave them. */
export const average = (values) => Math.round(values.reduce((a, b) => a + b, 0) / values.length);

export const beats = (power, threat) => power >= threat;

/** Heroes who know each other hit harder together. need: how many of them it takes. */
export const TEAM_BONUS = 2;
export const TEAMS = [
  { name: 'AVENGERS', color: '#FFC91F', need: 2, ids: ['iron-man', 'captain-america', 'thor', 'hulk', 'black-widow', 'hawkeye'] },
  { name: 'X-MEN', color: '#FFD23A', need: 3, ids: ['wolverine', 'professor-x', 'cyclops', 'jean-grey', 'storm', 'beast', 'rogue', 'nightcrawler', 'gambit', 'iceman', 'colossus', 'x-23', 'quicksilver'] },
  { name: 'GUARDIANS', color: '#FF8A3A', need: 2, ids: ['star-lord', 'gamora', 'drax', 'rocket-raccoon', 'groot', 'nebula', 'mantis', 'yondu'] },
  { name: 'FANTASTIC FOUR', color: '#5AA6FF', need: 2, ids: ['mister-fantastic', 'invisible-woman', 'human-torch', 'the-thing'] },
  { name: 'WAKANDA', color: '#A97BFF', need: 2, ids: ['black-panther', 'shuri', 'okoye'] },
  { name: 'WEB WARRIORS', color: '#FF4B4B', need: 2, ids: ['spider-man', 'miles-morales'] },
  { name: 'ASGARD', color: '#8FD8FF', need: 2, ids: ['thor', 'valkyrie', 'odin', 'heimdall'] },
  { name: 'THUNDERBOLTS', color: '#FFB23A', need: 2, ids: ['yelena-belova', 'us-agent', 'red-guardian', 'winter-soldier', 'sentry'] },
  { name: 'SORCERERS', color: '#FF9A2E', need: 2, ids: ['doctor-strange', 'wong', 'ancient-one'] },
  { name: 'SMASH CLUB', color: '#7CFF5A', need: 2, ids: ['hulk', 'she-hulk', 'the-thing', 'korg'] },
  { name: 'BEST FRIENDS', color: '#FF5A5A', need: 2, ids: ['deadpool', 'wolverine'] },
  { name: 'X-FORCE', color: '#FF6A6A', need: 2, ids: ['deadpool', 'cable'] },
  { name: 'TINY TEAM', color: '#FF6A4A', need: 2, ids: ['ant-man', 'wasp'] },
  { name: 'ARMOR UP', color: '#8FE9FF', need: 2, ids: ['iron-man', 'war-machine'] },
  { name: 'NIGHT SHIFT', color: '#F4F1DE', need: 2, ids: ['daredevil', 'punisher', 'moon-knight', 'blade', 'ghost-rider'] },
  { name: 'STAR POWER', color: '#FFE35A', need: 2, ids: ['captain-marvel', 'silver-surfer', 'adam-warlock'] },
];
export const teamUps = (heroes) => TEAMS.filter((t) => heroes.filter((h) => t.ids.includes(h.id)).length >= t.need);
/** The final number: the average, and something extra for every team. picks: [{ who, value }] */
export const powerOf = (picks) => Math.min(99, average(picks.map((p) => p.value)) + TEAM_BONUS * teamUps(picks.map((p) => p.who)).length);

// ---- what a player would do: for the live win chance, and for tools/simulate.js ----

/** What someone can hope to get in a slot if they wait for it, by how many rolls are left. */
export function hopes(heroes) {
  const sorted = {}; for (const s of VILLAIN_SLOTS) sorted[s] = heroes.map((h) => statOf(h, s)).sort((a, b) => a - b);
  return (s, left) => sorted[s][Math.floor(sorted[s].length * (1 - 1 / (1 + 0.55 * left)))] ?? 0;
}
/** Play a fight to its end. noise: how far off the player's idea of each number is. plan: do they save slots for the right hero? */
export function playOut({ deck, open = VILLAIN_SLOTS, picks = [], rerolls = REROLLS, noise = 7, plan = true, hope, rnd = Math.random }) {
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), left = [...open], got = [...picks]; let i = 0;
  const best = (w) => { let top = null; for (const s of left) { const v = noise === Infinity ? rnd() * 100 : statOf(w, s) + gauss() * noise, score = plan ? v - hope(s, left.length - 1) : v; if (!top || score > top.score) top = { score, s, v }; } return top; };
  while (left.length && i < deck.length) {
    let who = deck[i++], b = best(who);
    while (rerolls && i < deck.length && (noise === Infinity ? rnd() < 0.12 : b.v < (plan ? 66 : 60))) { rerolls--; who = deck[i++]; b = best(who); }
    left.splice(left.indexOf(b.s), 1); got.push({ who, value: statOf(who, b.s) });
  }
  return got;
}
/** How likely a decent player is to win from here, 0 to 100. */
export function chance({ heroes, picks, open, rerolls, threat }, games = 420) {
  const used = new Set(picks.map((p) => p.who.id)), pool = heroes.filter((h) => !used.has(h.id)), hope = hopes(heroes); let won = 0;
  if (!open.length) return powerOf(picks) >= threat ? 100 : 0;
  for (let g = 0; g < games; g++) if (beats(powerOf(playOut({ deck: shuffle(pool).slice(0, open.length + rerolls), open, picks, rerolls, noise: 10, hope })), threat)) won++;
  return Math.round((won / games) * 100);
}
/** The best these heroes could have done together, in other slots. */
export function bestLineUp(heroes) {
  const n = VILLAIN_SLOTS.length, best = new Array(1 << n).fill(-1), from = new Array(1 << n).fill(null); best[0] = 0;
  for (let m = 0; m < 1 << n; m++) { if (best[m] < 0) continue; let i = 0; for (let b = m; b; b &= b - 1) i++; if (i >= heroes.length) continue; for (let k = 0; k < n; k++) if (!(m & (1 << k))) { const v = best[m] + statOf(heroes[i], VILLAIN_SLOTS[k]), q = m | (1 << k); if (v > best[q]) { best[q] = v; from[q] = k; } } }
  const picks = []; for (let m = (1 << n) - 1, i = n - 1; m; i--) { const k = from[m]; picks.unshift({ who: heroes[i], slot: VILLAIN_SLOTS[k], value: statOf(heroes[i], VILLAIN_SLOTS[k]) }); m ^= 1 << k; }
  return { power: powerOf(picks), picks };
}

/** The most anyone could get out of these cards in this order, with the rerolls spent perfectly. */
export function bestRun(deck) {
  const n = VILLAIN_SLOTS.length; let top = 0;
  const go = (from, left, out) => { // out: the ones thrown back
    const used = deck.slice(0, n + out.length).filter((_, i) => !out.includes(i));
    if (used.length === n) top = Math.max(top, bestLineUp(used).power);
    if (left) for (let i = from; i < n + out.length; i++) go(i + 1, left - 1, [...out, i]);
  };
  go(0, REROLLS, []);
  return top;
}

/** Dice that always fall the same way for the same word. */
function dice(word) {
  let s = 2166136261; for (const ch of word) s = Math.imul(s ^ ch.charCodeAt(0), 16777619);
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/**
 * Today's fight. day: '2026-12-25'. The same day gives everybody the same villain and the same heroes in the same order,
 * and it can always be won. The tougher villains take turns, so nobody comes back within a month or so.
 */
export function daily(day, roster) {
  const sorted = (role) => roster.filter((c) => c.role === role).sort((a, b) => (a.id < b.id ? -1 : 1)), heroes = sorted('hero'), foes = sorted('villain').filter((v) => v.threat >= 79);
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5), turn = (i) => { const c = Math.floor(i / foes.length); return shuffle(foes, dice(`month ${c}`))[i % foes.length]; };
  let villain = turn(n); if (n % foes.length === 0 && turn(n - 1) === villain) villain = turn(n + 1);
  // How far the best possible score is above the threat. Boss days are meant to be harder.
  const rnd = dice(`fight ${day}`), room = villain.threat >= 90 ? 3 : 5;
  for (;;) {
    const deck = shuffle(heroes, rnd).slice(0, VILLAIN_SLOTS.length + REROLLS), best = bestRun(deck);
    if (best >= villain.threat + room && best < villain.threat + room + 7) return { day, deck, best, villain };
  }
}

/** One-word reaction the moment someone is locked in. */
export function verdict(v) {
  if (v >= 95) return 'PERFECT';
  if (v >= 86) return 'HUGE';
  if (v >= 75) return 'SOLID';
  if (v >= 60) return 'MEH';
  if (v >= 40) return 'SHAKY';
  if (v >= 20) return 'YIKES';
  return 'OH NO';
}

/** The same, with more to say. Used in the villain fight. */
const LINES = [[95, ['PERFECT', 'GODLIKE', 'INSANE', 'COOKED THEM', 'CLEAN']], [86, ['HUGE', 'NASTY', 'MONSTER', 'BIG BRAIN', 'HEAT']], [75, ['SOLID', 'NICE', 'GOOD SHOUT', 'OK OK']], [60, ['MEH', 'IT IS WHAT IT IS', 'FINE', 'MID']], [40, ['SHAKY', 'RISKY', 'HMMM', 'BOLD']], [20, ['YIKES', 'BRO...', 'NAH', 'WHY']], [0, ['OH NO', 'BRUH', 'WHY THO', 'WE LOST', 'THAT HURT']]];
export const shoutFor = (v, rnd = Math.random) => { const l = LINES.find(([min]) => v >= min)[1]; return l[Math.floor(rnd() * l.length)]; };

const TIERS = [[95, 'UNBEATABLE'], [92, 'HEADLINER'], [89, 'MAIN EVENT'], [85, 'CONTENDER'], [80, 'TAG PARTNER'], [72, 'SIDEKICK'], [60, 'BENCHWARMER'], [0, 'THE INTERN']];
export const tier = (n) => TIERS.find(([min]) => n >= min)[1];

/** Name the finished build after its two best parts: Groot + Wolverine = GROOVERINE. */
export function mashName(picks) {
  const best = picks.slice().sort((a, b) => b.value - a.value).map((p) => p.who);
  for (let i = 0; i < best.length - 1; i++) {
    for (let j = i + 1; j < best.length; j++) {
      const a = best[i].mash, b = best[j].mash;
      if (!a || !b) continue;
      for (const [x, y] of [[a, b], [b, a]]) {
        const n = (x[0] + y[1]).toUpperCase();
        if (x[0].toLowerCase() !== y[1].toLowerCase() && n.length <= 15 && !best.some((w) => w.name.toUpperCase().replace(/[^A-Z]/g, '') === n)) return n;
      }
    }
  }
  return best[0].name.toUpperCase();
}

export function shuffle(list, rnd = Math.random) {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Who shows up in each open slot this round: nobody twice, nobody already locked. */
export function deal(open, pool, locked, last, rnd = Math.random) {
  const used = new Set(locked.map((w) => w.id));
  const fresh = shuffle(pool.filter((w) => !used.has(w.id)), rnd);
  const out = {};
  for (const slot of open) {
    let i = fresh.findIndex((w) => !last || last[slot] !== w);
    if (i < 0) i = 0;
    out[slot] = fresh.splice(i, 1)[0];
  }
  return out;
}
