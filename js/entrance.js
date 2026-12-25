// How a villain arrives: the reel stops, the lights go out, and the screen splits like a fighting game.
// The player keeps the top half, so their face stays in the picture while the villain walks into the bottom one.
import { W, H, INK, BONE, YELLOW, RED } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { pose } from './roster.js';
import { sfx, haptic } from './audio.js';
import { music } from './music.js';
import { drawType, typeWidth } from './type.js';
import * as art from './art.js';
import { quietly, halo, rays, put, flat, flatTop, bolt, Sparks, Air, letters, drawLetter, strike, scenery } from './fx.js';

const REEL = { x: 110, y: 622, w: 500, h: 326, over: 116 };
const DOCK = { x: 157, y: 742, w: 240, h: 208, over: 104 };
const LEFT = 672, RIGHT = 564, LEAN = Math.atan2(RIGHT - LEFT, W);     // where the split meets the two sides
const HALF = { x: -12, y: 574, w: 744, h: 462, over: 190 };            // the villain's side of it
const HIT = { x: 300, y: 770 }, CAP = 100, NAME = 928;
const DARK = '#070506';
const spinCurve = (p) => 1 - Math.pow(1 - p, 3.4);

export class Entrance {
  constructor(m) {
    this.m = m; this.s = m.s; this.v = m.villain; this.hot = this.v.glow; this.last = m.s.time;
    this.lean = 0; this.black = 0; this.split = 0; this.light = 0; this.rise = 0; this.scan = -1; this.sil = 1; this.hit = 0; this.vs = 0; this.nick = 0; this.tag = 0;
    this.num = null; this.numK = 1; this.boss = 0; this.leave = 0; this.mood = 0;
    this.sparks = new Sparks(); this.air = new Air(this.v.fx, this.hot); this.inside = flatTop(this.v.cut); this.dock = { ...DOCK, over: this.inside ? 0 : DOCK.over };
    if (m.s.calm) return;
    const v = this.v, who = m.handle || 'YOU';
    this.shadow = flat(v.cut, DARK); this.rim = flat(v.cut, art.mix(this.hot, '#FFFFFF', 0.35));
    this.who = { text: who, w: Math.min(250, typeWidth(who, 46, { u: 56, track: 2 })) };
    this.letters = letters(v.label, CAP, 668, { deep: 13, pad: 20, max: 98 }, (g, ch, u, pad, deep) => {
      for (let i = deep; i >= 0; i -= 2) drawType(g, ch, pad + i * 0.35, pad + i, CAP, { u, fill: i ? v.color : INK, stroke: INK, strokeWidth: 7 });
      const q = g.createLinearGradient(0, 0, 0, 100); q.addColorStop(0, '#FFFFFF'); q.addColorStop(0.55, BONE); q.addColorStop(1, art.mix(this.hot, '#FFFFFF', 0.45));
      drawType(g, ch, pad, pad, CAP, { u, fill: q });
    });
    // The big figure, and the same figure once it sits in its frame. A photo cut off at the right has to reach the edge.
    const p = pose(v, HALF.w, HALF.h, 0.43, 0.38), d = pose(v, DOCK.w - 10, DOCK.h, 0.44, 0.3), left = v.shape.r ? 0 : 78;
    this.big = { x: HALF.x + p.x - left, y: HALF.y + p.y, w: p.w, h: p.h }; this.small = { x: DOCK.x + 5 + d.x, y: DOCK.y + d.y, w: d.w, h: d.h };
  }

  async run() {
    const { s, m } = this;
    if (s.calm) return this.quiet();
    s.lens = (g, t, paint) => this.lens(g, t, paint);
    await (m.known ? this.dare() : this.reel(2250, 17));
    await this.lightsOut();
    await this.walkIn();
    await this.strike();
    await this.threat();
    await this.settle();
  }

  // ---- who is it going to be? ----

