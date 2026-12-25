// What happens when the player wins. The villain is knocked out of their frame in slow motion, VICTORY lands, and then there is
// nothing but the player's face, with confetti drifting down the edges. The team gets its moment after that.
import { INK, BONE, YELLOW, RED } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { drawType } from './type.js';
import { pose } from './roster.js';
import { sfx, haptic } from './audio.js';
import { music } from './music.js';
import { quietly, glow, shatter, flyPieces, drawPieces } from './fx.js';
import { FOE, LINEUP, foeAt } from './hud.js';
import { Ending, SLAM, CAP } from './ending.js';
import * as art from './art.js';

const COLORS = [YELLOW, '#FF5A36', '#3FB8FF', '#FF6FB0', '#5BE38B', '#FFFFFF'];

/** One gold letter with a hard edge and some depth to it. */
function gold(g, ch, u, pad, deep) {
  for (let i = deep; i >= 0; i -= 3) drawType(g, ch, pad + i * 0.55, pad + i, CAP, { u, fill: i ? '#7A3300' : INK, stroke: INK, strokeWidth: 9 });
  const q = g.createLinearGradient(0, 0, 0, 100); // letters are drawn 100 units tall
  q.addColorStop(0, '#FFFBE3'); q.addColorStop(0.4, '#FFD53D'); q.addColorStop(0.49, '#FFC91F'); q.addColorStop(0.5, '#FF9A12'); q.addColorStop(1, '#FFE27A');
  drawType(g, ch, pad, pad, CAP, { u, fill: q });
}

export class Victory extends Ending {
  /** m: the match. best: the slot that did most. text and news: what the line at the bottom says, one after the other. */
  constructor(m, { best, power, text, news = '' }) {
    super(m, 'VICTORY', gold);
    this.best = best; this.text = text; this.news = news; this.result = power === this.v.threat ? `${power} IS JUST ENOUGH` : `${power} BEATS ${this.v.threat}`;
    m.fx.clear = { x: 360, y: 520, rx: 250, ry: 330 };
    this.gold = 0; this.rate = 1; this.body = null; this.fall = null; this.bits = []; this.badge = 0;
    if (m.s.calm) return;
    // Everything that is about to break is drawn while nobody is looking, so the hit itself never stutters.
    const v = this.v, r = FOE, pane = art.sheet(r.w + 8, r.h + 8, (g) => { g.translate(4 - r.x, 4 - r.y); art.villainPanel(g, { ...v, cut: null }, r); });
    this.pieces = shatter(pane, { x: r.x - 4, y: r.y - 4 }, r.w / 2, r.h / 2, { spokes: 10, rings: [30, 62, 220], speed: [260, 900], lift: 260 });
    for (const b of this.pieces) if (b.vy < -300) b.vy = -300 - (b.vy + 300) * -0.15; // they burst outwards, not up into the player's face
    const p = pose(v, r.w - 10, r.h, 0.62, 0.4), k = Math.min(2, 420 / Math.max(p.w, p.h)); this.body = { cv: art.sheet(p.w * k, p.h * k, (g) => g.drawImage(v.cut, 0, 0, p.w * k, p.h * k)), w: p.w, h: p.h };
    glow();
  }

  async run() {
    const { s } = this;
    if (s.calm) return this.quiet();
    this.knockout();
    await s.wait(1150);                       // time to look at it, and at the player
    await this.land();
    await this.tidy(this.result);
    quietly(this.party());
    await this.reaction(3000, 0.2, this.text, this.v.color, art.readable(this.v.color));
    this.back(); await this.salute();
    if (this.news) { await this.flip(this.news, YELLOW); await s.wait(1100); }
    await this.hide(); await s.wait(500); // the last picture is the player and the score, nothing else
  }

  /** The same news without the fireworks, for people who asked their phone for less movement. */
  async quiet() {
    const { s, m } = this;
    for (const l of this.letters) { l.k = 1; l.a = 0; }
    sfx.win(); quietly(s.wait(2400).then(() => music.play('win')));
    this.best.away = false; await s.tween(400, (e) => { for (const l of this.letters) l.a = e; m.show = 1 - e; }); m.champ = null; m.strip = null; this.best.gold = true; this.best.tag = 'MVP'; await s.wait(500);
    await this.tidy(this.result); this.live = 1; await this.flip(this.text, this.v.color, art.readable(this.v.color)); await s.wait(1900); this.live = 0;
    if (this.news) { await this.flip(this.news, YELLOW); await s.wait(1100); }
    await this.hide(); await s.wait(500); // the last picture is the player and the score, nothing else
  }

  // ---- the villain leaves the picture, slowly ----

