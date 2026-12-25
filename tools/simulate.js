// Plays thousands of games with the app's own rules and prints how often each kind of player wins.
// Run: tools/simulate.sh   (uses the JavaScript engine that comes with macOS, nothing to install)
import { BUILD_SLOTS, REROLLS, buildRoster, statOf, average, beats, tier, shuffle, deal, hopes, playOut, powerOf, teamUps } from '../js/rules.js';

const read = (p) => JSON.parse(readFile(p));
const roster = buildRoster(read('characters/characters.json').characters, read('data/stats.json'));
const heroes = roster.filter((c) => c.role === 'hero'), villains = roster.filter((c) => c.role === 'villain').sort((a, b) => a.threat - b.threat);
const N = +(arguments[0] || 6000);
const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

const hope = hopes(heroes);
let teams = 0, games = 0;
function game(noise, plan) { const got = playOut({ deck: shuffle(heroes).slice(0, 7 + REROLLS), noise, plan, hope }), n = teamUps(got.map((p) => p.who)).length; games++; if (n) teams++; return powerOf(got); }

const kinds = { random: [Infinity, false], casual: [14, false], thoughtful: [7, true], expert: [0, true] };
const pct = (a, p) => a[Math.floor(a.length * p)];
const runs = {};
print(`Beat the villain, ${N} games each (${heroes.length} heroes, ${villains.length} villains)`);
for (const k in kinds) { runs[k] = Array.from({ length: N }, () => game(...kinds[k])).sort((a, b) => a - b); print(`  ${k.padEnd(11)} power: average ${(runs[k].reduce((a, b) => a + b) / N).toFixed(1)}, middle 80% ${pct(runs[k], 0.1)} to ${pct(runs[k], 0.9)}, best ${runs[k][N - 1]}`); }
const rate = (k, t) => `${((runs[k].filter((p) => beats(p, t)).length / N) * 100).toFixed(0)}%`.padStart(5);
print('\n  villain              threat  random casual thought expert');
for (const v of villains) print(`  ${v.name.padEnd(20)} ${String(v.threat).padStart(4)}   ${rate('random', v.threat)}  ${rate('casual', v.threat)}  ${rate('thoughtful', v.threat)}  ${rate('expert', v.threat)}`);
const all = (k) => ((villains.reduce((s, v) => s + runs[k].filter((p) => beats(p, v.threat)).length / N, 0) / villains.length) * 100).toFixed(0);
print(`  games with a team-up: ${((teams / games) * 100).toFixed(0)}%`);
print(`  any villain: random ${all('random')}%, casual ${all('casual')}%, thoughtful ${all('thoughtful')}%, expert ${all('expert')}%`);

// ---- builder ----
const sortedB = {};
for (const s of BUILD_SLOTS) sortedB[s] = roster.map((h) => statOf(h, s)).sort((a, b) => a - b);
function build(noise) {
  const pool = [...shuffle(heroes).slice(0, 24), ...shuffle(villains).slice(0, 12)];
  let open = BUILD_SLOTS.slice(), last = null; const locked = [], got = [];
  while (open.length) {
    last = deal(open, pool, locked, last);
    const left = open.length - 1;
    const pick = open.map((s) => { const v = noise === Infinity ? Math.random() * 100 : statOf(last[s], s) + gauss() * noise; const q = sortedB[s][Math.floor(sortedB[s].length * (1 - 1 / (1.4 + 0.5 * left)))]; return [noise === Infinity ? v : v - q * 0.75, s]; }).sort((a, b) => b[0] - a[0])[0][1];
    locked.push(last[pick]); got.push(statOf(last[pick], pick)); open = open.filter((s) => s !== pick);
  }
  return average(got);
}
print(`\nBuild a fighter, ${N} games each`);
for (const [k, n] of [['random', Infinity], ['casual', 16], ['thoughtful', 7]]) {
  const r = Array.from({ length: N }, () => build(n)).sort((a, b) => a - b), t = {};
  for (const x of r) t[tier(x)] = (t[tier(x)] || 0) + 1;
  print(`  ${k.padEnd(11)} average ${(r.reduce((a, b) => a + b) / N).toFixed(1)}, middle 80% ${pct(r, 0.1)} to ${pct(r, 0.9)}, best ${r[N - 1]}   ${Object.entries(t).sort((a, b) => b[1] - a[1]).map(([n, c]) => `${n} ${((c / N) * 100).toFixed(0)}%`).join(', ')}`);
}
