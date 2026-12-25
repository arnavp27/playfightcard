// Effects shared by the big scenes: light, sparks, things that break, and a fighting style for every villain.
// Which villain fights how is "fx" in data/stats.json.
import { INK, BONE, YELLOW } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { line } from './type.js';
import { sheet, alpha, mix } from './art.js';

const TAU = Math.PI * 2;
export const rnd = (a, b) => a + Math.random() * (b - a);
export const quietly = (p) => { p.catch(() => {}); }; // leaving the game cancels everything still moving
/** Steady noise: the same numbers in always give the same number out. */
export const hash = (i, j = 0) => { const v = Math.sin(i * 127.1 + j * 311.7) * 43758.5453; return v - Math.floor(v); };

// ---- light ------------------------------------------------------------------------------

const kept = new Map();
const once = (key, make) => { let v = kept.get(key); if (!v) { if (kept.size > 14) kept.clear(); v = make(); kept.set(key, v); } return v; };
const round = (size, stops) => sheet(size, size, (g) => { const r = size / 2, q = g.createRadialGradient(r, r, 0, r, r, r); for (const [at, c] of stops) q.addColorStop(at, c); g.fillStyle = q; g.fillRect(0, 0, size, size); });

/** A ball of light, white in the middle. */
export const glow = (color = '#FFAA28') => once(`glow${color}`, () => round(192, [[0, '#fff'], [0.16, alpha(color, 0.95)], [0.5, alpha(color, 0.34)], [1, alpha(color, 0)]]));
/** The same without the white, for light coming from behind something. */
export const halo = (color) => once(`halo${color}`, () => round(192, [[0, alpha(color, 0.95)], [0.45, alpha(color, 0.45)], [1, alpha(color, 0)]]));
const smoke = () => once('smoke', () => round(128, [[0, alpha(INK, 0.9)], [0.5, alpha(INK, 0.5)], [1, alpha(INK, 0)]]));

/** Rays that fade out before they reach anything important. */
export const rays = (color = '#FFD65A') => once(`rays${color}`, () => sheet(640, 640, (g) => {
  g.translate(320, 320); g.fillStyle = color;
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU, b = a + (i % 2 ? 0.1 : 0.17); g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * 460, Math.sin(a) * 460); g.lineTo(Math.cos(b) * 460, Math.sin(b) * 460); g.fill(); }
  const q = g.createRadialGradient(0, 0, 28, 0, 0, 314);
  q.addColorStop(0, '#000'); q.addColorStop(0.45, 'rgba(0,0,0,.62)'); q.addColorStop(1, 'transparent');
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = q; g.fillRect(-320, -320, 640, 640);
}));

export const put = (g, img, x, y, r) => g.drawImage(img, x - r, y - r, r * 2, r * 2);

/** Is the head cut off by the top of the photo? Then it must not stick out over anything. */
export function flatTop(cut) { const d = cut.getContext('2d').getImageData(0, 1, cut.width, 1).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++; return n > cut.width * 0.3; }

/** A picture as one flat colour, for silhouettes and rim light. */
export const flat = (cut, color) => sheet(cut.width, cut.height, (g) => { g.drawImage(cut, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, cut.width, cut.height); });

/** A crooked line of lightning. The same seed always gives the same bolt. */
export function bolt(g, x0, y0, x1, y1, { color = '#fff', w = 8, seed = 0, jag = 0.2, forks = 2 } = {}) {
  const n = 11, dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, pts = [[x0, y0]];
  for (let i = 1; i < n; i++) { const p = i / n, j = (hash(seed, i) - 0.5) * len * jag; pts.push([x0 + dx * p + nx * j, y0 + dy * p + ny * j]); }
  pts.push([x1, y1]);
  const a = g.globalAlpha; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const [c, k, m] of [[color, 3, 0.35], [color, 1.2, 0.9], ['#fff', 0.5, 1]]) { g.globalAlpha = a * m; g.strokeStyle = c; g.lineWidth = w * k; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); }
  g.globalAlpha = a; g.lineCap = 'butt';
  for (let i = 0; i < forks; i++) { const [x, y] = pts[3 + i * 2], q = Math.atan2(dy, dx) + (hash(seed, 40 + i) - 0.5) * 2.2, d = len * (0.18 + hash(seed, 60 + i) * 0.2); bolt(g, x, y, x + Math.cos(q) * d, y + Math.sin(q) * d, { color, w: w * 0.5, seed: seed + 3 + i, jag, forks: 0 }); }
}

/** Comic-book lines rushing in from the edges. They stop short of the middle. */
export function focus(g, t, a, { cx = 350, cy = 640, rx = 330, ry = 500, dark = INK, light = '#FFFFFF' } = {}) {
  const n = 64, step = Math.floor(t * 24);
  for (const [color, off] of [[dark, 0], [light, 0.5]]) {
    g.globalAlpha = a * (off ? 0.85 : 0.7); g.fillStyle = color; g.beginPath();
    for (let i = 0; i < n; i++) {
      const j = hash(i + step * 7.3, off), ang = ((i + off + j * 0.6) / n) * TAU, wide = 0.006 + j * 0.02, reach = lerp(1.35, 0.98, a) + j * 0.35;
      g.moveTo(cx + Math.cos(ang) * rx * reach, cy + Math.sin(ang) * ry * reach);
      g.lineTo(cx + Math.cos(ang - wide) * 1500, cy + Math.sin(ang - wide) * 1500); g.lineTo(cx + Math.cos(ang + wide) * 1500, cy + Math.sin(ang + wide) * 1500);
    }
    g.fill();
  }
  g.globalAlpha = 1;
}

// ---- things that fly --------------------------------------------------------------------------

/** Sparks, flashes, shock rings and puffs of dust. */
export class Sparks {
  constructor() { this.list = []; this.flares = []; this.rings = []; this.puffs = []; }