  async reel(ms, n) {
    const { s, m } = this, list = m.villains, items = Array.from({ length: n }, (_, i) => list[(n - 1 - i) % list.length]);
    m.panel = { ...REEL }; m.vr = { items, pos: 0 };
    this.open();
    // The apps take the first frame as the cover, so everything is in place from the start.
    if (s.calm) { quietly(s.tween(420, (e) => { this.lean = e; }, ease.inOut)); await s.tween(200, (e) => { m.show = e; }); } else { this.lean = 1; m.show = 1; s.bump(12); }
    const end = n - 1, over = s.calm ? 0 : (Math.random() < 0.5 ? -1 : 1) * (0.2 + Math.random() * 0.24); let tick = 0;
    await s.tween(ms, (e, p) => {
      m.vr.pos = Math.max(0, (end + over) * spinCurve(p));
      const k = Math.floor(m.vr.pos + 0.5); if (k !== tick) { tick = k; sfx.tick(p); if (p > 0.6) haptic(6); }
    }, ease.linear);
    const at = m.vr.pos;
    await s.tween(130, (e) => { m.vr.pos = lerp(at, end, e); }, ease.back);
    sfx.slam(0.5); s.bump(8);
    await s.wait(130);
  }

  /** The line that has to stop people scrolling. */
  open() {
    const { s, m } = this, q = m.head = { text: m.hook[0], sub: m.hook[1], k: 1.07, a: 1, y: 200, h: 72, w: 630, fill: YELLOW, now: true };
    quietly(s.tween(260, (e) => { q.k = lerp(1.07, 1, e); }, ease.back));
    quietly(s.wait(140).then(() => { sfx.bell(1); music.play('reel'); })); // once the film is rolling
  }

  /** No wheel when everybody knows who it is going to be: the room takes their colour and the heart starts. */
  async dare() {
    const { s, m } = this;
    this.open(); this.lean = 1; s.bump(12);
    m.panel = { ...REEL }; m.show = 1; m.name = 1; m.mad = 1; // their face is on screen from the first frame
    quietly(s.tween(1500, (e) => { this.mood = e; }, ease.linear));
    for (const ms of [420, 560, 560]) { await s.wait(ms); sfx.heart(); s.bump(8); haptic(14); quietly(s.tween(260, (e) => { m.vk = 1 + Math.sin(e * Math.PI) * 0.05; })); }
    await s.wait(180); this.mood = 0; m.name = 0; m.mad = 0; m.vk = 1;
  }

  // ---- the lights go ----

  async lightsOut() {
    const { s, m } = this, dim = (a, b, ms) => s.tween(ms, (e) => { this.black = lerp(a, b, e); });
    music.stop(); sfx.powerdown(); haptic([30, 40, 90]);
    m.head = null;
    await dim(0, 0.82, 70); await dim(0.82, 0.4, 70); await dim(0.4, 0.94, 90);
    m.vr = null; m.show = 0;
    sfx.heart();
    await s.wait(400);
  }

  // ---- somebody is standing there ----

  async walkIn() {
    const { s } = this;
    sfx.wall(); sfx.drone(1.05);
    quietly(s.tween(900, (e) => { this.light = e; }));
    quietly(s.tween(980, (e) => { this.rise = e; }, ease.out));
    await s.tween(300, (e) => { this.split = e; }, ease.back);
    s.bump(16); haptic(30);
    this.sparks.burst(40, 668, 14, { colors: [this.hot, '#fff'], aim: -0.6 }); this.sparks.burst(690, 568, 14, { colors: [this.hot, '#fff'], aim: -2.4 });
    quietly(s.tween(420, (e) => { this.black = lerp(0.94, 0.22, e); }));
    quietly(s.tween(260, (e) => { this.tag = e; }, ease.back));
    await s.wait(90);
    await s.tween(520, (e) => { this.scan = e; }, ease.inOut); // a strip of light gives them away
    this.scan = -1;
  }

  // ---- and there they are ----

