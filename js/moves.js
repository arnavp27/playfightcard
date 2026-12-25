// A signature move for every hero: what flies, what happens when it lands, and the word that goes with it.
// Which hero does what is "sig" and "glow" in data/stats.json.
import { INK, BONE } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { hash, glow, halo, put, bolt, strike } from './fx.js';

const TAU = Math.PI * 2;
export const WORD = { beam: 'ZWOOM', shield: 'CLANG', thunder: 'KRAKOOM', smash: 'SMASH', guns: 'BLAM BLAM', arrow: 'THUNK', gust: 'FWOOSH', metal: 'WHAM', hex: 'FZZZT', blur: 'ZOOM', shrink: 'POP', web: 'THWIP', claw: 'SNIKT', sonic: 'WUB', blade: 'SHING', spell: 'WHOMM', cosmic: 'FWOOM', boom: 'KABOOM', wood: 'CREEAK', psychic: 'MMMM', rings: 'CHING', moon: 'SWISH', stretch: 'BOING', fire: 'WHOOSH', force: 'VOOM', bamf: 'BAMF', cards: 'FLICK', ice: 'CRACK' };

// ---- shapes ------------------------------------------------------------------------------

const lines = (g, c, w, path) => { for (const [col, k] of [[c, 1], ['#FFFFFF', 0.4]]) { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); path(); g.stroke(); } };
/** A curved blade of light: r across, w thick in the middle and sharp at both ends. */
function crescent(g, r, w, c) { for (const [col, out, k] of [[INK, 0.3, 1.6], [c, 0, 1], ['#FFFFFF', -0.16, 0.5]]) { const R = r + w * out, x = Math.cos(1.25) * R; g.fillStyle = col; g.beginPath(); g.arc(0, 0, R, -1.25, 1.25); g.quadraticCurveTo(2 * (R - w * k) - x, 0, x, -Math.sin(1.25) * R); g.fill(); } }
function fist(g, s, c) {
  g.lineJoin = 'round';
  for (const [col, w] of [[INK, s * 0.2], [c, 0]]) { g.fillStyle = col; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i < 4; i++) g.roundRect(-s * 0.1, -s * 0.72 + i * s * 0.36, s * 0.78, s * 0.33, s * 0.13); g.roundRect(-s * 0.78, -s * 0.6, s * 0.95, s * 1.24, s * 0.2); if (w) g.stroke(); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(s * 0.16, -s * 0.68 + i * s * 0.36, s * 0.4, s * 0.09, s * 0.04); g.fill(); }
}
function disc(g, r, c) { for (const [k, col] of [[1.1, INK], [1, c], [0.8, BONE], [0.6, c], [0.4, INK], [0.37, '#2E57C8']]) { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r * k, 0, 7); g.fill(); } g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU - 1.57, d = r * (i % 2 ? 0.14 : 0.34); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); }
function dart(g, L, c) { g.lineCap = 'round'; lines(g, c, 9, () => { g.moveTo(-L, 0); g.lineTo(0, 0); }); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(18, 0); g.lineTo(-10, -11); g.lineTo(-10, 11); g.fill(); g.fillStyle = c; for (const q of [-1, 1]) { g.beginPath(); g.moveTo(-L, 0); g.lineTo(-L - 20, q * 13); g.lineTo(-L + 16, 0); g.fill(); } g.lineCap = 'butt'; }
function burst(g, r, q, c, n = 12) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU + 0.2, d = r * (i % 2 ? 0.46 : 1) * ease.outQuart(q); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); }
const gem = (g, L, w, c) => { g.fillStyle = c; g.beginPath(); g.moveTo(L, 0); g.lineTo(0, w); g.lineTo(-L * 0.6, 0); g.lineTo(0, -w); g.fill(); g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.moveTo(L, 0); g.lineTo(0, -w); g.lineTo(-L * 0.6, 0); g.fill(); };
const card = (g, s, c) => { g.fillStyle = INK; g.fillRect(-s * 0.4, -s * 0.56, s * 0.8, s * 1.12); g.fillStyle = '#fff'; g.fillRect(-s * 0.34, -s * 0.5, s * 0.68, s); g.fillStyle = c; g.beginPath(); g.moveTo(0, -s * 0.28); g.lineTo(s * 0.19, 0); g.lineTo(0, s * 0.28); g.lineTo(-s * 0.19, 0); g.fill(); };

// ---- on the way: drawn along the x axis, d long. q is 0 to 1 -------------------------------------------

const lighter = (g, fn) => { g.globalCompositeOperation = 'lighter'; fn(); g.globalCompositeOperation = 'source-over'; };
const tail = (g, x, L, w, c) => { const k = g.createLinearGradient(x - L, 0, x, 0); k.addColorStop(0, 'rgba(255,255,255,0)'); k.addColorStop(1, c); g.fillStyle = k; g.beginPath(); g.moveTo(x - L, 0); g.lineTo(x, -w); g.lineTo(x, w); g.fill(); };