  burst(x, y, n, { power = 1, colors = [YELLOW, '#FFFFFF'], g = 1300, drag = 1.6, life = 0.8, w = 6.5, up = 160, tail = 0.03, aim = null, spread = 0.6 } = {}) {
    for (let i = 0; i < n; i++) {
      const a = aim == null ? rnd(0, TAU) : aim + rnd(-spread, spread), v = rnd(180, 760) * power;
      this.list.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - up * power, g, drag, age: 0, life: rnd(life * 0.45, life), w: rnd(w * 0.45, w), c: colors[i % colors.length], tail });
    }
  }
  flare(x, y, r, color, life = 0.34) { this.flares.push({ x, y, r, color, life, age: 0 }); }
  ring(x, y, r, { color = '#FFFFFF', w = 24, life = 0.5, delay = 0, squash = 1 } = {}) { this.rings.push({ x, y, r, color, w, life, squash, age: -delay }); }
  puff(x, y, r, color = BONE, life = 0.7, vx = 0, vy = 0) { this.puffs.push({ x, y, r, color, life, vx, vy, age: 0 }); }

  step(dt) {
    for (const p of this.list) { p.age += dt; const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const p of this.puffs) { p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    for (const k of ['flares', 'rings']) for (const p of this[k]) p.age += dt;
    for (const k of ['list', 'flares', 'rings', 'puffs']) this[k] = this[k].filter((p) => p.age < p.life);
  }

  draw(g) {
    for (const p of this.puffs) { const k = p.age / p.life; g.globalAlpha = 0.6 * (1 - k); g.fillStyle = p.color; g.beginPath(); g.arc(p.x, p.y, p.r * (0.5 + k), 0, 7); g.fill(); }
    for (const p of this.rings) if (p.age > 0) { const k = p.age / p.life, r = p.r * ease.out(k); g.globalAlpha = 1 - k; g.strokeStyle = p.color; g.lineWidth = lerp(p.w, 2, k); g.beginPath(); g.ellipse(p.x, p.y, r, r * p.squash, 0, 0, 7); g.stroke(); }
    if (this.flares.length) { g.globalCompositeOperation = 'lighter'; for (const p of this.flares) { const k = p.age / p.life; g.globalAlpha = 1 - k; put(g, glow(p.color), p.x, p.y, p.r * (0.55 + 0.45 * ease.out(k))); } g.globalCompositeOperation = 'source-over'; }
    g.lineCap = 'round';
    for (const p of this.list) { const k = 1 - p.age / p.life; g.globalAlpha = clamp(k * 2.5); g.strokeStyle = p.c; g.lineWidth = p.w * (0.45 + 0.55 * k); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * p.tail, p.y - p.vy * p.tail); g.stroke(); }
    g.globalAlpha = 1; g.lineCap = 'butt';
  }
}

/** Break a picture into pieces around the point that was hit. They fly by themselves: see flyPieces. */
export function shatter(pane, box, hx, hy, { spokes = 13, rings = [48, 125, 560], speed = [620, 1500], lift = 420 } = {}) {
  const n = spokes, turn = rnd(0, 6), out = [];
  const spoke = Array.from({ length: n }, (_, i) => turn + ((i + rnd(-0.28, 0.28)) / n) * TAU);
  const ring = rings.map((r, q) => spoke.map((a) => { const d = r * (q === rings.length - 1 ? 1 : rnd(0.72, 1.25)); return [hx + Math.cos(a) * d, hy + Math.sin(a) * d]; }));
  const cut = (pts) => {
    const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
    const x0 = Math.max(0, Math.min(...xs)), y0 = Math.max(0, Math.min(...ys)), x1 = Math.min(pane.width, Math.max(...xs)), y1 = Math.min(pane.height, Math.max(...ys));
    if (x1 - x0 < 5 || y1 - y0 < 5) return;
    const cv = sheet(x1 - x0, y1 - y0, (g) => {
      g.translate(-x0, -y0); trace(g, pts);
      g.save(); g.clip(); g.drawImage(pane, 0, 0); g.restore();
      g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2.5; g.stroke();
    });
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, d = Math.hypot(cx - hx, cy - hy) || 1, v = rnd(...speed);
    out.push({ cv, x: box.x + cx, y: box.y + cy, vx: ((cx - hx) / d) * v, vy: ((cy - hy) / d) * v - lift, r: 0, vr: rnd(-11, 11), f: 0, vf: rnd(5, 15) });
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    cut([[hx, hy], ring[0][i], ring[0][j]]);
    for (let q = 0; q < rings.length - 1; q++) cut([ring[q][i], ring[q + 1][i], ring[q + 1][j], ring[q][j]]);
  }
  return out;
}
const trace = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

export function flyPieces(list, dt) { for (const b of list) { b.vy += 2300 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; b.f += b.vf * dt; } return list.filter((b) => b.y < 1460 && b.x > -200 && b.x < 920); }
export function drawPieces(g, list) { for (const b of list) { g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.f)); g.drawImage(b.cv, -b.cv.width / 2, -b.cv.height / 2); g.restore(); } }

/** Cut a line of capitals into letters that can move on their own. paint draws one of them at (pad, pad). */
export function letters(text, cap, width, { max = 104, pad = 24, deep = 18, track = 4 } = {}, paint) {
  const u = line(text, { fit: width / cap, track, max }).u, wide = (t) => line(t, { u, track }).w * cap, all = Math.min(width, wide(text)), squeeze = all / wide(text), out = [];
  [...text].forEach((ch, i) => {
    if (ch === ' ') return;
    const w = wide(ch), cv = sheet(w + pad * 2 + deep, cap + pad * 2 + deep, (g) => paint(g, ch, u, pad, deep));
    out.push({ ch, cv, w, pad, squeeze, x: (wide(text.slice(0, i + 1)) - w / 2) * squeeze - all / 2, k: 3, a: 0, r: 0, sq: 1, dy: 0 });
  });
  return out;
}
export function drawLetter(g, l, cap) { g.save(); g.globalAlpha *= l.a; g.translate(l.x, l.dy + (cap / 2) * (1 - l.sq)); g.rotate(l.r); g.scale(l.k * (2 - l.sq) * l.squeeze, l.k * l.sq); g.drawImage(l.cv, -l.w / 2 - l.pad, -cap / 2 - l.pad); g.restore(); }

