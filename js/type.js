// Display lettering, drawn in code.
//
// A condensed wood-type gothic whose letters are generated from a few numbers
// (width, stem, stroke, corner radius) instead of being loaded from a font file.
// Stretching the width keeps the stems in proportion, so "SURTUR" and
// "DOCTOR OCTOPUS" can fill the same strip and both look set on purpose.
// It renders the same on iPhone and Android and adds nothing to the download.

const H = 100; // cap height in glyph units, y runs down, 0 is the top

// ---- proportions -----------------------------------------------------------

function metrics(u, wt) {
  const s = (2 + 0.3 * u) * wt;               // vertical stem
  const t = (8.5 + 0.1 * u) * (0.45 + 0.55 * wt); // horizontal stroke
  const g = 2.7 + 0.08 * u;                   // gap between letters
  return { u, s, t, g, wt };
}

function radii(W, m) {
  const R = Math.min(0.46 * W, 9 + 0.21 * m.u);
  const r = Math.max(1, Math.min(((W - 2 * m.s) / 2) * 0.96, R - m.s * 0.6));
  return [R, r];
}

const rect = (x0, y0, x1, y1, r = 0) => [[x0, y0, r], [x1, y0, r], [x1, y1, r], [x0, y1, r]];

// Every glyph returns { w, add: [polygons], cut: [polygons] }.
// A polygon is a list of [x, y, cornerRadius].
const glyphs = {
  A(m) {
    const W = 1.08 * m.u + 1.5, d = m.s * 1.03, ap = m.s * 1.16;
    const k = (W - ap) / 2 / H;                 // slope of the outer edge
    const yb = 70, yt = yb + m.t * 0.92;        // crossbar
    const yi = H * (1 - (W - 2 * d) / (W - ap));
    const inner = (y) => d + k * (H - y);
    const outer = [[(W - ap) / 2, 0], [(W + ap) / 2, 0], [W, H], [W - d, H], [W - inner(yt), yt], [inner(yt), yt], [d, H], [0, H]];
    const cut = yi < yb - 4 ? [[[W / 2, yi], [W - inner(yb), yb], [inner(yb), yb]]] : [];
    return { w: W, add: [outer], cut };
  },
  B(m) {
    const W = m.u, [R, r] = radii(W, m), R2 = R * 0.86, s = m.s, t = m.t, c = 49;
    return {
      w: W,
      add: [[[0, 0], [W - 1.5, 0, R2], [W - 1.5, c - 3, 7], [W - 5.2, c + 0.5, 1.5], [W, c + 4, 7], [W, H, R2], [0, H]]],
      cut: [
        [[s, t], [W - 1.5 - s, t, r], [W - 1.5 - s, c - t / 2, r], [s, c - t / 2]],
        [[s, c + t / 2], [W - s, c + t / 2, r], [W - s, H - t, r], [s, H - t]],
      ],
    };
  },
  C(m) {
    const W = 0.98 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 36;
    return { w: W, add: [[[0, 0, R], [W, 0, R], [W, a], [W - s, a], [W - s, t, r], [s, t, r], [s, H - t, r], [W - s, H - t, r], [W - s, H - a], [W, H - a], [W, H, R], [0, H, R]]] };
  },
  D(m) {
    const W = m.u, [R, r] = radii(W, m), s = m.s, t = m.t;
    return { w: W, add: [[[0, 0], [W, 0, R], [W, H, R], [0, H]]], cut: [[[s, t], [W - s, t, r], [W - s, H - t, r], [s, H - t]]] };
  },
  E(m) {
    const W = 0.84 * m.u, s = m.s, t = m.t, c = 49, x = W * 0.93;
    return { w: W, add: [[[0, 0], [W, 0], [W, t], [s, t], [s, c - t / 2], [x, c - t / 2], [x, c + t / 2], [s, c + t / 2], [s, H - t], [W, H - t], [W, H], [0, H]]] };
  },
  F(m) {
    const W = 0.81 * m.u, s = m.s, t = m.t, c = 50, x = W * 0.94;
    return { w: W, add: [[[0, 0], [W, 0], [W, t], [s, t], [s, c - t / 2], [x, c - t / 2], [x, c + t / 2], [s, c + t / 2], [s, H], [0, H]]] };
  },
  G(m) {
    const W = m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 34, c = 47, x = Math.min(W - s - 1, W * 0.52);
    return { w: W, add: [[[0, 0, R], [W, 0, R], [W, a], [W - s, a], [W - s, t, r], [s, t, r], [s, H - t, r], [W - s, H - t, r], [W - s, c + t * 0.92], [x, c + t * 0.92], [x, c], [W, c], [W, H, R], [0, H, R]]] };
  },
  H(m) {
    const W = 1.04 * m.u, s = m.s, t = m.t, c = 49;
    return { w: W, add: [[[0, 0], [s, 0], [s, c - t / 2], [W - s, c - t / 2], [W - s, 0], [W, 0], [W, H], [W - s, H], [W - s, c + t / 2], [s, c + t / 2], [s, H], [0, H]]] };
  },
  I(m) { return { w: m.s, add: [rect(0, 0, m.s, H)] }; },
  J(m) {
    const W = 0.86 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 34;
    return { w: W, add: [[[W - s, 0], [W, 0], [W, H, R], [0, H, R], [0, H - a], [s, H - a], [s, H - t, r], [W - s, H - t, r]]] };
  },
  K(m) {
    const W = 1.08 * m.u + 1, s = m.s, d = s * 1.08, y2 = 70;
    const y1 = (y2 * (W - d - s)) / (W - s);
    const P = (f) => [W - (W - s) * f, y2 * f];
    return { w: W, add: [rect(0, 0, s, H), [[W - d, 0], [W - 0.5, 0], [s - 0.5, y2], [s - 0.5, y1]], [[P(0.56)[0], P(0.56)[1] - 9], [W, H], [W - d * 1.02, H], [P(0.94)[0], P(0.94)[1] - 9]]] };
  },
  L(m) {
    const W = 0.79 * m.u, s = m.s, t = m.t;
    return { w: W, add: [[[0, 0], [s, 0], [s, H - t], [W, H - t], [W, H], [0, H]]] };
  },
  M(m) {
    const W = 1.34 * m.u + 5, s = Math.min(m.s * 0.97, W * 0.25), d = s * 1.02, ap = s * 0.72, yb = 86;
    const yv = (yb * (W / 2 - d)) / (W / 2 - ap / 2);
    return { w: W, add: [rect(0, 0, s, H), rect(W - s, 0, W, H), [[0, 0], [d, 0], [W / 2, yv], [W - d, 0], [W, 0], [W / 2 + ap / 2, yb], [W / 2 - ap / 2, yb]]] };
  },
  N(m) {
    const W = 1.06 * m.u, s = m.s * 0.98, d = m.s * 1.08;
    return { w: W, add: [rect(0, 0, s, H), rect(W - s, 0, W, H), [[0, 0], [d, 0], [W, H], [W - d, H]]] };
  },
  O(m) {
    const W = m.u, [R, r] = radii(W, m);
    return { w: W, add: [rect(0, 0, W, H, R)], cut: [rect(m.s, m.t, W - m.s, H - m.t, r)] };
  },
  P(m) {
    const W = 0.98 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, c = 58;
    return { w: W, add: [[[0, 0], [W, 0, R], [W, c, R * 0.95], [s, c], [s, H], [0, H]]], cut: [[[s, t], [W - s, t, r], [W - s, c - t, r], [s, c - t]]] };
  },
  Q(m) {
    const o = glyphs.O(m), W = o.w, s = m.s;
    o.add.push([[W * 0.46, 70], [W * 0.46 + s * 0.98, 70], [W + 3, H + 5], [W + 3 - s * 1.02, H + 5]]);
    return o;
  },
  R(m) {
    const W = 1.02 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, c = 54;
    return {
      w: W,
      add: [[[0, 0], [W - 1, 0, R], [W - 1, c - 3.5, 7], [W - 5, c + 0.5, 1.5], [W, c + 5, 7], [W, H], [W - s, H], [W - s, c + t / 2, r * 0.9], [s, c + t / 2], [s, H], [0, H]]],
      cut: [[[s, t], [W - 1 - s, t, r], [W - 1 - s, c - t / 2, r], [s, c - t / 2]]],
    };
  },
  S(m) {
    const W = 0.98 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 31.5, c = 49.5, h = t * 0.54;
    return { w: W, add: [[[0, 0, R], [W, 0, R], [W, a], [W - s, a], [W - s, t, r], [s, t, r], [s, c - h, r], [W, c - h, R], [W, H, R], [0, H, R], [0, H - a], [s, H - a], [s, H - t, r], [W - s, H - t, r], [W - s, c + h, r], [0, c + h, R]]] };
  },
  T(m) {
    const W = 0.9 * m.u, s = m.s, t = m.t;
    return { w: W, add: [[[0, 0], [W, 0], [W, t], [(W + s) / 2, t], [(W + s) / 2, H], [(W - s) / 2, H], [(W - s) / 2, t], [0, t]]] };
  },
  U(m) {
    const W = 1.02 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t;
    return { w: W, add: [[[0, 0], [s, 0], [s, H - t, r], [W - s, H - t, r], [W - s, 0], [W, 0], [W, H, R], [0, H, R]]] };
  },
  V(m) {
    const W = 1.06 * m.u + 1.5, d = m.s * 1.03, ap = m.s * 1.1, yv = (H * (W - 2 * d)) / (W - ap);
    return { w: W, add: [[[0, 0], [d, 0], [W / 2, yv], [W - d, 0], [W, 0], [(W + ap) / 2, H], [(W - ap) / 2, H]]] };
  },
  W(m) {
    const W = 1.5 * m.u + 8, d = Math.min(m.s * 0.95, W * 0.205), v = (W + d) / 2, ap = d * 1.06;
    const yv = (H * (v - 2 * d)) / (v - ap);
    const one = (x) => [[x, 0], [x + d, 0], [x + v / 2, yv], [x + v - d, 0], [x + v, 0], [x + (v + ap) / 2, H], [x + (v - ap) / 2, H]];
    return { w: W, add: [one(0), one(W - v)] };
  },
  X(m) {
    const W = 1.08 * m.u + 1, d = m.s * 1.1;
    return { w: W, add: [[[0, 0], [d, 0], [W, H], [W - d, H]], [[W - d, 0], [W, 0], [d, H], [0, H]]] };
  },
  Y(m) {
    const W = 1.05 * m.u + 1, s = m.s, d = s * 1.05, c = 60, k = (W - s) / 2 / c, yi = (W / 2 - d) / k;
    return { w: W, add: [[[0, 0], [d, 0], [W / 2, yi], [W - d, 0], [W, 0], [(W + s) / 2, c], [(W + s) / 2, H], [(W - s) / 2, H], [(W - s) / 2, c]]] };
  },
  Z(m) {
    const W = 0.9 * m.u, t = m.t, d = m.s * 1.14;
    return { w: W, add: [[[0, 0], [W, 0], [W, t], [d, H - t], [W, H - t], [W, H], [0, H], [0, H - t], [W - d, t], [0, t]]] };
  },

  0: (m) => glyphs.O(m),
  1(m) {
    const s = m.s, W = s + 0.2 * m.u + 2;
    return { w: W, add: [[[W - s * 0.96, 0], [W, 0], [W, H], [W - s, H], [W - s, 26], [0, 26], [0, 14.5]]] };
  },
  2(m) {
    const W = 0.98 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 33;
    return { w: W, add: [[[0, 0, R], [W, 0, R], [W, 45, 13], [s * 1.12, H - t], [W, H - t], [W, H], [0, H], [0, H - t - 3], [W - s, 41, 10], [W - s, t, r], [s, t, r], [s, a], [0, a]]] };
  },
  3(m) {
    const W = m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 31, c = 49, R2 = R * 0.95;
    return { w: W, add: [[[0, 0, R], [W - 1.5, 0, R2], [W - 1.5, c - 4, 8], [W - 6.5, c + 0.5, 1.5], [W, c + 5, 8], [W, H, R2], [0, H, R], [0, H - a], [s, H - a], [s, H - t, r], [W - s, H - t, r], [W - s, c + t / 2, r], [W * 0.36, c + t / 2], [W * 0.36, c - t / 2], [W - 1.5 - s, c - t / 2, r], [W - 1.5 - s, t, r], [s, t, r], [s, a], [0, a]]] };
  },
  4(m) {
    const W = 1.06 * m.u, s = m.s, t = m.t, x1 = W - 3.5, x0 = x1 - s, y = 65, tx = x0 - s * 0.3;
    const k = tx / (y - 2), hx = s * 0.98, yh = y - (x0 - hx) / k;
    return { w: W, add: [[[tx, 0], [x1, 0], [x1, y], [W, y], [W, y + t], [x1, y + t], [x1, H], [x0, H], [x0, y + t], [0, y + t], [0, y - 2]]], cut: yh < y - 4 ? [[[x0, yh], [x0, y], [hx, y]]] : [] };
  },
  5(m) {
    const W = 0.99 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 31, c = 36;
    return { w: W, add: [[[0, 0], [W - 1.5, 0], [W - 1.5, t], [s * 0.96, t], [s * 0.96, c], [W, c, R], [W, H, R], [0, H, R], [0, H - a], [s, H - a], [s, H - t, r], [W - s, H - t, r], [W - s, c + t, r], [s, c + t, 2], [s, c + t + 5], [0, c + t + 5]]] };
  },
  6(m) {
    const W = m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 29, c = 41;
    return { w: W, add: [[[0, 0, R], [W, 0, R], [W, a], [W - s, a], [W - s, t, r], [s, t, r], [s, c], [W, c, R], [W, H, R], [0, H, R]]], cut: [rect(s, c + t, W - s, H - t, r)] };
  },
  7(m) {
    const W = 0.93 * m.u, s = m.s, t = m.t, x = W * 0.2;
    return { w: W, add: [[[0, 0], [W, 0], [W, t * 1.15], [x + s * 1.02, H], [x, H], [W - s * 1.06, t], [0, t]]] };
  },
  8(m) {
    const W = m.u, [R, r] = radii(W, m), s = m.s, t = m.t, c = 48.5, q = 1.2;
    return {
      w: W,
      add: [[[q, 0, R], [W - q, 0, R], [W - q, c - 4, 8], [W - 6, c + 0.5, 1.5], [W, c + 5, 8], [W, H, R], [0, H, R], [0, c + 5, 8], [6, c + 0.5, 1.5], [q, c - 4, 8]]],
      cut: [rect(q + s, t, W - q - s, c - t / 2 + 0.5, r), rect(s, c + t / 2 + 0.5, W - s, H - t, r)],
    };
  },
  9(m) {
    const g = glyphs[6](m), f = (p) => p.map(([x, y, r]) => [g.w - x, H - y, r]);
    return { w: g.w, add: g.add.map(f), cut: g.cut.map(f) };
  },

  '.'(m) { const d = m.s * 0.98; return { w: d, add: [rect(0, H - d, d, H)] }; },
  ','(m) { const d = m.s * 0.98; return { w: d, add: [[[0, H - d], [d, H - d], [d, H], [d * 0.55, H + 13], [d * 0.12, H + 13], [d * 0.42, H], [0, H]]] }; },
  '\''(m) { const d = m.s * 0.92; return { w: d, add: [[[0, 0], [d, 0], [d * 0.8, 31], [d * 0.2, 31]]] }; },
  '-'(m) { const w = 0.5 * m.u; return { w, add: [rect(0, 45, w, 45 + m.t)] }; },
  ':'(m) { const d = m.s * 0.98; return { w: d, add: [rect(0, 24, d, 24 + d), rect(0, H - d - 6, d, H - 6)] }; },
  '!'(m) { const s = m.s; return { w: s, add: [[[0, 0], [s, 0], [s * 0.88, 67], [s * 0.12, 67]], rect(0, H - s * 0.98, s, H)] }; },
  '?'(m) {
    const W = 0.95 * m.u, [R, r] = radii(W, m), s = m.s, t = m.t, a = 32, x0 = (W - s) / 2, x1 = (W + s) / 2;
    return { w: W, add: [[[0, 0, R], [W, 0, R], [W, 47, 12], [x1, 60, 4], [x1, 71], [x0, 71], [x0, 50, 6], [W - s, 41, 7], [W - s, t, r], [s, t, r], [s, a], [0, a]], rect(x0, H - s * 0.98, x1, H)] };
  },
  '/'(m) { const W = 0.62 * m.u + 4, d = m.s * 0.85; return { w: W, add: [[[W - d, -4], [W, -4], [d, H + 4], [0, H + 4]]] }; },
  '<'(m) { const W = 0.78 * m.u, a = m.s * 0.62, b = m.s * 1.25; return { w: W, add: [[[W, 14], [W, 14 + b], [a * 1.7, 50], [W, 86 - b], [W, 86], [0, 50 + a * 0.75], [0, 50 - a * 0.75]]] }; },
  '>'(m) { const g = glyphs['<'](m); return { w: g.w, add: g.add.map((p) => p.map(([x, y]) => [g.w - x, y]).reverse()) }; },
  '+'(m) { const W = 0.8 * m.u, s = m.s * 0.86, t = m.t * 0.95, c = 52, h = W / 2; return { w: W, add: [rect((W - s) / 2, c - h, (W + s) / 2, c + h), rect(0, c - t / 2, W, c + t / 2)] }; },
  '_'(m) { const W = 0.8 * m.u; return { w: W, add: [rect(0, H - m.t * 0.7, W, H)] }; },
  '#'(m) {
    const W = 1.12 * m.u, s = m.s * 0.66, t = m.t * 0.74, k = W * 0.1;
    const bar = (x) => [[x + k, 0], [x + k + s, 0], [x - k + s, H], [x - k, H]];
    return { w: W, add: [bar(W * 0.24), bar(W * 0.76 - s), rect(0, 28, W, 28 + t), rect(0, 72 - t, W, 72)] };
  },
  '%'(m) {
    const w = 0.56 * m.u, s = m.s * 0.6, t = m.t * 0.7, W = 1.42 * m.u, h = 46, R = w * 0.42, r = Math.max(0.8, (w - 2 * s) / 2);
    return { w: W, add: [rect(0, 0, w, h, R), rect(W - w, H - h, W, H, R), [[W * 0.66, 0], [W * 0.66 + s * 1.2, 0], [W * 0.34, H], [W * 0.34 - s * 1.2, H]]], cut: [rect(s, t, w - s, h - t, r), rect(W - w + s, H - h + t, W - s, H - t, r)] };
  },
  '@'(m) {
    const W = 1.36 * m.u + 4, a = m.s * 0.6, b = m.t * 0.66, [R] = radii(W, m), r = Math.max(2, R - a), i = a + 0.13 * W, y0 = 27, y1 = 74;
    return {
      w: W,
      add: [[[W * 0.86, H], [0, H, R], [0, 0, R], [W, 0, R], [W, y1, 9], [i, y1, 8], [i, y0, 8], [W - a, y0], [W - a, b, r], [a, b, r], [a, H - b, r], [W * 0.86, H - b]]],
      cut: [rect(i + a, y0 + b, W - a - a * 0.35, y1 - b, 3)],
    };
  },
  '·'(m) { const d = m.s * 0.98; return { w: d, add: [rect(0, 50 - d / 2, d, 50 + d / 2)] }; },
  '×'(m) {
    const W = 0.7 * m.u, d = m.s * 0.92, y0 = 50 - W / 2, y1 = 50 + W / 2;
    return { w: W, add: [[[0, y0], [d, y0], [W, y1], [W - d, y1]], [[W - d, y0], [W, y0], [d, y1], [0, y1]]] };
  },
  '→'(m) {
    const W = 1.15 * m.u, t = m.t * 1.05, h = Math.min(30, W * 0.52), c = 50;
    return { w: W, add: [rect(0, c - t / 2, W - h * 0.55, c + t / 2), [[W - h * 1.18, c - h], [W - h * 0.62, c - h], [W, c], [W - h * 0.62, c + h], [W - h * 1.18, c + h], [W - h * 0.55, c]]] };
  },
};

