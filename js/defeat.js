// What happens when the player loses. The music stops, the seven heroes stand below the player's face, and the villain ends it in
// their own way: slowly, one hero after the other, with nothing else going on. How they go is in js/vanish.js. Only then comes the word,
// and a long look at the player. After that the same seven come back, to show how it could have gone.
import { W, INK, BONE, YELLOW, RED } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { sfx, haptic } from './audio.js';
import { music } from './music.js';
import { drawType } from './type.js';
import { rnd, quietly, halo, put, flatTop } from './fx.js';
import { FOE, LINEUP, drawFoe } from './hud.js';
import { Grains, leave } from './vanish.js';
import { Ending, CAP } from './ending.js';
import * as art from './art.js';

const NEAR = { x: 288, y: 862, w: 144, h: 148, over: 36 };   // the villain, once they have won
const EACH = 1.75, GAP = 0.52, LONE = 0.8;                 // seconds one hero takes to go, between one and the next, and before the last one

/** Letters that have been through a lot. */
function worn(g, ch, u, pad, deep) {
  for (let i = deep; i >= 0; i -= 3) drawType(g, ch, pad + i * 0.55, pad + i, CAP, { u, fill: i ? '#3C0B08' : INK, stroke: INK, strokeWidth: 9 });
  const q = g.createLinearGradient(0, 0, 0, 100); q.addColorStop(0, '#FBF6EC'); q.addColorStop(0.46, '#C9C0B4'); q.addColorStop(0.5, '#8E857B'); q.addColorStop(0.8, '#B9AFA3'); q.addColorStop(1, '#D9442F');
  drawType(g, ch, pad, pad, CAP, { u, fill: q });
  g.globalCompositeOperation = 'source-atop'; g.strokeStyle = 'rgba(20,17,15,.75)'; g.lineWidth = 4;
  for (let i = 0; i < 3; i++) { let x = pad + rnd(0, u * 2.3), y = pad + rnd(0, CAP); g.beginPath(); g.moveTo(x, y); for (let j = 0; j < 4; j++) { x += rnd(-26, 26); y += rnd(8, 34); g.lineTo(x, y); } g.stroke(); }
}

export class Defeat extends Ending {
  /** m: the match. best and worst: the slots that did most and least. text: what the villain has to say. could: the best these seven had in them. ask: the last line. */
  constructor(m, { best, worst, power, text, could = null, ask = '' }) {
    super(m, 'DEFEATED', worn, 90);
    this.best = best; this.worst = worst; this.power = power; this.text = text; this.could = could; this.ask = ask; this.hot = this.v.glow; this.inside = flatTop(this.v.cut);
    this.grey = 0; this.near = 0; this.shade = 0; this.flash = 0;
    this.grains = m.s.calm ? null : new Grains(this.v.fx, this.hot, { x: NEAR.x + NEAR.w / 2, y: NEAR.y + NEAR.h / 2 });
  }

  async run() {
    const { s } = this;
    if (s.calm) return this.quiet();
    await this.hush();
    await this.end();
    await s.wait(650);                        // nothing. Just the player.
    await this.sign();
    quietly(s.wait(1550).then(() => this.blame()));
    await this.reaction(3100, 0.27, this.text, this.v.color, art.readable(this.v.color));
    this.back();
    await this.redo();
    if (this.ask) await this.flip(this.ask, BONE);
    await s.wait(900);
  }

  // ---- the quiet before it happens ----

  async hush() {
    const { s, m } = this, push = s.push;
    music.stop(); s.lens = (g, t, paint) => this.lens(g, t, paint);
    quietly(s.tween(500, (e) => { if (m.champ) m.champ.up = 1 - e; }, ease.in).then(() => { m.champ = null; }));
    quietly(s.tween(900, (e) => { s.push = lerp(push, 0.05, e); this.shade = e; }, ease.inOut));
    quietly(s.tween(700, (e) => { m.foe.a = 1 - clamp(e * 4); this.near = e; }, ease.inOut));   // the villain comes closer
    await s.wait(200); sfx.heart();
    await this.lineUp(860);
    sfx.heart(); await s.wait(460);
  }

  // ---- one after the other ----

  async end() {
    const { s, m, v } = this, team = this.team.slice(), first = team.filter((p) => p.q !== this.best).sort(() => Math.random() - 0.5), last = team.find((p) => p.q === this.best);
    sfx.sign(v.fx); haptic([20, 20, 90]);
    quietly(s.tween(420, (e) => { this.flash = 1 - e; }));
    await s.wait(520);
    const total = (first.length * GAP + LONE + EACH) * 1000, push = s.push;
    quietly(s.tween(total, (e) => { this.grey = e * 0.9; s.push = lerp(push, 0.14, e); }, ease.inOut));   // the colour leaves the player's picture with them
    quietly(s.tween(total, (e) => { m.show = 1 - clamp(e * 3); }, ease.linear));
    const go = (p, i) => {
      p.gone = leave(this.grains, p.cv, LINEUP.x(p.i), LINEUP.y);
      sfx.vanish(v.fx, i / 6); quietly(s.wait(150).then(() => sfx.farewell(p.q.who.id))); haptic(10);
      return s.tween(EACH * 1000, (e) => { p.gone.to(e); }, ease.linear);
    };
    for (const [i, p] of first.entries()) { quietly(go(p, i)); await s.wait(GAP * 1000); }
    await s.wait(LONE * 1000);                // the best one stands there alone for a moment
    await go(last, 6);
  }