// ---- what hangs in the air around each kind of villain ----------------------------------------------

const RATE = { fire: 60, cosmic: 64, magic: 10, shadow: 12, smash: 16, goo: 9, metal: 16, dust: 100, water: 26, claw: 26, shock: 12 };

function glyph(g, i, s) {
  g.beginPath();
  if (i === 0) { g.arc(0, 0, s, 0, 7); g.moveTo(s * 0.35, 0); g.arc(0, 0, s * 0.35, 0, 7); }
  else if (i === 1) { for (let k = 0; k < 4; k++) { const a = (k / 3) * TAU - 1.57; g.lineTo(Math.cos(a) * s, Math.sin(a) * s); } g.moveTo(-s * 0.5, s * 0.1); g.lineTo(s * 0.5, s * 0.1); }
  else if (i === 2) { g.moveTo(0, -s); g.lineTo(0, s); g.moveTo(-s * 0.6, -s * 0.4); g.lineTo(s * 0.6, -s * 0.4); g.moveTo(-s * 0.6, s * 0.5); g.lineTo(0, 0); g.lineTo(s * 0.6, s * 0.5); }
  else if (i === 3) { g.arc(0, 0, s, 0.7, 5.6); g.arc(s * 0.45, 0, s * 0.72, 5, 1.3, true); }
  else { g.moveTo(-s * 0.7, -s); g.lineTo(s * 0.7, -s * 0.3); g.lineTo(-s * 0.7, s * 0.3); g.lineTo(s * 0.7, s); }
}

export class Air {
  constructor(kind, color) { this.kind = kind; this.color = color; this.list = []; this.due = 0; }

  /** box: where it comes from. amount: 1 is plenty, 0 lets it die down. */
  step(dt, box, amount = 1) {
    this.due += dt * RATE[this.kind] * amount;
    while (this.due >= 1) { this.due -= 1; this.list.push(this.spawn(box)); }
    for (const p of this.list) { p.age += dt; p.vy += p.g * dt; if (p.fast) { p.vx *= 1 + p.fast * dt; p.vy *= 1 + p.fast * dt; } p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt; }
    this.list = this.list.filter((p) => p.age < p.life);
  }

  spawn({ x, y, w, h }) {
    const p = { x: rnd(x, x + w), y: rnd(y, y + h), vx: 0, vy: 0, g: 0, age: 0, life: 1, s: 5, r: rnd(0, 6), vr: 0, n: Math.random() }, q = rnd(0, TAU), far = rnd(30, 120), v = rnd(110, 340);
    return Object.assign(p, {
      fire: { y: y + h * rnd(0.7, 1.05), vx: rnd(-40, 40), vy: rnd(-430, -150), life: rnd(0.7, 1.5), s: rnd(4, 11), vr: rnd(-5, 5) },
      cosmic: { x: x + w / 2 + Math.cos(q) * far, y: y + h / 2 + Math.sin(q) * far, vx: Math.cos(q) * v, vy: Math.sin(q) * v, fast: 1.5, life: rnd(0.6, 1.3), s: rnd(2, 5) },
      magic: { vy: rnd(-95, -35), life: rnd(1.3, 2.4), s: rnd(14, 32), vr: rnd(-1.4, 1.4) },
      shadow: { y: y + h * rnd(0.5, 1.1), vx: rnd(-50, 50), vy: rnd(-130, -40), life: rnd(1.2, 2.2), s: rnd(70, 160) },
      smash: { y: y + h, vx: rnd(-170, 170), vy: rnd(-640, -180), g: 1400, life: 1.1, s: rnd(5, 17), vr: rnd(-8, 8) },
      goo: { y: y - 10, vy: rnd(30, 120), g: 520, life: 1.6, s: rnd(5, 13) },
      metal: { vx: rnd(-34, 34), vy: rnd(-34, 34), life: rnd(1.1, 2.1), s: rnd(10, 28), vr: rnd(-5, 5) },
      dust: { x: x - 60 + rnd(0, w * 0.9), vx: rnd(160, 560), vy: rnd(-50, 30), life: rnd(0.6, 1.5), s: rnd(2.5, 6.5) },
      water: { y: y + h, vx: rnd(-20, 20), vy: rnd(-270, -90), life: rnd(0.9, 1.8), s: rnd(4, 14) },
      claw: { y: y + h * rnd(0.3, 1), vx: rnd(-240, 240), vy: rnd(-330, -60), g: 420, life: rnd(0.4, 0.9), s: rnd(3, 6) },
      shock: { life: rnd(0.07, 0.18), s: rnd(110, 290), r: q },
    }[this.kind]);
  }

