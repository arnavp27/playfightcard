// What stays on screen while a villain is being fought: four spots down the left edge, three down the right, the wheel of heroes
// small at the top, and the villain in a low strip at the bottom. Everything between them belongs to the player's face.
import { W, INK, BONE, YELLOW, FIELD } from './config.js';
import { pose } from './roster.js';
import { drawType, typeWidth } from './type.js';
import { clamp } from './stage.js';
import * as art from './art.js';

export const SLIM = { w: 104, h: 118, top: 12, foot: 23, label: 26 };              // one spot: a slim card with its stat underneath
const LEFT = 12, RIGHT = W - 12 - SLIM.w, FIRST = 206, STEP = 170;                  // tight against the edges, with air between them
const AT = { strength: [0, 0], speed: [0, 1], combat: [0, 2], power: [0, 3], magic: [1, 0], tech: [1, 1], intelligence: [1, 2] }; // the lower right belongs to the apps' own buttons
export const place = (id) => { const [side, row] = AT[id]; return { x: side ? RIGHT : LEFT, y: FIRST + row * STEP, side: side ? 1 : -1 }; };
export const WHEEL = { x: 360, y: 250, w: 352, h: 104, card: 204, tall: 136, top: 26, foot: 34 }; // the wheel, and the card of the hero it stops at
export const LINE = { cx: 360, y: 786, h: 46, max: 440 };                           // the one line of words, always in the same place
export const FOE = { x: 306, y: 866, w: 108, h: 98, over: 26 };                     // the villain
export const BAR = { x: 138, y: 970, w: 444, h: 40 };                               // their name, and how the fight is going
export const middle = (s) => ({ x: s.x + SLIM.w / 2, y: s.y + SLIM.h / 2 });
export const foeAt = { x: FOE.x + FOE.w / 2, y: FOE.y + FOE.h / 2 };

const keep = (c, key, make) => { const k = c.state === 'ready' ? key : `${key}0`; if (!c.sprites) c.sprites = {}; return c.sprites[k] || (c.sprites[k] = make()); };

/** A figure on its colour, head and shoulders, with the head sticking out over the top. */
function portrait(g, c, x, y, w, h, over, size, at) {
  g.fillStyle = FIELD[c.field] || c.color || FIELD.sand; g.fillRect(x, y, w, h);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = 'rgba(255,255,255,.2)';
  for (let i = 0; i < 9; i += 2) { const a = (i / 9) * Math.PI * 2 + 0.3, b = a + 0.36; g.beginPath(); g.moveTo(x + w / 2, y + h / 2); g.lineTo(x + w / 2 + Math.cos(a) * 400, y + h / 2 + Math.sin(a) * 400); g.lineTo(x + w / 2 + Math.cos(b) * 400, y + h / 2 + Math.sin(b) * 400); g.fill(); }
  g.restore();
  if (!c.cut) { drawType(g, c.label.split(/[ -]/).map((s) => s[0]).join('').slice(0, 2), x + w / 2, y + h * 0.26, h * 0.5, { align: 0.5, u: 60, fill: 'rgba(20,17,15,.5)' }); return; }
  const p = pose(c, w, h, size, at);
  g.save(); g.beginPath(); g.rect(x, y - over, w, h + over); g.clip(); g.imageSmoothingQuality = 'high'; g.drawImage(c.cut, x + p.x, y + p.y, p.w, p.h); g.restore();
}

// ---- the seven spots ----------------------------------------------------------------------

/** The slim card that fills a spot. */
export const chip = (c) => keep(c, 'chip', () => art.sheet(SLIM.w, SLIM.h + SLIM.top, (g) => {
  const { w, h, top, foot } = SLIM, m = 4;
  g.fillStyle = BONE; art.box(g, 0, top, w, h, 5); g.fill(); portrait(g, c, m, top + m, w - m * 2, h - m - foot, top + m, 0.52, 0.45);
  drawType(g, c.label, 6, top + h - foot + 4.5, 14, { w: w - 12, fill: INK, wt: 0.94, track: 2.5, max: 60 });
}));

