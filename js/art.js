// Everything that gets painted: cards, slots, strips, the villain's panel and the no-camera backdrop.
import { W, H, INK, BONE, YELLOW, FIELD } from './config.js';
import { drawType, typeWidth } from './type.js';
import { pose } from './roster.js';
import { clamp, lerp } from './stage.js';

export const sheet = (w, h, paint) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); paint(c.getContext('2d'), w, h); return c; };
const store = new Map();
/** Draw something once and keep it. When there are too many, whatever has gone unused the longest is forgotten. */
const memo = (key, make) => {
  let v = store.get(key);
  if (v) store.delete(key); else { v = make(); if (store.size >= 200) store.delete(store.keys().next().value); }
  store.set(key, v);
  return v;
};

export function box(g, x, y, w, h, r = 0) { g.beginPath(); if (r && g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }

// ---- colour helpers -----------------------------------------------------------

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const alpha = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
export const readable = (hex) => { const [r, g, b] = rgb(hex); return r * 0.3 + g * 0.59 + b * 0.11 > 140 ? INK : BONE; };
export const mix = (a, b, t) => { const x = rgb(a), y = rgb(b); return `rgb(${x.map((v, i) => Math.round(lerp(v, y[i], t))).join(',')})`; };

// ---- halftone: the dot shading that makes the cards look printed ----------------

function halftone(w, h, color, { pitch = 9, from = 0.25, max = 0.62 } = {}) {
  return memo(`ht|${w}|${h}|${color}|${pitch}|${from}|${max}`, () => sheet(w, h, (g) => {
    g.fillStyle = color;
    let odd = 0;
    for (let y = 0; y < h + pitch; y += pitch * 0.5, odd ^= 1) {
      const t = clamp((y / h - from) / (1 - from));
      const r = t * pitch * max;
      if (r < 0.7) continue;
      for (let x = odd ? pitch / 2 : 0; x < w + pitch; x += pitch) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    }
  }));
}

/** Rays and dots behind a figure. */
function field(g, x, y, w, h, color) {
  g.fillStyle = color; g.fillRect(x, y, w, h);
  g.save(); box(g, x, y, w, h); g.clip();
  g.fillStyle = 'rgba(255,255,255,.17)';
  const cx = x + w / 2, cy = y + h * 0.5, R = Math.hypot(w, h);
  for (let i = 0; i < 14; i += 2) {
    const a = (i / 14) * Math.PI * 2 + 0.2, b = ((i + 1) / 14) * Math.PI * 2 + 0.2;
    g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(b) * R, cy + Math.sin(b) * R); g.fill();
  }
  g.restore();
  g.globalAlpha = 0.3;
  g.drawImage(halftone(Math.ceil(w), Math.ceil(h), INK, { pitch: Math.max(7, w / 18) }), x, y);
  g.globalAlpha = 1;
}

/** Draw a figure in a window, letting the head break out over the top edge. */
function figure(g, c, x, y, w, h, over, size, at) {
  const p = pose(c, w, h, size, at);
  g.save();
  g.beginPath(); g.rect(x, y - over, w, h + over); g.clip();
  g.drawImage(c.cut, x + p.x, y + p.y, p.w, p.h);
  g.restore();
}

// ---- cards --------------------------------------------------------------------

export const TILE = { w: 128, h: 150, top: 16, label: 28 };

function initials(g, c, x, y, w, h) {
  const t = c.label.split(/[ -]/).map((s) => s[0]).join('').slice(0, 2);
  drawType(g, t, x + w / 2, y + h * 0.26, h * 0.5, { align: 0.5, u: 60, fill: 'rgba(20,17,15,.5)' });
}

/** The small card that sits in a slot and rides the reel. */
export function tileSprite(c) {
  const key = c.state === 'ready' ? 'tile' : 'tile0';
  if (!c.sprites) c.sprites = {};
  return c.sprites[key] || (c.sprites[key] = sheet(TILE.w, TILE.h + TILE.top, (g) => {
    const y = TILE.top, w = TILE.w, h = TILE.h, m = 5, foot = 27;
    g.fillStyle = BONE; box(g, 0, y, w, h, 5); g.fill();
    const ww = w - m * 2, wh = h - m - foot;
    field(g, m, y + m, ww, wh, FIELD[c.field] || FIELD.sand);
    if (c.cut) figure(g, c, m, y + m, ww, wh, TILE.top + m, 0.46, 0.46); else initials(g, c, m, y + m, ww, wh);
    drawType(g, c.label, 7, y + h - foot + 5, 17, { w: w - 14, fill: INK, wt: 0.92, track: 2.5, max: 58 });
  }));
}

