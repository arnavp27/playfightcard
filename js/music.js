// The soundtrack: an original beat, played live by a handful of synthesised instruments. Nothing is sampled or borrowed.
// It starts with the first tap and follows the fight: tense while the villain is chosen, a layer more for every hero, bare at the final bell, then a party or a joke.
import { audio, through } from './audio.js';

let S = 60 / 132 / 4; // one sixteenth note, in seconds
const E1 = 41.2, note = (n) => 659.26 * Math.pow(2, n / 12); // melody notes count semitones from a high E

// ---- the band ------------------------------------------------------------------------------

let drive = null;
function voice(ctx, out, t, a, hold, r, peak) { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r); g.connect(out); return g; }

const band = {
  /** A long, driven bass drum that also plays the bass line. */
  bass({ ctx, out }, t, f, dur, v = 1, slide = 0) {
    if (!drive) { drive = new Float32Array(513); for (let i = 0; i < 513; i++) drive[i] = Math.tanh((i / 256 - 1) * 3.4) * 0.9; }
    const o = ctx.createOscillator(), w = ctx.createWaveShaper(), lp = ctx.createBiquadFilter(), g = voice(ctx, out, t, 0.003, dur * 0.45, dur * 0.55, 0.52 * v);
    o.frequency.setValueAtTime(f * 5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.045); if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur * 0.8);
    w.curve = drive; lp.type = 'lowpass'; lp.frequency.setValueAtTime(1500, t); lp.frequency.exponentialRampToValueAtTime(380, t + 0.18);
    o.connect(w); w.connect(lp); lp.connect(g); o.start(t); o.stop(t + dur + 0.05);
  },
  kick({ thud, noise }, t, v = 1) { thud(t, 165, 44, 0.16, 0.75 * v, 0.9); noise(t, 0.012, 0.5 * v, { type: 'highpass', f0: 2600 }); },
  clap({ noise }, t, v = 1) { for (const d of [0, 0.011, 0.023]) noise(t + d, 0.02, 2.2 * v, { f0: 1700, q: 1 }); noise(t + 0.03, 0.19, 2.1 * v, { f0: 1600, f1: 1100, q: 0.7 }); noise(t, 0.05, 0.6 * v, { type: 'highpass', f0: 4800 }); },
  hat({ noise }, t, v = 1, open = false) { noise(t, open ? 0.19 : 0.036, (open ? 0.75 : 0.95) * v, { type: 'highpass', f0: 6400, q: 0.8 }); },
  /** The lead: two square waves that do not quite agree, like the old drum machine's cowbell, but tuned. */
  bell({ ctx, out }, t, f, v = 1, dur = 0.2) {
    const g = voice(ctx, out, t, 0.002, 0.03, dur, 0.44 * v), bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f * 1.9; bp.Q.value = 0.9; bp.connect(g);
    for (const [m, a] of [[1, 1], [1.4826, 0.72], [2, 0.3]]) { const o = ctx.createOscillator(), k = ctx.createGain(); o.type = 'square'; o.frequency.value = f * m; k.gain.value = a; o.connect(k); k.connect(bp); o.start(t); o.stop(t + dur + 0.08); }
  },
  /** Two other leads for other villains: a buzzing one and one made of glass. */
  buzz({ tone }, t, f, v = 1, dur = 0.2) { for (const [m, d, a] of [[0.5, -7, 0.8], [0.5, 8, 0.8], [1, 0, 0.5]]) tone(t, f * m * 1.03, f * m, dur * 0.7, 0.2 * v * a, 'sawtooth', { a: 0.004, hold: 0.05, lp: 3400, det: d }); },
  glass({ tone }, t, f, v = 1, dur = 0.2) { for (const [m, a, l] of [[1, 1, 2.2], [2.01, 0.42, 1.4], [5.4, 0.16, 0.4]]) tone(t, f * m, f * m, dur * l, 0.3 * v * a, m > 1 ? 'sine' : 'triangle'); },
  horn({ tone }, t, fs, dur, v = 1, bright = 2100) { for (const f of fs) for (const d of [-8, 7]) tone(t, f, f, dur * 0.4, (0.34 * v) / fs.length, 'sawtooth', { a: 0.014, hold: dur * 0.6, lp: bright, det: d }); },
  pad({ tone }, t, fs, dur, v = 1) { for (const f of fs) for (const d of [-11, 0, 10]) tone(t, f, f, dur * 0.3, (0.13 * v) / fs.length, 'sawtooth', { a: dur * 0.25, hold: dur * 0.5, lp: 620, det: d }); },
  pluck({ tone }, t, f, v = 1) { tone(t, f, f, 0.12, 0.34 * v, 'triangle'); tone(t, f * 2, f * 2, 0.06, 0.1 * v, 'square', { lp: 3200 }); },
  tuba({ tone }, t, f, dur, v = 1) { tone(t, f, f * 0.985, dur * 0.4, 0.5 * v, 'sawtooth', { a: 0.02, hold: dur * 0.4, lp: 460 }); tone(t, f, f, dur * 0.3, 0.3 * v, 'triangle', { a: 0.015, hold: dur * 0.3 }); },
  rise({ noise, tone }, t, dur, v = 1) { noise(t, 0.03, 0.5 * v, { f0: 300, f1: 6200, q: 1.1, a: dur }); tone(t, 165, 660, 0.03, 0.12 * v, 'sawtooth', { a: dur, lp: 2400 }); },
};