  draw(g) {
    const c = this.color, kind = this.kind;
    if (kind === 'fire' || kind === 'cosmic' || kind === 'claw') { g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; }
    for (const p of this.list) {
      const k = 1 - p.age / p.life, fade = Math.sin(k * Math.PI);
      if (kind === 'fire') { g.globalAlpha = clamp(k * 1.6); g.fillStyle = k > 0.7 ? '#FFF3C4' : k > 0.42 ? '#FFC04A' : c; const s = p.s * (0.4 + k * 0.6); g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.fillRect(-s / 2, -s / 2, s, s); g.restore(); }
      else if (kind === 'cosmic' || kind === 'claw') { g.globalAlpha = clamp(k * 2) * clamp(p.age * 8); g.strokeStyle = p.n > 0.6 ? '#fff' : c; g.lineWidth = p.s; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.07, p.y - p.vy * 0.07); g.stroke(); }
      else if (kind === 'magic') { g.save(); g.translate(p.x, p.y); g.rotate(p.r); for (const [w, col, a] of [[7, c, 0.45], [2.6, '#fff', 1]]) { g.globalAlpha = fade * a; g.strokeStyle = col; g.lineWidth = w; glyph(g, Math.floor(p.n * 5), p.s); g.stroke(); } g.restore(); }
      else if (kind === 'shadow') { g.globalAlpha = fade * 0.75; put(g, smoke(), p.x, p.y, p.s); if (p.n > 0.62) { g.globalAlpha = fade * 0.24; put(g, halo(c), p.x, p.y, p.s * 0.8); } }
      else if (kind === 'smash') { g.globalAlpha = clamp(k * 3); g.fillStyle = p.n > 0.5 ? '#8E857B' : '#5B534B'; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.beginPath(); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU, d = p.s * (0.65 + hash(i, p.n * 90) * 0.6); g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); g.restore(); }
      else if (kind === 'goo') { g.globalAlpha = 1; g.fillStyle = INK; g.beginPath(); g.moveTo(p.x, p.y - p.s * 4); g.quadraticCurveTo(p.x + p.s * 0.5, p.y - p.s, p.x + p.s, p.y); g.arc(p.x, p.y, p.s, 0, Math.PI); g.quadraticCurveTo(p.x - p.s * 0.5, p.y - p.s, p.x, p.y - p.s * 4); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(p.x - p.s * 0.35, p.y - p.s * 0.1, p.s * 0.28, 0, 7); g.fill(); }
      else if (kind === 'metal') { const shine = Math.abs(Math.sin(p.r * 2)); g.globalAlpha = clamp(fade * 2); g.fillStyle = shine > 0.9 ? '#fff' : shine > 0.5 ? '#C6CDD6' : '#7C8591'; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.beginPath(); g.moveTo(-p.s, 0); g.lineTo(0, -p.s * 0.2); g.lineTo(p.s, 0); g.lineTo(0, p.s * 0.2); g.fill(); g.restore(); }
      else if (kind === 'dust') { g.globalAlpha = clamp(fade * 1.4); g.fillStyle = p.n > 0.7 ? BONE : p.n > 0.35 ? c : mix(c, INK, 0.45); g.fillRect(p.x, p.y + Math.sin(p.age * 7 + p.r) * 10, p.s * 1.7, p.s); }
      else if (kind === 'water') { g.globalAlpha = fade; g.strokeStyle = p.n > 0.5 ? '#fff' : c; g.lineWidth = 2.6; g.beginPath(); g.arc(p.x + Math.sin(p.age * 6 + p.r) * 7, p.y, p.s, 0, 7); g.stroke(); }
      else if (kind === 'shock') { g.globalAlpha = clamp(k * 2); bolt(g, p.x, p.y, p.x + Math.cos(p.r) * p.s, p.y + Math.sin(p.r) * p.s, { color: c, w: 5, seed: Math.floor(p.n * 900) + Math.floor(p.age * 30), forks: 1 }); }
    }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt';
  }
}

// ---- the strike: one blow in each style ---------------------------------------------------------------
// p runs from 0 to 1. Held still at HOLD, a strike also makes the scenery behind its villain.

const HOLD = { fire: 0.3, cosmic: 0.5, magic: 0.5, shadow: 0.3, smash: 0.42, goo: 0.24, metal: 0.4, dust: 0.45, water: 0.3, claw: 0.42, shock: 0.4 };