/** The big card a rolled hero lands on. */
export const CARD = { w: 300, h: 196, top: 46 };
export function cardSprite(c) {
  if (!c.sprites) c.sprites = {};
  const key = c.state === 'ready' ? 'card' : 'card0';
  return c.sprites[key] || (c.sprites[key] = sheet(CARD.w, CARD.h + CARD.top, (g) => {
    const y = CARD.top, w = CARD.w, h = CARD.h, m = 7, foot = 50;
    g.fillStyle = BONE; box(g, 0, y, w, h, 7); g.fill();
    const ww = w - m * 2, wh = h - m - foot;
    field(g, m, y + m, ww, wh, FIELD[c.field] || FIELD.sand);
    if (c.cut) figure(g, c, m, y + m, ww, wh, CARD.top + m, 0.54, 0.4); else initials(g, c, m, y + m, ww, wh);
    drawType(g, c.label, 12, y + h - foot + 8, 34, { w: w - 24, fill: INK, max: 92 });
  }));
}

/** The label strip under a slot. */
export function strip(g, text, x, y, w, h, { bg = INK, fg = BONE, pad = 8, cap = 0.62, max = 60, a = 1 } = {}) {
  const c = memo(`st|${text}|${w}|${h}|${bg}|${fg}|${cap}|${max}|${pad}`, () => sheet(w, h, (q) => {
    q.fillStyle = bg; q.fillRect(0, 0, w, h);
    const ch = h * cap;
    drawType(q, text, pad, (h - ch) / 2, ch, { w: w - pad * 2, fill: fg, wt: 0.95, track: 3, max });
  }));
  g.globalAlpha = a; g.drawImage(c, x, y); g.globalAlpha = 1;
}

/** An empty, see-through slot. live: 0 calm, 1 asking to be tapped. */
export function emptySlot(g, label, x, y, live, t, i = 0) {
  const { w, h } = TILE;
  const beat = live ? 0.5 + 0.5 * Math.sin(t * 6.2 - i * 0.55) : 0;
  g.fillStyle = `rgba(20,17,15,${live ? 0.2 : 0.14})`;
  g.fillRect(x, y, w, h);
  g.lineWidth = live ? 4 : 2.5;
  g.strokeStyle = live ? YELLOW : 'rgba(244,237,224,.8)';
  const c = live ? 30 + beat * 14 : 20, o = live ? 2 - beat * 4 : 1.5;
  g.beginPath();
  for (const [px, py, sx, sy] of [[x + o, y + o, 1, 1], [x + w - o, y + o, -1, 1], [x + o, y + h - o, 1, -1], [x + w - o, y + h - o, -1, -1]]) { g.moveTo(px + c * sx, py); g.lineTo(px, py); g.lineTo(px, py + c * sy); }
  g.stroke();
  icon(g, label, x + w / 2, y + h / 2, 23, live ? YELLOW : BONE, live ? 0.65 + beat * 0.35 : 0.6);
  strip(g, label, x, y + h, w, TILE.label, live ? { bg: YELLOW, fg: INK } : { a: 0.94 });
}

// ---- icons: one small mark per stat, drawn as flat shapes -------------------------

