// What happens when the player wins: the best hero cuts in, throws their card in slow motion,
// the villain is knocked clean out of the picture, and the party starts.
// It all plays around the middle of the frame, where the player's face is.
import { W, H, INK, BONE, YELLOW, RED } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { drawType, line } from './type.js';
import { pose } from './roster.js';
import { sfx, haptic } from './audio.js';
import { music } from './music.js';
import { rnd, quietly, glow, rays, shatter, focus, flyPieces, drawPieces } from './fx.js';
import * as art from './art.js';

const { TILE, sheet } = art;
const COLORS = [YELLOW, '#FF5A36', '#3FB8FF', '#FF6FB0', '#5BE38B', '#FFFFFF'];

const CAP = 236;                                        // height of the big letters
const SLAM = { k: 1, y: 322 }, REST = { k: 0.585, y: 272 }; // the word as it lands, and where it stays
const BROKEN = { x: 149, y: 738, w: 422, h: 284 };      // everything the last punch smashes
const FRAME = { x: 157, y: 788, w: 406, h: 162, over: 150 }; // the MVP bursts out of this
const BAND = { y: 300, half: 112, lean: 60 };           // the slanted strip of the cut-in


// ---- pictures made once, before they are needed -------------------------------------

/** One gold letter with a hard edge and some depth to it. */
function letter(ch, u) {
  const w = line(ch, { u }).w * CAP, pad = 24, deep = 18;
  const cv = sheet(w + pad * 2 + deep, CAP + pad * 2 + deep, (g) => {
    for (let i = deep; i >= 0; i -= 3) drawType(g, ch, pad + i * 0.55, pad + i, CAP, { u, fill: i ? '#7A3300' : INK, stroke: INK, strokeWidth: 9 });
    const q = g.createLinearGradient(0, 0, 0, 100); // letters are drawn 100 units tall
    q.addColorStop(0, '#FFFBE3'); q.addColorStop(0.4, '#FFD53D'); q.addColorStop(0.49, '#FFC91F'); q.addColorStop(0.5, '#FF9A12'); q.addColorStop(1, '#FFE27A');
    drawType(g, ch, pad, pad, CAP, { u, fill: q });
  });
  return { cv, w, pad };
}

// ---- the scene ------------------------------------------------------------------------

export class Victory {
  /** m: the match. best: the slot that did most. text, news and ask: what the strip under the word says, one after the other. */
  constructor(m, { best, power, text, news = '', ask = '' }) {
    this.m = m; this.s = m.s; this.best = best; this.power = power; this.text = text; this.news = news; this.ask = ask; this.turn = 1; this.hue = null; this.who = best.who;
    this.gone = false; this.last = m.s.time;
    this.dark = 0; this.shine = -1; this.sub = 0; this.beats = 0; this.ray = 0; this.lit = 0;
    this.bits = []; this.sparks = []; this.puffs = []; this.rings = []; this.flares = []; this.rockets = [];
    this.cut = null; this.shot = null; this.fly = null; this.star = null; this.twinkle = null; this.neg = false; this.focus = 0;
    const u = line('VICTORY', { fit: 684 / CAP, track: 4 }).u, wide = (t) => line(t, { u, track: 4 }).w * CAP, all = wide('VICTORY');
    this.word = { ...SLAM };
    this.letters = [...'VICTORY'].map((ch, i) => { const p = letter(ch, u); return { ...p, x: wide('VICTORY'.slice(0, i + 1)) - p.w / 2 - all / 2, k: 3, a: 0, r: 0, sq: 1 }; });
    if (!m.s.calm) this.prepare();
  }