// Letter pairs that leave a hole between them; pulled in by a share of the width.
const KERN = { AV: 0.15, VA: 0.15, AW: 0.09, WA: 0.09, AY: 0.17, YA: 0.17, AT: 0.12, TA: 0.12, LT: 0.16, LV: 0.17, LY: 0.18, LW: 0.09, PA: 0.12, FA: 0.12, TJ: 0.1, YO: 0.04, OY: 0.04, 'P.': 0.18, 'Y.': 0.16, 'T.': 0.16, 74: 0.08, RY: 0.04, KO: 0.05, RV: 0.03, 'L-': 0.12, 'T-': 0.1, '-T': 0.1, 'Y-': 0.08, '-Y': 0.08 };

const SPACE = 0.46;

// ---- text -> outlines --------------------------------------------------------

const SAME = { '’': '\'', '‘': '\'', '`': '\'', '–': '-', '—': '-', '•': '·', '&': '+' };

export function clean(text) {
  const up = String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  let out = '';
  for (const ch of up) {
    const c = SAME[ch] || ch;
    if (c === ' ' || glyphs[c]) out += c;
  }
  return out;
}

// True when every character has a drawn glyph, so callers can fall back to a system font.
export function covers(text) {
  const up = String(text).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  for (const ch of up) if (ch !== ' ' && !glyphs[SAME[ch] || ch]) return false;
  return true;
}