const STRIKE = {
  claw(g, p, t, x, y, r, c) {
    const fade = clamp((1 - p) * 2.4);
    for (let i = 0; i < 4; i++) {
      const q = clamp((p - i * 0.06) / 0.22), off = (i - 1.5) * r * 0.42; if (!q) continue;
      const x0 = x + off + r * 0.6, y0 = y - r * 1.15, ex = lerp(x0, x + off - r * 0.6, q), ey = lerp(y0, y + r * 1.15, q), mx = (x0 + ex) / 2 + 34, my = (y0 + ey) / 2;
      for (const [col, m] of [[INK, 1.8], [c, 1.25], ['#FFFFFF', 0.55]]) { const w = r * 0.085 * m; g.globalAlpha = fade; g.fillStyle = col; g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo(mx + w, my, ex, ey); g.quadraticCurveTo(mx - w, my, x0, y0); g.fill(); }
    }
  },
  fire(g, p, t, x, y, r, c) {
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 20; i++) {
      const a = hash(i, 1) * TAU, d = r * (0.25 + 0.95 * hash(i, 2)) * ease.out(p) * (1 + Math.sin(t * 3 + i) * 0.08), s = r * (0.52 * (1 - p) + 0.12) * (0.6 + 0.7 * hash(i, 3)) * (1 + Math.sin(t * 11 + i * 2) * 0.12);
      g.globalAlpha = clamp(1.3 - p * 1.3) * 0.75; put(g, glow(i % 3 ? c : '#FFB43A'), x + Math.cos(a) * d, y + Math.sin(a) * d * 0.85 - p * r * 0.35, s);
    }
  },
  shock(g, p, t, x, y, r, c) {
    const step = Math.floor(t * 26), k = clamp((1 - p) * 1.8);
    for (let i = 0; i < 4; i++) { if (hash(i, step) < 0.25) continue; g.globalAlpha = k; bolt(g, x + (hash(i, step + 1) - 0.5) * r * 2.3, y - r * 1.5, x + (hash(i, step + 2) - 0.5) * r * 0.5, y + r * 0.2, { color: c, w: 5 + 12 * (1 - p), seed: step * 7 + i, forks: 3 }); }
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = k * (0.6 + hash(step) * 0.4); put(g, glow(c), x, y, r * 0.8);
  },
  cosmic(g, p, t, x, y, r, c) {
    const turn = 0.36; g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    const streaks = (q, out) => { for (let i = 0; i < 44; i++) { const a = hash(i, 4) * TAU, d = out ? r * (0.2 + 1.7 * q * (0.6 + 0.6 * hash(i, 5))) : r * 1.8 * (1 - q * 0.92) * (0.6 + 0.6 * hash(i, 5)), len = r * (out ? 0.3 * (1 - q) + 0.05 : 0.38 * (1 - q * 0.6)); g.globalAlpha = out ? 1 - q : clamp(q * 3); g.strokeStyle = i % 3 ? c : '#fff'; g.lineWidth = 3 + 4 * hash(i, 6); g.beginPath(); g.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g.lineTo(x + Math.cos(a) * (d + len), y + Math.sin(a) * (d + len)); g.stroke(); } };
    if (p < turn) { const q = p / turn; streaks(q, false); g.globalAlpha = q; put(g, glow(c), x, y, r * 0.42 * q); return; } // everything falls in...
    const q = (p - turn) / (1 - turn); streaks(q, true); // ...and comes back out
    g.globalAlpha = 1 - q; g.save(); g.translate(x, y); g.rotate(t * 0.9); put(g, rays(c), 0, 0, r * 1.9 * ease.out(0.25 + q * 0.75)); g.restore(); put(g, glow(c), x, y, r * (0.5 + q) * (1 - q * 0.4));
  },
  magic(g, p, t, x, y, r, c) {
    const R = r * 0.98 * ease.back(clamp(p / 0.4)) * (1 + Math.max(0, p - 0.65) * 1.3), a = clamp((1 - p) * 2.6); if (R < 4) return;
    g.translate(x, y); g.rotate(t * 0.7 + p * 1.6);
    for (const [w, col, m] of [[13, c, 0.42], [4, '#fff', 0.95]]) {
      g.globalAlpha = a * m; g.strokeStyle = col; g.lineWidth = w; g.beginPath();
      for (const q of [1, 0.86, 0.5]) { g.moveTo(R * q, 0); g.arc(0, 0, R * q, 0, 7); }
      for (const o of [0, 1]) for (let i = 0; i <= 3; i++) { const b = ((i / 3) + o / 6) * TAU; i ? g.lineTo(Math.cos(b) * R * 0.86, Math.sin(b) * R * 0.86) : g.moveTo(Math.cos(b) * R * 0.86, Math.sin(b) * R * 0.86); }
      for (let i = 0; i < 24; i++) { const b = (i / 24) * TAU; g.moveTo(Math.cos(b) * R * 0.89, Math.sin(b) * R * 0.89); g.lineTo(Math.cos(b) * R * (i % 2 ? 0.95 : 0.99), Math.sin(b) * R * (i % 2 ? 0.95 : 0.99)); }
      g.stroke();
      g.lineWidth = w * 0.7; for (let i = 0; i < 6; i++) { const b = ((i + 0.5) / 6) * TAU; g.save(); g.translate(Math.cos(b) * R * 0.68, Math.sin(b) * R * 0.68); g.rotate(-t * 1.4); glyph(g, i % 5, R * 0.085); g.stroke(); g.restore(); }
    }
  },
  shadow(g, p, t, x, y, r, c) {
    const rise = p < 0.3 ? ease.outQuart(p / 0.3) : 1 - ease.in((p - 0.3) / 0.7), base = y + r * 1.15;
    for (const row of [0, 1]) for (let i = 0; i < 15; i++) {
      const px = x + (i - 7 + row * 0.5) * r * 0.2 + (hash(i, row) - 0.5) * r * 0.1, h = r * (0.55 + 1.25 * hash(i, 7 + row)) * rise * (row ? 0.75 : 1), lean = (hash(i, 9 + row) - 0.5) * r * 0.34, w = r * 0.06;
      g.beginPath(); g.moveTo(px - w, base); g.lineTo(px + lean, base - h); g.lineTo(px + w, base); g.closePath(); g.fillStyle = row ? '#050404' : INK; g.fill();
      g.strokeStyle = c; g.globalAlpha = row ? 0.95 : 0.5; g.lineWidth = row ? 3.5 : 2; g.beginPath(); g.moveTo(px + lean, base - h); g.lineTo(px + w, base); g.stroke(); g.globalAlpha = 1;
    }
  },
  smash(g, p, t, x, y, r, c) {
    const base = y + r * 0.98, k = clamp((1 - p) * 2), grow = ease.outQuart(clamp(p / 0.35));
    g.lineJoin = 'round';
    for (let i = 0; i < 13; i++) { // the floor gives way
      const a = Math.PI + ((i + 0.5) / 13) * Math.PI + (hash(i, 2) - 0.5) * 0.16, L = r * (0.7 + 0.75 * hash(i, 3)) * grow; g.globalAlpha = k;
      for (const [col, w] of [[c, 15], [INK, 9], ['#fff', 2]]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.moveTo(x, base); for (let j = 1; j <= 5; j++) { const q = j / 5, b = a + (hash(i, 10 + j) - 0.5) * 0.34; g.lineTo(x + Math.cos(b) * L * q * 1.15, base + Math.sin(b) * L * q * 0.95); } g.stroke(); }
    }
    for (let i = 0; i < 20; i++) { const a = -Math.PI * hash(i, 21), v = r * (1.3 + 1.5 * hash(i, 22)), s = r * (0.03 + 0.055 * hash(i, 23)); g.globalAlpha = clamp((1 - p) * 3); g.fillStyle = i % 2 ? '#8E857B' : '#5B534B'; g.save(); g.translate(x + Math.cos(a) * v * p, base + Math.sin(a) * v * p * 1.5 + r * 2.6 * p * p); g.rotate(p * 9 * (hash(i, 24) - 0.5) * 2); g.beginPath(); for (let j = 0; j < 6; j++) { const b = (j / 6) * TAU, d = s * (0.7 + 0.55 * hash(i, 30 + j)); g.lineTo(Math.cos(b) * d, Math.sin(b) * d); } g.fill(); g.restore(); }
    for (let i = 0; i < 9; i++) { g.globalAlpha = 0.7 * k; put(g, halo('#CFC8BA'), x + (i - 4) * r * 0.32 * (0.6 + grow * 0.8), base + r * 0.02, r * (0.24 + 0.3 * p) * (0.7 + 0.6 * hash(i, 41))); }
  },
  goo(g, p, t, x, y, r, c) {
    const grow = p < 0.32 ? ease.outQuart(p / 0.32) : 1 - ease.in((p - 0.32) / 0.68), base = y + r * 1.3, n = 14;
    for (const row of [0, 1]) for (let i = 0; i < 9; i++) { // tendrils whipping up from below
      const L = r * (1.15 + 1.1 * hash(i, row)) * grow * (row ? 0.72 : 1), root = x + (i - 4 + row * 0.5) * r * 0.36, fat = r * (0.075 + 0.05 * hash(i, 3 + row)), lean = (i - 4) * 0.1 + (hash(i, 5) - 0.5) * 0.5, left = [], right = [];
      if (L < 6) continue;
      for (let j = 0; j <= n; j++) { const q = j / n, sway = Math.sin(t * 4.2 + i * 1.9 + q * 3.6) * r * 0.16 * q + lean * r * q * q, px = root + sway, py = base - L * q, w = fat * (1 - q) ** 0.8 * (1 + 0.22 * Math.sin(q * 16 - t * 6 + i)); left.push([px - w, py]); right.unshift([px + w, py]); }
      trace(g, [...left, ...right]); g.fillStyle = row ? '#141217' : '#08070A'; g.fill(); g.strokeStyle = c; g.lineJoin = 'round'; g.lineWidth = row ? 4.5 : 3; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 2.5; g.beginPath(); left.slice(2, 9).forEach(([a, d], j) => (j ? g.lineTo(a + fat * 0.5, d) : g.moveTo(a + fat * 0.5, d))); g.stroke();
    }
    if (p > 0.28 && p !== HOLD.goo) for (let i = 0; i < 20; i++) { const q = (p - 0.28) / 0.72, a = hash(i, 5) * TAU, v = r * (0.6 + 1.1 * hash(i, 6)), s = r * (0.03 + 0.06 * hash(i, 7)) * (1 - q * 0.7); g.fillStyle = '#08070A'; g.beginPath(); g.arc(x + Math.cos(a) * v * q, y + r * 0.3 + Math.sin(a) * v * q + r * 1.1 * q * q, s, 0, 7); g.fill(); g.strokeStyle = c; g.lineWidth = 2.5; g.stroke(); }
  },
  metal(g, p, t, x, y, r, c) {
    const clang = 0.38, q = p < clang ? ease.in(p / clang) : 0;
    for (let i = 0; i < 26; i++) {
      const a = ((i + 0.5 * hash(i, 1)) / 26) * TAU + t * 0.25, d = p < clang ? lerp(r * 2.1, r * (0.62 + 0.14 * hash(i, 2)), q) : lerp(r * (0.62 + 0.14 * hash(i, 2)), r * 2.6, ease.out((p - clang) / (1 - clang))), L = r * (0.24 + 0.24 * hash(i, 3)), w = r * (0.035 + 0.03 * hash(i, 4));
      g.save(); g.globalAlpha = clamp((1 - p) * 3); g.translate(x + Math.cos(a) * d, y + Math.sin(a) * d); g.rotate(a);
      g.fillStyle = '#E3E8EE'; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(0, -w); g.lineTo(L / 2, 0); g.fill(); g.fillStyle = '#6E7784'; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(0, w); g.lineTo(L / 2, 0); g.fill();
      g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath(); g.moveTo(-L / 2, 0); g.lineTo(0, w); g.lineTo(L / 2, 0); g.stroke(); g.restore();
    }
  },
  dust(g, p, t, x, y, r, c) {
    const k = clamp((1 - p) * 2); g.lineCap = 'round';
    for (let arm = 0; arm < 4; arm++) {
      g.strokeStyle = c; g.globalAlpha = 0.17 * k; g.lineWidth = r * 0.13; g.beginPath();
      for (let i = 0; i <= 16; i++) { const q = i / 16, a = arm * 1.571 + q * 3.4 - t * 3.4, d = r * (0.16 + 1.15 * q) * (0.55 + 0.7 * p); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8); } g.stroke();
      for (let i = 0; i < 34; i++) { const q = hash(i, arm), a = arm * 1.571 + q * 3.4 - t * 3.4 + (hash(i, arm + 9) - 0.5) * 0.5, d = r * (0.16 + 1.15 * q) * (0.55 + 0.7 * p), s = 3 + 7 * hash(i, arm + 5); g.globalAlpha = k; g.fillStyle = i % 4 === 0 ? BONE : i % 3 ? c : mix(c, INK, 0.45); g.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8, s * 1.6, s); }
    }
  },
  water(g, p, t, x, y, r, c) {
    const up = Math.sin(Math.min(1, p * 1.04) * Math.PI);
    for (let q = 0; q < 3; q++) {
      const level = y + r * 1.25 - r * (2.05 - q * 0.42) * up, w = 860, x0 = -70; g.beginPath(); g.moveTo(x0, 1420);
      const top = []; for (let i = 0; i <= 18; i++) { const a = i / 18, px = x0 + a * w, py = level + Math.sin(a * 11 + t * (5 + q * 1.6) + q * 2) * r * 0.09 + Math.sin(a * 23 - t * 7) * r * 0.03; top.push([px, py]); g.lineTo(px, py); }
      g.lineTo(x0 + w, 1420); g.closePath(); g.globalAlpha = 0.62; g.fillStyle = mix(c, q === 0 ? '#0A2A3A' : q === 1 ? '#123D55' : '#FFFFFF', q === 2 ? 0.12 : 0.5); g.fill();
      g.globalAlpha = 0.95; g.strokeStyle = '#fff'; g.lineWidth = 7 - q; g.beginPath(); top.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke();
    }
  },
};