  knockout() {
    const { s, m, sparks } = this, push = s.push;
    sfx.knockout(); haptic([80, 30, 140]); s.cam = 1; s.bump(26);
    m.show = 0; this.bits = this.pieces; this.fall = { p: 0 };
    sparks.flare(foeAt.x, foeAt.y, 300, '#FFAA28', 0.5); sparks.ring(foeAt.x, foeAt.y, 300, { w: 20, color: YELLOW, life: 0.8 });
    quietly(s.tween(1100, (e) => { this.rate = lerp(0.16, 1, e); }, ease.in));   // the pieces hang in the air before they remember to fall
    quietly(s.tween(1900, (e) => { this.fall.p = e; }, (p) => p * (0.35 + 0.65 * p)).then(() => { this.fall = null; }));
    quietly(s.tween(900, (e) => { s.push = lerp(push, 0.06, e); }, ease.inOut));
    quietly(s.tween(500, (e) => { if (m.champ) m.champ.up = 1 - e; }, ease.in).then(() => { m.champ = null; }));
  }

  // ---- the word, letter by letter ----

  async land() {
    const { s, m, sparks } = this, n = this.letters.length; this.best.away = false;
    for (const [i, l] of this.letters.entries()) {
      const last = i === n - 1;
      quietly(s.tween(150, (e) => { l.k = lerp(2.4, 1, e); l.a = clamp(e * 2); }, ease.in).then(() => { sfx.letter(i); haptic(last ? [50, 30, 90] : 12); if (last) s.bump(20); return s.tween(220, (e) => { l.sq = lerp(0.82, 1, e); }, ease.back); }));
      await s.wait(last ? 150 : 74);
    }
    sfx.victory(); quietly(s.wait(2350).then(() => music.play('win'))); // the band takes over from the fanfare
    quietly(s.tween(900, (e) => { this.gold = e; }));
    for (const [x, aim] of [[-10, -1.44], [730, -1.7]]) m.fx.burst(48, COLORS, x, 1040, 1.35, aim, 0.22); // both cannons stay on their own side
    sparks.ring(SLAM.x, SLAM.y, 560, { color: YELLOW, w: 18, life: 0.7 });
    await s.wait(620);
  }

  // ---- the seven stand up, the best of them gets a badge, and they sit down again ----

  async salute() {
    const { s, best } = this;
    await this.hide(); await this.lineUp();
    quietly(s.tween(300, (e) => { this.badge = e; }, ease.back).then(() => { sfx.slam(0.6); haptic(20); }));
    for (const p of this.team) quietly(s.wait(260 + p.i * 80).then(() => s.tween(420, (e) => { p.hop = e; }, ease.linear)).then(() => { p.hop = 0; }));
    await s.wait(1450);
    quietly(s.tween(160, (e) => { this.badge = 1 - e; }).then(() => { this.badge = 0; }));
    await this.standDown(); best.gold = true; best.tag = 'MVP';
  }

  /** Confetti drifts down the edges until they stop filming. */
  async party() { const { s, m } = this; for (let i = 0; ; i++) { m.fx.rain(4, COLORS, true); await s.wait(i < 22 ? 420 : 1100); } }

  // ---- drawing ----

  behind(g, t) {
    const dt = this.step(t); this.bits = flyPieces(this.bits, dt * this.rate);
    if (this.gold) this.rim(g, '#FFB21A', this.gold * (0.26 + 0.05 * Math.sin(t * 2.6)));
  }

  drawTeam(g, t) { super.drawTeam(g, t); if (this.badge > 0.01) this.drawBadge(g, t); }

  front(g, t) {
    this.sparks.draw(g); if (this.fall) this.drawFall(g); drawPieces(g, this.bits);
    this.drawWord(g, this.live && !this.s.calm ? 1 + Math.max(0, Math.sin(t * 5.4)) * 0.03 : 1);
    this.drawEdges(g, t);
  }

  /** They lose their grip, hang there for a moment, and drop out of the picture. */
  drawFall(g) {
    const b = this.body, p = this.fall.p, x = foeAt.x + 60 * p * Math.sin(p * 3), y = foeAt.y - 230 * p + 980 * p * p, k = 1.15 + p * 0.9;
    g.save(); g.translate(x, y); g.rotate(p * 3.6); g.scale(k, k); g.drawImage(b.cv, -b.w / 2, -b.h / 2, b.w, b.h); if (p < 0.2) { g.globalAlpha = 1 - p * 5; g.drawImage(art.white(this.v), -b.w / 2, -b.h / 2, b.w, b.h); } g.restore();
  }

  /** The best of the seven gets a badge. */
  drawBadge(g, t) {
    const i = this.m.slots.indexOf(this.best), k = lerp(2.4, 1, this.badge) * (this.s.calm ? 1 : 1 + Math.sin(t * 2.6) * 0.03), x = clamp(LINEUP.x(i) + 78, 52, 668), y = LINEUP.y + 4 - Math.sin(clamp(this.team[i].hop) * Math.PI) * 18;
    g.save(); g.globalAlpha = clamp(this.badge * 1.6); g.translate(x, y); g.rotate(-0.14); g.scale(k, k);
    for (const [c, r] of [[INK, 38], [RED, 33]]) { g.fillStyle = c; g.beginPath(); for (let j = 0; j < 28; j++) { const a = (j / 28) * Math.PI * 2, d = j % 2 ? r * 0.84 : r; g.lineTo(Math.cos(a) * d * 1.12, Math.sin(a) * d * 0.82); } g.fill(); }
    drawType(g, 'MVP', -25, -11, 23, { w: 50, fill: BONE, max: 70 }); g.restore();
  }
}