const poly = (g, pts, cx, cy, k) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(cx + x * k, cy + y * k) : g.moveTo(cx + x * k, cy + y * k))); g.closePath(); g.fill(); };
const ICONS = {
  STRENGTH: (g, x, y, k) => { g.fillRect(x - k, y - k * 0.13, k * 2, k * 0.26); for (const s of [-1, 1]) { g.fillRect(x + s * k * 0.62 - k * 0.13, y - k * 0.72, k * 0.26, k * 1.44); g.fillRect(x + s * k * 0.94 - k * 0.11, y - k * 0.44, k * 0.22, k * 0.88); } },
  SPEED: (g, x, y, k) => poly(g, [[0.3, -1], [-0.62, 0.16], [-0.08, 0.16], [-0.3, 1], [0.62, -0.2], [0.08, -0.2]], x, y, k),
  COMBAT: (g, x, y, k) => { for (const s of [-1, 1]) { poly(g, [[-0.92 * s, -0.95], [-0.66 * s, -0.95], [0.52 * s, 0.4], [0.36 * s, 0.56], [-0.92 * s, -0.68]], x, y, k); poly(g, [[0.2 * s, 0.62], [0.62 * s, 0.2], [0.76 * s, 0.34], [0.6 * s, 0.5], [0.95 * s, 0.85], [0.82 * s, 0.98], [0.48 * s, 0.63], [0.34 * s, 0.76]], x, y, k); } },
  POWER: (g, x, y, k) => { const p = []; for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 0.52 : 1; p.push([Math.cos(a) * r, Math.sin(a) * r]); } poly(g, p, x, y, k); },
  MAGIC: (g, x, y, k) => { const st = (cx, cy, r) => { const p = []; for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? 0.3 : 1; p.push([cx + Math.cos(a) * r * q, cy + Math.sin(a) * r * q]); } poly(g, p, x, y, k); }; st(-0.16, 0.12, 0.86); st(0.66, -0.62, 0.38); },
  TECH: (g, x, y, k) => { g.fillRect(x - k * 0.5, y - k * 0.5, k, k); for (const d of [-0.32, 0, 0.32]) { g.fillRect(x + d * k - k * 0.07, y - k * 0.92, k * 0.14, k * 1.84); g.fillRect(x - k * 0.92, y + d * k - k * 0.07, k * 1.84, k * 0.14); } },
  INTELLIGENCE: (g, x, y, k) => { g.beginPath(); g.arc(x, y - k * 0.24, k * 0.68, Math.PI * 0.8, Math.PI * 2.2); g.lineTo(x + k * 0.3, y + k * 0.5); g.lineTo(x - k * 0.3, y + k * 0.5); g.closePath(); g.fill(); g.fillRect(x - k * 0.3, y + k * 0.6, k * 0.6, k * 0.14); g.fillRect(x - k * 0.2, y + k * 0.82, k * 0.4, k * 0.14); },
  DURABILITY: (g, x, y, k) => poly(g, [[0, -1], [0.82, -0.68], [0.76, 0.2], [0.42, 0.7], [0, 1], [-0.42, 0.7], [-0.76, 0.2], [-0.82, -0.68]], x, y, k),
  REGENERATION: (g, x, y, k) => { g.fillRect(x - k * 0.27, y - k * 0.86, k * 0.54, k * 1.72); g.fillRect(x - k * 0.86, y - k * 0.27, k * 1.72, k * 0.54); },
  'X-GENE': (g, x, y, k) => { for (const s of [-1, 1]) poly(g, [[-0.86 * s, -0.9], [-0.42 * s, -0.9], [0.86 * s, 0.9], [0.42 * s, 0.9]], x, y, k); },
  LEADERSHIP: (g, x, y, k) => poly(g, [[-0.95, -0.5], [-0.46, 0.02], [0, -0.8], [0.46, 0.02], [0.95, -0.5], [0.74, 0.66], [-0.74, 0.66]], x, y, k),
  WEAPONS: (g, x, y, k) => { g.save(); g.translate(x, y); g.rotate(-0.6); g.fillRect(-k * 0.62, -k * 0.86, k * 1.24, k * 0.62); g.fillRect(-k * 0.13, -k * 0.3, k * 0.26, k * 1.3); g.restore(); },
};
ICONS.TECHNOLOGY = ICONS.TECH;
/** The mark on the cards of heroes who belong together. */
export function star(g, x, y, color, r = 12) {
  g.fillStyle = INK; g.beginPath(); g.arc(x, y, r + 2, 0, 7); g.fill();
  g.fillStyle = color; g.beginPath(); for (let j = 0; j < 10; j++) { const b = (j / 10) * Math.PI * 2 - Math.PI / 2, d = j % 2 ? r * 0.42 : r * 0.94; g.lineTo(x + Math.cos(b) * d, y + Math.sin(b) * d); } g.fill();
}

export function icon(g, name, x, y, k, color, a = 1) { const f = ICONS[name]; if (!f) return; g.globalAlpha = a; g.fillStyle = color; f(g, x, y, k); g.globalAlpha = 1; }

// ---- strips and prompts ------------------------------------------------------------