export function drawSpot(g, s, t, { live = false, pressed = false, stars = [] } = {}) {
  const { w, h, label } = SLIM, m = middle(s), k = s.k * (pressed ? 0.94 : 1);
  g.save(); g.globalAlpha = s.a; g.translate(m.x + (s.dx || 0), m.y + (s.dy || 0)); g.rotate(s.rot || 0); g.scale(k * (s.turn ?? 1), k); g.translate(-m.x, -m.y);
  const strip = (o) => art.strip(g, s.tag || s.label, s.x, s.y + h, w, label, { pad: 6, cap: 0.58, max: 56, a: s.a, ...o });
  if (s.who && !s.fly && !s.away) { g.fillStyle = 'rgba(20,17,15,.35)'; g.fillRect(s.x + 3, s.y + 5, w, h + label); g.drawImage(chip(s.who), s.x, s.y - SLIM.top); strip(s.tag ? { bg: YELLOW, fg: INK } : {}); }
  else {
    const beat = live ? 0.5 + 0.5 * Math.sin(t * 6.2 - s.i * 0.55) : 0;
    g.fillStyle = `rgba(20,17,15,${live ? 0.3 : 0.2})`; g.fillRect(s.x, s.y, w, h);
    g.lineWidth = live ? 4 : 2.5; g.strokeStyle = live ? YELLOW : 'rgba(244,237,224,.8)'; const c = live ? 24 + beat * 12 : 16, o = live ? 2 - beat * 3 : 1.5;
    g.beginPath(); for (const [px, py, sx, sy] of [[s.x + o, s.y + o, 1, 1], [s.x + w - o, s.y + o, -1, 1], [s.x + o, s.y + h - o, 1, -1], [s.x + w - o, s.y + h - o, -1, -1]]) { g.moveTo(px + c * sx, py); g.lineTo(px, py); g.lineTo(px, py + c * sy); } g.stroke();
    art.icon(g, s.stat, m.x, m.y, 21, live ? YELLOW : BONE, (live ? 0.7 + beat * 0.3 : 0.7) * s.a);
    strip(live ? { bg: YELLOW, fg: INK } : {});
  }
  g.globalAlpha = s.a;
  if (s.gold) { g.strokeStyle = YELLOW; g.lineWidth = 5; g.strokeRect(s.x, s.y, w, h); }
  if (s.dim) { g.fillStyle = `rgba(20,17,15,${s.dim})`; g.fillRect(s.x, s.y - SLIM.top, w, h + SLIM.top); }
  if (s.who && !s.fly && !s.away) stars.slice(0, 3).forEach((color, i) => art.star(g, s.x + w - 11 - i * 22, s.y + 11, color, 10));
  if (s.num != null) art.shout(g, String(s.num), m.x, s.y + 48, 46, { fill: s.num >= 85 ? YELLOW : s.num < 45 ? '#FF6A55' : BONE, k: s.numk || 1, ew: 6, u: 56, a: s.a });
  g.restore();
}

// ---- the wheel at the top, and the hero it stops at ----------------------------------------------

/** The card of the hero who was just rolled. The name sits inside, the head does not. */
export const heroCard = (c) => keep(c, 'hero', () => art.sheet(WHEEL.card, WHEEL.tall + WHEEL.top, (g) => {
  const { card: w, tall: h, top, foot } = WHEEL, m = 5;
  g.fillStyle = BONE; art.box(g, 0, top, w, h, 6); g.fill();
  portrait(g, c, m, top + m, w - m * 2, h - m - foot, top + m, 0.6, 0.42);
  drawType(g, c.label, 9, top + h - foot + 6.5, 22, { w: w - 18, fill: INK, max: 90 });
}));

const TILE = 100;
const face = (c) => keep(c, 'face', () => art.sheet(TILE, TILE, (g) => portrait(g, c, 0, 0, TILE, TILE, 0, 0.54, 0.45)));