  /** Draw everything the punch will break while nobody is looking, so the hit itself never stutters. */
  prepare() {
    const { m } = this, v = m.villain, r = m.panel, b = BROKEN;
    const pane = sheet(b.w, b.h, (g) => {
      g.translate(-b.x, -b.y);
      art.villainPanel(g, { ...v, cut: null }, r);
      art.nameBar(g, v, 157, 954, 406, 58, { hp: 0, ghost: 0 });
      art.score(g, 'THREAT', v.threat, 409, 770, 154, { fill: BONE, bg: v.color, fg: art.readable(v.color) });
    });
    this.hit = { x: r.x + r.w / 2, y: r.y + 46 };
    this.pieces = shatter(pane, b, this.hit.x - b.x, this.hit.y - b.y);
    const p = pose(v, r.w - 10, r.h, 0.44, 0.3), k = Math.min(1, 460 / Math.max(p.w, p.h));
    this.body = { cv: sheet(p.w * k, p.h * k, (g) => g.drawImage(v.cut, 0, 0, p.w * k, p.h * k)), w: p.w, h: p.h, x: r.x + 5 + p.x + p.w / 2, y: r.y + p.y + p.h / 2 };
    rays(); glow();
  }

  async run() {
    const { s } = this;
    if (s.calm) return this.quiet();
    await this.cutIn();
    await this.punch();
    this.blast();
    await s.wait(330);
    await this.slamWord();
    quietly(this.party());
    await this.burst();
    await s.wait(420);
    if (this.news) { await this.flip(this.news, YELLOW); await s.wait(1050); }
    if (this.ask) await this.flip(this.ask, BONE);
    await s.wait(900);
  }

  /** The same news without the fireworks, for people who asked their phone for less movement. */
  async quiet() {
    const { s } = this;
    this.gone = true; this.word = { ...REST };
    for (const l of this.letters) { l.k = 1; l.a = 0; }
    this.star = { open: 1, up: 1, white: 0, badge: 1, num: this.best.value, name: 1, a: 0 };
    sfx.win(); quietly(s.wait(2400).then(() => music.play('win')));
    await s.tween(500, (e) => { for (const l of this.letters) l.a = e; this.star.a = e; this.sub = e; this.beats = e; this.dark = 0.5 * e; });
    await s.wait(1700); if (this.ask) await this.flip(this.ask, BONE);
    await s.wait(900);
  }

  /** The strip under the word turns over to say the next thing. */
  async flip(text, color) {
    const { s } = this;
    await s.tween(110, (e) => { this.turn = 1 - e; }, ease.in);
    this.text = text; this.hue = color; sfx.tap(); haptic(8);
    await s.tween(240, (e) => { this.turn = e; }, ease.back);
  }

  // ---- one: the best hero cuts in ----

  async cutIn() {
    const { s } = this, c = this.cut = { open: 0, pic: 1, text: 1, drift: 0 };
    sfx.cutin(); haptic([14, 30, 14]);
    quietly(s.tween(160, (e) => { this.dark = 0.75 * e; }));
    quietly(s.tween(340, (e) => { c.pic = 1 - e; }, ease.outQuart));
    quietly(s.wait(80).then(() => s.tween(300, (e) => { c.text = 1 - e; }, ease.outQuart)));
    quietly(s.tween(980, (e) => { c.drift = e; }, ease.linear));
    await s.tween(170, (e) => { c.open = e; }, ease.back);
    await s.wait(700);
    await s.tween(120, (e) => { c.open = 1 - e; }, ease.in);
    this.cut = null;
  }

  // ---- two: one punch, slowly ----

  async punch() {
    const { s, best } = this, m = { x: best.x + TILE.w / 2, y: best.y + TILE.h / 2 }, side = m.x < 360 ? 1 : -1;
    best.away = true;
    this.shot = { p: 0, from: m, side };
    this.sparkle(m.x, m.y, 16, 0.7);
    sfx.charge(0.62); haptic(20);
    quietly(s.tween(640, (e) => { s.push = 0.075 * e; this.focus = 0.5 * e; }, ease.inOut));
    await s.tween(560, (e) => { this.shot.p = 0.66 * e; }, ease.outQuart);  // it leaps out and hangs in the air...
    await s.tween(90, (e) => { this.shot.p = 0.66 + 0.34 * e; }, ease.in);  // ...then lands all at once
    sfx.knockout(); haptic([80, 30, 140]);
    this.focus = 1; this.neg = true;
    await s.wait(60);
    this.neg = false;
    await s.wait(70);
    this.shot = null;
  }