/** The one yellow thing on screen: it always means "your move". */
export function prompt(g, text, cx, y, h, t, { max = 420, pressed = false, calm = false, small = false } = {}) {
  const ch = h * 0.56, w = Math.min(max, typeWidth(text, ch, { u: 52, track: 5 }) + h * 1.05);
  const s = memo(`pr|${text}|${h}|${Math.round(w)}`, () => sheet(w, h, (q) => {
    // a ticket: notched ends
    q.fillStyle = YELLOW;
    q.beginPath(); q.rect(0, 0, w, h); q.fill();
    q.globalCompositeOperation = 'destination-out';
    for (const x of [0, w]) { q.beginPath(); q.arc(x, h / 2, h * 0.17, 0, 7); q.fill(); }
    q.globalCompositeOperation = 'source-over';
    drawType(q, text, h * 0.4, (h - ch) / 2, ch, { w: w - h * 0.8, fill: INK, track: 5, max: 56 });
  }));
  const pulse = calm ? 1 : 1 + Math.sin(t * 5.2) * (small ? 0.012 : 0.028);
  const k = pressed ? 0.94 : pulse;
  g.save();
  g.translate(cx, y + h / 2); g.scale(k, k);
  g.fillStyle = 'rgba(20,17,15,.42)'; g.fillRect(-w / 2 + 4, -h / 2 + 6, w, h);
  g.drawImage(s, -w / 2, -h / 2);
  g.restore();
  return w;
}

/** Title and handle, small, just below the part the apps cover. */
export function masthead(g, title, handle, right = false) {
  const c = memo(`mh|${title}|${handle}`, () => {
    const ch = 17, h = 31, a = typeWidth(title, ch, { u: 54, track: 5 }) + 22, b = handle ? typeWidth(handle, ch, { u: 46, track: 5 }) + 22 : 0;
    return sheet(a + b, h, (q) => {
      q.fillStyle = BONE; q.fillRect(0, 0, a, h);
      drawType(q, title, 11, (h - ch) / 2, ch, { u: 54, track: 5, fill: INK });
      if (b) { q.fillStyle = INK; q.fillRect(a, 0, b, h); drawType(q, handle, a + 11, (h - ch) / 2, ch, { u: 46, track: 5, fill: BONE }); }
    });
  });
  g.drawImage(c, right ? W - 18 - c.width : 18, 159);
}

/** Capitals with a hard ink edge, for words that sit straight on the camera picture. */
export function shout(g, text, cx, y, h, { w = 0, fill = BONE, edge = INK, ew = 0, slant = 0, k = 1, rot = 0, u = 60, max = 120, track = 2, a = 1 } = {}) {
  g.save();
  g.globalAlpha = a;
  g.translate(cx, y + h / 2); g.rotate(rot); g.scale(k, k);
  const s = memo(`sh|${text}|${h}|${w}|${fill}|${edge}|${ew}|${slant}|${u}|${max}|${track}`, () => {
    const e = ew || Math.max(4, h * 0.075), tw = w || typeWidth(text, h, { u, track });
    return sheet(tw + e * 4 + slant * h, h + e * 5, (q) => {
      const o = { ...(w ? { w, max } : { u }), slant, track };
      drawType(q, text, e * 2, e * 3.1, h, { ...o, fill: edge, stroke: edge, strokeWidth: e });
      drawType(q, text, e * 2, e * 2, h, { ...o, fill, stroke: edge, strokeWidth: e });
    });
  });
  g.drawImage(s, -s.width / 2, -s.height / 2);
  g.restore();
}

// ---- the villain ---------------------------------------------------------------------

/** Panel with the villain bursting out of the top. r = { x, y, w, h, over } */
export function villainPanel(g, c, r, { t = 0, flash = 0, dy = 0, breathe = true, mad = 0, size = 0.44, at = 0.3 } = {}) {
  const m = Math.max(5, r.w * 0.018);
  g.fillStyle = BONE; box(g, r.x, r.y, r.w, r.h, 6); g.fill();
  const key = `f|${c.id}|${Math.round(r.w / 40)}`;
  const f = memo(key, () => sheet(360, 280, (q) => field(q, 0, 0, 360, 280, c.color)));
  g.drawImage(f, r.x + m, r.y + m, r.w - m * 2, r.h - m * 2);
  if (!c.cut) return;
  const p = pose(c, r.w - m * 2, r.h, size, at);
  const b = breathe ? 1 + Math.sin(t * 2.1) * 0.012 + mad * 0.05 : 1;
  g.save();
  g.beginPath(); g.rect(r.x + m, r.y - r.over, r.w - m * 2, r.h + r.over - m); g.clip();
  const w = p.w * b, h = p.h * b;
  g.drawImage(c.cut, r.x + m + p.x - (w - p.w) / 2, r.y + p.y - (h - p.h) + dy, w, h);
  if (flash > 0) { g.globalAlpha = flash; g.drawImage(white(c), r.x + m + p.x - (w - p.w) / 2, r.y + p.y - (h - p.h) + dy, w, h); g.globalAlpha = 1; }
  g.restore();
}