// ---- the tunes: { step: semitones from high E }, four bars each -------------------------------------------

const HOOKS = [[
  { 0: 0, 3: 0, 6: 3, 8: 2, 11: 0, 14: -1 },
  { 0: 0, 3: -5, 6: -4, 8: -1, 10: 0, 12: 3, 14: 2 },
  { 0: 0, 3: 0, 6: 3, 8: 5, 11: 3, 14: 7 },
  { 0: 8, 3: 7, 6: 5, 8: 3, 11: 2, 13: -1 },
], [ // a march
  { 0: 0, 4: 0, 6: 2, 8: 3, 12: 2, 14: 0 },
  { 0: -5, 4: -5, 6: -2, 8: 0, 12: 3, 14: 2 },
  { 0: 3, 4: 3, 6: 5, 8: 7, 12: 5, 14: 3 },
  { 0: 2, 4: 2, 6: -1, 8: 2, 12: 5, 14: 2 },
], [ // something with too many legs
  { 0: 0, 2: 3, 4: 7, 6: 3, 8: 0, 10: 3, 12: 7, 14: 10 },
  { 0: 12, 3: 10, 6: 7, 8: 10, 11: 7, 14: 3 },
  { 0: 8, 2: 3, 4: 0, 6: 3, 8: 8, 10: 7, 12: 3, 14: 0 },
  { 0: 7, 2: 2, 4: -1, 6: 2, 8: 7, 10: 5, 12: 2, 14: -1 },
], [ // a half step away from comfortable
  { 0: 0, 3: 1, 6: 0, 8: -5, 11: 0, 14: 1 },
  { 0: 0, 3: 1, 6: 3, 8: 1, 11: 0, 13: -2 },
  { 0: 0, 3: 0, 6: -4, 8: 0, 11: 3, 14: 1 },
  { 0: -1, 3: -1, 6: 2, 8: -1, 12: -5, 14: -1 },
], [ // question and answer
  { 0: 7, 6: 7, 8: 8, 10: 7 },
  { 4: 3, 6: 5, 8: 3, 12: 0 },
  { 0: 7, 6: 8, 8: 10, 10: 8 },
  { 4: 5, 6: 3, 8: 2, 12: -1 },
]];
const LEADS = { fire: 'buzz', shock: 'buzz', smash: 'buzz', cosmic: 'glass', magic: 'glass', water: 'glass' }; // everyone else gets the cowbell
const KICKS = [[0, 6, 10], [0, 3, 10], [0, 7, 10], [0, 6, 11]];
let HOOK = HOOKS[0], lead = 'bell', kicks = KICKS[0];
const ANTHEM = [
  { 0: -2, 2: 3, 4: 7, 7: 5, 10: 3, 12: 7 },
  { 0: 5, 3: 2, 6: -2, 10: 0, 12: 2, 14: 5 },
  { 0: 3, 2: 7, 4: 10, 7: 7, 10: 5, 12: 3 },
  { 0: 0, 3: 3, 6: 8, 10: 7, 12: 5, 14: 2 },
];
const ROOT = [1, 1, 0.7937, 0.7492];           // E, E, C, B under the hook
const CHORDS = [[196, 246.9, 293.7], [146.8, 220, 293.7], [164.8, 246.9, 329.6], [130.8, 196, 329.6]]; // G, D, E minor, C under the anthem

// ---- the parts: what each one plays on sixteenth i of bar b -------------------------------------------------

