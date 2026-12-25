// Loads the character list, fetches pictures only when a game needs them,
// and works out how to frame each one: full bodies, wide poses and bare heads all have to look posed.
import { buildRoster } from './rules.js';

const BASE = 'characters/';
let list = null;

async function json(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

export async function loadRoster() {
  if (list) return list;
  const data = await json('data/stats.json');
  let chars;
  try { chars = (await json(`${BASE}characters.json`)).characters; }
  catch { // the list is missing: fall back to the plain cutouts
    const make = (role, dir) => Object.keys(role === 'hero' ? data.heroes : data.villains).map((id) => ({ id, role, name: id.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' '), image: `cutouts/${dir}/${id}.png`, face: null }));
    chars = [...make('hero', 'heroes'), ...make('villain', 'villains')];
  }
  list = buildRoster(chars, data);
  for (const c of list) { c.state = 'idle'; c.label = c.name.toUpperCase().replace(/ THE .+$/, ''); } // Kraven the Hunter is just KRAVEN on a card
  return list;
}

// ---- pictures ---------------------------------------------------------------

const MAX = 620; // longest side we keep in memory
let active = 0;
const queue = [];

function pump() {
  while (active < 4 && queue.length) {
    const job = queue.shift();
    active++;
    fetchPicture(job.c).then(() => job.done(true), () => job.done(false)).finally(() => { active--; pump(); });
  }
}

/** Resolves true when the picture is ready to draw, false if it could not be loaded. */
export function load(c, urgent = false) {
  if (c.state === 'ready') return Promise.resolve(true);
  if (c.pending) {
    if (urgent) { const i = queue.findIndex((q) => q.c === c); if (i > 0) queue.unshift(queue.splice(i, 1)[0]); }
    return c.pending;
  }
  c.pending = new Promise((done) => { const job = { c, done }; urgent ? queue.unshift(job) : queue.push(job); });
  c.pending.then(() => { c.pending = null; });
  pump();
  return c.pending;
}

/** Let go of pictures nobody needs now: phones have little memory for canvases. */
export function trim(keep) {
  for (const c of list || []) if (c.state === 'ready' && !keep.has(c)) { c.state = 'idle'; c.cut = null; c.shape = null; c.sprites = {}; }
}

async function fetchPicture(c) {
  // The small picture, then a copy saved earlier in case the connection blinked, then the plain cutout for phones that cannot read AVIF.
  // The first try always asks whether the picture has changed: an old one would not match the face position in the list.
  const tries = [[c.src, 'no-cache'], [c.src, 'force-cache'], [`cutouts/${c.role === 'hero' ? 'heroes' : 'villains'}/${c.id}.png`, 'no-cache']];
  for (let attempt = 0; ; attempt++) {
    try {
      const [file, cache] = tries[attempt], r = await fetch(BASE + file, { cache });
      if (!r.ok) throw new Error(`${file}: ${r.status}`);
      const url = URL.createObjectURL(new Blob([await r.arrayBuffer()], { type: /png$/.test(file) ? 'image/png' : 'image/avif' }));
      const im = new Image();
      im.decoding = 'async';
      im.src = url;
      try { await im.decode(); } finally { URL.revokeObjectURL(url); }
      prepare(c, im);
      c.state = 'ready';
      return;
    } catch (e) {
      if (attempt >= tries.length - 1) { c.state = 'failed'; throw e; }
      await new Promise((r) => setTimeout(r, 350));
    }
  }
}

function prepare(c, im) {
  const k = Math.min(1, MAX / Math.max(im.naturalWidth, im.naturalHeight));
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(im.naturalWidth * k));
  cv.height = Math.max(1, Math.round(im.naturalHeight * k));
  const g = cv.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(im, 0, 0, cv.width, cv.height);
  const px = g.getImageData(0, 0, cv.width, cv.height);
  lift(px.data);
  g.putImageData(px, 0, 0);
  // Hand the pixels to a plain canvas: ones read back from the CPU are slow to draw every frame.
  const out = document.createElement('canvas');
  out.width = cv.width; out.height = cv.height;
  out.getContext('2d').drawImage(cv, 0, 0);
  c.cut = out;
  c.shape = inspect(px.data, cv.width, cv.height, c.face);
  c.sprites = {};
}