  async strike() {
    const { s, v, sparks } = this;
    sfx.strike(v.fx); haptic([20, 20, 90]);
    quietly(s.tween(680, (e) => { this.hit = e; }, ease.linear).then(() => { this.hit = 0; }));
    await s.wait(210);
    this.sil = 0; this.black = 0; s.cam = 1;
    music.theme(v); music.play('villain', v.threat >= 90 ? 1 : 0); quietly(s.wait(620).then(() => sfx.motif(v.id, 1, true)));
    sfx.boom(); s.bump(44); haptic([70, 30, 120]);
    sparks.flare(HIT.x, HIT.y, 520, this.hot, 0.42);
    for (const [r, w, c, d] of [[460, 34, '#FFFFFF', 0], [620, 20, this.hot, 0.05], [800, 12, v.color, 0.11]]) sparks.ring(HIT.x, HIT.y, r, { w, color: c, delay: d, life: 0.55 });
    sparks.burst(HIT.x, HIT.y, 64, { colors: [this.hot, '#FFFFFF', v.color], power: 1.7 });
    quietly(s.tween(80, (e) => { s.push = 0.14 * e; }).then(() => s.tween(520, (e) => { s.push = 0.14 * (1 - e); }, ease.back)));
    quietly(s.wait(150).then(() => { sfx.slam(1); s.bump(20); sparks.burst(612, 570, 26, { colors: [YELLOW, '#fff'] }); }));
    quietly(s.wait(60).then(() => s.tween(150, (e) => { this.vs = e; }, ease.in)));
    // The name, letter by letter, however long it is.
    const n = this.letters.length, gap = Math.min(60, 330 / n);
    await s.wait(120);
    for (const [i, l] of this.letters.entries()) {
      quietly(s.tween(110, (e) => { l.k = lerp(3.2, 1, e); l.a = clamp(e * 2); }, ease.in).then(() => { sfx.tack(i / n); s.bump(9 + (i === n - 1 ? 16 : 0)); if (i % 2 === 0) sparks.burst(360 + l.x, NAME + 40, 4, { colors: [this.hot, '#fff'], power: 0.7 }); return s.tween(180, (e) => { l.sq = lerp(0.76, 1, e); }, ease.back); }));
      await s.wait(gap);
    }
    await s.wait(120);
    quietly(s.tween(240, (e) => { this.nick = e; }, ease.back));
  }

  // ---- how bad is it? ----

  async threat() {
    const { s, v, sparks } = this; let c = -1;
    this.num = 0;
    await s.tween(840, (e) => {
      this.num = Math.round(v.threat * e);
      if (this.num === c || this.num % 3) return;
      c = this.num; sfx.count(e); if (c > 60) { s.bump(2 + (c - 60) * 0.36); haptic(6); }
    }, ease.out);
    this.num = v.threat; sfx.slam(0.9); s.bump(20); haptic(40);
    const x = v.shape.r ? 136 : 518; sparks.burst(x, 780, 26, { colors: [this.hot, '#fff'], power: 1.1 }); sparks.ring(x, 780, 210, { color: this.hot, w: 16, life: 0.4 });
    quietly(s.tween(280, (e) => { this.numK = lerp(1.7, 1, e); }, ease.back).then(() => this.snap()));
    if (v.threat >= 90 || this.m.revenge) { sfx.siren(); haptic([60, 80, 60, 80, 60]); quietly(s.tween(220, (e) => { this.boss = e; }, ease.back)); await s.wait(1150); } else await s.wait(640);
  }

  /** A still of this moment for the post's cover: the player, the villain and the question. */
  snap() {
    const { s, m } = this, cv = art.sheet(W, H, () => {}), was = { ctx: s.ctx, shake: s.shake, boss: this.boss, numK: this.numK, push: s.push };
    s.ctx = cv.getContext('2d', { alpha: false }); s.shake = 0; s.push = 0; this.boss = 0; this.numK = 1;
    try {
      s.draw(); art.shout(s.ctx, `CAN I BEAT ${this.v.label}?`, 360, 200, 72, { w: 630, fill: YELLOW });
      if (m.attempt > 1) art.line(s.ctx, `ATTEMPT ${m.attempt}`, 360, 285, 40, { max: 480 });
      art.shout(s.ctx, '7 RANDOM HEROES', 360, 1062, 58, { fill: BONE }); m.cover = cv;
    }
    finally { s.ctx = was.ctx; s.shake = was.shake; s.push = was.push; this.boss = was.boss; this.numK = was.numK; }
  }

  // ---- back to the game ----

  async settle() {
    const { s, m, v } = this;
    sfx.whoosh(1);
    await s.tween(470, (e) => { this.leave = e; }, ease.inOut);
    s.lens = null; s.cam = 0; s.push = 0;
    Object.assign(m, { panel: { ...this.dock }, show: 1, name: 1, threat: v.threat, threatK: 1, docked: 1, dim: 0, head: null });
  }