function measure(text, u, opt) {
  const m = metrics(u, opt.wt);
  const gap = m.g + opt.track;
  const dw = opt.tnum ? glyphs.O(m).w : 0;
  let x = 0, prev = '';
  const place = [];
  for (const ch of text) {
    if (ch === ' ') { x += SPACE * u + 3 + opt.track; prev = ''; continue; }
    const g = glyphs[ch](m);
    if (prev) x += gap - (KERN[prev + ch] || 0) * u;
    let off = 0, adv = g.w;
    if (dw && ch >= '0' && ch <= '9') { off = (dw - g.w) / 2; adv = dw; }
    place.push([g, x + off]);
    x += adv;
    prev = ch;
  }
  return { place, w: x };
}

// Smallest and widest letterforms that still read well.
const U_MIN = 22, U_MAX = 104;

function solveWidth(text, target, opt) {
  // Every dimension is linear in u, so two samples give the exact answer.
  const a = measure(text, 30, opt).w, b = measure(text, 60, opt).w;
  const u = 30 + ((target - a) * 30) / (b - a || 1);
  return Math.max(opt.min || U_MIN, Math.min(opt.max || U_MAX, u));
}

const f1 = (v) => Math.round(v * 100) / 100;

function polyToPath(poly, dx, reverse) {
  const pts = reverse ? poly.slice().reverse() : poly;
  const n = pts.length;
  let d = '';
  for (let i = 0; i < n; i++) {
    const [x, y, r = 0] = pts[i];
    const [px, py, pr = 0] = pts[(i + n - 1) % n];
    const [nx, ny, nr = 0] = pts[(i + 1) % n];
    const cmd = i ? 'L' : 'M';
    if (r <= 0.05) { d += `${cmd}${f1(x + dx)} ${f1(y)}`; continue; }
    const l1 = Math.hypot(px - x, py - y), l2 = Math.hypot(nx - x, ny - y);
    // Share an edge with the neighbouring corner when both are rounded.
    const a = Math.min(r * 1.08, pr > 0.05 ? (l1 * r) / (r + pr) : l1);
    const b = Math.min(r * 1.08, nr > 0.05 ? (l2 * r) / (r + nr) : l2);
    const ax = x + ((px - x) / l1) * a, ay = y + ((py - y) / l1) * a;
    const bx = x + ((nx - x) / l2) * b, by = y + ((ny - y) / l2) * b;
    const q = 0.4; // slightly squarer than a circle, like cut wood type
    d += `${cmd}${f1(ax + dx)} ${f1(ay)}C${f1(x + (ax - x) * q + dx)} ${f1(y + (ay - y) * q)} ${f1(x + (bx - x) * q + dx)} ${f1(y + (by - y) * q)} ${f1(bx + dx)} ${f1(by)}`;
  }
  return d + 'Z';
}