  // ---- the word ----

  async sign() {
    const { s } = this;
    sfx.lose(); quietly(s.wait(3150).then(() => music.play('lose'))); haptic([40, 30, 80]);
    for (const l of this.letters) l.k = 1;
    await s.tween(420, (e) => { for (const l of this.letters) { l.a = clamp(e * 1.6); l.dy = -46 * (1 - e); } }, ease.out);
    await s.wait(520);
    await this.tidy(`${this.power} VS ${this.v.threat}`, BONE);
  }

  // ---- whose fault was it? ----

  async blame() {
    const { s, worst } = this;
    worst.gold = true; quietly(s.tween(320, (e) => { worst.k = 1 + Math.sin(e * Math.PI) * 0.22; }, ease.linear));
    await this.flip(`BLAME ${worst.who.label}: ${worst.value} IN ${worst.label}`, RED, BONE);
    await s.wait(1300); worst.gold = false;
  }

  // ---- and this is how it could have gone ----

  /** The same seven come back, each in the spot where the team does best. */
  async redo() {
    const { s, m, could, v } = this;
    if (!could) return;
    const grey = this.grey, shade = this.shade;
    quietly(s.tween(900, (e) => { this.grey = grey * (1 - e); this.shade = lerp(shade, 0.4, e); }));
    /** They come back into their spots, one by one. to(q): who stands there now. */
    const back = async (to) => { for (const [i, q] of m.slots.entries()) { quietly(s.tween(110, (e) => { q.turn = 1 - e; }, ease.in).then(() => { to(q); q.num = null; q.away = false; q.dim = 0; q.gold = true; sfx.note(i); return s.tween(230, (e) => { q.turn = e; }, ease.back); })); await s.wait(125); } await s.wait(460); for (const q of m.slots) { q.num = q.value; quietly(s.tween(220, (e) => { q.numk = lerp(1.5, 1, e); }, ease.back)); } sfx.slam(0.4); }; // faces first, so everybody sees who moved, and then the numbers
    if (could.power <= this.power) { await this.flip('BEST SPOTS. BAD LUCK.', YELLOW); await back(() => {}); await s.wait(1000); return; }
    await this.flip('SAME 7, BEST SPOTS', YELLOW); await s.wait(260);
    await back((q) => { const p = could.picks.find((z) => z.slot === q.id); q.who = p.who; q.value = p.value; });
    await s.wait(300);
    const won = could.power >= v.threat; if (won) sfx.ooh(); else sfx.slam(0.3); haptic(20);
    quietly(s.tween(120, (e) => { this.score.k = 1 - e; }, ease.in).then(() => { this.score = { text: `COULD HAVE BEEN ${could.power}`, k: 0, fg: YELLOW }; return s.tween(260, (e) => { this.score.k = e; }, ease.back); })); // and it stays, so nobody wonders who lost
    await this.flip(could.power === v.threat ? `${could.power} IS JUST ENOUGH` : won ? `${could.power} BEATS ${v.threat}` : `${could.power} VS ${v.threat}`, INK, YELLOW);
    await s.wait(700);
  }

  /** The same news, calmly, for people who asked their phone for less movement. */
  async quiet() {
    const { s, m, worst } = this;
    sfx.lose(); quietly(s.wait(3150).then(() => music.play('lose'))); m.champ = null; m.foe.a = 0; for (const l of this.letters) { l.k = 1; l.a = 0; } this.best.away = false;
    await s.tween(500, (e) => { for (const l of this.letters) l.a = e; this.near = e; m.show = 1 - e; for (const q of m.slots) if (q !== worst) q.dim = 0.5 * e; }); await s.wait(500);
    await this.tidy(`${this.power} VS ${this.v.threat}`, BONE); this.live = 1; await this.flip(this.text, this.v.color, art.readable(this.v.color)); await s.wait(1700); this.live = 0;
    await this.blame(); await this.redo(); if (this.ask) await this.flip(this.ask, BONE);
    await s.wait(900);
  }

  // ---- drawing ----

  /** Only the player's own picture loses its colour. */
  lens(g, t, paint) { paint(g, t); if (this.grey > 0.01) { g.globalCompositeOperation = 'saturation'; g.globalAlpha = this.grey; g.fillStyle = '#808080'; g.fillRect(-160, -160, W + 320, 1600); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } }

  behind(g, t) {
    const dt = this.step(t); if (this.grains) this.grains.step(dt, t);
    this.rim(g, INK, 0.5 * this.shade); this.rim(g, this.v.color, 0.2 * this.shade);
  }

  front(g, t) {
    const { v, near, s } = this;
    if (this.grains) this.grains.draw(g, t);
    if (near > 0.01) {
      const r = { x: lerp(FOE.x, NEAR.x, near), y: lerp(FOE.y, NEAR.y, near), w: lerp(FOE.w, NEAR.w, near), h: lerp(FOE.h, NEAR.h, near), over: this.inside ? 0 : lerp(FOE.over, NEAR.over, near) };
      if (this.flash > 0.01) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = this.flash; put(g, halo(this.hot), r.x + r.w / 2, r.y + r.h / 2, 260); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
      drawFoe(g, v, r, { t, calm: s.calm, flash: this.flash * 0.8, a: clamp(near * 3) });
    }
    this.drawWord(g); this.drawEdges(g, t);
  }
}