  // ---- three: the villain leaves the picture ----

  blast() {
    const { s, m, hit } = this;
    this.gone = true; this.dark = 0.3;
    this.bits = this.pieces;
    this.fly = { p: 0 };
    s.cam = 1; s.bump(46);
    for (const [r, w, c, d] of [[430, 34, '#FFFFFF', 0], [560, 20, YELLOW, 60], [700, 12, m.villain.color, 130]]) { const q = { x: hit.x, y: hit.y, r, w, c, p: 0 }; this.rings.push(q); quietly(s.wait(d).then(() => s.tween(520, (e) => { q.p = e; }))); }
    this.flares.push({ x: hit.x, y: hit.y, r: 420, age: 0, life: 0.34 });
    this.sparkle(hit.x, hit.y, 60, 1.7);
    quietly(s.tween(90, (e) => { s.push = lerp(0.075, 0.2, e); }).then(() => s.tween(520, (e) => { s.push = lerp(0.2, 0, e); }, ease.back)));
    quietly(s.tween(420, (e) => { this.focus = 1 - e; }));
    quietly(s.tween(300, (e) => { m.dim = 0.26 * (1 - e); }));
    // Up, over and out of the top corner, with a wink when he is gone.
    quietly(s.tween(640, (e) => { this.fly.p = e; }, (t) => t * (0.72 + 0.28 * t)).then(() => { this.fly = null; this.twinkle = { p: 0 }; sfx.ding(); return s.tween(460, (e) => { this.twinkle.p = e; }, ease.linear); }).then(() => { this.twinkle = null; }));
  }

  // ---- four: the word, letter by letter ----

  async slamWord() {
    const { s, m } = this, slots = m.slots, best = this.best;
    for (const [i, l] of this.letters.entries()) {
      const last = i === 6, tilt = rnd(-0.5, 0.5), slot = slots[i];
      if (last) await s.wait(90);
      quietly(s.tween(130, (e) => { l.k = lerp(3.4, 1, e); l.a = clamp(e * 2); l.r = tilt * (1 - e); }, ease.in).then(() => {
        sfx.letter(i); haptic(last ? [50, 30, 90] : 12); s.bump(last ? 38 : 11 + i);
        this.sparkle(360 + l.x, SLAM.y + CAP / 2, last ? 0 : 7, 0.8);
        if (slot === best) { best.away = false; this.sparkle(best.x + 64, best.y + 75, 18, 0.8); }
        quietly(s.tween(260, (e) => { slot.k = lerp(1.3, 1, e); slot.dy = -Math.sin(e * Math.PI) * 14; }, ease.out));
        return s.tween(220, (e) => { l.sq = lerp(0.78, 1, e); }, ease.back);
      }));
      await s.wait(last ? 130 : 74);
    }
    best.away = false;
    // Everything at once.
    sfx.victory(); quietly(s.wait(2350).then(() => music.play('win'))); // the band takes over from the fanfare
    this.lit = 1; this.ray = 0.01;
    quietly(s.tween(420, (e) => { this.lit = 1 - e; }));
    quietly(s.tween(700, (e) => { this.ray = e; }));
    quietly(s.tween(80, (e) => { s.push = 0.11 * e; }).then(() => s.tween(460, (e) => { s.push = 0.11 * (1 - e); }, ease.back)));
    for (const [x, aim] of [[-10, -1.12], [730, -2.02]]) m.fx.burst(95, COLORS, x, 1030, 1.35, aim, 0.75);
    for (const [x, y] of [[96, 520], [624, 540]]) quietly(this.firework(x, y, 1.3));
    const ring = { x: 360, y: SLAM.y, r: 620, w: 26, c: YELLOW, p: 0 }; this.rings.push(ring); quietly(s.tween(560, (e) => { ring.p = e; }));
    await s.wait(430);
    quietly(this.sweep());
    await s.tween(330, (e) => { this.word.k = lerp(SLAM.k, REST.k, e); this.word.y = lerp(SLAM.y, REST.y, e); }, ease.inOut);
  }