/** The same outline filled in white, for hits. */
export function white(c) {
  return c.sprites.white || (c.sprites.white = sheet(c.cut.width, c.cut.height, (g) => { g.drawImage(c.cut, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.cut.width, c.cut.height); }));
}

/** Name strip that doubles as the villain's health bar in the finale. */
export function nameBar(g, c, x, y, w, h, { hp = 1, ghost = 1, k = 1 } = {}) {
  g.save();
  g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2);
  g.fillStyle = INK; g.fillRect(-4, -4, w + 8, h + 8);
  // While the bar is changing size, a few stretched copies are plenty.
  const whole = Number.isInteger(w) && Number.isInteger(h), sw = whole ? w : Math.round(w / 60) * 60, sh = whole ? h : 60;
  const name = (fg, bg) => memo(`nb|${c.id}|${sw}|${sh}|${fg}|${bg}`, () => sheet(sw, sh, (q) => {
    q.fillStyle = bg; q.fillRect(0, 0, sw, sh);
    drawType(q, c.label, 16, sh * 0.17, sh * 0.66, { w: sw - 32, fill: fg, max: 104 });
  }));
  g.drawImage(name(alpha(BONE, 0.55), '#3A332E'), 0, 0, w, h);
  if (ghost > hp) { g.fillStyle = BONE; g.fillRect(w * hp, 0, w * (ghost - hp), h); }
  if (hp > 0) g.drawImage(name(readable(c.color), c.color), 0, 0, sw * hp, sh, 0, 0, w * hp, h);
  g.restore();
}

/** A big number over a small label. */
export function score(g, label, n, x, y, w, { fill = BONE, bg = INK, fg = BONE, h = 118, k = 1, a = 1 } = {}) {
  g.save(); g.globalAlpha = a;
  strip(g, label, x, y, w, 30, { bg, fg, max: 66, a });
  g.globalAlpha = a;
  shout(g, String(n), x + w / 2, y + 40, h, { fill, u: String(n).length > 2 ? 40 : 58, k, a, ew: 8 });
  g.restore();
}

// ---- backdrops -------------------------------------------------------------------------

let arena = null;
function paintArena() {
  return sheet(W, H, (g) => {
    g.fillStyle = '#171C33'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#1F2748'; g.fillRect(0, 300, W, 420);
    // crowd: rows of heads
    for (let row = 0; row < 5; row++) {
      g.fillStyle = ['#2B3560', '#252E54', '#1F2748', '#191F3A', '#12162A'][row];
      const y = 430 + row * 62;
      for (let x = -20 + (row % 2) * 26; x < W + 40; x += 52) {
        const j = Math.sin(x * 12.9 + row * 7.7) * 9;
        g.beginPath(); g.arc(x, y + j, 19, 0, 7); g.fill();
        g.beginPath(); g.roundRect(x - 27, y + j + 16, 54, 90, 20); g.fill();
      }
    }
    g.fillStyle = '#0E1120'; g.fillRect(0, 800, W, H);
    g.drawImage(halftone(W, 520, '#0E1120', { pitch: 16, from: 0, max: 0.7 }), 0, 420);
  });
}