/** Faces running past the marker. */
export function drawWheel(g, r) {
  const { x, y, w, h } = WHEEL, x0 = x - w / 2, y0 = y - h / 2, step = TILE + 10, n = Math.floor(r.pos + 0.5), blur = clamp(Math.abs(r.v) * 1.7);
  g.save(); g.globalAlpha = r.a; g.save(); g.beginPath(); g.rect(x0, y0 - 8, w, h + 16); g.clip(); g.fillStyle = 'rgba(20,17,15,.5)'; g.fillRect(x0, y0, w, h);
  for (const i of [n - 2, n + 2, n - 1, n + 1, n]) {
    const c = r.items[i]; if (!c) continue;
    const d = i - r.pos, near = clamp(1 - Math.abs(d)), k = 0.9 + near * 0.16, px = x + d * step, s = face(c), draw = (o) => g.drawImage(s, px + o - (TILE * k) / 2, y - (TILE * k) / 2, TILE * k, TILE * k);
    g.globalAlpha = r.a * (blur > 0.45 ? 0.6 : 1); draw(0);
    if (blur > 0.45) { g.globalAlpha = r.a * 0.35; draw(28); draw(-28); }
    if (near < 0.98) { g.globalAlpha = r.a * 0.5 * (1 - near); g.fillStyle = INK; g.fillRect(px - (TILE * k) / 2, y - (TILE * k) / 2, TILE * k, TILE * k); }
  }
  g.globalAlpha = r.a; g.restore();
  g.fillStyle = BONE; g.fillRect(x0, y0 - 4, w, 4); g.fillRect(x0, y0 + h, w, 4); g.fillStyle = YELLOW;
  for (const [py, d] of [[y0 - 12, 1], [y0 + h + 12, -1]]) { g.beginPath(); g.moveTo(x - 15, py); g.lineTo(x + 15, py); g.lineTo(x, py + d * 22); g.fill(); }
  g.restore();
}

export function drawHero(g, c, t, calm) {
  const { card: w, tall: h, top } = WHEEL;
  g.save(); g.globalAlpha = c.a; g.translate(c.x, c.y); g.rotate(c.rot + (calm ? 0 : Math.sin(t * 2.4) * 0.01)); g.scale(c.k, c.k);
  g.fillStyle = 'rgba(20,17,15,.4)'; g.fillRect(-w / 2 + 4, -h / 2 + 7, w, h);
  g.drawImage(heroCard(c.who), -w / 2, -h / 2 - top); g.restore();
}

/** Three cards, face down, getting impatient. */
export function drawBacks(g, t, itch, calm) {
  for (const [i, dx] of [[0, -96], [2, 96], [1, 0]]) { const k = i === 1 ? 0.74 : 0.62, b = calm ? 0 : Math.sin(t * 2.6 + i) * 3, j = itch * 5; g.save(); g.translate(WHEEL.x + dx + Math.sin(t * 61 + i * 2) * j, WHEEL.y + b + Math.cos(t * 53 + i) * j); g.rotate((i - 1) * 0.08 + Math.sin(t * 47 + i) * j * 0.006); g.scale(k, k); g.drawImage(art.cardBack(), -64, -75); g.restore(); }
}

// ---- the villain, low at the bottom ---------------------------------------------------------------------

/** Where on the bar yellow meets the villain. */
export const tipOf = (p) => BAR.x + (1 - clamp(p)) * BAR.w;
const block = (g, label, text, cx, h, { bg = INK, fg = BONE, fill = BONE, k = 1, a = 1 } = {}) => { const lw = Math.max(92, typeWidth(label, 14, { u: 48, track: 3 }) + 18); art.strip(g, label, cx - lw / 2, 880, lw, 24, { bg, fg, max: 56, a }); art.shout(g, text, cx, 964 - h, h, { u: 56, fill, k, a, ew: 7 }); };

/**
 * The name on the bar is the villain's; yellow is the player, pushing in from the right. p: how much of it is yellow.
 * While heroes are placed that is the chance of winning, and at the final bell it has to push all the way across.
 * need: their threat. big: the number on the player's side, label: what it means, by: how much it has just changed.
 */