const PARTS = {
  /** Getting ready. The tune on its own first, then the drums walk in, and every sixteen bars they step out again. n counts bars since the first tap. */
  menu(k, t, b, i, L, n) {
    const root = E1 * ROOT[b], m = HOOK[b][i], drums = n % 16 >= 2, full = n % 16 >= 8;
    if (!n && !i) band.bass(k, t, E1 * 2, S * 6, 1);
    if (i === 0) band.pad(k, t, [root * 4, root * 6, root * 8], S * 16, 1.5);
    if (m !== undefined) { band[lead](k, t, note(m), full ? 0.75 : 0.62, 0.26); band.pluck(k, t + S * 3, note(m), 0.3); if (full) band[lead](k, t, note(m - 12), 0.4, 0.24); } // each note answered by a soft echo
    if (!drums) return;
    if (kicks.includes(i)) band.bass(k, t, root * (i === kicks[2] && b % 2 ? 1.5 : 1), S * 3.4, 0.7);
    if (i === 0 || i === 10) band.kick(k, t, 0.6); if (i === 8) band.clap(k, t, 0.55);
    if (i % 2 === 0) band.hat(k, t, i % 4 ? 0.5 : 0.32); if (full && i === 14) band.hat(k, t, 0.5, true);
  },
  /** Who is it going to be? A clock, and something large moving underneath. */
  reel(k, t, b, i) { if (i % 4 === 0) band.kick(k, t, 0.55 + b * 0.12); if (i % 2 === 0) band.hat(k, t, 0.55 + (b * 16 + i) * 0.012); if (i % 8 === 4) band.hat(k, t, 0.6, true); if (i === 0) { band.pad(k, t, [82.4, 123.5, 164.8], S * 16, 1.6); if (b % 2 === 0) band.rise(k, t, S * 20, 0.6); } if (i % 4 === 2) band.pluck(k, t, note([-12, -9, -13, -12][(b + i / 4) & 3]), 0.8); },
  /** They are here. */
  villain(k, t, b, i, L) {
    const hit = { 0: [82.4, 123.5, 164.8, 247], 6: [82.4, 123.5, 164.8], 10: [87.3, 130.8, 174.6], 14: [77.8, 116.5, 155.6] }[i];
    if (hit) band.horn(k, t, hit, i ? 0.17 : 0.34, 2.1, 1500);
    if (i === 0) band.bass(k, t, E1, S * 6, 1); if (i === 10) band.bass(k, t, E1 * 1.06, S * 4, 0.9);
    if (i === 8) band.clap(k, t, 0.9); if (i % 2 === 0) band.hat(k, t, 0.6);
    if (i === 0) band.pad(k, t, [164.8, 247, 329.6], S * 16, 1.5);
    if (L) band.pluck(k, t, note([-12, -12, -11, -12, -9, -11, -12, -13][i & 7]), 1.1); // bosses get strings that will not calm down
  },
  /** The fight itself. L is how many heroes are in place. */
  play(k, t, b, i, L) {
    const root = E1 * ROOT[b], roll = L >= 4 && b === 3 && i >= 12;
    if (i === 0) band.bass(k, t, root, S * Math.min(5, kicks[1]), 0.95); if (i === kicks[1]) band.bass(k, t, root, S * 3, 0.8); if (i === kicks[2]) band.bass(k, t, root, S * 5, 0.85, L >= 3 && b % 2 ? root * 1.335 : 0);
    if (L >= 1 && i === 8) band.clap(k, t, 0.85); if (L >= 4 && b === 3 && i === 14) band.clap(k, t, 0.5);
    if (i % (L >= 2 ? 2 : 4) === 0) band.hat(k, t, i % 4 ? 0.55 : 0.8); if (roll) { band.hat(k, t, 0.6); band.hat(k, t + S / 2, 0.5); } if (L >= 3 && i === 14 && b % 2 === 0) band.hat(k, t, 0.9, true);
    const n = HOOK[b][i]; if (n !== undefined && L >= 1) { band[lead](k, t, note(n), L >= 3 ? 0.95 : 0.4 + L * 0.13, 0.2); if (L >= 5) band[lead](k, t, note(n - 12), 0.55, 0.24); }
    if (i === 0 && L < 2) band.pad(k, t, [root * 4, root * 6], S * 16, 1.1);
    if (L >= 5 && (i === 0 || i === 3)) band.horn(k, t, [root * 4, root * 6, root * 8], i ? 0.1 : 0.16, 1.3);
  },
  /** One pick left. Everything holds its breath. */
  last(k, t, b, i) { if (i % 4 === 0) band.kick(k, t, 0.9); if (i % 4 === 2 && b % 2) band.kick(k, t, 0.35); if (i % 8 === 4) band.hat(k, t, 0.8, true); if (i === 0) { band.pad(k, t, [82.4, 123.5, 155.6], S * 16, 1.8); if (b === 0) band.rise(k, t, S * 60, 0.5); } const n = HOOK[b][i]; if (n !== undefined && i % 8 === 0) band.bell(k, t, note(n - 12), 0.5, 0.5); },
  /** The final bell: a heartbeat to punch on. */
  bell(k, t, b, i) { if (i % 4 === 0) { band.kick(k, t, 1); band.bass(k, t, E1 * (b % 2 ? 1.06 : 1), S * 3.4, 0.75); } if (i % 4 === 2) band.hat(k, t, 0.9, true); if (i % 2) band.hat(k, t, 0.35); if (i % 8 === 4) band.clap(k, t, 0.55); band.pluck(k, t, note([-12, -5, -12, -4, -12, -5, -1, 0][i & 7] - (b % 2 ? -1 : 0)), 0.6); },
  /** They won. */
  win(k, t, b, i) {
    const c = CHORDS[b], n = ANTHEM[b][i];
    if (i === 0 || i === 6 || i === 10) { band.kick(k, t, 1); band.bass(k, t, c[0] / 4 < 38 ? c[0] / 2 : c[0] / 4, S * 4, 0.8); }
    if (i === 4 || i === 12) band.clap(k, t, 1); band.hat(k, t, i % 2 ? 0.35 : 0.7); if (i === 2 || i === 14) band.hat(k, t, 0.7, true);
    if (i === 0 || i === 3 || i === 6) band.horn(k, t, [...c, c[2] * 1.335], i ? 0.13 : 0.3, 1.8, 3000);
    if (n !== undefined) { band.bell(k, t, note(n), 0.95, 0.24); band.horn(k, t, [note(n - 12)], 0.16, 0.9, 3200); }
  },
  /** They did not. The band shrugs. */
  lose(k, t, b, i) {
    const low = [82.4, 82.4, 73.4, 61.7][b];
    if (i === 0) band.tuba(k, t, low, 0.2, 0.9); if (i === 8) band.tuba(k, t, low * 0.75, 0.2, 0.8);
    if (i === 4 || i === 12) for (const f of [329.6, 392, 493.9]) k.tone(t, f * (b === 3 ? 0.944 : 1), f * (b === 3 ? 0.944 : 1), 0.05, 0.12, 'square', { hold: 0.03, lp: 1700 });
    const n = [{ 0: -12, 6: -9, 8: -10, 12: -12 }, { 0: -13, 8: -17 }, { 0: -14, 6: -10, 8: -12, 12: -14 }, { 0: -13, 4: -17, 8: -20 }][b][i]; if (n !== undefined) k.tone(t, note(n), note(n) * 0.99, 0.12, 0.42, 'triangle', { a: 0.01, hold: 0.07 });
  },
};
const PACE = { lose: 0.8, menu: 0.94 }; // the joke takes its time, and nobody rushes before a fight