const area = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a; };

const cache = new Map();

/**
 * Lay out a line of capitals.
 * opt.fit   target width in units of cap height (letters widen or narrow to fill it)
 * opt.u     letter width instead of a target width (cap height is 100)
 * opt.min / opt.max   limits for the letter width when fitting
 * Returns { d, w } where w is the width for a cap height of 1.
 */
export function line(text, { fit = 0, u = 46, wt = 1, track = 0, tnum = false, min, max } = {}) {
  const t = clean(text);
  const opt = { wt, track, tnum, min, max };
  const uu = fit ? solveWidth(t, fit * H, opt) : u;
  const key = `${t}|${uu.toFixed(2)}|${wt}|${track}|${tnum ? 1 : 0}`;
  let hit = cache.get(key);
  if (hit) return hit;
  const { place, w } = measure(t, uu, opt);
  let d = '';
  for (const [g, x] of place) {
    for (const p of g.add) d += polyToPath(p, x, area(p) < 0);
    for (const p of g.cut || []) d += polyToPath(p, x, area(p) > 0);
  }
  hit = { d, w: w / H, u: uu, path: null };
  if (cache.size > 600) cache.clear();
  cache.set(key, hit);
  return hit;
}

/**
 * Draw a line of capitals on a canvas.
 * x, y is the top of the capitals; `align` is 0 (left) to 1 (right).
 * With `w`, the letters stretch to that width; anything still too wide is scaled down to fit.
 * Returns the drawn width.
 */