  /** The same news, calmly, for people who asked their phone for less movement. */
  async quiet() {
    const { s, m, v } = this;
    if (m.known) { this.open(); await s.wait(1100); m.panel = { ...REEL }; m.show = 1; } else await this.reel(1100, 4);
    m.vr = null; m.head = null; m.name = 1; m.threat = v.threat; sfx.boom(); music.theme(v); music.play('villain');
    await s.wait(400); this.snap(); await s.wait(700);
    const a = { ...m.panel };
    await s.tween(420, (e) => { for (const k in a) m.panel[k] = lerp(a[k], this.dock[k], e); m.docked = e; }, ease.inOut);
  }

  // ---- drawing --------------------------------------------------------------------------------------

  /** The player's half: the camera leans in and moves up, so the face ends up in the middle of it. */
  lens(g, t, paint) {
    const q = this.split * (1 - this.leave), lean = this.lean * (1 - this.leave), z = 1 + 0.125 * lean, up = 160 * lean + 58 * q;
    g.save();
    if (q > 0) { g.fillStyle = DARK; g.fillRect(-60, -60, W + 120, H + 120); this.path(g, q, true); g.clip(); }
    g.translate(W / 2, -up); g.scale(z, z); g.translate(-W / 2, 0);
    paint(g, t);
    g.restore();
    if (this.black > 0.01) { g.globalAlpha = this.black; g.fillStyle = DARK; g.fillRect(-60, -60, W + 120, H + 120); g.globalAlpha = 1; }
  }

  path(g, q, top) {
    const l = lerp(H + 150, LEFT, q), r = lerp(H + 60, RIGHT, q), k = (r - l) / W, end = top ? -80 : H + 200;
    g.beginPath(); g.moveTo(-60, l - 60 * k); g.lineTo(W + 60, r + 60 * k); g.lineTo(W + 60, end); g.lineTo(-60, end); g.closePath();
    return { l, r };
  }

  behind(g, t) {
    const dt = clamp(t - this.last, 0, 0.05); this.last = t;
    this.sparks.step(dt);
    const vr = this.m.vr;
    if (vr && this.black < 0.3) { const c = vr.items[Math.min(vr.items.length - 1, Math.max(0, Math.round(vr.pos)))]; g.globalAlpha = 0.55; g.drawImage(art.flood(c.color), -40, -40, W + 80, H + 80); g.globalAlpha = 1; } // whoever passes tints the room
    if (this.mood) { g.globalAlpha = this.mood * (0.5 + 0.2 * Math.sin(t * 11)); g.drawImage(art.flood(this.v.color), -40, -40, W + 80, H + 80); g.globalAlpha = 1; }
    const q = this.split * (1 - this.leave);
    if (q <= 0) return;
    const v = this.v, a = this.light, alive = this.sil ? 0.35 : 1;
    this.air.step(dt, { x: -20, y: 640, w: 760, h: 420 }, (1 - this.leave) * (this.sil ? 0.55 : 1));
    g.save();
    const { l, r } = this.path(g, q, false); g.clip();
    g.fillStyle = DARK; g.fillRect(-60, 0, W + 120, H + 120);
    g.globalAlpha = a * (this.sil ? 0.9 : 0.78); put(g, halo(this.hot), HIT.x + 20, 770, 620); put(g, halo(v.color), 640, 1010, 380);
    g.save(); g.globalAlpha = a * 0.5; g.translate(HIT.x + 10, 740); g.rotate(t * 0.22); put(g, rays(this.hot), 0, 0, 640); g.restore(); g.globalAlpha = 1;
    if (!this.sil) scenery(g, v.fx, t, { x: HIT.x + 20, y: 770, r: 330, color: this.hot });
    if (this.air.kind !== 'goo') this.air.draw(g, t);
    g.globalAlpha = 0.85; g.fillStyle = art.mix(DARK, v.color, 0.1); g.globalAlpha = 1;
    const f = g.createLinearGradient(0, 900, 0, 1120); f.addColorStop(0, 'rgba(7,5,6,0)'); f.addColorStop(1, 'rgba(7,5,6,.94)'); g.fillStyle = f; g.fillRect(-60, 880, W + 120, 420);
    g.restore();
    // the edge between the two of you
    g.save(); g.lineCap = 'round'; const line = (c, w, m) => { g.globalAlpha = m; g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(-40, l); g.lineTo(W + 40, r); g.stroke(); };
    line(this.hot, 26, 0.3 * a); line(this.hot, 12, 1); line('#FFFFFF', 4, 1); g.restore();
    if (!this.sil && Math.floor(t * 9) % 4 === 0) { g.globalAlpha = 0.8; bolt(g, 0, l, W, r, { color: this.hot, w: 4, seed: Math.floor(t * 18), jag: 0.05, forks: 2 }); g.globalAlpha = 1; }
    this.figure(g, t);
  }

