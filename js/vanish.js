// How a hero leaves when a villain wins: slowly, and in that villain's own way. The picture is taken apart grain by grain, and the
// grains drift off below and beside the player's face, never across it. Which villain does what is "fx" in data/stats.json.
import { W, H } from './config.js';
import { lerp, clamp, ease } from './stage.js';
import { sheet } from './art.js';
import { shatter } from './fx.js';

const CELL = 2, GW = W / CELL, GH = H / CELL, MOST = 26000;     // a grain is two units wide, and this many can fly at once
const FACE = { x: 366, y: 496, rx: 244, ry: 262 };              // nothing flies in here

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const noiseAt = (x, y) => { const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return v - Math.floor(v); };
/** Soft patches between 0 and 1. */
function patches(x, y, s) { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), v = h * h * (3 - 2 * h), n = (a, b) => noiseAt(i + a + s, j + b); return lerp(lerp(n(0, 0), n(1, 0), u), lerp(n(0, 1), n(1, 1), u), v); }
const cloud = (x, y, s) => patches(x * 4, y * 4, s) * 0.55 + patches(x * 11, y * 11, s + 9) * 0.3 + patches(x * 27, y * 27, s + 21) * 0.15;

/**
 * go(u, v, n, r): when a grain comes loose, from 0 to 1. u and v say where it is in the picture, n is a soft pattern, r is random.
 * edge: how long before that it changes to the colour in rim. spark: before that again it lights up for a moment. wisps: how many of the grains keep the villain's glow.
 * row(v): grains in the same row leave together.
 * start(k, r): the speed it leaves with. pull(x, y, t, s, h): the wind it ends up in. grip: how fast the wind takes hold of it.
 * fade: the colours it goes through on the way. light: it glows. life: how long it lasts, in seconds.
 */
const WAYS = {
  // The snap: carried off on a slow wind, along the row and up the side of the picture.
  dust: { go: (u, v, n) => u * 0.46 + v * 0.12 + n * 0.62 - 0.1, edge: 0.07, rim: '#4A3C32', start: (k, r) => [-40 - r * 70, -20 + k * 30], pull: (x, y, t, s) => { const side = x < 170 ? 1 : x < 260 ? (260 - x) / 90 : 0; return [(-168 - s * 60) * (1 - side) - 8 * side + 50 * Math.sin(y * 0.019 + t * 1.2 + s * 5) + 24 * Math.sin(x * 0.04 - t * 1.9), -14 - 176 * side + 42 * Math.sin(x * 0.016 + t * 1.1 + s * 4)]; }, grip: 1.7, fade: ['', '#A08C76', '#6A5B4E'], life: [1.6, 3.4] },
  // Burning paper: from the feet up, a bright edge, then embers.
  fire: { go: (u, v, n) => (1 - v) * 0.56 + n * 0.6 - 0.1, edge: 0.09, rim: '#FFB020', start: (k, r) => [(k - 0.5) * 60, -50 - r * 90], pull: (x, y, t, s) => [(x < 360 ? -34 : 34) + 40 * Math.sin(y * 0.03 + t * 2.2 + s * 6), -128 + 36 * Math.sin(t * 1.7 + s * 9)], grip: 1.8, fade: ['#FFE7A0', 'hot', '#5A2412'], light: true, life: [0.9, 2.3] },
  // Hexed: patches turn to light and float away like sparks from a wand.
  magic: { go: (u, v, n, r) => n * 0.95 + r * 0.12 - 0.12, edge: 0.13, rim: 'hot', start: (k, r) => [(k - 0.5) * 70, -30 - r * 50], pull: (x, y, t, s) => [(x < 360 ? -26 : 26) + 60 * Math.sin(t * 1.4 + s * 17), -46 + 44 * Math.cos(t * 1.8 + s * 23)], grip: 2.2, fade: ['#FFFFFF', 'hot', 'hot'], light: true, twinkle: true, life: [1.4, 3] },
  // Darkness runs down over them, and they go with it.
  shadow: { go: (u, v, n) => v * 0.5 + patches(u * 9, 0.5, 3) * 0.36 + n * 0.16, edge: 0.42, spark: 0.05, wisps: 0.16, rim: '#0B0A10', start: (k, r) => [0, 20 + r * 50], pull: (x, y, t, s) => [14 * Math.sin(t * 2 + s * 8), 175 + s * 90], grip: 1.3, fade: ['#14101C', '#0B0A10', '#0B0A10'], life: [1, 1.9] },
  goo: { go: (u, v, n) => v * 0.46 + patches(u * 8, 0.5, 5) * 0.42 + n * 0.14, edge: 0.46, spark: 0.04, wisps: 0.07, rim: '#0A0A0C', start: (k, r) => [0, 10 + r * 40], pull: (x, y, t, s) => [6 * Math.sin(t * 3 + s * 9), 240 + s * 130], grip: 1.1, fade: ['#0A0A0C', '#0A0A0C', '#0A0A0C'], life: [0.9, 1.7] },
  // Deleted, line by line.
  shock: { row: (v) => Math.floor(v * 34), go: (u, v, n, r, k) => 0.04 + noiseAt(k, 11) * 0.8 + r * 0.03, edge: 0.05, rim: 'hot', start: (k, r) => [(noiseAt(k * 77, 5) - 0.5) * 900, 0], pull: (x) => [x < 360 ? -60 : 60, 0], grip: 4, fade: ['hot', '#FFFFFF', 'hot'], light: true, twinkle: true, life: [0.35, 0.95] },
  // One wave, and nobody is standing there any more.
  water: { go: (u, v, n) => (1 - u) * 0.62 + n * 0.34, edge: 0.1, rim: '#BFE9F7', start: (k, r) => [-160 - r * 120, -60 - k * 80], pull: (x, y, t, s) => [-230 + 60 * Math.sin(t * 2.4 + s * 6), 60 * Math.sin(x * 0.022 + t * 3.2 + s * 2) + (x < 120 ? 120 : 10)], grip: 2, fade: ['', '#8FD6EE', '#EAFBFF'], life: [1.3, 2.4] },
};