const FLY = {
  beam(g, q, t, d, c) { const w = 34 * Math.sin(Math.min(1, q * 1.15) * Math.PI) * (1 + 0.14 * Math.sin(t * 90)), x = d * clamp(q * 2.6); lighter(g, () => { g.lineCap = 'round'; for (const [col, k, a] of [[c, 2.6, 0.35], [c, 1, 0.9], ['#fff', 0.45, 1]]) { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.moveTo(0, 0); g.lineTo(x, 0); g.stroke(); } g.globalAlpha = 1; put(g, glow(c), 0, 0, 74); g.lineCap = 'butt'; }); },
  thunder(g, q, t, d, c) { const s = Math.floor(t * 30); for (let i = 0; i < 2; i++) bolt(g, 0, 0, d * clamp(q * 2.4), 0, { color: c, w: 11, seed: s * 5 + i, jag: 0.3, forks: 3 }); },
  guns(g, q, t, d, c) { for (let i = 0; i < 6; i++) { const p = (q - i * 0.09) / 0.42; if (p <= 0 || p >= 1) continue; const y = (hash(i, 2) - 0.5) * 44, x = d * p; g.lineCap = 'round'; lines(g, c, 11, () => { g.moveTo(x - 84, y); g.lineTo(x, y * 0.6); }); g.lineCap = 'butt'; if (p < 0.3) { g.save(); g.translate(20, y * 0.4); burst(g, 46, 1 - p, '#FFE9A8', 7); g.restore(); } } },
  arrow(g, q, t, d, c) { const x = d * ease.in(clamp(q * 1.05)); tail(g, x - 60, 260, 6, c); g.save(); g.translate(x, Math.sin(t * 60) * 1.5); dart(g, 92, c); g.restore(); },
  shield(g, q, t, d, c) { const x = d * q; tail(g, x, 240, 30, c); g.save(); g.translate(x, -Math.sin(q * Math.PI) * 60); g.rotate(t * 16); g.scale(1, 0.92); disc(g, 46, c); g.restore(); },
  smash(g, q, t, d, c) { const x = d * ease.in(q), s = 34 + 40 * q; tail(g, x, 220, s * 0.8, c); g.save(); g.translate(x, 0); fist(g, s, c); g.restore(); },
  metal(g, q, t, d, c) { FLY.smash(g, q, t, d, '#C9D3DE'); void c; },
  claw(g, q, t, d, c) { for (const o of [-34, 0, 34]) { g.save(); g.translate(d * ease.in(clamp(q * 1.1)) + Math.abs(o) * -0.5, o); crescent(g, 44, 12, c); g.restore(); } },
  blade(g, q, t, d, c) { g.save(); g.translate(d * ease.in(q), 0); tail(g, 20, 240, 40, c); g.rotate(q * 0.5); crescent(g, 84, 18, c); g.restore(); },
  hex(g, q, t, d, c) { const x = d * q; lighter(g, () => { for (let i = 0; i < 5; i++) { g.strokeStyle = c; g.globalAlpha = 0.75; g.lineWidth = 6 - i * 0.6; g.beginPath(); for (let j = 0; j <= 14; j++) { const a = j / 14; g.lineTo(x * a, Math.sin(a * 9 + i * 1.3 - t * 14) * 38 * Math.sin(a * Math.PI) * (i % 2 ? 1 : -1)); } g.stroke(); } g.globalAlpha = 1; put(g, glow(c), x, 0, 84); }); },
  spell(g, q, t, d, c) { g.save(); g.translate(d * q, 0); lighter(g, () => put(g, halo(c), 0, 0, 100)); strike(g, 'magic', 0.5, t * 5, { x: 0, y: 0, r: 58, color: c }); g.restore(); },
  cosmic(g, q, t, d, c) { const x = d * ease.in(q); lighter(g, () => { tail(g, x, 340, 32, c); put(g, glow(c), x, 0, 92 + Math.sin(t * 40) * 8); }); },
  fire(g, q, t, d, c) { lighter(g, () => { for (let i = 0; i < 9; i++) { const p = q - i * 0.05; if (p <= 0) continue; g.globalAlpha = 1 - i / 9; put(g, glow(i % 2 ? c : '#FFC04A'), d * p, Math.sin(t * 26 + i) * 9, 78 - i * 6); } g.globalAlpha = 1; }); },
  boom(g, q, t, d, c) { const x = d * ease.in(q); for (let i = 0; i < 8; i++) { const p = x - i * 34; if (p < 0) continue; g.globalAlpha = 0.5 * (1 - i / 8); put(g, halo('#CFC8BA'), p, Math.sin(i * 2 + t * 9) * 8, 26 + i * 5); } g.globalAlpha = 1; g.save(); g.translate(x, 0); g.fillStyle = INK; g.fillRect(-42, -15, 62, 30); g.fillStyle = c; g.fillRect(-38, -11, 54, 22); g.beginPath(); g.moveTo(16, -13); g.lineTo(42, 0); g.lineTo(16, 13); g.fill(); lighter(g, () => put(g, glow('#FFC04A'), -52, 0, 44)); g.restore(); },
  web(g, q, t, d, c) { const x = d * ease.outQuart(clamp(q * 1.6)); g.lineCap = 'round'; for (const [w, col] of [[9, INK], [5, '#fff']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); for (let i = 1; i <= 8; i++) g.lineTo((x * i) / 8, Math.sin(i * 2.6 + t * 20) * 7 * (1 - i / 8)); g.stroke(); } g.lineCap = 'butt'; g.save(); g.translate(x, 0); g.scale(0.35, 0.35); net(g, 1, c); g.restore(); },
  wood(g, q, t, d) { const x = d * ease.outQuart(q); g.lineCap = 'round'; for (const [i, w] of [[0, 26], [1, 17], [2, 12]]) for (const [col, k] of [[INK, 1.5], ['#7A5230', 1], ['#A87848', 0.35]]) { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); for (let j = 0; j <= 14; j++) { const a = j / 14; g.lineTo(x * a, Math.sin(a * 7 + i * 2.2) * (14 + i * 15) * Math.sin(a * Math.PI)); } g.stroke(); } g.lineCap = 'butt'; g.fillStyle = '#8BC34A'; for (let i = 1; i < 7; i++) { const a = i / 7; g.beginPath(); g.ellipse(x * a, Math.sin(a * 7) * 14 - 17, 14, 7, i, 0, 7); g.fill(); } },
  ice(g, q, t, d, c) { for (let i = 0; i < 6; i++) { const p = clamp((q - i * 0.05) / 0.75); if (!p) continue; g.save(); g.translate(d * ease.in(p), (hash(i, 6) - 0.5) * 92 * (1 - p * 0.5)); gem(g, 44 + 22 * hash(i, 7), 11, c); g.restore(); } },
  force(g, q, t, d, c) { g.save(); g.translate(d * q, 0); g.globalAlpha = 0.35; g.fillStyle = c; g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill(); g.globalAlpha = 1; lines(g, c, 8, () => g.arc(0, 0, 62, 0, 7)); g.restore(); },
  cards(g, q, t, d, c) { for (let i = 0; i < 3; i++) { const p = clamp((q - i * 0.12) / 0.7); if (!p) continue; g.save(); g.translate(d * p, (i - 1) * 40 * Math.sin(p * Math.PI)); lighter(g, () => put(g, glow(c), 0, 0, 58)); g.rotate(t * 14 + i); card(g, 50, c); g.restore(); } },
  moon(g, q, t, d, c) { for (let i = 0; i < 3; i++) { const p = clamp((q - i * 0.1) / 0.76); if (!p) continue; g.save(); g.translate(d * p, (i - 1) * 48 * Math.sin(p * Math.PI)); g.rotate(t * 22 + i * 2); crescent(g, 34, 10, c); g.restore(); } },
  rings(g, q, t, d, c) { for (let i = 0; i < 6; i++) { const p = clamp((q - i * 0.06) / 0.68); if (!p) continue; g.save(); g.translate(d * ease.in(p), Math.sin(p * 9 + i) * 26); lines(g, c, 13, () => g.ellipse(0, 0, 15, 40, 0, 0, 7)); g.restore(); } },
  stretch(g, q, t, d, c) { const x = d * (q < 0.6 ? ease.back(q / 0.6) : 1 - 0.3 * ((q - 0.6) / 0.4)); g.lineCap = 'round'; for (const [w, col] of [[48, INK], [36, c], [9, 'rgba(255,255,255,.4)']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(x * 0.5, Math.sin(q * 9) * 46, x, 0); g.stroke(); } g.lineCap = 'butt'; g.save(); g.translate(x, 0); fist(g, 52, c); g.restore(); },
  blur(g, q, t, d, c) { g.lineCap = 'round'; for (let i = 0; i < 14; i++) { const p = clamp(q * 1.7 - hash(i, 1) * 0.5), y = (i - 6.5) * 13; if (!p || p >= 1) continue; g.globalAlpha = 0.9 * (1 - p * 0.5); lines(g, i % 3 ? c : '#fff', 5 + 6 * hash(i, 2), () => { g.moveTo(d * p - 150, y); g.lineTo(d * p, y); }); } g.globalAlpha = 1; g.lineCap = 'butt'; },
  gust(g, q, t, d, c) { for (let i = 0; i < 4; i++) { const p = clamp((q - i * 0.08) / 0.72); if (!p) continue; g.save(); g.globalAlpha = 1 - p * 0.4; g.translate(d * p, 0); g.lineCap = 'round'; lines(g, i % 2 ? '#fff' : c, 12, () => g.arc(-60, 0, 74 + i * 16, -0.9, 0.9)); g.restore(); } g.lineCap = 'butt'; },
  sonic(g, q, t, d, c) { FLY.gust(g, q, t, d, c); },
  psychic(g, q, t, d, c) { for (let i = 0; i < 5; i++) { const p = clamp((q - i * 0.09) / 0.62); if (!p) continue; g.globalAlpha = 1 - p * 0.5; lines(g, c, 7, () => g.ellipse(d * p, 0, 12 + 20 * p, 26 + 52 * p, 0, 0, 7)); } g.globalAlpha = 1; },
  shrink(g, q, t, d, c) { const x = d * ease.in(q); g.fillStyle = c; for (let i = 0; i < 14; i++) { const p = x - i * 26; if (p > 0) { g.globalAlpha = 1 - i / 14; g.beginPath(); g.arc(p, Math.sin(p * 0.03) * 20, 4, 0, 7); g.fill(); } } g.globalAlpha = 1; lighter(g, () => put(g, glow(c), x, Math.sin(x * 0.03) * 20, 28)); },
  bamf(g, q, t, d, c) { for (const [x, k] of [[0, 1 - q * 1.6], [d, q * 2 - 1.1]]) if (k > 0) for (let i = 0; i < 7; i++) { g.globalAlpha = 0.7 * clamp(k * 1.5); put(g, halo(i % 2 ? c : '#241C4A'), x + (hash(i, 1) - 0.5) * 110, (hash(i, 2) - 0.5) * 110, 56); } g.globalAlpha = 1; },
};

