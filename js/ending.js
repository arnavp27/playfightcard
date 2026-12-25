// What winning and losing have in common: one great thing happens, slowly. Then the word lands, goes up to the edge, and the
// picture belongs to the player's face. The line above the heroes does the talking, and nothing else gets in the way.
import { W, H, INK, BONE, YELLOW, RED } from './config.js';
import { ease, lerp, clamp } from './stage.js';
import { drawType, typeWidth } from './type.js';
import { sfx, haptic } from './audio.js';
import { quietly, letters, drawLetter, Sparks } from './fx.js';
import { LINEUP, bust, middle, say } from './hud.js';
import * as art from './art.js';

export const CAP = 136;                          // height of the big letters
export const SLAM = { x: 346, y: 802, k: 1 };    // the word as it lands: below the player's mouth, left of the apps' own buttons
const WIDE = 540, REST = { x: 360, y: 236, k: 0.46 }, REACT = 'LIVE REACTION', LOW = 964; // the line of words sits where the villain's name was, as far from the player's face as it gets

export class Ending {
  /** paint draws one letter of the word. */
  constructor(m, word, paint, max = 120) {
    this.m = m; this.s = m.s; this.v = m.villain; this.last = m.s.time; this.sparks = new Sparks();
    this.letters = letters(word, CAP, WIDE, { max }, paint); this.word = { ...SLAM };
    this.words = { text: '', bg: INK, fg: BONE, k: 0 }; this.score = { text: '', k: 0, fg: YELLOW }; this.live = 0;
    this.up = 0; this.team = m.slots.map((q, i) => ({ q, i, cv: bust(q.who), hop: 0, gone: null })); // the seven, shoulder to shoulder
  }

  /** The seven step out of their cards, come down the sides and stand below the player's face, shoulder to shoulder. */
  async lineUp(ms = 760) { sfx.whoosh(0.5); for (const p of this.team) p.q.away = true; await this.s.tween(ms, (e) => { this.up = e; }, ease.inOut); }
  /** And back into their cards. */
  async standDown(ms = 480) { await this.s.tween(ms, (e) => { this.up = 1 - e; }, ease.inOut); this.up = 0; for (const p of this.team) p.q.away = false; }

  /** The word gets out of the way, up to the top, and the score goes under it. */
  async tidy(score, fg = YELLOW) {
    const { s, word } = this;
    await s.tween(420, (e) => { word.k = lerp(SLAM.k, REST.k, e); word.x = lerp(SLAM.x, REST.x, e); word.y = lerp(SLAM.y, REST.y, e); word.a = 1 - Math.sin(e * Math.PI) * 0.75; }, ease.inOut); word.a = 1; // half see-through on its way past the player
    this.score = { text: score, k: 0, fg }; quietly(s.tween(260, (e) => { this.score.k = e; }, ease.back));
  }

  /** The part people watch for. The camera creeps in on the player, and everything else holds still at the edges. */
  async reaction(ms, to, text, bg, fg) {
    const { s } = this, from = s.push;
    quietly(s.tween(220, (e) => { this.live = e; }, ease.back));
    if (text) quietly(this.flip(text, bg, fg));
    await s.tween(ms, (e) => { s.push = lerp(from, to, e); }, ease.inOut);
  }
  /** Back to a normal distance, without a jump. */
  back(ms = 900, to = 0.04) { const { s } = this, from = s.push; quietly(s.tween(260, (e) => { this.live = 1 - e; })); quietly(s.tween(ms, (e) => { s.push = lerp(from, to, e); }, ease.inOut)); }

  /** The line of words steps back. */
  async hide() { const { s, words: w } = this; if (w.k > 0.01) await s.tween(140, (e) => { w.k = 1 - e; }, ease.in); w.k = 0; }

  /** The line of words turns over to say the next thing. */
  async flip(text, bg = BONE, fg = INK) {
    const { s, words: w } = this;
    if (w.k > 0.01) await s.tween(120, (e) => { w.k = 1 - e; }, ease.in);
    Object.assign(w, { text, bg, fg }); sfx.tap(); haptic(8);
    await s.tween(260, (e) => { w.k = e; }, ease.back);
  }

  step(t) { const dt = clamp(t - this.last, 0, 0.05); this.last = t; this.sparks.step(dt); return dt; }

  /** Drawn before the villain's strip, so they stand behind it. */
  drawTeam(g, t) {
    const u = this.up; if (u < 0.01) return;
    g.save(); if (u > 0.99) { g.beginPath(); g.rect(-40, 0, W + 80, LINEUP.foot); g.clip(); }
    for (const i of LINEUP.order) {
      const p = this.team[i], m = middle(p.q), dy = (this.s.calm ? 0 : Math.sin(t * 1.9 + i * 1.3) * 2.5 * clamp(u)) - Math.sin(clamp(p.hop) * Math.PI) * 18;
      if (p.gone) { p.gone.draw(g, dy); continue; }
      const k = lerp(0.62, 1, u), x = lerp(m.x, LINEUP.x(i) + LINEUP.w / 2, u * u), y = lerp(m.y, LINEUP.y + LINEUP.h / 2, 1 - (1 - u) * (1 - u)) + dy; // down the side first, then in
      g.globalAlpha = clamp(u * 5); g.drawImage(p.cv, x - (LINEUP.w * k) / 2, y - (LINEUP.h * k) / 2, LINEUP.w * k, LINEUP.h * k);
    }
    g.restore(); g.globalAlpha = 1;
  }

  drawWord(g, beat = 1) {
    const { x, y, k } = this.word;
    g.save(); g.globalAlpha = this.word.a ?? 1; g.translate(x, y); g.scale(k * beat, k * beat); for (const [i, l] of this.letters.entries()) if (l.a) this.letter(g, l, i); g.restore();
  }
  letter(g, l) { drawLetter(g, l, CAP); }

  drawEdges(g, t) {
    const { words: w, score: q } = this;
    if (q.k > 0.01) art.line(g, q.text, 360, 278, 40, { bg: INK, fg: q.fg, k: q.k, max: 380 });
    if (this.live > 0.01) {
      const h = 31, tw = typeWidth(REACT, 16, { u: 48, track: 4 }) + 44;
      g.save(); g.translate(708 - tw, 159 + h / 2); g.scale(1, this.live); g.fillStyle = INK; g.fillRect(0, -h / 2, tw, h);
      g.fillStyle = Math.floor(t * 2) % 2 && !this.s.calm ? '#7A1F18' : RED; g.beginPath(); g.arc(17, 0, 7.5, 0, 7); g.fill(); drawType(g, REACT, 33, -8, 16, { u: 48, track: 4, fill: BONE }); g.restore();
    }
    if (w.k > 0.01) say(g, w.text, { k: w.k, bg: w.bg, fg: w.fg, y: LOW });
  }

  /** The edges take on a colour. The middle stays as it is. */
  rim(g, color, a) { if (a > 0.01) { g.globalAlpha = a; g.drawImage(art.flood(color), -40, -40, W + 80, H + 80); g.globalAlpha = 1; } }
}