/** Everything that is in the air. */
export class Grains {
  constructor(kind, hot, hole) {
    const f = () => new Float32Array(MOST);
    this.kind = kind; this.hot = hot; this.way = WAYS[kind] || (kind === 'cosmic' ? { ...WAYS.magic, twinkle: false } : WAYS.dust); if (PIECES[kind] && kind !== 'cosmic') this.way = { ...WAYS.dust, rim: '#CFC8BA', fade: ['#CFC8BA', '#8A8178', '#5B534B'] }; this.hole = hole; this.n = 0; this.x = f(); this.y = f(); this.vx = f(); this.vy = f(); this.age = f(); this.life = f(); this.seed = f(); this.own = new Uint8Array(MOST * 3); this.big = new Uint8Array(MOST);
    this.fade = this.way.fade.map((c) => (c ? rgb(c === 'hot' ? hot : c) : null)); this.rim = rgb(this.way.rim === 'hot' ? hot : this.way.rim); this.glow = rgb(hot);
    this.cv = sheet(GW, GH, () => {}); this.c = this.cv.getContext('2d'); this.im = this.c.createImageData(GW, GH); this.px = this.im.data; this.all = new Uint32Array(this.px.buffer);
  }

  add(x, y, vx, vy, life, seed, r, g, b, big) {
    const i = this.n < MOST ? this.n++ : Math.floor(Math.random() * MOST);
    this.x[i] = x; this.y[i] = y; this.vx[i] = vx; this.vy[i] = vy; this.age[i] = 0; this.life[i] = life; this.seed[i] = seed; this.big[i] = big; this.own[i * 3] = r; this.own[i * 3 + 1] = g; this.own[i * 3 + 2] = b;
  }

  step(dt, t) {
    const { way, x, y, vx, vy, age, life, seed, own, big, hole } = this, k = 1 - Math.exp(-way.grip * dt);
    for (let i = 0; i < this.n; i++) {
      age[i] += dt;
      if (age[i] >= life[i] || y[i] > H + 20 || x[i] > W + 30 || x[i] < -30) { // the last one takes the place of the one that left
        const j = --this.n; if (i === j) break;
        x[i] = x[j]; y[i] = y[j]; vx[i] = vx[j]; vy[i] = vy[j]; age[i] = age[j]; life[i] = life[j]; seed[i] = seed[j]; big[i] = big[j]; own[i * 3] = own[j * 3]; own[i * 3 + 1] = own[j * 3 + 1]; own[i * 3 + 2] = own[j * 3 + 2]; i--; continue;
      }
      const w = way.pull(x[i], y[i], t, seed[i], hole);
      vx[i] += (w[0] - vx[i]) * k; vy[i] += (w[1] - vy[i]) * k;
      // Around the face, like water around a stone.
      const dx = (x[i] - FACE.x) / FACE.rx, dy = (y[i] - FACE.y) / FACE.ry, d = dx * dx + dy * dy;
      if (d < 1.2) { const q = (1.2 - d) * 1500 * dt, l = Math.sqrt(d) + 0.01; vx[i] += (dx / l) * q * 1.2; vy[i] += (dy / l) * q * 0.7; if (d < 1) { const o = 1 / l; x[i] += (FACE.x + dx * o * FACE.rx - x[i]) * 0.2; y[i] += (FACE.y + dy * o * FACE.ry - y[i]) * 0.2; } }
      x[i] += vx[i] * dt; y[i] += vy[i] * dt;
    }
  }