// ---- when it lands: around 0, 0 and about r across. q is 0 to 1 ----------------------------------------------

function net(g, q, c) { const r = 170 * ease.outQuart(q), n = 11; g.lineCap = 'round'; for (const [w, col] of [[10, INK], [5, '#fff']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2; g.moveTo(0, 0); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } for (const k of [0.3, 0.55, 0.82]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + 0.2, b = ((i + 1) / n) * TAU + 0.2, m = (a + b) / 2; g.moveTo(Math.cos(a) * r * k, Math.sin(a) * r * k); g.quadraticCurveTo(Math.cos(m) * r * k * 0.78, Math.sin(m) * r * k * 0.78, Math.cos(b) * r * k, Math.sin(b) * r * k); } g.stroke(); } g.lineCap = 'butt'; void c; }
const ripples = (g, q, r, c, flat = 1) => { for (let i = 0; i < 5; i++) { const p = clamp(q * 1.5 - i * 0.13); if (!p || p >= 1) continue; g.globalAlpha = 1 - p; lines(g, c, 13 * (1 - p) + 3, () => g.ellipse(0, 0, r * p * 1.15, r * p * 1.15 * flat, 0, 0, 7)); } g.globalAlpha = 1; };
const styled = (kind, k = 1) => (g, q, t, r, c) => strike(g, kind, clamp(0.04 + q * 0.95), t, { x: 0, y: 0, r: r * k, color: c });