  figure(g, t) {
    const v = this.v, e = this.leave, mixed = {}; for (const k in this.big) mixed[k] = lerp(this.big[k], this.small[k], e);
    const breathe = 1 + Math.sin(t * 2.1) * 0.01 * (1 - e), w = mixed.w * breathe, h = mixed.h * breathe, x = mixed.x - (w - mixed.w) / 2, y = mixed.y - (h - mixed.h) + (1 - this.rise) * 90 + (1 - Math.min(1, this.split)) * 760; // they come up with the wall
    const box = { x: lerp(HALF.x, DOCK.x, e), y: lerp(HALF.y + 60, DOCK.y, e), w: lerp(HALF.w, DOCK.w, e), h: lerp(HALF.h, DOCK.h, e) };
    g.save();
    if (this.inside && e < 1) { this.path(g, this.split * (1 - e), false); g.clip(); } // a close-up stays on its own side
    if (e > 0) { g.globalAlpha = e; art.villainPanel(g, { id: v.id, color: v.color, cut: null }, box); g.globalAlpha = 1; }
    g.beginPath(); g.rect(lerp(-40, DOCK.x + 5, e), lerp(HALF.y - HALF.over, DOCK.y - this.dock.over, e), lerp(W + 80, DOCK.w - 10, e), lerp(HALF.over + HALF.h + 260, this.dock.over + DOCK.h - 5, e)); g.clip();
    if (this.sil) {
      g.globalAlpha = this.light; g.drawImage(this.rim, x - 6, y - 6, w, h); g.drawImage(this.rim, x + 6, y - 5, w, h); g.globalAlpha = 1; g.drawImage(this.shadow, x, y, w, h);
      if (this.scan >= 0) { const c = lerp(-160, W + 160, this.scan); g.beginPath(); g.moveTo(c - 70, 300); g.lineTo(c + 46, 300); g.lineTo(c - 40, H); g.lineTo(c - 156, H); g.closePath(); g.save(); g.clip(); g.drawImage(v.cut, x, y, w, h); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.22; g.drawImage(v.cut, x, y, w, h); g.restore(); }
    } else g.drawImage(v.cut, x, y, w, h);
    if (e < 1) { const f = g.createLinearGradient(0, 930, 0, 1048); f.addColorStop(0, 'rgba(7,5,6,0)'); f.addColorStop(1, DARK); g.globalAlpha = 1 - e; g.fillStyle = f; g.fillRect(-60, 930, W + 120, 420); }
    g.restore();
  }