// Film stills are often very dark; bring the figure up so it reads on a phone.
function lift(d) {
  let sum = 0, n = 0;
  for (let i = 0; i < d.length; i += 52) if (d[i + 3] > 200) { sum += d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11; n++; }
  const mean = n ? sum / n : 128;
  if (mean > 96) return;
  const gamma = Math.max(0.62, 1 - (96 - mean) / 130), gain = 1 + (96 - mean) / 300;
  const lut = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) lut[i] = 255 * Math.pow(i / 255, gamma) * gain;
  for (let i = 0; i < d.length; i += 4) { d[i] = lut[d[i]]; d[i + 1] = lut[d[i + 1]]; d[i + 2] = lut[d[i + 2]]; }
}

// Where is the head, and which edges of the picture cut through the figure?
function inspect(d, w, h, face) {
  const on = (x, y) => d[(y * w + x) * 4 + 3] > 110;
  const step = Math.max(1, Math.floor(h / 120));
  const edge = (x) => { let n = 0, t = 0; for (let y = Math.floor(h * 0.25); y < h; y += step) { t++; if (on(x, y)) n++; } return n / t; };
  const row = (y) => { let n = 0; for (let x = 0; x < w; x += step) if (on(x, y)) n++; return (n * step) / w; };
  const s = { l: edge(1) > 0.16, r: edge(w - 2) > 0.16, b: row(h - 2) > 0.2 };
  if (face) { s.cx = face[0] + face[2] / 2; s.cy = face[1] + face[3] / 2; s.fh = Math.max(face[3], (face[2] * w) / h); return s; }
  // No face found: walk down the outline from the top until it widens into shoulders.
  const rows = [];
  for (let y = 0; y < h; y += step) {
    let a = -1, b = -1, sx = 0, n = 0;
    for (let x = 0; x < w; x += step) if (on(x, y)) { if (a < 0) a = x; b = x; sx += x; n++; }
    rows.push({ y, a, b, n: n * step, mx: n ? sx / n : w / 2 });
  }
  const top = rows.findIndex((r) => r.n > w * 0.03);
  const widest = Math.max(...rows.map((r) => r.n));
  let sh = rows.findIndex((r, i) => i > top + 2 && r.n > widest * 0.66);
  if (top < 0 || sh < 0) { s.cx = 0.5; s.cy = 0.3; s.fh = 0.25; return s; }
  let head = (rows[sh].y - rows[top].y) / h;
  head = Math.max(0.13, Math.min(0.5, head));
  const from = rows[top].y, to = from + head * h;
  let mx = 0, m = 0;
  for (const r of rows) if (r.y >= from && r.y <= to) { mx += r.mx * r.n; m += r.n; }
  s.cx = m ? mx / m / w : 0.5;
  s.cy = from / h + head * 0.6;
  s.fh = head * 0.62;
  return s;
}

/**
 * Work out how to draw a figure inside a window of w × h.
 * size: face height as a share of h. at: how far down the face centre sits.
 */
export function pose(c, w, h, size = 0.42, at = 0.46) {
  const iw = c.cut.width, ih = c.cut.height, s = c.shape;
  let k = (size * h) / (s.fh * ih);
  if (s.l && s.r) k = Math.max(k, w / iw);             // cropped on both sides: fill the window
  k = Math.max(k, (h * 0.8) / ih);                     // never a tiny figure
  if (s.b) k = Math.max(k, (h * (1 - at)) / ((1 - s.cy) * ih)); // a cut edge must sit below the window
  let x = w / 2 - s.cx * iw * k, y = at * h - s.cy * ih * k;
  if (s.l) x = Math.min(x, 0);
  if (s.r) x = Math.max(x, w - iw * k);
  if (!s.l && !s.r && iw * k < w * 1.15) x = x * 0.35 + ((w - iw * k) / 2) * 0.65; // small enough to show whole: centre the body
  if (y + ih * k < h) y = h - ih * k;
  return { x, y, w: iw * k, h: ih * k };
}