const HIT = {
  beam(g, q, t, r, c) { g.globalAlpha = 1 - q; burst(g, r * 1.1, q, c, 14); burst(g, r * 0.7, q, '#fff', 14); g.globalAlpha = 1; ripples(g, q, r, c); },
  thunder: styled('shock', 0.8), smash: styled('smash', 0.92), claw: styled('claw', 0.86), metal: (g, q, t, r, c) => SHOW.metal(g, q, t, r * 0.8, c), spell: styled('magic', 0.92), cosmic: styled('cosmic', 0.86), fire: styled('fire', 0.8), boom: styled('fire', 1),
  shield(g, q, t, r, c) { g.globalAlpha = 1 - q; burst(g, r, q, '#fff', 9); g.globalAlpha = 1; ripples(g, q, r, c); g.save(); g.translate(r * 0.9 * q, -r * 1.7 * q); g.rotate(t * 20); g.globalAlpha = clamp(3 - q * 3); disc(g, 50, c); g.restore(); },
  guns(g, q, t, r, c) { for (let i = 0; i < 8; i++) { const p = (q - i * 0.07) / 0.3, x = (hash(i, 3) - 0.5) * r * 1.5, y = (hash(i, 4) - 0.5) * r * 1.2; if (p < 0) continue; g.save(); g.translate(x, y); g.globalAlpha = clamp((1 - q) * 3); g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 11, 0, 7); g.fill(); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); for (let j = 0; j < 5; j++) { const a = hash(i, 10 + j) * TAU; g.moveTo(0, 0); g.lineTo(Math.cos(a) * 26, Math.sin(a) * 26); } g.stroke(); if (p < 1) { g.globalAlpha = 1 - p; burst(g, 58, p, '#FFE9A8', 8); burst(g, 34, p, c, 8); } g.restore(); } },
  arrow(g, q, t, r, c) { ripples(g, q, r * 0.8, c); g.save(); g.globalAlpha = clamp((1 - q) * 3); g.rotate(0.5 + Math.sin(t * 80) * 0.05 * (1 - q)); dart(g, 128, c); g.restore(); },
  gust(g, q, t, r, c) { g.lineCap = 'round'; for (let i = 0; i < 7; i++) { g.save(); g.rotate(i * 0.9 + q * 2.6); g.globalAlpha = 1 - q; lines(g, i % 2 ? '#fff' : c, 9, () => g.arc(0, 0, r * (0.3 + 0.8 * q) * (0.6 + 0.5 * hash(i, 1)), 0, 1.7)); g.restore(); } g.lineCap = 'butt'; },
  hex(g, q, t, r, c) { lighter(g, () => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + q * 1.4; g.strokeStyle = i % 3 ? c : '#fff'; g.globalAlpha = 1 - q; g.lineWidth = 9 * (1 - q) + 2; g.beginPath(); for (let j = 0; j <= 9; j++) { const k = j / 9, b = a + k * 1.7 * Math.sin(t * 5 + i), d = r * 1.15 * k * ease.outQuart(q); g.lineTo(Math.cos(b) * d, Math.sin(b) * d); } g.stroke(); } g.globalAlpha = 1 - q; put(g, glow(c), 0, 0, r * 0.8); g.globalAlpha = 1; }); },
  blur(g, q, t, r, c) { g.lineCap = 'round'; for (let i = 0; i < 18; i++) { const y = (i - 8.5) * r * 0.11, x = (hash(i, 1) - 0.5) * r + r * 2.4 * (q - 0.3) * (i % 2 ? 1 : -1); g.globalAlpha = 1 - q; lines(g, i % 3 ? c : '#fff', 7, () => { g.moveTo(x - r * 0.5, y); g.lineTo(x + r * 0.5, y); }); } g.globalAlpha = 1; g.lineCap = 'butt'; },
  shrink(g, q, t, r, c) { const p = q < 0.4 ? 1 - q / 0.4 : ease.back((q - 0.4) / 0.6); for (let i = 0; i < 4; i++) { g.globalAlpha = clamp((1 - q) * 2.2); lines(g, i % 2 ? '#fff' : c, 9, () => g.arc(0, 0, Math.max(2, r * p * (0.35 + i * 0.25)), 0, 7)); } g.globalAlpha = 1; },
  web(g, q, t, r, c) { g.save(); g.scale(r / 170, r / 170); g.globalAlpha = clamp((1 - q) * 2.4); net(g, clamp(q * 3), c); g.restore(); },
  sonic(g, q, t, r, c) { ripples(g, q, r * 1.15, c); }, psychic(g, q, t, r, c) { g.save(); g.rotate(Math.sin(t * 9) * 0.14); ripples(g, q, r * 1.15, c, 0.62); g.restore(); lighter(g, () => { g.globalAlpha = (1 - q) * 0.8; put(g, glow(c), 0, 0, r * 0.7); g.globalAlpha = 1; }); },
  blade(g, q, t, r, c) { for (const i of [3, 2, 1, 0]) { const p = clamp(q - i * 0.045); if (!p && i) continue; g.save(); g.globalAlpha = clamp((1 - q) * 2.4) * (i ? 0.34 - i * 0.08 : 1); g.rotate(-1 + ease.outQuart(clamp(p * 1.8)) * 1.9); g.translate(-r * 0.75, 0); crescent(g, r * 1.4, r * 0.15 * clamp(1.35 - q * 1.35, 0.04, 1), c); g.restore(); } if (q < 0.4) { g.globalAlpha = 1 - q * 2.5; burst(g, r * 0.5, q * 2.5, '#fff', 6); g.globalAlpha = 1; } },
  wood(g, q, t, r) { g.lineCap = 'round'; for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, L = r * 1.1 * ease.outQuart(clamp(q * 2)); g.globalAlpha = clamp((1 - q) * 3); for (const [w, col] of [[21, INK], [14, '#7A5230'], [4, '#A87848']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let j = 0; j <= 8; j++) { const k = j / 8, b = a + k * k * 1.6; g.lineTo(Math.cos(b) * L * k, Math.sin(b) * L * k); } g.stroke(); } g.fillStyle = '#8BC34A'; for (const k of [0.6, 0.95]) { const b = a + k * k * 1.6; g.beginPath(); g.ellipse(Math.cos(b) * L * k, Math.sin(b) * L * k - 10, 15, 8, b, 0, 7); g.fill(); } } g.globalAlpha = 1; g.lineCap = 'butt'; },
  ice(g, q, t, r, c) { for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU + hash(i, 1) * 0.3, L = r * (0.6 + 0.6 * hash(i, 2)) * ease.back(clamp(q * 2.6)); g.save(); g.rotate(a); g.globalAlpha = clamp((1 - q) * 2.6); g.translate(L * 0.42, 0); gem(g, L * 0.62, r * 0.09, c); g.restore(); } },
  force(g, q, t, r, c) { const k = r * 1.05 * ease.back(clamp(q * 2)); g.save(); g.globalAlpha = clamp((1 - q) * 2); g.beginPath(); g.arc(0, 0, Math.max(1, k), 0, 7); g.fillStyle = c; g.globalAlpha *= 0.28; g.fill(); g.clip(); g.globalAlpha = clamp((1 - q) * 2) * 0.8; g.strokeStyle = '#fff'; g.lineWidth = 2.5; for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const x = i * 46, y = j * 53 + (i % 2 ? 26 : 0); g.beginPath(); for (let h = 0; h < 7; h++) g.lineTo(x + Math.cos((h / 6) * TAU) * 30, y + Math.sin((h / 6) * TAU) * 30); g.stroke(); } g.restore(); g.globalAlpha = clamp((1 - q) * 2); lines(g, c, 12, () => g.arc(0, 0, Math.max(1, k), 0, 7)); g.globalAlpha = 1; },
  bamf(g, q, t, r, c) { for (let i = 0; i < 15; i++) { const a = hash(i, 1) * TAU, d = r * (0.2 + 0.9 * ease.out(q)) * hash(i, 2); g.globalAlpha = 0.85 * (1 - q); put(g, halo(i % 3 ? c : '#1E1740'), Math.cos(a) * d, Math.sin(a) * d - q * 40, r * (0.3 + 0.36 * hash(i, 3))); } g.globalAlpha = 1; },
  cards(g, q, t, r, c) { lighter(g, () => { for (let i = 0; i < 3; i++) { const p = clamp((q - i * 0.14) / 0.6); if (!p) continue; g.globalAlpha = 1 - p; put(g, glow(c), (i - 1) * r * 0.6, (i % 2 ? -0.35 : 0.25) * r, r * 0.75 * ease.outQuart(p)); } g.globalAlpha = 1; }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.4; g.save(); g.globalAlpha = clamp((1 - q) * 2); g.translate(Math.cos(a) * r * q * 1.2, Math.sin(a) * r * q * 1.2); g.rotate(t * 12 + i); card(g, 40, c); g.restore(); } },
  moon(g, q, t, r, c) { lighter(g, () => { g.globalAlpha = (1 - q) * 0.9; put(g, glow(c), 0, 0, r * 0.95); g.globalAlpha = 1; }); g.save(); g.globalAlpha = clamp((1 - q) * 2.2); g.rotate(-0.5 + q * 0.6); g.translate(-r * 0.25, 0); crescent(g, Math.max(1, r * 0.95 * ease.back(clamp(q * 2))), r * 0.24 * clamp(q * 2), c); g.restore(); },
  rings(g, q, t, r, c) { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + q * 5, d = r * (0.25 + 0.85 * ease.out(q)); g.save(); g.globalAlpha = clamp((1 - q) * 2.4); g.translate(Math.cos(a) * d, Math.sin(a) * d); g.rotate(a); lines(g, c, 12, () => g.ellipse(0, 0, 12, 34, 0, 0, 7)); g.restore(); } },
  stretch(g, q, t, r, c) { g.globalAlpha = 1 - q; burst(g, r * 1.05, q, INK, 11); burst(g, r * 0.94, q, c, 11); burst(g, r * 0.6, q, '#fff', 11); g.globalAlpha = 1; },
};