export function drawType(ctx, text, x, y, h, { w = 0, align = 0, fill = '#fff', stroke = null, strokeWidth = 0, slant = 0, ...opt } = {}) {
  const ln = line(text, { ...opt, fit: w ? w / h : 0 });
  if (!ln.d) return 0;
  if (!ln.path) ln.path = new Path2D(ln.d);
  let k = h / H, kx = k, width = ln.w * h;
  if (w && width > w) { kx = (k * w) / width; width = w; }
  const box = w || width;
  ctx.save();
  ctx.translate(x - (w ? 0 : width * align) + (w ? (box - width) * (align || 0.5) : 0), y);
  if (slant) ctx.transform(1, 0, -slant, 1, slant * h, 0);
  ctx.scale(kx, k);
  if (stroke) {
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = (strokeWidth * 2) / k;
    ctx.stroke(ln.path);
  }
  if (fill) { ctx.fillStyle = fill; ctx.fill(ln.path); }
  ctx.restore();
  return width;
}

export function typeWidth(text, h, opt = {}) { return line(text, opt).w * h; }

/** The same lettering as an inline SVG string for the page controls. */
export function typeSVG(text, { cls = '', slant = 0, pad = 0, ...opt } = {}) {
  const ln = line(text, opt);
  const w = ln.w * H + slant * H;
  const g = slant ? ` transform="translate(${f1(slant * H)} 0) skewX(${f1((-Math.atan(slant) * 180) / Math.PI)})"` : '';
  return `<svg class="${cls}" viewBox="${-pad} ${-pad} ${f1(w + pad * 2)} ${H + pad * 2}" aria-hidden="true" focusable="false"><path d="${ln.d}"${g}/></svg>`;
}