  front(g, t) {
    const v = this.v, e = this.leave, out = clamp(1 - e * 2.2), calm = this.s.calm;
    if (calm) return;
    if (this.air.kind === 'goo') this.air.draw(g, t);
    if (this.hit) { g.save(); if (v.fx === 'water') { this.path(g, this.split, false); g.clip(); } strike(g, v.fx, this.hit, t, { x: HIT.x, y: HIT.y, r: 400, color: this.hot }); g.restore(); }
    this.sparks.draw(g);
    if (this.tag && out) { g.save(); g.globalAlpha = out; art.shout(g, this.who.text, 34 + this.who.w / 2, LEFT - 76 + (34 + this.who.w / 2) * Math.tan(LEAN), 46, { w: this.who.w, max: 80, fill: YELLOW, rot: LEAN, k: this.tag, a: out }); g.restore(); }
    if (this.vs && out) {
      const k = lerp(4, 1, this.vs) * (1 + Math.sin(t * 5) * 0.025);
      g.save(); g.globalAlpha = clamp(this.vs * 1.6) * out; g.translate(612, 574); g.rotate(LEAN); g.scale(k, k);
      for (const [c, R] of [[INK, 96], [RED, 84]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2 + Math.sin(t * 0.9) * 0.05, d = R * (i % 2 ? 0.66 : 1 + (i % 4 ? 0.1 : 0)); g.lineTo(Math.cos(a) * d, Math.sin(a) * d * 0.86); } g.fill(); }
      for (const [c, d] of [[INK, 6], [YELLOW, 0]]) drawType(g, 'VS', -54 + d * 0.5, -40 + d, 80, { w: 108, fill: c, stroke: INK, strokeWidth: 6, max: 80 });
      g.restore();
    }
    // the name in lights, folding into its place under the frame
    if (out) { g.save(); g.globalAlpha = out; g.translate(360, NAME); for (const l of this.letters) if (l.a) drawLetter(g, l, CAP); g.restore(); }
    if (this.nick && out && v.nick) art.line(g, v.nick, 360, NAME + 60, 54, { bg: v.color, fg: art.readable(v.color), k: this.nick * out, max: 600 });
    if (e > 0.35) art.nameBar(g, v, 157, 954, 406, 58, { k: ease.back(clamp((e - 0.35) / 0.65)) });
    if (this.num != null) {
      const wild = this.boss && !e ? Math.sin(t * 70) * 3 : 0, x = lerp(v.shape.r ? 44 : 426, 409, e), y = lerp(v.shape.r ? 700 : 676, 770, e), w = lerp(v.shape.r ? 166 : 184, 154, e), hotNow = this.num >= 85;
      if (out) for (let i = 0; i < 10; i++) { const on = this.num >= (i + 1) * 9.3 - 3, c = i > 7 ? RED : i > 4 ? '#FF8A1E' : YELLOW; g.globalAlpha = out * (on ? 1 : 0.35); g.fillStyle = on ? c : BONE; g.beginPath(); const a = x + i * (w / 10); g.moveTo(a + 6, y - 34); g.lineTo(a + w / 10 + 3, y - 34); g.lineTo(a + w / 10 - 4, y - 7); g.lineTo(a - 1, y - 7); g.fill(); g.globalAlpha = 1; }
      art.score(g, 'THREAT', this.num, x + wild, y, w, { fill: hotNow && !e ? '#FFE27A' : BONE, bg: v.color, fg: art.readable(v.color), k: this.numK, h: lerp(v.shape.r ? 122 : 140, 118, e) });
    }
    if (this.boss && out) this.drawBoss(g, t, this.boss * out);
  }

  /** Ninety and over gets hazard tape and a siren, and so does a villain who won last time. */
  drawBoss(g, t, k) {
    g.globalAlpha = k * (0.42 + 0.26 * Math.sin(t * 9.4)); g.drawImage(art.flood(RED), -40, -40, W + 80, H + 80); g.globalAlpha = 1;
    const tape = this.tape || (this.tape = art.sheet(600, 52, (q) => { q.fillStyle = YELLOW; q.fillRect(0, 0, 600, 52); q.fillStyle = INK; for (let i = 0; i < 2; i++) { for (let j = 0; j < 4; j++) { const x = i * 300 + 196 + j * 26; q.beginPath(); q.moveTo(x + 14, 0); q.lineTo(x + 28, 0); q.lineTo(x + 14, 52); q.lineTo(x, 52); q.fill(); } drawType(q, this.m.revenge ? 'REVENGE' : 'BOSS FIGHT', i * 300 + 14, 12, 28, { w: 168, fill: INK, max: 60 }); } q.fillRect(0, 0, 600, 4); q.fillRect(0, 48, 600, 4); }));
    for (const [y, rot, v, from] of [[204, 0.045, 150, -1], [1072, -0.035, -130, 1]]) { g.save(); g.translate(360 + from * (1 - k) * 900, y); g.rotate(rot); g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(-460, -18, 920, 52); const o = ((t * v) % 600 + 600) % 600; for (let i = -2; i < 2; i++) g.drawImage(tape, i * 600 + o - 300, -26); g.restore(); }
  }
}
