// What happens when the player loses: the villain jumps out of the frame and cracks the screen, wrecks the cards in
// their own style, the sign comes down letter by letter, and a spotlight goes looking for someone to blame.
// One whole piece of the broken screen always stays around the player's face.
import { W, H, INK, BONE, YELLOW, RED } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { pose } from './roster.js';
import { sfx, haptic } from './audio.js';
import { music } from './music.js';
import { drawType } from './type.js';
import * as art from './art.js';
import { rnd, quietly, hash, halo, rays, put, flatTop, focus, bolt, Sparks, Air, shatter, flyPieces, drawPieces, letters, drawLetter, strike, scenery, wreck } from './fx.js';

const { TILE, CARD, sheet } = art;
const CAP = 236, SLAM = { k: 1, y: 326 }, REST = { k: 0.585, y: 272 };
const DOCK = { x: 157, y: 742, w: 240, h: 208, over: 104 }, HOLD = { x: 157, y: 714, w: 262, h: 236, over: 200 };
const HIT = { x: 300, y: 800 };                          // where the screen breaks
const FACE = { x: 360, y: 548, rx: 214, ry: 252 };       // and where it does not
const SHAME = { x: 484, y: 806, k: 0.82, r: 0.06 };      // where the worst card ends up
const HIGH = new Set(['hela', 'mystique', 'agatha-harkness', 'cassandra-nova']); // whose laugh is higher
const mid = (q) => ({ x: q.x + TILE.w / 2, y: q.y + TILE.h / 2 });
const trace = (g, pts) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); };

/** Cracks running out from the hit. Returns the loose pieces and a picture of the lines. */
function crack(hx, hy) {
  const n = 17, turn = rnd(0, 6), radii = [64, 170, 340, 580, 1700], pieces = [], edges = [];
  const spoke = Array.from({ length: n }, (_, i) => turn + ((i + rnd(-0.3, 0.3)) / n) * Math.PI * 2);
  const ring = radii.map((r, q) => spoke.map((a) => { const d = r * (q === radii.length - 1 ? 1 : rnd(0.72, 1.28)); return [hx + Math.cos(a) * d, hy + Math.sin(a) * d]; }));
  const safe = ([x, y]) => ((x - FACE.x) / FACE.rx) ** 2 + ((y - FACE.y) / FACE.ry) ** 2 < 1;
  const add = (pts) => {
    const xs = pts.map((p) => clamp(p[0], 0, W)), ys = pts.map((p) => clamp(p[1], 0, H)), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < 6 || y1 - y0 < 6) return;
    const c = [(x0 + x1) / 2, (y0 + y1) / 2], far = Math.hypot((c[0] - FACE.x) / W, (c[1] - FACE.y) / H);
    if (safe(c) || pts.filter(safe).length > 1) return;
    pieces.push({ pts, x: c[0], y: c[1], bx: Math.max(0, x0 - 34), by: Math.max(0, y0 - 34), bw: Math.min(W, x1 + 34) - Math.max(0, x0 - 34), bh: Math.min(H, y1 + 34) - Math.max(0, y0 - 34), dx: rnd(-1, 1) * (12 + far * 36), dy: rnd(-1, 1) * (12 + far * 36), r: rnd(-0.07, 0.07), tone: rnd(-0.26, 0.2) });
  };
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n; add([[hx, hy], ring[0][i], ring[0][j]]);
    for (let q = 0; q < radii.length - 1; q++) add([ring[q][i], ring[q + 1][i], ring[q + 1][j], ring[q][j]]);
    edges.push([[hx, hy], ring[0][i], 5.5]); for (let q = 0; q < radii.length - 1; q++) { edges.push([ring[q][i], ring[q + 1][i], 5 - q * 0.55]); edges.push([ring[q][i], ring[q][j], 3.6 - q * 0.4]); }
  }
  const lines = sheet(W, H, (g) => {
    g.lineCap = 'round';
    for (const [a, b, w] of edges) {
      if (safe(a) && safe(b)) continue;
      const m = [(a[0] + b[0]) / 2 + rnd(-9, 9), (a[1] + b[1]) / 2 + rnd(-9, 9)];
      for (const [c, k, o] of [['rgba(10,8,10,.7)', 2.2, 2.5], ['rgba(255,255,255,.92)', 1, 0]]) { g.strokeStyle = c; g.lineWidth = Math.max(1, w) * k; g.beginPath(); g.moveTo(a[0] + o, a[1] + o); g.lineTo(m[0] + o, m[1] + o); g.lineTo(b[0] + o, b[1] + o); g.stroke(); }
    }
    for (let i = 0; i < 46; i++) { const a = rnd(0, 6.3), d = rnd(10, 120), L = rnd(8, 46); g.strokeStyle = 'rgba(255,255,255,.6)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(hx + Math.cos(a) * d, hy + Math.sin(a) * d); g.lineTo(hx + Math.cos(a + rnd(-0.4, 0.4)) * (d + L), hy + Math.sin(a + rnd(-0.4, 0.4)) * (d + L)); g.stroke(); }
  });
  return { pieces, lines };
}