  async sweep() { await this.s.tween(620, (e) => { this.shine = e; }, ease.inOut); this.shine = -1; }

  // ---- five: the best hero takes the villain's place ----

  async burst() {
    const { s, best } = this, st = this.star = { open: 0, up: 0, white: 1, badge: 0, num: 0, name: 0, a: 1 };
    sfx.hero(); haptic([30, 20, 60]); s.bump(24);
    this.flares.push({ x: 360, y: FRAME.y + 40, r: 380, age: 0, life: 0.4 });
    this.sparkle(360, FRAME.y + 20, 44, 1.35);
    quietly(s.tween(300, (e) => { st.open = e; }, ease.back));
    quietly(s.wait(120).then(() => s.tween(320, (e) => { st.white = 1 - e; })));
    quietly(s.wait(180).then(() => s.tween(260, (e) => { st.name = e; }, ease.back)));
    quietly(s.wait(60).then(() => s.tween(260, (e) => { this.sub = e; }, ease.back)).then(() => s.tween(260, (e) => { this.beats = e; }, ease.back)));
    await s.tween(460, (e) => { st.up = e; }, ease.back);
    let c = -1;
    await s.tween(420, (e) => { st.num = Math.round(best.value * e); if (st.num !== c && st.num % 9 === 0) { c = st.num; sfx.count(e); } });
    st.num = best.value;
    await s.tween(170, (e) => { st.badge = e; }, ease.in);
    sfx.slam(1); s.bump(16); haptic(40); this.sparkle(206, FRAME.y - 34, 22, 0.9);
  }

  // ---- and it keeps going until they stop filming ----

  async party() {
    const { s, m } = this, places = [[104, 330], [622, 600], [92, 690], [628, 300], [150, 500], [590, 460], [82, 880], [560, 250]];
    let i = 0;
    const until = s.time + 9;
    for (;;) {
      const busy = s.time < until, [x, y] = places[i % places.length];
      quietly(this.firework(x + rnd(-24, 24), y + rnd(-24, 24), rnd(0.85, 1.25)));
      if (busy && i % 2 === 0) quietly(s.wait(170).then(() => this.firework(places[(i + 3) % 8][0], places[(i + 3) % 8][1], rnd(0.7, 0.95))));
      if (busy) m.fx.rain(9, COLORS);
      if (i % 3 === 2) { quietly(this.sweep()); for (const [n, q] of m.slots.entries()) quietly(s.wait(n * 60).then(() => s.tween(380, (e) => { q.dy = -Math.sin(e * Math.PI) * 20; }, ease.linear))); }
      i++;
      await s.wait(busy ? rnd(420, 640) : rnd(1300, 1900));
    }
  }

  // ---- bits and pieces ----