function robe(g, t, name, mood) {
  // Seen from behind: a hooded boxing robe with the player's name across the back.
  const b = Math.sin(t * 1.9) * 5, up = mood > 0 ? mood * 34 : mood * -46;
  g.save();
  g.translate(360, 452 + b + (mood < 0 ? up : -up * 0.4));
  g.fillStyle = '#C99A0C';
  g.beginPath(); g.moveTo(-300, 900); g.bezierCurveTo(-300, 420, -290, 262, -168, 208); g.lineTo(168, 208); g.bezierCurveTo(290, 262, 300, 420, 300, 900); g.fill();
  g.fillStyle = YELLOW;
  g.beginPath(); g.moveTo(-272, 900); g.bezierCurveTo(-272, 440, -250, 288, -140, 226); g.lineTo(140, 226); g.bezierCurveTo(250, 288, 272, 440, 272, 900); g.fill();
  g.beginPath(); g.moveTo(-128, 246); g.bezierCurveTo(-150, 90, -120, -48, 0, -62); g.bezierCurveTo(120, -48, 150, 90, 128, 246); g.bezierCurveTo(60, 292, -60, 292, -128, 246); g.fill();
  g.strokeStyle = 'rgba(20,17,15,.55)'; g.lineWidth = 5; g.lineCap = 'round';
  g.beginPath(); g.moveTo(0, -56); g.bezierCurveTo(-12, 60, 10, 160, 0, 272); g.stroke();
  g.beginPath(); g.moveTo(-124, 240); g.bezierCurveTo(-58, 284, 58, 284, 124, 240); g.stroke();
  g.beginPath(); g.moveTo(-206, 330); g.quadraticCurveTo(-190, 520, -214, 800); g.moveTo(206, 330); g.quadraticCurveTo(190, 520, 214, 800); g.stroke();
  drawType(g, name, -150, 306, 62, { w: 300, fill: INK, max: 96 });
  g.restore();
}

const FLASHES = Array.from({ length: 16 }, (_, i) => ({ x: (i * 167 + 40) % W, y: 420 + ((i * 97) % 270), p: i * 1.37 }));

export function arenaBackdrop(g, t, name, mood = 0, calm = false) {
  if (!arena) arena = paintArena();
  g.drawImage(arena, 0, 0);
  for (const f of FLASHES) {
    const q = (t * 0.7 + f.p) % 4.3;
    if (q < 0.12 && !calm) { g.fillStyle = 'rgba(255,250,235,.95)'; g.beginPath(); g.arc(f.x, f.y, 9 * (1 - q / 0.12) + 3, 0, 7); g.fill(); }
  }
  for (const s of [-1, 1]) {
    const a = Math.sin(t * 0.55 + s) * 0.13 * (calm ? 0.2 : 1) - s * 0.3;
    g.save(); g.translate(360 + s * 330, -30); g.rotate(a);
    g.fillStyle = 'rgba(255,236,170,.13)';
    g.beginPath(); g.moveTo(-26, 0); g.lineTo(26, 0); g.lineTo(230, 1250); g.lineTo(-230, 1250); g.fill();
    g.restore();
  }
  robe(g, t, name, mood);
  g.lineWidth = 11; // ring ropes
  for (const [y, c] of [[868, '#E4402F'], [968, BONE], [1068, '#3C6BEA']]) { g.strokeStyle = c; g.beginPath(); g.moveTo(-10, y); g.quadraticCurveTo(360, y + 22 + Math.sin(t * 2 + y) * 3, 730, y); g.stroke(); }
}

let veil = null, haze = null;
/** The winner's colour pours in from the edges and leaves the player's face alone. */
export function flood(color) {
  return memo(`flood|${color}`, () => sheet(180, 320, (q) => {
    const k = q.createRadialGradient(90, 135, 48, 90, 135, 190);
    k.addColorStop(0, alpha(color, 0)); k.addColorStop(0.55, alpha(color, 0.42)); k.addColorStop(1, alpha(color, 0.92));
    q.fillStyle = k; q.fillRect(0, 0, 180, 320);
  }));
}

/** Darken the edges of the camera picture a little so lettering always has something to sit on. thin: less of it, and none on the player's face. */
export function scrim(g, thin = false) {
  if (thin) {
    if (!haze) haze = sheet(W, H, (q) => {
      let k = q.createLinearGradient(0, 0, 0, 350); k.addColorStop(0, 'rgba(20,17,15,.55)'); k.addColorStop(0.6, 'rgba(20,17,15,.32)'); k.addColorStop(1, 'rgba(20,17,15,0)'); q.fillStyle = k; q.fillRect(0, 0, W, 350);
      k = q.createLinearGradient(0, 760, 0, H); k.addColorStop(0, 'rgba(20,17,15,0)'); k.addColorStop(0.3, 'rgba(20,17,15,.42)'); k.addColorStop(1, 'rgba(20,17,15,.6)'); q.fillStyle = k; q.fillRect(0, 760, W, H - 760);
    });
    g.drawImage(haze, 0, 0); return;
  }
  if (!veil) veil = sheet(W, H, (q) => {
    let k = q.createLinearGradient(0, 0, 0, 430); k.addColorStop(0, 'rgba(20,17,15,.6)'); k.addColorStop(1, 'rgba(20,17,15,0)'); q.fillStyle = k; q.fillRect(0, 0, W, 430);
    k = q.createLinearGradient(0, 640, 0, H); k.addColorStop(0, 'rgba(20,17,15,0)'); k.addColorStop(0.75, 'rgba(20,17,15,.6)'); k.addColorStop(1, 'rgba(20,17,15,.75)'); q.fillStyle = k; q.fillRect(0, 640, W, H - 640);
  });
  g.drawImage(veil, 0, 0);
}