/** A tomato on its way, and what is left of it. */
let whole = null; const splats = [];
const tomato = () => whole || (whole = sheet(96, 96, (g) => {
  g.fillStyle = INK; g.beginPath(); g.arc(48, 52, 40, 0, 7); g.fill(); g.fillStyle = '#E2341F'; g.beginPath(); g.arc(48, 52, 35, 0, 7); g.fill(); g.fillStyle = '#FF7A5C'; g.beginPath(); g.ellipse(36, 40, 11, 7, -0.6, 0, 7); g.fill();
  g.fillStyle = '#3E8E3A'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, d = i % 2 ? 6 : 19; g.lineTo(48 + Math.cos(a) * d, 21 + Math.sin(a) * d * 0.55); } g.fill();
}));
const splat = (n) => splats[n] || (splats[n] = sheet(170, 210, (g) => {
  const blob = (s, c) => { g.fillStyle = c; g.beginPath(); const N = 15; for (let i = 0; i < N; i++) { const a = (i / N) * 6.283, d = (i % 2 ? 30 + 12 * hash(i, n) : 50 + 26 * hash(i, n + 5)) * s; const b = ((i + 0.5) / N) * 6.283; i ? g.quadraticCurveTo(85 + Math.cos(a - 0.2) * 26 * s, 85 + Math.sin(a - 0.2) * 26 * s, 85 + Math.cos(a) * d, 85 + Math.sin(a) * d) : g.moveTo(85 + Math.cos(a) * d, 85 + Math.sin(a) * d); void b; } g.closePath(); g.fill(); g.beginPath(); g.arc(85, 85, 40 * s, 0, 7); g.fill(); for (let i = 0; i < 4; i++) { const x = 56 + i * 19, L = 34 + 62 * hash(i, n + 9); g.beginPath(); g.moveTo(x - 6 * s, 92); g.lineTo(x - 3.4 * s, 92 + L); g.arc(x, 92 + L, 5.4 * s, Math.PI, 0, true); g.lineTo(x + 6 * s, 92); g.fill(); } };
  blob(1.12, '#5E0F0A'); blob(1, '#D42C1A'); g.fillStyle = '#F0563C'; g.beginPath(); g.ellipse(76, 76, 25, 18, 0.4, 0, 7); g.fill(); g.fillStyle = '#FFD98A'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(58 + 56 * hash(i, n + 1), 62 + 46 * hash(i, n + 2), 4.4, 2.7, hash(i, n) * 3, 0, 7); g.fill(); } g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.ellipse(68, 66, 9, 5, -0.6, 0, 7); g.fill();
}));