/** Some have a different way of showing off when nobody is being hit. */
const SHOW = {
  /** Wings, folding out from behind the card, and the wind they make. */
  gust(g, q, t, r, c) {
    const open = ease.back(clamp(q * 2.4)), a = clamp((1 - q) * 3.4), beat = Math.sin(q * 15) * 0.07 * clamp(q * 3); g.lineJoin = 'round';
    for (const s of [-1, 1]) { g.save(); g.scale(s, 1); for (let i = 8; i >= 0; i--) { const L = r * (1.42 - i * 0.075), w = r * 0.075; g.save(); g.globalAlpha = a; g.translate(r * 0.16, -r * 0.12 + i * 5); g.rotate((1 - open) * 1.35 + open * (-0.62 + i * 0.17 + beat)); g.fillStyle = i < 3 ? c : i % 2 ? '#E9EDF2' : '#B9C2CC'; g.strokeStyle = INK; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -w * 0.7); g.lineTo(L * 0.82, -w); g.quadraticCurveTo(L, -w * 0.8, L, 0); g.quadraticCurveTo(L * 0.9, w * 0.7, L * 0.7, w * 0.8); g.lineTo(0, w * 0.7); g.closePath(); g.stroke(); g.fill(); g.restore(); } g.restore(); }
    g.lineCap = 'round'; for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, p = clamp(q * 1.5 - hash(i, 4) * 0.4); if (!p || p >= 1) continue; const y = r * (0.35 + 0.6 * hash(i, 2)); g.globalAlpha = (1 - p) * 0.8; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(s * r * (0.5 + p * 1.1), y); g.lineTo(s * r * (0.8 + p * 1.3), y + 6); g.stroke(); } g.globalAlpha = 1; g.lineCap = 'butt';
  },
  /** A wall of sound: bars that jump to a beat, all the way round. */
  sonic(g, q, t, r, c) {
    const n = 34, a = clamp((1 - q) * 3), grow = ease.back(clamp(q * 3)); g.lineCap = 'round';
    for (const [col, w, k] of [[INK, 15, 1.03], [c, 10, 1], ['#FFFFFF', 3.5, 0.94]]) { g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.beginPath(); for (let i = 0; i < n; i++) { const an = (i / n) * TAU, beat = 0.5 + 0.5 * Math.sin(q * 34 + i * 1.7) * Math.cos(i * 0.9 + q * 11), d0 = r * 0.72 * grow, d1 = d0 + r * (0.12 + 0.62 * beat) * grow * (1 - q * 0.35) * k; g.moveTo(Math.cos(an) * d0, Math.sin(an) * d0); g.lineTo(Math.cos(an) * d1, Math.sin(an) * d1); } g.stroke(); }
    g.globalAlpha = 1; g.lineCap = 'butt';
  },
  /** A mind opening: an eye of light. The cards next to it feel it too, see game.js. */
  psychic(g, q, t, r, c) {
    const open = ease.out(clamp(q * 2.6)), a = clamp((1 - q) * 3), w = r * 1.35, h = r * 0.95 * open; lighter(g, () => { g.globalAlpha = a * 0.75; put(g, glow(c), 0, 0, r * 1.15); }); g.globalAlpha = a; g.lineJoin = 'round';
    for (const [col, lw] of [[INK, 15], [c, 9], ['#FFFFFF', 3]]) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(-w, 0); g.quadraticCurveTo(0, -h * 1.7, w, 0); g.quadraticCurveTo(0, h * 1.7, -w, 0); g.closePath(); g.stroke(); }
    g.strokeStyle = c; g.lineCap = 'round'; for (let i = 0; i < 18; i++) { const an = (i / 18) * TAU + q * 0.8, d = r * (0.98 + 0.06 * Math.sin(q * 20 + i)); if (Math.abs(Math.sin(an)) < 0.35) continue; g.globalAlpha = a * 0.9; g.lineWidth = 6; g.beginPath(); g.moveTo(Math.cos(an) * d, Math.sin(an) * d * open); g.lineTo(Math.cos(an) * d * 1.22, Math.sin(an) * d * 1.22 * open); g.stroke(); } g.globalAlpha = 1; g.lineCap = 'butt';
  },
  /** Three arrows, one after the other, all in the same card. */
  arrow(g, q, t, r, c) { for (const [i, an] of [0.55, 2.5, -0.75].entries()) { const p = clamp((q - i * 0.13) / 0.1); if (!p) continue; const since = q - i * 0.13 - 0.1; g.save(); g.globalAlpha = clamp((1 - q) * 3.4); g.rotate(an + (since > 0 ? Math.sin(since * 90) * 0.06 * Math.exp(-since * 16) : 0)); g.translate(-r * (0.42 + 2 * (1 - p)), 0); dart(g, r * 0.95, c); g.restore(); if (since > 0 && since < 0.2) { g.save(); g.rotate(an); g.translate(-r * 0.42, 0); g.globalAlpha = 1 - since * 5; burst(g, r * 0.4, since * 5, '#fff', 7); g.restore(); } } g.globalAlpha = 1; },
  /** Steel plates come flying in from all sides and lock together. */
  metal(g, q, t, r) {
    const n = 9, a = clamp((1 - q) * 3.4), lock = clamp((q - 0.3) / 0.12); g.lineJoin = 'round';
    for (let i = 0; i < n; i++) {
      const p = clamp((q - i * 0.012) / 0.3), ang = (i / n) * TAU + 0.2, d = r * lerp(1.9, 0.72, ease.in(p)), w = r * 0.56, h = r * 0.4; if (!p) continue;
      g.save(); g.globalAlpha = Math.min(a, p * 3); g.rotate(ang); g.translate(d + Math.sin(q * 70) * 5 * (1 - lock) * lock, 0); g.rotate((1 - p) * 2.2); const s = g.createLinearGradient(-h / 2, -w / 2, h / 2, w / 2); s.addColorStop(0, '#F3F6FA'); s.addColorStop(0.45, '#AEB9C6'); s.addColorStop(0.55, '#7C8796'); s.addColorStop(1, '#D5DDE6');
      g.fillStyle = s; g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.moveTo(-h / 2, -w * 0.4); g.lineTo(h / 2, -w * 0.62); g.lineTo(h / 2, w * 0.62); g.lineTo(-h / 2, w * 0.4); g.closePath(); g.stroke(); g.fill(); g.fillStyle = INK; for (const y of [-0.3, 0.3]) { g.beginPath(); g.arc(h * 0.18, w * y, 5, 0, 7); g.fill(); } g.restore();
    }
    if (q > 0.3 && q < 0.72) { const p = (q - 0.3) / 0.42; g.strokeStyle = '#FFE9A8'; g.lineCap = 'round'; for (let i = 0; i < 18; i++) { const b = hash(i, 3) * TAU, d = r * (0.7 + 0.6 * ease.out(p) * (0.5 + hash(i, 5))); g.globalAlpha = (1 - p) * 0.95; g.lineWidth = 5 * (1 - p) + 1; g.beginPath(); g.moveTo(Math.cos(b) * d, Math.sin(b) * d); g.lineTo(Math.cos(b) * (d + 22), Math.sin(b) * (d + 22)); g.stroke(); } g.lineCap = 'butt'; }
    g.globalAlpha = 1;
  },
  /** Rings that close in, and then burst out much bigger than before. */
  shrink(g, q, t, r, c) { const small = q < 0.34, k = small ? 1 - q / 0.34 : ease.outQuart((q - 0.34) / 0.66); for (let i = 0; i < 5; i++) { g.globalAlpha = small ? 0.9 : clamp((1 - q) * 2.4); lines(g, i % 2 ? '#fff' : c, 9, () => g.arc(0, 0, Math.max(2, r * k * (0.35 + i * 0.24)), 0, 7)); } g.globalAlpha = 1; },
};