  sparkle(x, y, n, power = 1) {
    if (this.s.calm) return;
    for (let i = 0; i < n; i++) { const a = rnd(0, Math.PI * 2), v = rnd(180, 760) * power; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 160 * power, g: 1300, drag: 1.6, age: 0, life: rnd(0.35, 0.8), w: rnd(3, 6.5), c: i % 3 ? YELLOW : '#FFFFFF' }); }
  }

  /** One goes up from below and bursts. */
  async firework(x, y, power = 1) {
    const c = COLORS[Math.floor(rnd(0, 5))], d = COLORS[Math.floor(rnd(0, 6))], n = 52, turn = rnd(0, 1), r = { x, y, from: x + (x < 360 ? -30 : 30), p: 0, c };
    this.rockets.push(r);
    await this.s.tween(340, (e) => { r.p = e; }, ease.out);
    this.rockets = this.rockets.filter((q) => q !== r);
    sfx.firework(power);
    this.flares.push({ x, y, r: 230 * power, age: 0, life: 0.34 });
    for (let i = 0; i < n; i++) { const a = ((i + turn) / n) * Math.PI * 2, v = (i % 2 ? rnd(740, 830) : rnd(300, 500)) * power; this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 210, drag: 3, age: 0, life: rnd(0.85, 1.4), w: i % 2 ? 8 : 6, c: i % 2 ? c : d, tail: 0.075, wink: true }); }
  }

  /** Move everything that flies. */
  step(t) {
    const dt = clamp(t - this.last, 0, 0.05); this.last = t; this.dt = dt;
    this.bits = flyPieces(this.bits, dt);
    for (const p of this.sparks) { p.age += dt; const k = Math.max(0, 1 - p.drag * dt); p.vx *= k; p.vy = p.vy * k + p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
    this.sparks = this.sparks.filter((p) => p.age < p.life);
    for (const p of this.puffs) p.age += dt;
    this.puffs = this.puffs.filter((p) => p.age < 0.6);
    for (const f of this.flares) f.age += dt;
    this.flares = this.flares.filter((f) => f.age < f.life);
    this.rings = this.rings.filter((q) => q.p < 1);
  }

  /** Under the hero tiles: darker edges and rays. */
  behind(g, t) {
    this.step(t);
    if (this.dark) { g.globalAlpha = this.dark; g.drawImage(art.flood(INK), -40, -40, W + 80, H + 80); g.globalAlpha = 1; }
    if (this.ray) {
      const beam = (x, y, size, a, r) => { g.save(); g.globalAlpha = a; g.translate(x, y); g.rotate(r); g.drawImage(rays(), -size / 2, -size / 2, size, size); g.restore(); };
      beam(360, this.word.y, 860 * this.ray, 0.6, t * 0.35);
      if (this.star) beam(360, FRAME.y + 40, 760 * clamp(this.star.open), 0.55, -t * 0.4);
    }
  }

  drawFlares(g) {
    if (!this.flares.length) return;
    g.globalCompositeOperation = 'lighter';
    for (const f of this.flares) { const p = f.age / f.life, r = f.r * (0.55 + 0.45 * ease.out(p)); g.globalAlpha = 1 - p; g.drawImage(glow(), f.x - r, f.y - r, r * 2, r * 2); }
    g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  drawSparks(g) {
    g.lineCap = 'round';
    for (const p of this.sparks) {
      const k = 1 - p.age / p.life, tail = p.tail || 0.03;
      g.globalAlpha = p.wink && k < 0.4 ? (Math.sin(p.age * 60 + p.w * 9) > 0 ? k * 2.4 : k) : clamp(k * 2.5);
      g.strokeStyle = p.c; g.lineWidth = p.w * (0.45 + 0.55 * k);
      g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * tail, p.y - p.vy * tail); g.stroke();
    }
    g.globalAlpha = 1; g.lineCap = 'butt';
  }

  /** Over the hero tiles. */
  front(g, t) {
    for (const q of this.rings) if (q.p > 0) { g.globalAlpha = 1 - q.p; g.strokeStyle = q.c; g.lineWidth = lerp(q.w, 2, q.p); g.beginPath(); g.arc(q.x, q.y, q.r * q.p, 0, 7); g.stroke(); }
    g.globalAlpha = 1;
    for (const p of this.puffs) { const k = p.age / 0.6; g.globalAlpha = 0.75 * (1 - k); g.fillStyle = BONE; g.beginPath(); g.arc(p.x, p.y, p.r * (0.6 + k), 0, 7); g.fill(); }
    g.globalAlpha = 1;
    for (const q of this.rockets) { const y = lerp(H + 20, q.y, q.p), x = lerp(q.from, q.x, q.p), n = 150 * (1 - q.p) + 26; g.lineCap = 'round'; for (const [c, w] of [[q.c, 9], ['#FFFFFF', 4]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + n); g.stroke(); } g.lineCap = 'butt'; }
    this.drawFlares(g); this.drawSparks(g);
    if (this.star) this.drawStar(g, t);
    drawPieces(g, this.bits);
    if (this.fly) this.drawFly(g);
    if (this.shot) this.drawShot(g, t);
    if (this.gone) this.drawWord(g, t);
    const v = this.m.villain;
    if (this.sub && this.turn > 0.01) art.line(g, this.text, 360, 362, 50, { bg: this.hue || v.color, fg: this.hue ? INK : art.readable(v.color), k: this.sub * this.turn, max: 396 });
    if (this.beats) art.line(g, this.power === v.threat ? `${this.power} IS JUST ENOUGH` : `${this.power} BEATS ${v.threat}`, 360, 418, 46, { bg: INK, fg: YELLOW, k: this.beats, max: 396 });
    if (this.twinkle) this.drawTwinkle(g);
    if (this.cut) this.drawCut(g, t);
    if (this.focus > 0.02) focus(g, t, this.focus);
    if (this.neg) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(-60, -60, W + 120, H + 120); g.globalCompositeOperation = 'source-over'; }
  }

  drawWord(g, t) {
    const beat = this.star ? 1 + Math.max(0, Math.sin(t * 5.4)) * 0.022 : 1;
    g.save(); g.translate(360, this.word.y); g.scale(this.word.k * beat, this.word.k * beat);
    for (const l of this.letters) {
      if (!l.a) continue;
      g.save(); g.globalAlpha = l.a; g.translate(l.x, (CAP / 2) * (1 - l.sq)); g.rotate(l.r); g.scale(l.k * (2 - l.sq), l.k * l.sq);
      g.drawImage(l.cv, -l.w / 2 - l.pad, -CAP / 2 - l.pad);
      if (this.lit > 0.02) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = this.lit * 0.8; g.drawImage(l.cv, -l.w / 2 - l.pad, -CAP / 2 - l.pad); g.globalCompositeOperation = 'source-over'; }
      g.restore();
    }
    g.restore();
    if (this.shine >= 0) this.drawShine(g, beat);
  }

  /** Light running across the letters. */
  drawShine(g, beat) {
    const w = 760, h = CAP + 60, q = this.tmp || (this.tmp = sheet(w, h, () => {})), c = q.getContext('2d');
    c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, w, h);
    for (const l of this.letters) drawType(c, 'VICTORY'[this.letters.indexOf(l)], w / 2 + l.x - l.w / 2, 30, CAP, { u: l.u || (l.u = line('VICTORY', { fit: 684 / CAP, track: 4 }).u), fill: '#fff' });
    c.globalCompositeOperation = 'source-in';
    const x = lerp(-120, w + 120, this.shine), b = c.createLinearGradient(x - 90, 0, x + 90, 60);
    b.addColorStop(0, 'rgba(255,255,255,0)'); b.addColorStop(0.5, 'rgba(255,255,255,.95)'); b.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = b; c.fillRect(0, 0, w, h);
    const k = this.word.k * beat;
    g.drawImage(q, 360 - (w * k) / 2, this.word.y - (h * k) / 2, w * k, h * k);
  }

  drawCut(g, t) {
    const c = this.cut, half = BAND.half * c.open, y = BAND.y, k = BAND.lean, who = this.who, sh = who.shape;
    if (half < 1) return;
    g.save();
    g.beginPath(); g.moveTo(-40, y - half + k); g.lineTo(W + 40, y - half - k); g.lineTo(W + 40, y + half - k); g.lineTo(-40, y + half + k); g.closePath();
    g.strokeStyle = INK; g.lineWidth = 26; g.stroke(); g.strokeStyle = '#fff'; g.lineWidth = 12; g.stroke();
    g.clip();
    g.fillStyle = YELLOW; g.fillRect(-40, 0, W + 80, 620);
    const tilt = -Math.atan2(k * 2, W + 80);
    g.save(); g.translate(360, y); g.rotate(tilt);
    for (let i = 0; i < 30; i++) { // speed
      const n = Math.sin(i * 91.7) * 0.5 + 0.5, m = Math.sin(i * 37.3 + 2) * 0.5 + 0.5, len = 160 + n * 380, x = 620 - ((t * (1500 + m * 1700) + n * 1400) % 1700);
      g.fillStyle = i % 3 ? 'rgba(255,255,255,.75)' : 'rgba(255,122,20,.9)'; g.fillRect(x, -150 + i * 10.2 + m * 8, len, 3 + n * 6);
    }
    g.restore();
    const z = 262 / (sh.fh * who.cut.height), px = 498 + c.pic * 520 - c.drift * 26, py = y - 4 - (px - 360) * 0.15;
    const w = who.cut.width * z, h = who.cut.height * z;
    g.drawImage(who.cut, px - sh.cx * w, py - sh.cy * h, w, h);
    g.save(); g.translate(26 - c.text * 460 + c.drift * 14, y + 49); g.rotate(tilt);
    const stat = this.best.label, big = String(this.best.value);
    art.shout(g, who.label, 160, -92, 32, { w: 290, max: 74, fill: BONE, slant: 0.14, ew: 5 });
    art.shout(g, big, 160, -50, 98, { u: 60, fill: '#FFFFFF', slant: 0.14, ew: 8 });
    art.shout(g, stat, 160, 58, 34, { w: 230, max: 74, fill: YELLOW, slant: 0.14, ew: 5 });
    g.restore();
    g.restore();
  }

  drawShot(g, t) {
    const { from, side, p } = this.shot, to = this.hit, sp = art.tileSprite(this.who);
    const mx = side < 0 ? 700 : 16, my = 850; // round the outside, so it never hangs in front of the player's face
    const at = (q) => { const a = (1 - q) * (1 - q), b = 2 * (1 - q) * q, c = q * q; return { x: a * from.x + b * mx + c * to.x, y: a * from.y + b * my + c * to.y, r: side * (q * 1.1 + q * q * 5), k: 1 + Math.sin(q * Math.PI) * 0.5 }; };
    const now = at(p);
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.9; const r = 170 * now.k; g.drawImage(glow(), now.x - r, now.y - r, r * 2, r * 2); g.globalCompositeOperation = 'source-over';
    for (let i = 8; i >= 0; i--) {
      const q = Math.max(0, p - i * 0.035 * (0.4 + p)), o = at(q);
      g.save(); g.globalAlpha = i ? 0.34 * (1 - i / 9) : 1; g.translate(o.x, o.y); g.rotate(o.r); g.scale(o.k, o.k);
      if (i) { g.fillStyle = i % 2 ? YELLOW : '#FFFFFF'; g.fillRect(-TILE.w / 2, -TILE.h / 2, TILE.w, TILE.h); } else g.drawImage(sp, -TILE.w / 2, -TILE.h / 2 - TILE.top);
      g.restore();
    }
    g.globalAlpha = 1;
    if (Math.random() < 0.8) this.sparkle(now.x, now.y, 2, 0.45);
    // The villain sees it coming.
    if (p > 0.2) { const j = Math.sin(t * 90) * 5 * p; this.m.vdx = j; }
  }

  drawFly(g) {
    const b = this.body, at = (p) => { const a = (1 - p) * (1 - p), c = 2 * (1 - p) * p, d = p * p; return { x: a * b.x + c * 760 + d * 690, y: a * b.y + c * 900 - d * 170, r: p * 11, k: 1 + Math.sin(p * Math.PI) * 0.22 - p * 0.3 }; };
    const p = this.fly.p, now = at(p);
    if (Math.random() < 0.85) this.puffs.push({ x: now.x + rnd(-18, 18), y: now.y + rnd(-18, 18), r: rnd(16, 34) * now.k, age: 0 });
    for (const i of [3, 2, 1, 0]) { const o = at(Math.max(0, p - i * 0.045)); g.save(); g.globalAlpha = i ? 0.2 : 1; g.translate(o.x, o.y); g.rotate(o.r); g.scale(o.k, o.k); g.drawImage(b.cv, -b.w / 2, -b.h / 2, b.w, b.h); g.restore(); }
  }

  drawTwinkle(g) {
    const p = this.twinkle.p, k = Math.sin(p * Math.PI) * 74;
    g.save(); g.translate(652, 186); g.rotate(p * 1.7);
    g.globalCompositeOperation = 'lighter'; g.drawImage(glow(), -k * 1.5, -k * 1.5, k * 3, k * 3); g.globalCompositeOperation = 'source-over';
    g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i % 2 ? k * 0.14 : k; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.fill();
    g.restore();
  }

  drawStar(g, t) {
    const st = this.star, r = FRAME, who = this.who, calm = this.s.calm, m = 7;
    g.save(); g.globalAlpha = st.a;
    g.save(); g.translate(360, r.y + r.h / 2); g.scale(Math.max(0.01, st.open), lerp(0.7, 1, st.open)); g.translate(-360, -(r.y + r.h / 2));
    g.fillStyle = 'rgba(20,17,15,.45)'; g.fillRect(r.x + 5, r.y + 8, r.w, r.h);
    art.villainPanel(g, { id: 'mvp', color: '#FFA81C', cut: null }, r);
    g.restore();
    // the hero, out over the top of the frame, a little to the left of the number unless the photo is cut off at a side
    const p = pose(who, r.w - m * 2, r.h, 0.7, 0.06), left = who.shape.l || who.shape.r ? 0 : 54, b = calm ? 1 : 1 + Math.sin(t * 2.6) * 0.014, w = p.w * b, h = p.h * b, rise = (1 - st.up) * 330;
    g.save(); g.beginPath(); g.rect(r.x + m, r.y - r.over, r.w - m * 2, r.h + r.over - m); g.clip();
    const x = r.x + m + p.x - left - (w - p.w) / 2, y = r.y + p.y - (h - p.h) + rise;
    g.drawImage(who.cut, x, y, w, h);
    if (st.white > 0.01) { g.globalAlpha = st.white * st.a; g.drawImage(art.white(who), x, y, w, h); g.globalAlpha = st.a; }
    g.restore();
    if (st.num) art.score(g, this.best.label, st.num, 422, 800, 134, { fill: YELLOW, bg: INK, fg: BONE, h: 104, a: st.a });
    if (st.name) art.nameBar(g, { id: `mvp-${who.id}`, label: who.label, color: YELLOW }, 157, 954, 406, 58, { k: st.name });
    if (st.badge) {
      const k = lerp(3, 1, st.badge) * (calm ? 1 : 1 + Math.sin(t * 5.4) * 0.03);
      g.save(); g.globalAlpha = clamp(st.badge * 1.6) * st.a; g.translate(206, r.y - 34); g.rotate(-0.2 + (calm ? 0 : Math.sin(t * 2.1) * 0.03)); g.scale(k, k);
      for (const [c, q] of [[INK, 68], [RED, 60]]) { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, d = i % 2 ? q * 0.84 : q; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.fill(); }
      drawType(g, 'MVP', -42, -20, 40, { w: 84, fill: BONE, max: 70 });
      g.restore();
    }
    g.restore();
  }
}