export function drawBar(g, v, { p, label, by = '', big, color = YELLOW, k = 1, bigK = 1, need, hot = 0, a = 1, nudge = 0 }) {
  const { x, y, w, h } = BAR, lean = 13, tip = tipOf(p), cap = 24, ty = y + (h - cap) / 2;
  g.save(); g.globalAlpha = a; g.translate(x + w / 2 + nudge, y + h / 2); g.scale(k, k); g.translate(-x - w / 2, -y - h / 2);
  g.fillStyle = INK; g.fillRect(x - 4, y - 4, w + 8, h + 8);
  const side = (theirs, bg, fg) => {
    g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.beginPath();
    if (theirs) { g.moveTo(x - 20, y); g.lineTo(tip + lean, y); g.lineTo(tip - lean, y + h); g.lineTo(x - 20, y + h); } else { g.moveTo(tip + lean, y); g.lineTo(x + w + 20, y); g.lineTo(x + w + 20, y + h); g.lineTo(tip - lean, y + h); }
    g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h); drawType(g, v.label, x + 14, ty, cap, { w: w - 28, fill: fg, max: 100 }); g.restore();
  };
  side(true, v.color, art.readable(v.color)); side(false, YELLOW, INK);
  if (p > 0.005 && p < 0.995) { g.strokeStyle = '#fff'; g.lineWidth = 4 + hot * 8; g.beginPath(); g.moveTo(tip + lean, y - 3); g.lineTo(tip - lean, y + h + 3); g.stroke(); }
  g.restore();
  if (need != null) block(g, 'THREAT', String(need), 220, 52, { bg: v.color, fg: art.readable(v.color), a });
  if (big != null) block(g, by || label, String(big), 500, 52, { ...(by ? { bg: color, fg: INK } : {}), fill: color, k: bigK, a });
}

/** The villain in their frame. */
export function drawFoe(g, v, r, { t = 0, flash = 0, dx = 0, dy = 0, k = 1, mad = 0, calm = false, a = 1, over = r.over } = {}) {
  g.save(); g.globalAlpha = a; g.translate(r.x + r.w / 2 + dx, r.y + r.h / 2 + dy); g.scale(k, k); g.translate(-r.x - r.w / 2, -r.y - r.h / 2);
  g.fillStyle = 'rgba(20,17,15,.4)'; g.fillRect(r.x + 4, r.y + 6, r.w, r.h);
  art.villainPanel(g, v, { ...r, over }, { t, flash, breathe: !calm, mad, size: 0.62, at: 0.4 }); g.restore();
}

/** The line of words between the player and the villain. */
export const say = (g, text, { k = 1, bg = INK, fg = BONE, h = LINE.h, max = LINE.max, y = LINE.y, cx = LINE.cx } = {}) => art.line(g, text, cx, y, h, { bg, fg, k: Math.max(0.01, k), max });

// ---- the team, shoulder to shoulder ------------------------------------------------------------------------

/** Where the seven stand when the fight is decided: below the player's face, in front of the villain's strip. */
export const LINEUP = { w: 156, h: 206, y: 720, foot: 878, x: (i) => 72 + i * 96 - 78, order: [0, 6, 1, 5, 2, 4, 3] };
/** Head and shoulders, cut out, with soft sides so a photo that stops short does not show a hard edge. */
const cutout = (c, w, h, tall, at) => art.sheet(w, h, (g) => {
  const s = c.shape, k = tall / (s.fh * c.cut.height), iw = c.cut.width * k, ih = c.cut.height * k; let y = at - s.cy * ih; if (y + ih < h) y = Math.max(y, h - ih); // everyone reaches the bottom
  g.imageSmoothingQuality = 'high'; g.drawImage(c.cut, w / 2 - s.cx * iw, y, iw, ih);
  g.globalCompositeOperation = 'destination-in'; const q = g.createLinearGradient(0, 0, w, 0); q.addColorStop(0, 'transparent'); q.addColorStop(0.15, '#000'); q.addColorStop(0.85, '#000'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(0, 0, w, h);
});
export const bust = (c) => keep(c, 'bust', () => cutout(c, LINEUP.w, LINEUP.h, 84, 78));

/** The best hero for the last hit: where they stand, on the side they came from. */
export const CORNER = { y: 872, x: (side) => (side < 0 ? 92 : W - 92) };
export const champion = (c) => keep(c, 'champ', () => cutout(c, 196, 246, 104, 94));