/** Around a card that has just arrived, or a slot that has just been filled. */
export function land(g, who, p, t, x, y, r) { if (p <= 0 || p >= 1) return; g.save(); g.translate(x, y); (HIT[who.sig] || HIT.blade)(g, p, t, r, who.glow); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }

/** The same, small: for a spot in the bottom row, the corner, or the villain's little frame. */
export function tiny(g, who, p, t, x, y, r) { if (p <= 0 || p >= 1) return; g.save(); g.translate(x, y); g.scale(r / 150, r / 150); land(g, who, p, t, 0, 0, 150); g.restore(); }
/** A hero showing what they can do, behind their own card. */
export function show(g, who, p, t, x, y, r) { if (!SHOW[who.sig]) { tiny(g, who, p, t, x, y, r); return; } if (p <= 0 || p >= 1) return; g.save(); g.translate(x, y); g.scale(r / 150, r / 150); SHOW[who.sig](g, p, t, 150, who.glow); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }

/** What the card itself does meanwhile. p: 0 to 1. Returns how big it is, and how far it has moved across and down. */
export const TRICK = {
  shrink: (p) => [p < 0.3 ? lerp(1.42, 0.1, ease.in(p / 0.3)) : p < 0.42 ? 0.1 : p < 0.86 ? lerp(0.1, 2.1, ease.back(clamp((p - 0.42) / 0.2))) : lerp(2.1, 1, ease.inOut((p - 0.86) / 0.14))],
  blur: (p, slot) => { const far = [0, 1, -1, 0.7, 0], q = clamp(p / 0.72) * 4, i = Math.min(3, Math.floor(q)), way = lerp(far[i], far[i + 1], ease.inOut(q - i)); return [1.2, 0, way > 0 ? way * Math.max(150, 716 - slot.y) : way * Math.max(60, slot.y - 206)]; }, // up and down the side
  bamf: (p) => [p < 0.12 ? 1.42 : p < 0.46 ? 0 : p < 0.86 ? 1.42 : lerp(1.42, 1, (p - 0.86) / 0.14)],
  stretch: (p) => [1.42 + Math.sin(clamp(p * 1.4) * Math.PI * 3) * 0.3 * (1 - p)],
};