  draw(g, t) {
    if (!this.n) return;
    const { px, all, x, y, age, life, seed, own, big, fade, way } = this; all.fill(0);
    for (let i = 0; i < this.n; i++) {
      const gx = x[i] >> 1, gy = y[i] >> 1; if (gx < 0 || gy < 0 || gx >= GW - 1 || gy >= GH - 1) continue;
      const p = age[i] / life[i], half = p < 0.5 ? 0 : 1, q = p < 0.5 ? p * 2 : p * 2 - 1, a = fade[half], b = fade[half + 1], j = i * 3;
      const r0 = a ? a[0] : own[j], g0 = a ? a[1] : own[j + 1], b0 = a ? a[2] : own[j + 2], r1 = b ? b[0] : own[j], g1 = b ? b[1] : own[j + 1], b1 = b ? b[2] : own[j + 2];
      let al = p < 0.6 ? 255 : 255 * (1 - (p - 0.6) / 0.4); if (way.twinkle) al *= 0.45 + 0.55 * Math.sin(seed[i] * 90 + t * 13);
      if (al < 8) continue; const o = (gy * GW + gx) * 4;
      if (way.wisps && seed[i] < way.wisps) { px[o] = this.glow[0]; px[o + 1] = this.glow[1]; px[o + 2] = this.glow[2]; px[o + 3] = al; continue; }
      px[o] = r0 + (r1 - r0) * q; px[o + 1] = g0 + (g1 - g0) * q; px[o + 2] = b0 + (b1 - b0) * q; px[o + 3] = al;
      if (big[i] && p < 0.7) { const v = all[o >> 2]; all[(o >> 2) + 1] = v; all[(o >> 2) + GW] = v; all[(o >> 2) + GW + 1] = v; }
    }
    this.c.putImageData(this.im, 0, 0);
    if (way.light) g.globalCompositeOperation = 'lighter';
    g.drawImage(this.cv, 0, 0, W, H); if (way.light) { g.globalAlpha = 0.6; g.drawImage(this.cv, -3, -3, W + 6, H + 6); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  }
}

/** One picture that is about to come apart. cv is its own copy and gets used up. */
class Vanish {
  constructor(grains, cv, x, y, seed = Math.random() * 90) {
    const w = this.w = cv.width, h = this.h = cv.height, way = this.way = grains.way; this.grains = grains; this.x = x; this.y = y; this.seed = seed; this.p = 0;
    this.cv = sheet(w, h, () => {}); this.c = this.cv.getContext('2d', { willReadFrequently: true }); this.c.drawImage(cv, 0, 0); this.im = this.c.getImageData(0, 0, w, h);
    const d = this.im.data, at = [], when = [], group = [];
    for (let j = 0; j < h; j += CELL) for (let i = 0; i < w; i += CELL) {
      const o = (j * w + i) * 4; if (d[o + 3] < 60) { for (const q of [o, o + 4, o + w * 4, o + w * 4 + 4]) d[q + 3] = 0; continue; } // the faint rim goes first, or it would stay behind
      const u = i / w, v = j / h, r = noiseAt(i + seed, j), k = way.row ? way.row(v) : 0;
      at.push(o); group.push(k); when.push(clamp(way.go(u, v, cloud(u, v, seed), r, k), 0, 0.97));
    }
    this.at = at; this.group = group; this.when = when; this.order = Uint32Array.from(when.keys()).sort((a, b) => when[a] - when[b]); this.gone = 0; this.warm = 0; this.lit = 0;
  }