// ---- the conductor -------------------------------------------------------------------------------------------

let part = null, next = 0, count = 0, level = 0, timer = 0, held = false, clock = null;

export const music = {
  get part() { return part; },
  /** Every villain has a theme of their own: a melody, an instrument to play it on and a pace. The tougher they are, the faster it goes. */
  theme(v) {
    if (!v) { HOOK = HOOKS[0]; kicks = KICKS[0]; lead = 'bell'; S = 60 / 132 / 4; return; } // nobody chosen yet: the game's own tune
    const { id, fx, threat } = v; let h = 7; for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    HOOK = HOOKS[h % HOOKS.length]; kicks = KICKS[(h >>> 5) % KICKS.length]; lead = LEADS[fx] || 'bell';
    S = 60 / (124 + Math.max(0, Math.min(23, threat - 70)) * 0.75) / 4;
  },
  /** Start a part right now, on its first beat, so it lands together with what is on screen. */
  play(name, L = 0) {
    level = L; const a = audio.score; part = name; count = 0; next = a ? a.ctx.currentTime + 0.02 : -1; // no sound yet: it starts as soon as there is
    clearInterval(timer); timer = setInterval(() => this.pump(), 45); this.pump();
  },
  /** More or less going on, without missing a beat. */
  level(L) { level = L; },
  stop() { clearInterval(timer); timer = 0; part = null; held = false; },
  /** Freeze while the game is paused. */
  hold(v) { held = v; },
  /** Write the next moments down. Called often; ahead is how far to look, in seconds. */
  pump(ahead = 0.16) {
    const a = audio.score; if (!a || !part || held) return;
    const pace = S / (PACE[part] || 1);
    if (clock !== a.ctx || next < a.ctx.currentTime - 0.3) { clock = a.ctx; next = a.ctx.currentTime + 0.02; } // the page was asleep, or the microphone brought a new sound engine with a new clock: carry on from the same bar
    while (next < a.ctx.currentTime + ahead) { const t = next, i = count % 16, n = Math.floor(count / 16); through((k) => PARTS[part](k, t, n % 4, i, level, n)); count++; next += pace; }
  },
  /** Milliseconds until the next beat that is at least min away, so things can land on it. */
  beat(min = 0, every = 4) { const a = audio.score; if (!a || !part) return min; const pace = S / (PACE[part] || 1); let at = next - pace * ((count % every) || 0); if (count % every) at += pace * every; let ms = (at - a.ctx.currentTime) * 1000; const beat = pace * every * 1000; while (ms < min) ms += beat; while (ms - beat >= min) ms -= beat; return ms; },
};