/** The whole move at full size, from one point to another. q: how far along it is, 0 to 1. */
export function shoot(g, who, q, t, from, to) { if (q <= 0 || q >= 1) return; const dx = to.x - from.x, dy = to.y - from.y; g.save(); g.translate(from.x, from.y); g.rotate(Math.atan2(dy, dx)); (FLY[who.sig] || FLY.blade)(g, q, t, Math.hypot(dx, dy), who.glow); g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }

/** What a hero has, on its way from their spot to the villain. It runs down the side of the picture and along the bottom, never across the player's face. Weak ones do not get far. */
export function comet(g, c, t, tx, ty) {
  const { from, color, p, weak } = c;
  if (p <= 0 || p >= 1) return;
  if (weak) { for (let j = 0; j < 5; j++) { g.globalAlpha = 0.55 * (1 - p); put(g, halo('#A9A298'), from.x + (hash(j, 1) - 0.5) * 50 * (1 + p), from.y + 40 + p * 60 + (hash(j, 2) - 0.5) * 36, 14 + 24 * p); } g.globalAlpha = 1; return; }
  const out = from.x < tx ? -1 : 1, x1 = from.x + out * 4, y1 = Math.max(from.y + 150, 800), x2 = tx + out * 170, y2 = ty + 84, at = (q) => { const u = 1 - q; return [u * u * u * from.x + 3 * u * u * q * x1 + 3 * u * q * q * x2 + q * q * q * tx, u * u * u * (from.y + 30) + 3 * u * u * q * y1 + 3 * u * q * q * y2 + q * q * q * ty]; };
  const go = ease.inOut(clamp(p / 0.56)), fade = clamp((1 - p) * 2.4);
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
  for (const [col, w, a] of [[color, 20, 0.35], [color, 9, 0.9], ['#FFFFFF', 4, 1]]) { g.globalAlpha = a * fade; g.strokeStyle = col; g.lineWidth = w * fade; g.beginPath(); for (let j = 0; j <= 14; j++) { const q = clamp(go - 0.45 * (1 - j / 14) * (1 - clamp((p - 0.56) * 2.4))); const [x, y] = at(q); j ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  g.globalAlpha = fade; const [hx, hy] = at(go); put(g, glow(color), hx, hy, 44 + Math.sin(t * 40) * 4); g.restore(); g.globalAlpha = 1;
}