  /** How far along it is, 0 to 1. */
  to(p) {
    this.p = p; const { order, when, at, group, im, w, way, grains, seed } = this, d = im.data, rim = grains.rim; let changed = false;
    if (way.spark) while (this.lit < order.length && when[order[this.lit]] < p + way.edge + way.spark) { const o = at[order[this.lit++]], c = grains.glow; changed = true; for (const q of [o, o + 4, o + w * 4, o + w * 4 + 4]) { d[q] = lerp(d[q], c[0], 0.85); d[q + 1] = lerp(d[q + 1], c[1], 0.85); d[q + 2] = lerp(d[q + 2], c[2], 0.85); } }
    while (this.warm < order.length && when[order[this.warm]] < p + way.edge) { // about to go: it takes on the colour of what is happening to it
      const o = at[order[this.warm++]], m = way.edge > 0.3 ? 0.88 : 0.72; changed = true;
      for (const q of [o, o + 4, o + w * 4, o + w * 4 + 4]) { d[q] = lerp(d[q], rim[0], m); d[q + 1] = lerp(d[q + 1], rim[1], m); d[q + 2] = lerp(d[q + 2], rim[2], m); }
    }
    while (this.gone < order.length && when[order[this.gone]] < p) {
      const n = order[this.gone++], o = at[n], i = (o / 4) % w, j = Math.floor(o / 4 / w), r = Math.random(), k = way.row ? group[n] : r, one = way.row ? noiseAt(k * 13.7, seed) : r, [vx, vy] = way.start(k, Math.random());
      grains.add(this.x + i, this.y + j, vx, vy, lerp(way.life[0], way.life[1], way.row ? one : Math.random()), way.row ? one : Math.random(), d[o], d[o + 1], d[o + 2], way.row || Math.random() < 0.16 ? 1 : 0);
      for (const q of [o, o + 4, o + w * 4, o + w * 4 + 4]) d[q + 3] = 0; changed = true;
    }
    if (changed) this.c.putImageData(im, 0, 0);
  }