// ---- confetti -------------------------------------------------------------------------------

export class Confetti {
  constructor() { this.bits = []; this.clear = null; } // clear: { x, y, rx, ry }, where nothing may fall
  burst(n, colors, x = 360, y = 700, power = 1, aim = -Math.PI / 2, spread = 2.1) {
    for (let i = 0; i < n; i++) {
      const a = aim + (Math.random() - 0.5) * spread, v = (500 + Math.random() * 1100) * power;
      this.bits.push({ x: x + (Math.random() - 0.5) * (spread < 1 ? 30 : 260), y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: Math.random() * 6, vr: (Math.random() - 0.5) * 13, w: 9 + Math.random() * 15, h: 7 + Math.random() * 9, c: colors[i % colors.length], f: Math.random() * 6 });
    }
  }
  /** A few more from above. edges: only down the two sides, clear of the player's face. */
  rain(n, colors, edges = false) { for (let i = 0; i < n; i++) this.bits.push({ x: edges ? (Math.random() < 0.5 ? Math.random() * 105 : W - Math.random() * 105) : Math.random() * W, y: -20 - Math.random() * 160, vx: 0, vy: 160 + Math.random() * 170, r: Math.random() * 6, vr: (Math.random() - 0.5) * 11, w: 9 + Math.random() * 13, h: 7 + Math.random() * 8, c: colors[i % colors.length], f: Math.random() * 6 }); }
  draw(g, dt) {
    dt = Math.min(dt, 0.05);
    this.bits = this.bits.filter((b) => b.y < H + 40);
    for (const b of this.bits) {
      b.vy += 1250 * dt; b.vx *= 1 - 1.4 * dt; if (b.vy > 330) b.vy = 330;
      b.x += b.vx * dt + Math.sin(b.f + b.y * 0.012) * 1.6; b.y += b.vy * dt; b.r += b.vr * dt;
      if (this.clear) { const c = this.clear, u = (b.y - c.y) / c.ry, half = u * u < 1 ? c.rx * Math.sqrt(1 - u * u) : 0, d = b.x - c.x; if (Math.abs(d) < half) { b.x += Math.sign(d || 1) * Math.min(half - Math.abs(d), 900 * dt); b.vx *= 0.9; } }
      g.save(); g.translate(b.x, b.y); g.rotate(b.r); g.scale(1, Math.cos(b.f + b.y * 0.03));
      g.fillStyle = b.c; g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); g.restore();
    }
  }
}

// ---- small extras used by the games ---------------------------------------------------------

export const lettering = drawType;

export function cardBack() {
  return memo('back', () => sheet(TILE.w, TILE.h, (g) => {
    g.fillStyle = BONE; box(g, 0, 0, TILE.w, TILE.h, 5); g.fill();
    g.fillStyle = INK; g.fillRect(6, 6, TILE.w - 12, TILE.h - 12);
    g.globalAlpha = 0.5; g.drawImage(halftone(TILE.w - 12, TILE.h - 12, '#5b5048', { from: 0, max: 0.4 }), 6, 6); g.globalAlpha = 1;
    drawType(g, '?', TILE.w / 2, 40, 70, { align: 0.5, u: 66, fill: BONE });
  }));
}

/** One line of capitals on a solid strip, centred. */
export function line(g, text, cx, y, h, { bg = INK, fg = BONE, k = 1, max = 400 } = {}) {
  const ch = h * 0.56, w = Math.min(max, typeWidth(text, ch, { u: 48, track: 3 }) + h * 0.9);
  g.save(); g.translate(cx, y + h / 2); g.scale(k, k);
  g.fillStyle = 'rgba(20,17,15,.4)'; g.fillRect(-w / 2 + 4, -h / 2 + 5, w, h);
  strip(g, text, -w / 2, -h / 2, w, h, { bg, fg, cap: 0.56, pad: h * 0.36, max: 50 });
  g.restore();
}