export function strike(g, kind, p, t, { x, y, r = 360, color }) {
  if (p <= 0 || p >= 1) return;
  g.save(); STRIKE[kind](g, p, t, x, y, r, color); g.restore();
}
/** The same style, standing still behind its villain. */
export const scenery = (g, kind, t, o) => strike(g, kind, HOLD[kind], t, o);

// ---- the end of a card, one way for each style ------------------------------------------------------------

const ENDS = { fire: 'burn', shock: 'glitch', claw: 'slice', cosmic: 'swallow', magic: 'poof', shadow: 'melt', goo: 'melt', smash: 'shatter', metal: 'crush', dust: 'dust', water: 'wash' };

/** cv: the picture of the card, drawn at x, y. to: where the villain is. Returns something to draw with p from 0 to 1. */
export function wreck(kind, cv, x, y, { color, to, sparks }) {
  const w = cv.width, h = cv.height, cx = x + w / 2, cy = y + h / 2, seed = rnd(0, 99), how = ENDS[kind];
  let said = false; const first = (fn) => { if (!said) { said = true; fn(); } };
  const cols = 9, rows = 12, cw = w / cols, ch = h / rows;

  if (how === 'dust') return (g, p) => {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const n = hash(i + seed, j), q = clamp((p - (1 - i / cols) * 0.42 - n * 0.16) / 0.44);
      if (q <= 0) { g.drawImage(cv, i * cw, j * ch, cw, ch, x + i * cw, y + j * ch, cw + 0.6, ch + 0.6); continue; }
      if (q >= 1) continue;
      const s = cw * (1 - q) * 0.9; g.globalAlpha = 1 - q; g.fillStyle = n > 0.55 ? color : n > 0.25 ? '#8D857C' : '#4E4842';
      g.fillRect(x + i * cw + q * (70 + n * 230), y + j * ch - q * (30 + n * 120) + Math.sin(q * 7 + n * 9) * 12, s, s);
    }
    g.globalAlpha = 1;
  };

  if (how === 'burn') return (g, p) => {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const n = hash(i + seed, j), q = (p - (1 - (j + 1) / rows) * 0.5 - n * 0.16) / 0.15, px = x + i * cw, py = y + j * ch;
      if (q < 1) g.drawImage(cv, i * cw, j * ch, cw, ch, px, py, cw + 0.6, ch + 0.6);
      if (q > 0 && q < 1) { g.globalAlpha = 0.35 + q * 0.65; g.fillStyle = q > 0.7 ? '#2A1712' : q > 0.35 ? color : '#FFE7A0'; g.fillRect(px, py, cw + 0.6, ch + 0.6); g.globalAlpha = 1; }
      else if (q >= 1 && q < 3.4 && n > 0.5) { const a = (q - 1) / 2.4; g.globalAlpha = 1 - a; g.fillStyle = n > 0.75 ? color : '#3A322D'; g.fillRect(px + Math.sin(a * 8 + n * 20) * 12, py - a * 130, cw * 0.5 * (1 - a * 0.5), ch * 0.35); g.globalAlpha = 1; }
    }
    if (Math.random() < 0.5 && p < 0.7) sparks.burst(x + rnd(0, w), y + h * (1 - p * 1.3), 1, { colors: ['#FFD36B', color], g: -300, power: 0.25, life: 0.9, w: 5 });
  };

  if (how === 'glitch') return (g, p, t) => {
    if (p > 0.74) return;
    if (p > 0.5) { const q = (p - 0.5) / 0.24; g.fillStyle = q > 0.55 ? '#fff' : color; const a = w * (1.35 * (1 - q)), b = Math.max(2, h * Math.pow(1 - q, 5)); g.fillRect(cx - a / 2, cy - b / 2, a, b); first(() => sparks.burst(cx, cy, 16, { colors: [color, '#fff'], power: 0.8, life: 0.5 })); return; }
    const step = Math.floor(t * 22), bad = p / 0.5;
    for (let i = 0; i < 9; i++) { const sy = (i / 9) * h, sh = h / 9, off = (hash(i + seed, step) - 0.5) * 70 * bad; g.drawImage(cv, 0, sy, w, sh, x + off, y + sy, w, sh + 0.6); if (hash(i, step + 5) < bad * 0.55) { g.globalAlpha = 0.6; g.fillStyle = i % 3 ? color : '#fff'; g.fillRect(x + off - 10, y + sy + sh * 0.3, w * (0.4 + hash(i, step + 8)), sh * 0.34); g.globalAlpha = 1; } }
    if (hash(step) < 0.5) bolt(g, x + hash(step, 1) * w, y, x + hash(step, 2) * w, y + h, { color, w: 5, seed: step, forks: 1 });
  };

  if (how === 'slice') {
    const parts = [[[0, 0], [w, 0], [w, h * 0.2], [0, h * 0.44]], [[0, h * 0.44], [w, h * 0.2], [w, h * 0.56], [0, h * 0.8]], [[0, h * 0.8], [w, h * 0.56], [w, h], [0, h]]];
    const go = [[52, -70, 0.55], [-66, 0, -0.7], [30, 60, 0.45]];
    return (g, p) => {
      const q = clamp((p - 0.14) / 0.86);
      parts.forEach((pts, i) => { const [dx, dy, r] = go[i], my = (pts[0][1] + pts[2][1]) / 2; g.save(); g.globalAlpha = clamp((1 - q) * 4); g.translate(cx + dx * ease.out(q), y + my + dy * q + 900 * q * q); g.rotate(r * q); g.translate(-w / 2, -my); trace(g, pts); g.clip(); g.drawImage(cv, 0, 0); g.restore(); });
      if (p < 0.3) { g.globalAlpha = clamp((0.3 - p) * 8); g.lineCap = 'round'; for (const a of [0.44, 0.8]) for (const [c, lw] of [[color, 13], ['#fff', 5]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(x + w + 26, y + h * (a - 0.24) - 14); g.lineTo(x - 26, y + h * a + 14); g.stroke(); } g.globalAlpha = 1; g.lineCap = 'butt'; }
    };
  }

  if (how === 'swallow') return (g, p) => {
    for (let i = 5; i >= 0; i--) { const q = clamp(p - i * 0.03), e = ease.in(q), a = e * 4.4, dx = cx - to.x, dy = cy - to.y, k = 1 - e, px = to.x + (dx * Math.cos(a) - dy * Math.sin(a)) * k, py = to.y + (dx * Math.sin(a) + dy * Math.cos(a)) * k; if (k < 0.02) continue; g.save(); g.globalAlpha = i ? 0.22 : 1; g.translate(px, py); g.rotate(a * 2.2); g.scale(k * (1 + e * 0.5), k * (1 - e * 0.4)); g.drawImage(cv, -w / 2, -h / 2); g.restore(); }
    if (p > 0.94) first(() => sparks.flare(to.x, to.y, 130, color, 0.25));
  };

  if (how === 'poof') return (g, p) => {
    if (p < 0.5) { const q = p / 0.5, s = Math.cos(q * q * 22); g.save(); g.translate(cx, cy - ease.out(q) * 16); g.scale(s, 1 + q * 0.08); g.drawImage(cv, -w / 2, -h / 2); g.globalAlpha = q * 0.75; g.fillStyle = color; g.fillRect(-w / 2, -h / 2, w, h); g.restore(); return; }
    first(() => { for (let i = 0; i < 9; i++) sparks.puff(cx + rnd(-46, 46), cy + rnd(-56, 56), rnd(26, 58), i % 2 ? color : BONE, rnd(0.5, 0.9), rnd(-60, 60), rnd(-120, -20)); sparks.burst(cx, cy, 18, { colors: [color, '#fff'], power: 0.7, g: 200, life: 0.7 }); });
  };

  if (how === 'melt') return (g, p, t) => {
    const q = clamp((p - 0.34) / 0.66), cover = clamp(p / 0.34), top = y + q * q * h * 1.15;
    if (q === 0) g.drawImage(cv, x, y);
    if (q >= 0.98) return;
    g.save(); g.beginPath(); g.rect(x - 14, y - 10, w + 28, h + 260); g.clip(); g.beginPath(); g.moveTo(x - 6, top);
    for (let i = 0; i <= 6; i++) g.lineTo(x - 6 + (i / 6) * (w + 12), top + (q ? Math.sin(i * 1.9 + t * 6) * 9 : 0));
    const low = y + cover * h; for (let i = 6; i >= 0; i--) { const a = x - 6 + (i / 6) * (w + 12), d = low + (q ? 90 * q * hash(i + seed, 2) + q * 40 : (hash(i + seed, 3) - 0.3) * 46 * (1 - cover * 0.6)); g.quadraticCurveTo(a + w / 12, d - 16, a, d); }
    g.closePath(); g.fillStyle = '#0B0A0C'; g.globalAlpha = clamp((1 - q) * 5); g.fill(); g.strokeStyle = color; g.lineWidth = 4; g.stroke(); g.restore();
  };

  if (how === 'crush') return (g, p) => {
    const n = 4, q = clamp(p / 0.56) * n, i = Math.min(n - 1, Math.floor(q)), f = ease.out(clamp((q - i) * 2.2)), size = lerp([1, 0.74, 0.52, 0.36][i], [0.74, 0.52, 0.36, 0.26][i], f), tilt = lerp([0, 0.2, -0.3, 0.5][i], [0.2, -0.3, 0.5, 1.1][i], f), d = clamp((p - 0.6) / 0.4);
    g.save(); g.translate(cx, cy + 1300 * d * d); g.rotate(tilt + d * 6); g.transform(1, 0.35 * (1 - size) * (i % 2 ? 1 : -1), 0.3 * (1 - size), 1, 0, 0); g.scale(size * (i % 2 ? 0.86 : 1.1), size * (i % 2 ? 1.1 : 0.86)); g.drawImage(cv, -w / 2, -h / 2);
    if (i || f > 0.3) { g.globalAlpha = 0.5; g.strokeStyle = INK; g.lineWidth = 5; g.beginPath(); for (let k = 0; k < 4 + i * 2; k++) { g.moveTo((hash(k + seed, 1) - 0.5) * w, (hash(k + seed, 2) - 0.5) * h); g.lineTo((hash(k + seed, 3) - 0.5) * w, (hash(k + seed, 4) - 0.5) * h); } g.stroke(); } g.restore();
  };

  if (how === 'wash') { const dir = cx < 360 ? 1 : -1; return (g, p) => { const q = ease.in(p); g.save(); g.globalAlpha = clamp((1 - p) * 5); g.translate(cx + dir * 720 * q, cy + Math.sin(p * 9 + seed) * 30 + 330 * q); g.rotate(dir * q * 5); g.drawImage(cv, -w / 2, -h / 2); g.restore(); if (Math.random() < 0.7) sparks.burst(cx + dir * 720 * q, cy + 330 * q + 60, 2, { colors: ['#fff', color], power: 0.5, life: 0.6 }); }; }

  let list = shatter(cv, { x, y }, w * rnd(0.3, 0.7), h * rnd(0.3, 0.6), { spokes: 8, rings: [34, 240], speed: [260, 820], lift: 300 }), last = null;
  return (g, p, t) => { if (last != null) list = flyPieces(list, clamp(t - last, 0, 0.05)); last = t; drawPieces(g, list); };
}