  draw(g, dy = 0) { if (this.gone < this.order.length) g.drawImage(this.cv, this.x, this.y + dy); }
}

// ---- four ways that need whole pieces instead of grains --------------------------------------------------------

/** From where they stood, out and round and down into the villain. */
const lane = (q, x, y, h) => { const u = 1 - q, a = u * u * u, b = 3 * u * u * q, c = 3 * u * q * q, d = q * q * q, side = x < h.x ? -1 : 1; return [a * x + b * (x + side * 60) + c * (h.x + side * 210) + d * h.x, a * y + b * (y + 90) + c * (h.y + 110) + d * h.y]; };
/** A thin slice of the picture somewhere along that way, getting smaller as it goes. */
function slice(g, o, sx, sy, sw, sh, q, turn) {
  const cx = o.x + sx + sw / 2, cy = o.y + sy + sh / 2, [x, y] = lane(q, cx, cy, o.hole), [x2, y2] = lane(Math.min(1, q + 0.02), cx, cy, o.hole), k = lerp(1, 0.16, ease.out(q)), long = 1 + Math.sin(q * Math.PI) * 1.3, way = Math.atan2(y2 - y, x2 - x) + (turn ? Math.PI / 2 : Math.PI), r = way * clamp(q * 3.2);
  g.save(); g.globalAlpha = clamp((1 - q) * 5); g.translate(x, y); g.rotate(Math.abs(r) > Math.PI ? r - Math.sign(r) * Math.PI * 2 * clamp(q * 3.2) : r); g.scale(k * (turn ? 1 : long), k * (turn ? long : 1)); g.drawImage(o.cv, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh); g.restore();
}

const PIECES = {
  /** Hit hard enough to come apart. The pieces take their time coming down. */
  smash(o) {
    const bits = shatter(o.cv, { x: 0, y: 0 }, o.cv.width * 0.5, o.cv.height * 0.34, { spokes: 9, rings: [26, 62, 240], speed: [90, 330], lift: 150 });
    return (g, p) => {
      if (p < 0.1) { g.drawImage(o.cv, o.x + Math.sin(p * 260) * 5, o.y); return; }
      if (!o.said) { o.said = true; o.dust(150, 240); }
      const s = (p - 0.1) * 1.55; for (const b of bits) { const x = o.x + b.x + b.vx * s, y = o.y + b.y + b.vy * s + 520 * s * s; if (y > H + 60) continue; g.save(); g.globalAlpha = clamp((1 - p) * 5); g.translate(x, y); g.rotate(b.vr * s * 0.32); g.scale(1, Math.cos(b.vf * s * 0.22)); g.drawImage(b.cv, -b.cv.width / 2, -b.cv.height / 2); g.restore(); }
    };
  },
  /** Three clean cuts. For a moment nothing happens, and then the pieces remember to fall. */
  claw(o) {
    const w = o.cv.width, h = o.cv.height, tilt = 0.34 * w, cuts = [-tilt, h * 0.24, h * 0.5, h * 0.76, h + tilt], parts = cuts.slice(1).map((b, i) => sheet(w, h, (c) => { const a = cuts[i]; c.beginPath(); c.moveTo(0, a + (i ? 0 : 0)); c.lineTo(w, a - tilt); c.lineTo(w, b - tilt); c.lineTo(0, b); c.closePath(); c.clip(); c.drawImage(o.cv, 0, 0); }));
    return (g, p) => {
      parts.forEach((cv, i) => { const q = clamp((p - 0.36 - (3 - i) * 0.05) / 0.56), side = i % 2 ? 1 : -1; if (q >= 1) return; g.save(); g.globalAlpha = clamp((1 - q) * 4); g.translate(o.x + w / 2 + side * 62 * ease.out(clamp(q * 1.6)), o.y + h / 2 - side * 20 * clamp(q * 3) + 470 * q * q); g.rotate(side * 0.34 * q); g.drawImage(cv, -w / 2, -h / 2); g.restore(); });
      if (p < 0.46) for (let i = 0; i < 3; i++) { const a = clamp((p - i * 0.045) / 0.11), fade = clamp((0.44 - p) * 6); if (!a || !fade) continue; const y = o.y + cuts[i + 1]; g.globalAlpha = fade; g.lineCap = 'round'; for (const [c, lw] of [[o.hot, 11], ['#FFFFFF', 4]]) { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(o.x + w + 14, y - tilt - 5); g.lineTo(lerp(o.x + w + 14, o.x - 14, a), lerp(y - tilt - 5, y + 5, a)); g.stroke(); } g.lineCap = 'butt'; g.globalAlpha = 1; }
    };
  },
  /** Peeled off in ribbons, one after the other, and pulled away to the villain. */
  metal(o) {
    const n = 13, sw = o.cv.width / n, h = o.cv.height;
    return (g, p) => { for (let i = 0; i < n; i++) { const q = clamp((p - 0.04 - i * 0.032 - 0.03 * noiseAt(i, 4)) / 0.54); if (q >= 1) continue; if (q <= 0) g.drawImage(o.cv, i * sw, 0, sw, h, o.x + i * sw, o.y, sw + 0.6, h); else slice(g, o, i * sw, 0, sw, h, ease.in(q) * 0.75 + q * 0.25, true); } };
  },
  /** Swallowed: stretched thinner and thinner until there is only a stream of them, and then not even that. */
  cosmic(o) {
    const n = 42, sh = o.cv.height / n, w = o.cv.width;
    return (g, p) => { if (p > 0.05 && Math.random() < 0.6) o.dust(3, 60); for (let i = n - 1; i >= 0; i--) { const q = clamp((p - 0.03 - (i / n) * 0.42) / 0.55); if (q >= 1) continue; if (q <= 0) g.drawImage(o.cv, 0, i * sh, w, sh, o.x + Math.sin(p * 40 + i * 0.4) * 5 * p, o.y + i * sh, w, sh + 0.6); else slice(g, o, 0, i * sh, w, sh, ease.in(q) * 0.7 + q * 0.3, false); } };
  },
};

class Pieces {
  constructor(grains, cv, x, y) {
    this.p = 0; const o = { cv: sheet(cv.width, cv.height, (g) => g.drawImage(cv, 0, 0)), x, y, hole: grains.hole, hot: grains.hot, dust: (n, v) => { const c = grains.rim; for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, k = Math.random() * v; grains.add(x + cv.width * (0.25 + Math.random() * 0.5), y + cv.height * (0.15 + Math.random() * 0.6), Math.cos(a) * k, Math.sin(a) * k - 40, 0.8 + Math.random() * 1.2, Math.random(), c[0], c[1], c[2], Math.random() < 0.3 ? 1 : 0); } } };
    this.paint = PIECES[grains.kind](o);
  }
  to(p) { this.p = p; }
  draw(g, dy = 0) { if (this.p >= 1) return; g.save(); g.translate(0, dy); this.paint(g, this.p); g.restore(); g.globalAlpha = 1; }
}

/** Get somebody ready to leave, in the way this villain has. */
export const leave = (grains, cv, x, y) => (PIECES[grains.kind] ? new Pieces(grains, cv, x, y) : new Vanish(grains, cv, x, y));