export class Defeat {
  /** m: the match. worst: the slot that did least. text: what the villain has to say. could: the best these seven had in them. ask: the last line. */
  constructor(m, { worst, power, text, could = null, ask = '' }) {
    this.m = m; this.s = m.s; this.v = m.villain; this.hot = this.v.glow; this.worst = worst; this.guilty = worst.who; this.power = power; this.text = text; this.could = could; this.ask = ask; this.turn = 1; this.hue = null; this.tally = null; this.last = m.s.time;
    this.grey = 0; this.dark = 0; this.stage = 'frame'; this.jump = 0; this.back = 0; this.neg = false; this.focus = 0; this.glass = null; this.reach = 0; this.open = 0; this.hit = 0;
    this.bits = []; this.wrecks = []; this.fallen = null; this.sub = 0; this.score = 0; this.laugh = -9; this.loose = 0; this.spot = null; this.card = null; this.thrown = []; this.stuck = []; this.tint = 0; this.jolt = 0;
    this.sparks = new Sparks(); this.air = new Air(this.v.fx, this.hot); this.word = { ...SLAM };
    this.letters = letters('DEFEATED', CAP, 684, { max: 90 }, (g, ch, u, pad, deep) => {
      for (let i = deep; i >= 0; i -= 3) drawType(g, ch, pad + i * 0.55, pad + i, CAP, { u, fill: i ? '#3C0B08' : INK, stroke: INK, strokeWidth: 9 });
      const q = g.createLinearGradient(0, 0, 0, 100); q.addColorStop(0, '#FBF6EC'); q.addColorStop(0.46, '#C9C0B4'); q.addColorStop(0.5, '#8E857B'); q.addColorStop(0.8, '#B9AFA3'); q.addColorStop(1, '#D9442F');
      drawType(g, ch, pad, pad, CAP, { u, fill: q });
      g.globalCompositeOperation = 'source-atop'; g.strokeStyle = 'rgba(20,17,15,.75)'; g.lineWidth = 4; // it has been through a lot
      for (let i = 0; i < 3; i++) { let x = pad + rnd(0, u * 2.3), y = pad + rnd(0, CAP); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += rnd(-26, 26); y += rnd(8, 34); g.lineTo(x, y); } g.stroke(); }
    });
    const v = this.v, d = pose(v, DOCK.w - 10, DOCK.h, 0.44, 0.3), r = pose(v, HOLD.w - 10, HOLD.h, 0.47, 0.26);
    this.at = { frame: { x: DOCK.x + 5 + d.x, y: DOCK.y + d.y, w: d.w, h: d.h }, hold: { x: HOLD.x + 5 + r.x, y: HOLD.y + r.y, w: r.w, h: r.h } };
    this.over = flatTop(v.cut) ? 0 : HOLD.over;
    const k = 3, f = this.at.frame, s = v.shape; this.at.jump = { x: 340 - s.cx * f.w * k, y: 812 - s.cy * f.h * k, w: f.w * k, h: f.h * k };
  }

  async run() {
    const { s } = this;
    if (s.calm) return this.quiet();
    await this.beat();
    await this.lunge();
    quietly(this.wreckAll());
    await s.wait(330);
    await this.sign();
    await this.gloat();
    await this.blame();
    quietly(this.crowd());
    await s.wait(900);
    await this.redo();
    if (this.ask) await this.flip(this.ask, BONE);
    await s.wait(900);
  }

  /** The strip under the word turns over to say the next thing. */
  async flip(text, color) {
    const { s } = this;
    await s.tween(110, (e) => { this.turn = 1 - e; }, ease.in);
    this.text = text; this.hue = color; sfx.tap(); haptic(8);
    await s.tween(240, (e) => { this.turn = e; }, ease.back);
  }

  // ---- and this is how it could have gone ----

  /** The same seven come back, each in the spot where the team does best. */
  async redo() {
    const { s, m, could, v } = this;
    if (!could) return;
    if (could.power <= this.power) { await this.flip('BEST SPOTS. BAD LUCK.', YELLOW); await s.wait(1300); return; }
    const won = could.power >= v.threat, dim = this.spot ? this.spot.a : 0, grey = this.grey, dark = this.dark;
    quietly(s.tween(420, (e) => { this.grey = grey * (1 - e); this.dark = lerp(dark, 0.3, e); if (this.spot) this.spot.a = dim * (1 - e); }));
    await this.flip('SAME 7, BEST SPOTS', YELLOW);
    for (const [i, q] of m.slots.entries()) {
      const p = could.picks.find((z) => z.slot === q.id);
      quietly(s.tween(90, (e) => { q.turn = 1 - e; }, ease.in).then(() => { q.who = p.who; q.value = q.num = p.value; q.away = false; q.dim = 0; q.gold = true; sfx.note(i); return s.tween(210, (e) => { q.turn = e; }, ease.back); }));
      await s.wait(92);
    }
    await s.wait(330);
    this.tally = { text: could.power === v.threat ? `${could.power} IS JUST ENOUGH` : won ? `${could.power} BEATS ${v.threat}` : `${could.power} VS ${v.threat}`, k: 0 }; if (won) sfx.ooh(); else sfx.slam(0.3); haptic(20);
    await s.tween(240, (e) => { this.tally.k = e; }, ease.back);
    await s.wait(won ? 1000 : 700);
  }

  // ---- one: nothing happens ----

  async beat() {
    const { s, m } = this, hp = m.hp;
    sfx.heart(); m.mad = 1;
    quietly(s.tween(340, (e) => { this.grey = e; this.dark = 0.85 * e; }));
    quietly(s.tween(760, (e) => { s.push = 0.07 * e; }, ease.inOut));
    await s.wait(240);
    sfx.heal(); // he was never in any trouble
    await s.tween(300, (e) => { m.hp = m.ghost = lerp(hp, 1, e); });
    sfx.heart();
    await s.wait(230);
  }

  // ---- two: everything happens ----

  async lunge() {
    const { s, m, v, sparks } = this;
    const pane = sheet(DOCK.w + 8, DOCK.h + 8, (g) => { g.translate(-DOCK.x + 4, -DOCK.y + 4); art.villainPanel(g, { ...v, cut: null }, DOCK); });
    const bits = shatter(pane, { x: DOCK.x - 4, y: DOCK.y - 4 }, DOCK.w / 2, 70, { spokes: 9, rings: [44, 330], speed: [420, 1200] });
    this.stage = 'jump'; m.mad = 0; this.bits = bits;
    sfx.lunge(); haptic([30, 20, 30]);
    quietly(s.tween(230, (e) => { this.focus = 0.8 * e; }));
    await s.tween(270, (e) => { this.jump = e; }, ease.in);
    // straight into the glass
    sfx.crash(); haptic([100, 30, 170]);
    this.glass = crack(HIT.x, HIT.y); s.lens = (g, t, paint) => this.lens(g, t, paint);
    this.neg = true; this.focus = 1; s.cam = 1; s.bump(58);
    quietly(s.tween(190, (e) => { this.reach = 1500 * e; }));
    quietly(s.tween(620, (e) => { this.open = 1 + 1.5 * (1 - e); }));
    sparks.flare(HIT.x, HIT.y, 560, this.hot, 0.4);
    sparks.burst(HIT.x, HIT.y, 80, { colors: ['#FFFFFF', '#DDEBF2', this.hot], power: 2, w: 8 });
    for (const [r, w, c, d] of [[520, 34, '#FFFFFF', 0], [760, 18, this.hot, 0.07]]) sparks.ring(HIT.x, HIT.y, r, { w, color: c, delay: d });
    await s.wait(66); this.neg = false; await s.wait(120);
    quietly(s.tween(80, (e) => { s.push = lerp(0.07, 0.2, e); }).then(() => s.tween(560, (e) => { s.push = lerp(0.2, 0, e); }, ease.back)));
    quietly(s.tween(420, (e) => { this.focus = 1 - e; }));
    quietly(s.tween(700, (e) => { this.tint = e; }));
    this.stage = 'back';
    quietly(s.tween(420, (e) => { this.back = e; }, ease.back).then(() => { this.stage = 'hold'; s.bump(12); }));
  }

  /** Every card but one, nearest first. The numbers stay behind on the empty slots. */
  async wreckAll() {
    const { s, m, v, worst } = this, order = m.slots.filter((q) => q !== worst).sort((a, b) => Math.hypot(mid(a).x - HIT.x, mid(a).y - HIT.y) - Math.hypot(mid(b).x - HIT.x, mid(b).y - HIT.y));
    sfx.strike(v.fx, 0.9);
    quietly(s.tween(760, (e) => { this.hit = e; }, ease.linear).then(() => { this.hit = 0; }));
    quietly(this.dropPower());
    for (const [i, q] of order.entries()) {
      const c = mid(q), w = { p: 0, x: c.x, y: c.y, draw: wreck(v.fx, art.tileSprite(q.who), q.x, q.y - TILE.top, { color: this.hot, to: { x: 285, y: 800 }, sparks: this.sparks }) };
      q.away = true; this.wrecks.push(w); s.bump(12);
      if (i % 2) sfx.strike(v.fx, 0.34);
      this.sparks.burst(c.x, c.y, 9, { colors: [this.hot, '#fff'], power: 0.8 });
      quietly(s.tween(1000, (e) => { w.p = e; }, ease.linear).then(() => { this.wrecks = this.wrecks.filter((z) => z !== w); }));
      await s.wait(84);
    }
  }

  async dropPower() { const { s, m } = this, n = m.power; m.power = null; this.fallen = { n, p: 0 }; await s.tween(900, (e) => { this.fallen.p = e; }, ease.linear); this.fallen = null; }

  // ---- three: the sign ----

  async sign() {
    const { s, sparks } = this;
    for (const [i, l] of this.letters.entries()) {
      l.k = 1; l.a = 1; l.dy = -900;
      quietly(s.tween(220, (e) => { l.dy = -900 * (1 - e); }, ease.in).then(() => {
        sfx.clank(i); haptic(i === 7 ? [60, 30, 60] : 14); s.bump(17 + (i === 7 ? 18 : 0));
        for (const q of [-1, 1]) sparks.puff(360 + l.x + q * 20, SLAM.y + CAP / 2, rnd(16, 28), '#CFC8BA', 0.5, q * rnd(60, 150), -20);
        sparks.burst(360 + l.x, SLAM.y + CAP / 2, 5, { colors: [BONE, RED], power: 0.7 });
        l.r = rnd(-0.045, 0.045);
        return s.tween(170, (e) => { l.dy = -Math.sin(e * Math.PI) * 16; l.sq = lerp(0.9, 1, e); }, ease.linear);
      }));
      await s.wait(88);
    }
    await s.wait(430);
    quietly(s.tween(500, (e) => { this.grey = lerp(1, 0.3, e); }));
    await s.tween(330, (e) => { this.word.k = lerp(SLAM.k, REST.k, e); this.word.y = lerp(SLAM.y, REST.y, e); }, ease.inOut);
    quietly(s.wait(900).then(() => { this.loose = s.time; sfx.creak(); s.bump(7); const l = this.letters[7], k = REST.k; sparks.burst(360 + (l.x + l.w / 2) * k, REST.y - (CAP / 2) * k, 16, { colors: [YELLOW, '#fff'], power: 0.6 }); })); // a bolt gives way
  }

  // ---- four: they have something to say ----

  async gloat() {
    const { s } = this;
    sfx.slam(0.4);
    await s.tween(240, (e) => { this.sub = e; }, ease.back);
    this.haha();
    await s.wait(330);
    await s.tween(240, (e) => { this.score = e; }, ease.back);
    await s.wait(330);
  }

  haha() { this.laugh = this.s.time; sfx.laugh(HIGH.has(this.v.id) ? 1.75 : 1); }

  // ---- five: whose fault was it? ----

  async blame() {
    const { s, m, worst, sparks } = this, empty = m.slots.filter((q) => q !== worst), stops = [empty[0], empty[4], empty[2]].map(mid), end = mid(worst);
    this.spot = { x: 360, y: 120, a: 0, on: 1 };
    sfx.spot(); quietly(s.tween(160, (e) => { this.spot.a = e; }));
    sfx.drum(1.05);
    for (const q of [...stops, end]) { const a = { ...this.spot }; await s.tween(q === end ? 280 : 200, (e) => { this.spot.x = lerp(a.x, q.x, e); this.spot.y = lerp(a.y, q.y, e); }, ease.inOut); await s.wait(q === end ? 0 : 46); }
    sfx.spot(); haptic(30); s.bump(6);
    quietly(s.tween(240, (e) => { worst.k = lerp(1.22, 1, e); }, ease.back));
    await s.wait(420); // it hopes nobody noticed
    sfx.whoosh(1); worst.away = true;
    this.card = { x: end.x, y: end.y, k: TILE.w / CARD.w, r: 0, n: null, stamp: 0 }; const c = this.card;
    await s.tween(460, (e) => { c.x = lerp(end.x, SHAME.x, e); c.y = lerp(end.y, SHAME.y, e) - Math.sin(e * Math.PI) * 60; c.k = lerp(TILE.w / CARD.w, SHAME.k, e); c.r = lerp(0, SHAME.r, e) + Math.sin(e * Math.PI) * 0.4; this.spot.x = lerp(end.x, SHAME.x, clamp(e)); this.spot.y = lerp(end.y, SHAME.y + 26, clamp(e)); this.spot.wide = clamp(e); }, ease.back);
    s.bump(10); sfx.slam(0.3);
    let n = -1; await s.tween(460, (e) => { c.n = Math.round(lerp(99, worst.value, e)); if (c.n !== n && c.n % 6 === 0) { n = c.n; sfx.count(1 - e); } }); c.n = worst.value;
    await s.wait(110);
    await s.tween(150, (e) => { c.stamp = e; }, ease.in);
    sfx.stamp(); haptic([50, 20, 70]); s.bump(28); this.jolt = 1; quietly(s.tween(300, (e) => { this.jolt = 1 - e; }));
    for (let i = 0; i < 6; i++) sparks.puff(SHAME.x + rnd(-90, 90), SHAME.y + rnd(-20, 60), rnd(14, 30), '#CFC8BA', 0.5, rnd(-90, 90), rnd(-60, 10));
    sfx.lose(); quietly(s.wait(3150).then(() => music.play('lose')));
    quietly(s.wait(500).then(() => s.tween(700, (e) => { this.spot.a = lerp(1, 0.16, e); this.dark = lerp(0.85, 0.4, e); })));
  }

  // ---- and the crowd has opinions, for as long as they keep filming ----

  async crowd() {
    const { s } = this, until = s.time + 9;
    for (let i = 0; i < 3; i++) { await s.wait(i ? rnd(200, 420) : 260); quietly(this.throwOne(i === 1)); }
    sfx.boo();
    for (let i = 0; ; i++) {
      await s.wait(s.time < until ? rnd(1500, 2300) : rnd(3200, 5200));
      if (i % 2) this.haha(); else if (this.stuck.length < 7) { quietly(this.throwOne(Math.random() < 0.25)); quietly(s.wait(260).then(() => this.throwOne())); }
    }
  }

  async throwOne(high = false) {
    const { s } = this, to = high ? { x: 360 + rnd(-150, 90), y: REST.y + rnd(-20, 50) } : { x: SHAME.x + rnd(-104, 40), y: SHAME.y + rnd(26, 92) }, z = { from: { x: Math.random() < 0.5 ? -120 : W + 120, y: H + 60 }, to, p: 0, turn: rnd(-9, 9) };
    this.thrown.push(z); sfx.toss();
    await s.tween(330, (e) => { z.p = e; }, ease.linear);
    this.thrown = this.thrown.filter((q) => q !== z);
    this.stuck.push({ ...to, n: Math.floor(rnd(0, 4)), k: high ? rnd(0.6, 0.85) : rnd(0.42, 0.62), born: s.time, high });
    sfx.splat(); haptic(18); s.bump(9); this.sparks.burst(to.x, to.y, 14, { colors: ['#E2341F', '#FF7A5C', '#FFD98A'], power: 0.8, w: 8 });
    this.jolt = 0.7; quietly(s.tween(240, (e) => { this.jolt = 0.7 * (1 - e); }));
  }

  /** The same news, calmly, for people who asked their phone for less movement. */
  async quiet() {
    const { s, m, worst } = this;
    sfx.lose(); quietly(s.wait(3150).then(() => music.play('lose'))); m.power = null; m.hp = m.ghost = 1; this.stage = 'hold'; this.word = { ...REST }; for (const l of this.letters) { l.k = 1; l.a = 0; }
    this.card = { ...SHAME, n: worst.value, stamp: 1, a: 0 }; worst.away = true;
    await s.tween(500, (e) => { for (const l of this.letters) l.a = e; this.sub = this.score = this.card.a = e; this.tint = e; this.grey = 0.3 * e; this.dark = 0.5 * e; for (const q of m.slots) if (q !== worst) q.dim = 0.5 * e; });
    await s.wait(1700); await this.redo(); if (this.ask) await this.flip(this.ask, BONE);
    await s.wait(900);
  }

  // ---- drawing ----------------------------------------------------------------------------------------------

  /** The player, through broken glass. */
  lens(g, t, paint) {
    const b = this.buf || (this.buf = sheet(W, H, () => {})), c = b.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; paint(c, t); c.globalAlpha = 1;
    g.drawImage(b, 0, 0);
    g.save(); g.beginPath(); g.arc(HIT.x, HIT.y, this.reach, 0, 7); g.clip();
    const k = this.open;
    for (const s of this.glass.pieces) {
      g.save(); trace(g, s.pts); g.clip(); g.translate(s.x + s.dx * k, s.y + s.dy * k); g.rotate(s.r * k); g.translate(-s.x, -s.y); g.drawImage(b, s.bx, s.by, s.bw, s.bh, s.bx, s.by, s.bw, s.bh); g.restore();
      trace(g, s.pts); g.fillStyle = s.tone > 0 ? `rgba(255,255,255,${s.tone})` : `rgba(8,6,10,${-s.tone * 1.6})`; g.fill();
    }
    g.drawImage(this.glass.lines, 0, 0); g.restore();
  }

  behind(g, t) {
    const dt = clamp(t - this.last, 0, 0.05); this.last = t;
    this.sparks.step(dt); this.bits = flyPieces(this.bits, dt);
    if (this.stage === 'hold' || this.stage === 'back') this.air.step(dt, { x: 130, y: 640, w: 320, h: 320 }, 0.5);
    if (this.tint) { g.globalAlpha = this.tint * (0.72 + 0.1 * Math.sin(t * 2.6)); g.drawImage(art.flood(this.v.color), -40, -40, W + 80, H + 80); g.globalAlpha = 1; }
    if (this.dark) { g.globalAlpha = this.dark * 0.7; g.drawImage(art.flood(INK), -40, -40, W + 80, H + 80); g.globalAlpha = 1; }
  }

  front(g, t) {
    const { m, v } = this, calm = this.s.calm;
    for (const w of this.wrecks) { w.draw(g, w.p, t); g.globalAlpha = 1; }
    if (this.grey > 0.01) { g.globalCompositeOperation = 'saturation'; g.globalAlpha = this.grey; g.fillStyle = '#808080'; g.fillRect(-60, -60, W + 120, H + 120); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } // only the villain keeps their colour
    this.villain(g, t);
    drawPieces(g, this.bits);
    if (this.hit) strike(g, v.fx, this.hit, t, { x: 285, y: 850, r: 300, color: this.hot });
    if (this.fallen) { const p = this.fallen.p; g.save(); g.translate(486 + 60 * p, 664 + 1500 * p * p - 190 * p); g.rotate(p * 2.6); art.shout(g, String(this.fallen.n), 0, -56, 112, { fill: YELLOW, u: 58, ew: 8 }); g.restore(); }
    this.sparks.draw(g);
    this.drawSign(g, t);
    for (const z of this.stuck) if (z.high) this.drawSplat(g, z, t); // on the sign, never on the words under it
    if (this.sub && this.turn > 0.01) art.line(g, this.text, 360, 362, 50, { bg: this.hue || v.color, fg: this.hue ? INK : art.readable(v.color), k: this.sub * this.turn, max: 396 });
    if (this.tally) art.line(g, this.tally.text, 360, 418, 46, { bg: INK, fg: YELLOW, k: Math.max(0.01, this.tally.k), max: 396 });
    else if (this.score) art.line(g, `${this.power} VS ${v.threat}`, 360, 418, 46, { bg: INK, fg: BONE, k: this.score, max: 396 });
    if (this.spot && this.spot.a > 0.01) this.drawSpot(g, t);
    if (this.card) this.drawCard(g, t);
    for (const z of this.thrown) { const p = z.p, k = lerp(2.5, 0.62, p); g.save(); g.translate(lerp(z.from.x, z.to.x, p), lerp(z.from.y, z.to.y, p) - Math.sin(p * Math.PI) * 220); g.rotate(p * z.turn); g.scale(k, k); g.drawImage(tomato(), -48, -52); g.restore(); }
    if (this.focus > 0.02) focus(g, t, this.focus);
    if (this.neg) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(-60, -60, W + 120, H + 120); g.globalCompositeOperation = 'source-over'; }
    if (!calm && this.stage === 'hold' && v.fx === 'shock' && Math.floor(t * 7) % 5 === 0) { g.globalAlpha = 0.9; bolt(g, 285, 700, 285 + (hash(Math.floor(t * 14)) - 0.5) * 420, 560 + hash(Math.floor(t * 14), 2) * 200, { color: this.hot, w: 5, seed: Math.floor(t * 28) }); g.globalAlpha = 1; }
  }

  villain(g, t) {
    const { m, v, s } = this, st = this.stage;
    if (st === 'frame') { m.drawVillain(g, t); return; }
    const held = st === 'hold', b = held ? 1 : clamp(this.back), since = t - this.laugh, ha = since < 1 && !s.calm ? Math.abs(Math.sin(since * 16)) * 11 * (1 - since) : 0;
    if (st !== 'jump') {
      const x = HOLD.x + HOLD.w / 2;
      if (!s.calm) { g.globalAlpha = 0.55 * b; g.save(); g.translate(x, 760); g.rotate(t * 0.25); put(g, rays(this.hot), 0, 0, 360); g.restore(); g.globalAlpha = 0.6 * b; put(g, halo(this.hot), x, 770, 300); g.globalAlpha = 1; if (held) scenery(g, v.fx, t, { x, y: 812, r: 168, color: this.hot }); this.air.draw(g, t); }
      g.save(); g.globalAlpha = b; art.villainPanel(g, { id: v.id, color: v.color, cut: null }, HOLD); g.restore();
    }
    art.nameBar(g, v, 157, 954, 406, 58, { hp: 1, ghost: 1 });
    const { frame, jump, hold } = this.at, a = st === 'jump' ? frame : jump, z = st === 'jump' ? jump : hold, p = st === 'jump' ? this.jump : held ? 1 : this.back;
    const at = (q) => ({ x: lerp(a.x, z.x, q), y: lerp(a.y, z.y, q) - ha, w: lerp(a.w, z.w, q), h: lerp(a.h, z.h, q) });
    g.save();
    if (held) { g.beginPath(); g.rect(HOLD.x + 5, HOLD.y - this.over + (this.over ? 0 : 5), HOLD.w - 10, this.over + HOLD.h - 5 - (this.over ? 0 : 5)); g.clip(); }
    if (!held) for (const i of [3, 2, 1]) { const o = at(Math.max(0, p - i * 0.07)); g.globalAlpha = 0.18; g.drawImage(v.cut, o.x, o.y, o.w, o.h); }
    g.globalAlpha = 1; const o = at(p), breathe = held && !s.calm ? 1 + Math.sin(t * 2.4) * 0.012 : 1; g.drawImage(v.cut, o.x - (o.w * (breathe - 1)) / 2, o.y - o.h * (breathe - 1), o.w * breathe, o.h * breathe);
    g.restore();
  }

  drawSign(g, t) {
    g.save(); g.translate(360, this.word.y); g.scale(this.word.k, this.word.k);
    for (const [i, l] of this.letters.entries()) {
      if (!l.a) continue;
      if (i < 7 || !this.loose) { drawLetter(g, l, CAP); continue; }
      // The last letter hangs from one corner and swings until it gets tired.
      const q = t - this.loose, a = 0.37 * (1 - Math.exp(-1.5 * q) * Math.cos(5.6 * q)) + Math.sin(t * 1.3) * 0.012;
      g.save(); g.translate(l.x - (l.w / 2) * l.squeeze, -CAP / 2); g.rotate(a); g.scale(l.squeeze, 1); g.drawImage(l.cv, -l.pad, -l.pad); g.restore();
    }
    g.restore();
  }

  /** Lights down, except for the spotlight and a softer glow on the player, whose reaction is the point. */
  drawSpot(g, t) {
    const { x, y, a, wide = 0 } = this.spot, sway = Math.sin(t * 1.7) * 5, from = x < 360 ? x + 190 : x - 190, r = lerp(126, 172, wide);
    const v = this.veil || (this.veil = sheet(W / 2, H / 2, () => {})), c = v.getContext('2d');
    c.setTransform(0.5, 0, 0, 0.5, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, W, H); c.fillStyle = 'rgba(8,6,8,.9)'; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'destination-out';
    c.save(); c.translate(FACE.x, FACE.y); c.scale(1, 1.2); const f = c.createRadialGradient(0, 0, 90, 0, 0, 262); f.addColorStop(0, 'rgba(0,0,0,.86)'); f.addColorStop(0.6, 'rgba(0,0,0,.7)'); f.addColorStop(1, 'transparent'); c.fillStyle = f; c.fillRect(-270, -270, 540, 540); c.restore();
    const q = c.createRadialGradient(x + sway, y, r - 10, x + sway, y, r + 6); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); c.fillStyle = q; c.beginPath(); c.arc(x + sway, y, r + 8, 0, 7); c.fill();
    g.save(); g.globalAlpha = a; g.drawImage(v, -40, -40, W + 80, H + 80);
    g.globalAlpha = a * 0.13; g.fillStyle = '#FFF6D8'; g.beginPath(); g.moveTo(from - 16, -60); g.lineTo(from + 16, -60); g.lineTo(x + sway + r, y); g.lineTo(x + sway - r, y); g.fill(); g.beginPath(); g.arc(x + sway, y, r, 0, 7); g.fill(); g.restore();
  }

  drawCard(g, t) {
    const c = this.card, who = this.guilty, j = this.jolt, shiver = this.s.calm ? 0 : Math.sin(t * 40) * 1.4 * (c.stamp ? 0.4 : 1);
    g.save(); g.globalAlpha = c.a ?? 1; g.translate(c.x + shiver + Math.sin(t * 70) * j * 7, c.y); g.rotate(c.r + Math.sin(t * 60) * j * 0.05); g.scale(c.k, c.k);
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(-CARD.w / 2 + 8, -CARD.h / 2 + 12, CARD.w, CARD.h); g.drawImage(art.cardSprite(who), -CARD.w / 2, -CARD.top - CARD.h / 2); g.restore();
    if (c.n != null) { const bad = c.n < 45; g.save(); g.globalAlpha = c.a ?? 1; art.shout(g, String(c.n), SHAME.x + 74, SHAME.y + 44, 92, { fill: bad ? '#FF5A43' : BONE, u: 60, ew: 8, rot: 0.05 }); art.strip(g, this.worst.label, SHAME.x - 108, SHAME.y + 92, 132, 36, { bg: RED, fg: BONE, max: 62 }); g.restore(); }
    for (const z of this.stuck) if (!z.high) this.drawSplat(g, z, t);
    if (c.stamp) {
      const k = lerp(3.2, 1, c.stamp); g.save(); g.globalAlpha = clamp(c.stamp * 1.4) * 0.96 * (c.a ?? 1); g.translate(SHAME.x - 44, SHAME.y - 88); g.rotate(-0.19 + Math.sin(t * 60) * j * 0.03); g.scale(k * 0.8, k * 0.8);
      g.lineJoin = 'round'; for (const [col, w] of [['rgba(255,246,232,.92)', 17], ['#D3200F', 8]]) { g.strokeStyle = col; g.lineWidth = w; g.strokeRect(-104, -37, 208, 74); } drawType(g, 'BLAME', -88, -25, 50, { w: 176, fill: '#D3200F', stroke: 'rgba(255,246,232,.92)', strokeWidth: 5, max: 74 }); g.restore();
    }
  }

  drawSplat(g, z, t) { const age = t - z.born, k = z.k * ease.back(clamp(age / 0.16)), slide = Math.min(30, age * 5); g.drawImage(splat(z.n), z.x - 85 * k, z.y - 85 * k + slide * 0.4, 170 * k, 210 * k * (1 + Math.min(0.25, age * 0.05))); }
}
