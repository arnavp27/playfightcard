// Both games: what happens, in what order, and how each moment is drawn.
import { W, H, INK, BONE, YELLOW, RED, APP } from './config.js';
import { VILLAIN_SLOTS, BUILD_SLOTS, REROLLS, RARITY, TEAM_BONUS, rarity, teamUps, powerOf, bestLineUp, chance, shoutFor, statOf, average, beats, verdict, tier, mashName, shuffle, deal } from './rules.js';
import { load } from './roster.js';
import { sfx, haptic } from './audio.js';
import { music } from './music.js';
import { ease, lerp, clamp, CANCELLED } from './stage.js';
import { hook, ending } from './lines.js';
import { Entrance } from './entrance.js';
import { Victory } from './victory.js';
import { Defeat } from './defeat.js';
import { land, attack, WORD, TRAVEL } from './moves.js';
import { quietly, rnd, glow, rays, put, bolt, focus } from './fx.js';
import * as art from './art.js';

const { TILE, CARD } = art;
const COL = [18, 157, 296, 435, 574];
const ROW = [204, 391, 578, 765];
const LABEL = { 'x-gene': 'X-GENE' };
const label = (s) => LABEL[s] || s.toUpperCase();

// Left column top to bottom, then the right column. The lower right stays clear for the app's own buttons.
const VILLAIN_AT = { strength: [0, 0], speed: [0, 1], combat: [0, 2], power: [0, 3], magic: [4, 0], tech: [4, 1], intelligence: [4, 2] };
// A frame around the player's face, open at the lower right.
const BUILD_AT = { strength: [0, 0], speed: [1, 0], durability: [2, 0], combat: [3, 0], power: [4, 0], magic: [0, 1], 'x-gene': [4, 1], regeneration: [0, 2], intelligence: [0, 3], leadership: [1, 3], weapons: [2, 3], technology: [3, 3] };

// Docked villain, health bar, scores and reel all share the middle column, 157 to 563.
const DOCK = { x: 157, y: 742, w: 240, h: 208, over: 104 };
const BAR = { x: 157, y: 954, w: 406, h: 58 };

const mid = (s) => ({ x: s.x + TILE.w / 2, y: s.y + TILE.h / 2 });
const makeSlots = (names, at) => names.map((n, i) => ({ id: n, label: label(n), x: COL[at[n][0]], y: ROW[at[n][1]], i, who: null, value: 0, k: 1, a: 0, rot: 0, num: null, word: null, locked: false, dim: 0, reel: null }));

// ---- what to load ---------------------------------------------------------------

/** Choose who might appear in the next game and start fetching their pictures. beaten and owe come from js/record.js, pick is a villain chosen by hand, today is today's fight. */
export function lineUp(roster, mode, { beaten = {}, owe = '', pick = '', today = null } = {}) {
  const heroes = shuffle(roster.filter((c) => c.role === 'hero')), all = shuffle(roster.filter((c) => c.role === 'villain'));
  // Mostly someone new, and now and then the one who won last time.
  let villains = Math.random() < 0.8 ? [...all.filter((v) => !beaten[v.id]), ...all.filter((v) => beaten[v.id])] : all;
  if (today) { pick = today.villain.id; owe = ''; }
  const rival = all.find((v) => v.id === (pick || (mode === 'villain' && Math.random() < 0.4 ? owe : '')));
  if (rival) villains = [rival, ...villains.filter((v) => v !== rival)];
  const cast = mode === 'villain' ? { heroes: today ? [...today.deck, ...heroes.filter((h) => !today.deck.includes(h)).slice(0, 13)] : heroes.slice(0, 22), villains: villains.slice(0, 8) } : { heroes: heroes.slice(0, 24), villains: villains.slice(0, 12) };
  // The people the game cannot start without go first.
  const order = mode === 'villain' ? [...cast.villains.slice(0, 5), ...cast.heroes, ...cast.villains.slice(5)] : shuffle([...cast.heroes, ...cast.villains]);
  const need = mode === 'villain' ? 17 : 20;
  let got = 0, over = 0, open = null;
  const ready = new Promise((ok) => { open = ok; });
  const line = { mode, cast, ready, known: !!pick, today, revenge: rival && rival.id === owe ? owe : '', get progress() { return Math.min(1, got / need); }, onprogress: null };
  for (const c of order) load(c).then((ok) => { over++; if (ok) got++; if (line.onprogress) line.onprogress(line.progress); if ((got >= need && (!today || today.deck.every((h) => h.state === 'ready'))) || over === order.length) open(got); });
  return line;
}

/** The next fight is fetched while this one is on, so afterwards it hears how this one went. known: a rematch was asked for. */
export function settle(line, foe, { win, known = false }) {
  const grudge = known || (!win && Math.random() < 0.4), rest = line.cast.villains.filter((v) => v !== foe);
  line.cast.villains = grudge ? [foe, ...rest] : [...rest, foe]; line.known = known;
  if (grudge) line.revenge = foe.id; else if (line.revenge === foe.id) line.revenge = '';
}

const ready = (list) => list.filter((c) => c.state === 'ready');

// ---- shared parts ---------------------------------------------------------------

class Match {
  constructor(stage, { handle, backdrop }) {
    this.s = stage; this.handle = handle; this.back = backdrop;
    this.slots = []; this.note = null; this.fx = new art.Confetti(); this.dim = 0; this.flash = 0; this.flashColor = '#fff'; this.last = 0; this.words = []; this.rings = [];
    this.tag = '';
  }

  /** Lower rows first, so a head that pops out never covers the label above it. */
  get painted() { return this.order || (this.order = this.slots.slice().sort((a, b) => b.y - a.y)); }

  prompt(text, cx = 360, y = 396, h = 48, opt = {}) { this.note = text ? { text, cx, y, h, id: opt.id, ...opt } : null; }

  ring(x, y, color = BONE, size = 150) { if (this.s.calm) return; const r = { x, y, color, size, p: 0 }; this.rings.push(r); this.s.tween(340, (e) => { r.p = e; }).then(() => { this.rings = this.rings.filter((q) => q !== r); }).catch(() => {}); }

  pop(color = '#fff', a = 0.75, ms = 260) { if (this.s.calm) a *= 0.3; this.flashColor = color; this.s.tween(ms, (e) => { this.flash = a * (1 - e); }).catch(() => {}); }

  say(text, x, y, color, h = 34) {
    const w = { text, x, y, color, h, k: 2.2, a: 0, rot: -0.09 };
    this.words.push(w);
    this.s.tween(170, (e) => { w.k = lerp(2.2, 1, e); w.a = e; }, ease.in).then(() => this.s.wait(760)).then(() => this.s.tween(220, (e) => { w.a = 1 - e; w.y = y - e * 24; })).then(() => { this.words = this.words.filter((q) => q !== w); }).catch(() => {});
  }

  async dealIn(slots) {
    sfx.whoosh();
    await Promise.all(slots.map(async (s, i) => { await this.s.wait(i * 42); await this.s.tween(260, (e) => { s.a = clamp(e * 1.4); s.k = lerp(0.6, 1, e); }, ease.back); }));
  }

  /** Someone lands in a slot, hard. */
  async slam(slot, from) {
    const m = mid(slot), v = slot.value, q = v / 100;
    if (from) {
      slot.fly = { ...from };
      await this.s.tween(190, (e) => { slot.fly.x = lerp(from.x, m.x, e); slot.fly.y = lerp(from.y, m.y, e) - Math.sin(e * Math.PI) * 26; slot.fly.k = lerp(from.k, TILE.w / CARD.w, e); }, ease.inOut);
      slot.fly = null;
    }
    slot.locked = true;
    sfx.slam(q); haptic(q > 0.84 ? [18, 40, 18] : 22);
    this.s.bump(13); this.ring(m.x, m.y, q > 0.84 ? YELLOW : BONE);
    const word = this.comment(v);
    const half = Math.max(92, word.length * 10 + 16); // long words stay inside the picture
    this.say(word, clamp(m.x, half, W - half), slot.y - 6, q > 0.84 ? YELLOW : q < 0.42 ? '#FF6A55' : BONE, word.length > 6 ? 30 : 34);
    await this.s.tween(300, (e, p) => { slot.k = p < 0.3 ? lerp(1.5, 0.93, p / 0.3) : lerp(0.93, 1, ease.back((p - 0.3) / 0.7)); }, ease.linear);
    slot.k = 1;
  }

  /** What the game says when somebody is locked in. */
  comment(v) { return verdict(v); }

  drawTile(g, s, t) {
    const pressed = this.s.press === s.id ? 0.95 : 1, m = mid(s);
    g.save();
    g.globalAlpha = s.a;
    g.translate(m.x + (s.dx || 0), m.y + (s.dy || 0)); g.rotate(s.rot); g.scale(s.k * pressed * (s.turn ?? 1), s.k * pressed); g.translate(-m.x, -m.y);
    if (s.a < 1) { g.globalAlpha = s.a; }
    if (s.reel) this.drawMiniReel(g, s);
    else if (s.who && !s.fly && !s.away) {
      g.fillStyle = 'rgba(20,17,15,.35)'; g.fillRect(s.x + 4, s.y + 6, TILE.w, TILE.h + TILE.label);
      g.drawImage(art.tileSprite(s.who), s.x, s.y - TILE.top);
      art.strip(g, s.label, s.x, s.y + TILE.h, TILE.w, TILE.label, s.live ? { bg: YELLOW, fg: INK } : {});
      if (s.live) { const b = 0.5 + 0.5 * Math.sin(t * 6 - s.i * 0.5); g.strokeStyle = YELLOW; g.lineWidth = 4 + b * 3; g.strokeRect(s.x, s.y, TILE.w, TILE.h); }
    } else if (!s.who || s.fly || s.away) art.emptySlot(g, s.label, s.x, s.y, this.live && !s.who, t, s.i);
    if (s.gold) { g.strokeStyle = YELLOW; g.lineWidth = 6; g.strokeRect(s.x, s.y, TILE.w, TILE.h); }
    if (this.teams && s.who && !s.fly && !s.away) this.teams.filter((q) => q.ids.includes(s.who.id)).slice(0, 3).forEach((q, i) => art.star(g, s.x + TILE.w - 14 - i * 25, s.y + 14, q.color));
    if (s.dim) { g.fillStyle = `rgba(20,17,15,${s.dim})`; g.fillRect(s.x, s.y, TILE.w, TILE.h); }
    if (s.num != null) art.shout(g, String(s.num), m.x, s.y + 60, 46, { fill: s.num >= 85 ? YELLOW : s.num < 45 ? '#FF6A55' : BONE, k: s.numk || 1, ew: 6, u: 56 });
    g.restore();
  }

  drawMiniReel(g, s) {
    const r = s.reel, w = TILE.w, h = TILE.h, n = Math.floor(r.pos), f = r.pos - n;
    g.save(); g.beginPath(); g.rect(s.x, s.y - TILE.top * (r.pos >= r.items.length - 1.02 ? 1 : 0), w, h + TILE.top); g.clip();
    for (const i of [n, n + 1]) { const c = r.items[Math.min(i, r.items.length - 1)]; if (i < r.items.length) g.drawImage(art.tileSprite(c), s.x, s.y - TILE.top + (i - n - f) * -(h + 6)); }
    g.restore();
    art.strip(g, s.label, s.x, s.y + h, w, TILE.label, {});
  }

  drawCommon(g, t) {
    for (const r of this.rings) { g.globalAlpha = 1 - r.p; g.strokeStyle = r.color; g.lineWidth = lerp(16, 2, r.p); const q = lerp(TILE.w * 0.5, r.size, r.p); g.strokeRect(r.x - q, r.y - q * 1.15, q * 2, q * 2.3); g.globalAlpha = 1; }
    for (const s of this.slots) if (s.fly) { const c = art.cardSprite(s.who); g.save(); g.translate(s.fly.x, s.fly.y); g.scale(s.fly.k, s.fly.k); g.drawImage(c, -CARD.w / 2, -CARD.top - CARD.h / 2); g.restore(); }
    for (const w of this.words) art.shout(g, w.text, w.x, w.y, w.h, { fill: w.color, k: w.k, a: w.a, rot: w.rot, u: 54 });
    if (this.note) art.prompt(g, this.note.text, this.note.cx, this.note.y, this.note.h, t, { pressed: this.note.id && this.s.press === this.note.id, calm: this.s.calm, max: this.note.max || 404 });
    const dt = t - this.last; this.last = t;
    this.fx.draw(g, dt);
    art.masthead(g, APP.title, this.handle);
    if (this.tag) art.strip(g, this.tag, 602, 159, 100, 31, { bg: INK, fg: BONE, cap: 0.55, max: 54 });
    if (this.flash > 0.01) { g.globalAlpha = this.flash; g.fillStyle = this.flashColor; g.fillRect(-30, -30, W + 60, H + 60); g.globalAlpha = 1; }
  }
}

/** Fast, then agonisingly slow: how far along the strip we are at time p. */
const FAILS = ['PFFT', 'NOPE', 'MISS', 'OOPS', 'WHIFF'];
const spinCurve = (p) => 1 - Math.pow(1 - p, 3.4);
const HURRY = 1150; // how long the deck waits for a tap in the middle of the game

// ---- game one: beat the villain -----------------------------------------------------

export class VillainMatch extends Match {
  constructor(stage, line, opt) {
    super(stage, opt);
    this.mode = 'villain';
    const v = ready(line.cast.villains), h = ready(line.cast.heroes);
    this.villains = v; this.deck = shuffle(h); this.pool = h; this.today = line.today && line.today.villain === v[0] && line.today.deck.every((c) => h.includes(c)) ? line.today : null;
    if (this.today) this.deck = this.today.deck; // everybody rolls the same ones, in the same order
    this.villain = v[0]; this.everyone = (opt.roster || h).filter((c) => c.role === 'hero');
    this.record = opt.record || { beaten: {}, streak: 0, high: 0, fights: 0, attempt: () => 1 }; this.total = (opt.roster || v).filter((c) => c.role === 'villain').length;
    this.revenge = !!line.revenge && line.revenge === this.villain.id; // they won last time
    this.known = !!line.known; this.attempt = this.today ? this.record.today(this.today.day).tries + 1 : this.record.attempt(this.villain.id);
    if (this.today) this.tag = this.attempt === 1 ? 'FIRST TRY' : `TRY ${this.attempt}`;
    const scary = v.slice(0, 8).sort((a, b) => b.threat - a.threat);
    this.hook = hook({ boss: scary[Math.floor(Math.random() * Math.min(2, scary.length))].label, villain: this.villain.label, try: this.attempt }, this.known, this.today);
    this.rolls = 0; this.rerolls = REROLLS;
    this.slots = makeSlots(VILLAIN_SLOTS, VILLAIN_AT);
    this.panel = { ...DOCK }; this.intro = null; this.vr = null; this.show = 0; this.name = 0; this.threat = null; this.reel = null; this.card = null; this.idle = 0;
    this.hp = 1; this.ghost = 1; this.power = null; this.fall = null; this.vdy = 0; this.vdx = 0; this.vflash = 0; this.vk = 1; this.mad = 0; this.attacks = []; this.marks = []; this.beam = null; this.arrive = null; this.rank = null; this.odds = null; this.teams = []; this.banner = null; this.gasp = null; this.hint = null; this.itch = 0; this.party = null;
  }

  async run() {
    await this.meetVillain();
    music.play('play', 0);
    await this.dealIn(this.slots);
    this.tally();
    let first = true;
    while (this.slots.some((s) => !s.who)) {
      const left = this.slots.filter((s) => !s.who).length;
      this.tag = `${8 - left} OF 7`;
      await this.askRoll(first ? 'TAP TO ROLL' : left === 1 ? 'LAST ONE' : 'ROLL AGAIN', first);
      let who = await this.spin(first ? 2100 : left === 1 ? 2400 : 1450 - (7 - left) * 70); // it speeds up, until the last one
      first = false;
      for (;;) {
        const pick = await this.askSlot(who);
        if (pick !== 'reroll') {
          const slot = this.slots.find((s) => s.id === pick);
          slot.who = who; slot.value = statOf(who, slot.id);
          const from = { x: this.card.x, y: this.card.y, k: this.card.k };
          this.card = null; this.rank = null; this.live = false; this.prompt(null);
          await this.slam(slot, from);
          if (left === 2) music.play('last'); else music.level(8 - left);
          await this.after(slot);
          break;
        }
        this.rerolls--; haptic(14); sfx.whoosh(1);
        const old = this.card; this.rank = null; this.live = false; this.prompt(null);
        await this.s.tween(200, (e) => { old.x = 360 + e * 420; old.rot = e * 0.7; old.a = 1 - e; }, ease.in);
        this.card = null;
        who = await this.spin(1650);
      }
      await this.s.wait(240);
    }
    this.tag = '';
    return this.finale();
  }

  async meetVillain() {
    this.intro = new Entrance(this);
    await this.intro.run();
    this.intro = null;
  }

  /** The hero's own move goes off where they land. */
  async slam(slot, from) {
    const m = mid(slot), who = slot.who;
    if (!this.s.calm) quietly(this.s.wait(190).then(() => { const k = { who, x: m.x, y: m.y, p: 0 }; this.marks.push(k); sfx.move(who.sig, who.id, 0.42); return this.s.tween(560, (e) => { k.p = e; }, ease.linear).then(() => { this.marks = this.marks.filter((q) => q !== k); }); }));
    await super.slam(slot, from);
  }

  comment(v) { return shoutFor(v); }

  // ---- what the viewers follow: the odds, the player's face, and who belongs together ----

  get placed() { return this.slots.filter((q) => q.who); }

  /** Everything that happens because of the hero who just landed. */
  async after(slot) {
    const { s } = this, v = slot.value;
    if (!s.calm && (v >= 95 || v < 20)) await this.react(v);
    for (const team of teamUps(this.placed.map((q) => q.who))) if (!this.teams.includes(team)) { this.teams.push(team); await this.teamUp(team, false); }
    this.tally();
  }

  /** The chance of winning from here, worked out by playing the rest a few hundred times. */
  tally() {
    const { s } = this, open = this.slots.filter((q) => !q.who).map((q) => q.id), picks = this.placed.map((q) => ({ who: q.who, value: q.value }));
    if (!open.length) { this.odds = null; return; } // the last word belongs to the final bell
    const n = chance({ heroes: this.everyone, picks, open, rerolls: this.rerolls, threat: this.villain.threat }), was = this.odds;
    const from = was ? was.n : 0, by = was ? n - was.n : 0, o = this.odds = { n, shown: from, by, k: was ? 1 : 0, flash: 0 };
    if (was && Math.abs(by) >= 4) { sfx.odds(by > 0); if (Math.abs(by) >= 12) { s.bump(9); haptic(24); } }
    quietly(s.tween(was ? 520 : 420, (e) => { o.shown = Math.round(lerp(from, n, clamp(e))); o.k = was ? 1 + Math.sin(clamp(e) * Math.PI) * 0.22 : e; o.flash = 1 - clamp(e); }, was ? ease.out : ease.back));
  }

  /** The camera jumps in on the player when something wonderful or terrible happens. */
  async react(v) {
    const { s } = this, good = v >= 95, gasp = this.gasp = { a: 0 };
    if (good) { sfx.ooh(); haptic([20, 30, 50]); } else { sfx.scratch(); music.hold(true); haptic([60, 40, 60]); }
    s.lens = (g, t, paint) => { // on the camera picture only, so the game itself stays readable
      paint(g, t); if (!gasp.a) return;
      if (good) { g.globalAlpha = gasp.a * 0.9; g.drawImage(art.flood(YELLOW), -40, -40, W + 80, H + 80); focus(g, t, gasp.a * 0.7, { cy: 560, rx: 300, ry: 420, dark: YELLOW }); }
      else { g.globalCompositeOperation = 'saturation'; g.globalAlpha = gasp.a; g.fillStyle = '#808080'; g.fillRect(-90, -90, W + 180, H + 180); g.globalCompositeOperation = 'source-over'; g.globalAlpha = gasp.a * 0.85; g.drawImage(art.flood(INK), -40, -40, W + 80, H + 80); }
      g.globalAlpha = 1;
    };
    await s.tween(110, (e) => { s.push = 0.26 * e; gasp.a = e; }, ease.out);
    await s.tween(good ? 480 : 640, (e) => { s.push = 0.26 + 0.05 * e; }, ease.linear);
    music.hold(false);
    await s.tween(190, (e) => { s.push = 0.31 * (1 - e); gasp.a = 1 - e; });
    s.push = 0; s.lens = null; this.gasp = null;
  }

  /** The team lights up, and so does the scoreboard. */
  async teamUp(team, final) {
    const { s } = this, who = this.placed.filter((q) => team.ids.includes(q.who.id)), b = this.banner = { team, k: 0, a: 1, who, final };
    sfx.team(); haptic([30, 30, 70]);
    for (const q of who) quietly(s.tween(420, (e) => { q.k = 1 + Math.sin(e * Math.PI) * 0.16; }));
    await s.tween(200, (e) => { b.k = e; }, ease.back); s.bump(14);
    await s.wait(final ? 420 : 760);
    await s.tween(170, (e) => { b.a = 1 - e; }); this.banner = null;
  }

  /** Friends go in together at the final bell, for the last few points. */
  async friends() {
    const { s } = this, to = { x: this.panel.x + this.panel.w / 2, y: this.panel.y + 60 }, ms = 760, fly = ms * TRAVEL;
    for (const team of this.teams) {
      const who = this.placed.filter((q) => team.ids.includes(q.who.id)), before = this.power, hp0 = this.hp;
      const shown = this.teamUp(team, true); quietly(shown);
      await s.wait(260); await s.wait(music.beat(fly) - fly);
      for (const q of who) {
        sfx.move(q.who.sig, q.who.id, 0.5); if (s.calm) continue;
        const hit = { who: q.who, from: mid(q), to: { x: to.x + rnd(-40, 40), y: to.y + rnd(-30, 40) }, p: 0, weak: false, r: 130, text: q === who[0] ? `${team.name}!` : '', big: 1.35 };
        this.attacks.push(hit); quietly(s.tween(ms, (e) => { hit.p = e; }, ease.linear).then(() => { this.attacks = this.attacks.filter((z) => z !== hit); }));
      }
      await s.wait(fly);
      const after = Math.min(99, before + TEAM_BONUS), hp1 = clamp(1 - after / this.villain.threat);
      sfx.punch(1, 99); haptic(40); s.bump(26); this.hp = hp1; this.pop(team.color, 0.4, 260);
      await s.tween(420, (e) => { this.power = Math.round(lerp(before, after, clamp(e * 2))); this.powerK = 1 + (1 - e) * 0.4; this.vflash = 1 - clamp(e * 2.4); this.vdy = (1 - e) * 16; this.ghost = lerp(hp0, hp1, clamp(e * 1.4 - 0.4)); });
      this.power = after; this.ghost = hp1;
      await shown;
    }
  }

  async askRoll(text, first) {
    this.idle = 1; this.live = false;
    this.prompt(text, 360, 264, first ? 68 : 58, { id: 'roll' });
    // The deck gets impatient and deals by itself, so the video keeps moving. The first and the last roll wait for the player.
    if (!first && text !== 'LAST ONE' && !this.s.calm) { const roll = this.rolls; quietly(this.s.tween(HURRY, (e) => { this.itch = this.rolls === roll && this.idle ? e : 0; }, ease.in).then(() => { this.itch = 0; if (this.idle && this.rolls === roll && this.s.answer) this.s.answer('roll'); })); }
    await this.s.choose([{ id: 'roll', x: 0, y: 0, w: W, h: H, label: text === 'LAST ONE' ? 'Roll the last hero' : 'Roll a hero' }]);
    this.prompt(null); this.idle = 0; sfx.tap(); haptic(10);
  }

  next() { const c = this.deck[this.rolls % this.deck.length]; this.rolls++; return c; }

  async spin(ms) {
    const s = this.s, who = this.next(), placed = new Set(this.slots.filter((q) => q.who).map((q) => q.who.id));
    const others = shuffle((this.pool || this.deck).filter((c) => c !== who && !placed.has(c.id))), stars = others.slice().sort((a, b) => b.stats.power - a.stats.power).slice(0, 6);
    const n = s.calm ? 4 : ms > 2200 ? 25 : 20, items = Array.from({ length: n + 3 }, (_, i) => others[i % others.length]);
    items[n] = who; items[n + 1] = stars[Math.floor(Math.random() * stars.length)] || others[0]; // the one that got away
    const over = s.calm ? 0 : (Math.random() < 0.6 ? 1 : -1) * (0.12 + Math.random() * 0.34);
    this.reel = { items, pos: 0, a: 1, v: 0 };
    let tick = 0, prev = 0;
    await s.tween(s.calm ? 700 : ms, (e, p) => {
      const pos = (n + over) * spinCurve(p);
      this.reel.v = pos - prev; prev = pos; this.reel.pos = pos;
      const k = Math.floor(pos + 0.5); if (k !== tick) { tick = k; sfx.tick(p); if (p > 0.55) haptic(5); }
    }, ease.linear);
    if (!s.calm) await s.wait(110);
    const at = this.reel.pos;
    await s.tween(130, (e) => { this.reel.pos = lerp(at, n, e); this.reel.v = 0; }, ease.out);
    const tier = rarity(who), [, name, color] = RARITY[tier], r = this.reel;
    if (!s.calm) { // a column of light says how good it is before the card does
      this.beam = { color, tier, p: 0 }; sfx.rarity(tier); haptic(tier ? 14 : [20, 30, 40]);
      quietly(s.tween(tier ? 520 : 900, (e) => { this.beam.p = e; }, ease.linear).then(() => { this.beam = null; }));
      quietly(s.tween(180, (e) => { r.a = 1 - e * 0.75; }));
      await s.wait(tier === 0 ? 430 : 210);
      if (tier === 0) { quietly(s.tween(70, (e) => { s.push = 0.09 * e; }).then(() => s.tween(360, (e) => { s.push = 0.09 * (1 - e); }))); }
    }
    sfx.land(); haptic(20); s.bump(tier ? 6 : 18);
    this.card = { who, tier, x: 360, y: 290, k: 0.5, rot: 0, a: 1 };
    this.rank = { name, color, k: 0 }; quietly(s.wait(170).then(() => s.tween(220, (e) => { if (this.rank) this.rank.k = e; }, ease.back)));
    this.ring(360, 290, art.mix(color, BONE, 0.3), 230);
    if (!s.calm) { this.arrive = { who, p: 0 }; quietly(s.tween(760, (e) => { if (this.arrive) this.arrive.p = e; }, ease.linear).then(() => { this.arrive = null; })); }
    sfx.move(who.sig, who.id, 0.8); quietly(s.wait(330).then(() => sfx.motif(who.id)));
    await s.tween(280, (e, p) => { this.card.k = lerp(0.52, 0.94, e); r.a = Math.min(r.a, 1 - clamp(p * 2.2)); }, ease.back);
    this.reel = null;
    return who;
  }

  async askSlot(who) {
    this.live = true;
    const here = this.placed.map((q) => q.who), team = teamUps([...here, who]).find((t) => t.ids.includes(who.id) && !this.teams.includes(t));
    this.hint = team ? { team, who: this.placed.filter((q) => team.ids.includes(q.who.id)) } : null;
    const can = this.rerolls > 0;
    this.prompt('TAP A STAT', can ? 278 : 360, 398, 46, { max: 250, small: true });
    const open = this.slots.filter((s) => !s.who).map((s) => ({ id: s.id, x: s.x - 8, y: s.y - 8, w: TILE.w + 16, h: TILE.h + TILE.label + 16, label: `Put ${who.name} in ${s.id}` }));
    if (can) open.push({ id: 'reroll', x: 396, y: 384, w: 172, h: 100, label: `Reroll, ${this.rerolls} left` });
    const pick = await this.s.choose(open);
    this.hint = null;
    return pick;
  }

  async finale() {
    const s = this.s;
    this.head = { text: 'FINAL BELL', k: 2, a: 0 };
    music.stop(); sfx.bell(2, 0.26); haptic(30);
    await s.tween(220, (e) => { this.head.k = lerp(2, 1, e); this.head.a = e; this.dim = e * 0.26; }, ease.in);
    s.bump(8);
    await s.wait(620);
    await s.tween(150, (e) => { this.head.a = 1 - e; }); this.head = null;
    // Weakest first, strongest last: the last punch decides it.
    const order = this.slots.slice().sort((a, b) => a.value - b.value);
    let sum = 0; this.power = 0; this.powerAt = 0; sfx.land(); music.play('bell');
    s.tween(240, (e) => { this.powerK = lerp(1.7, 1, e); }, ease.back).catch(() => {});
    await s.wait(260);
    for (let i = 0; i < order.length; i++) {
      const slot = order[i], last = i === order.length - 1, weak = slot.value < 40, ms = weak ? 640 : 720;
      if (last) { sfx.heart(); s.tween(900, (e) => { this.zoom = e; }).catch(() => {}); await s.wait(430); sfx.heart(); await s.wait(520); this.zoom = 0; }
      const fly = ms * TRAVEL; await s.wait(music.beat(fly) - fly); // every hit lands on the beat
      slot.num = slot.value; slot.numk = 1.6;
      s.tween(200, (e) => { slot.numk = lerp(1.7, 1, e); slot.k = lerp(1.16, 1, e); }, ease.back).catch(() => {});
      const to = { x: this.panel.x + this.panel.w / 2, y: this.panel.y + 60 };
      const hit = { who: slot.who, from: mid(slot), to, p: 0, weak, r: 90 + slot.value * 0.8, text: weak ? FAILS[i % FAILS.length] : WORD[slot.who.sig] };
      if (!s.calm) { this.attacks.push(hit); quietly(s.tween(ms, (e) => { hit.p = e; }, ease.linear).then(() => { this.attacks = this.attacks.filter((q) => q !== hit); })); }
      if (weak) sfx.fizzle(); else sfx.move(slot.who.sig, slot.who.id, last ? 1 : 0.8);
      await s.wait(ms * TRAVEL);
      const before = this.power, hp0 = this.hp;
      sum += slot.value;
      const after = last ? average(order.map((q) => q.value)) : Math.round(sum / 7);
      const hp1 = clamp(1 - after / this.villain.threat);
      if (!weak) { sfx.punch(i / 6, slot.value); this.vflash = 1; this.ring(to.x, to.y, slot.value >= 85 ? YELLOW : BONE, 130); } haptic(last ? 45 : 16); s.bump(weak ? 3 : last ? 24 : 6 + slot.value / 9);
      this.hp = hp1;
      const hold = last ? 520 : i < 2 ? 330 : 190;
      await s.tween(hold, (e) => { this.power = Math.round(lerp(before, after, clamp(e * 1.6))); this.powerK = 1 + (1 - e) * 0.22; this.vflash = weak ? 0 : 1 - clamp(e * 2.4); this.vdy = weak ? 0 : (1 - e) * 14; this.ghost = lerp(hp0, hp1, clamp(e * 1.4 - 0.4)); });
      this.power = after; this.ghost = hp1;
    }
    await this.friends();
    // The two numbers meet, face to face, and everyone holds their breath.
    music.stop(); sfx.riser(0.7);
    await s.tween(460, (e) => { this.powerAt = e; }, ease.inOut);
    sfx.slam(0.6); haptic(24); s.bump(9);
    await s.wait(380);
    const power = powerOf(order), win = beats(power, this.villain.threat);
    const best = order[order.length - 1], worst = order[0];
    const could = bestLineUp(order.map((q) => q.who)), facts = { villain: this.villain.label, mvp: best.who.label, worst: worst.who.label, power, threat: this.villain.threat, best: could.power, n: new Set([...Object.keys(this.record.beaten), this.villain.id]).size, all: this.total, try: this.attempt };
    if (this.today) facts.best = this.today.best;
    const kind = this.today ? (win ? 'dailywin' : 'dailylose') : win ? (power - this.villain.threat < 2 ? 'close' : 'win') : could.power >= this.villain.threat ? 'lose' : 'hopeless', ask = ending(kind, facts);
    const result = { mode: 'villain', win, power, threat: this.villain.threat, name: this.villain.label, id: this.villain.id, day: this.today ? this.today.day : '', kind, facts: { ...facts, villain: this.villain.name, mvp: best.who.name, worst: worst.who.name } };
    // The closest finishes get their own line.
    const gap = power - this.villain.threat, close = gap === 0 ? 'BY A HAIR.' : gap === -1 ? 'ONE. POINT.' : '';
    if (win) {
      this.hp = 0; this.ghost = 0;
      const { beaten, streak, high, fights } = this.record;
      const news = this.today ? (power >= this.today.best ? 'PERFECT SCORE' : `BEST POSSIBLE: ${this.today.best}`) : this.attempt > 2 && !beaten[this.villain.id] ? `IT ONLY TOOK ${this.attempt} TRIES` : power === could.power ? 'PERFECT LINE-UP' : this.revenge ? 'REVENGE' : fights > 3 && power > high ? `NEW BEST: ${power}` : streak > 1 ? `${streak + 1} WINS IN A ROW` : beaten[this.villain.id] ? 'BEATEN AGAIN' : `VILLAIN ${facts.n} OF ${facts.all} DOWN`;
      this.party = new Victory(this, { best, power, text: close || this.villain.win, news, ask });
      await this.party.run();
      return result;
    }
    this.fall = new Defeat(this, { worst, power, text: close || this.villain.lose, could, ask });
    await this.fall.run();
    return result;
  }

  draw(g, t) {
    const s = this.s, p = this.party, fall = this.fall;
    if (this.dim) { g.fillStyle = `rgba(20,17,15,${this.dim})`; g.fillRect(-30, -30, W + 60, H + 60); }
    if (this.intro) this.intro.behind(g, t);
    if (p) p.behind(g, t);
    if (fall) fall.behind(g, t);
    for (const q of this.painted) if (q.a > 0) this.drawTile(g, q, t);
    if (!fall && (!p || !p.gone)) this.drawVillain(g, t);
    // the reel window
    if (this.idle) this.drawDeck(g, t);
    if (this.reel) this.drawReel(g);
    if (this.beam) this.drawBeam(g);
    if (this.card && this.card.tier === 0 && !s.calm) { g.save(); g.globalAlpha = 0.75 * this.card.a; g.translate(this.card.x, 286); g.rotate(t * 0.5); put(g, rays('#FFD65A'), 0, 0, 290); g.restore(); }
    if (this.card) { const c = this.card; g.save(); g.globalAlpha = c.a; g.translate(c.x, c.y); g.rotate(c.rot + (s.calm ? 0 : Math.sin(t * 2.4) * 0.008)); g.scale(c.k, c.k); g.fillStyle = 'rgba(20,17,15,.4)'; g.fillRect(-CARD.w / 2 + 5, -CARD.h / 2 + 8, CARD.w, CARD.h); g.drawImage(art.cardSprite(c.who), -CARD.w / 2, -CARD.top - CARD.h / 2); g.restore(); }
    if (this.hint) this.drawHint(g, t);
    if (this.odds) this.drawOdds(g, t);
    if (this.arrive) land(g, this.arrive.who, this.arrive.p, t, 360, 296, 190);
    if (this.rank && this.rank.k) art.line(g, this.rank.name, 262, 178, 38, { bg: this.rank.color, fg: INK, k: this.rank.k, max: 210 });
    for (const k of this.marks) land(g, k.who, k.p, t, k.x, k.y, 96);
    if (this.live && this.rerolls > 0) this.drawReroll(g);
    for (const q of this.attacks) attack(g, q, t);
    if (this.banner) this.drawBanner(g, t);
    if (this.head) {
      const q = this.head, y = q.y || 250, h = q.h || 66, a = q.a * (this.docked || q.now ? 1 : this.show);
      art.shout(g, q.text, 360, y, h, { w: q.w || 390, k: q.k, a, fill: q.fill || BONE });
      if (q.sub) art.line(g, q.sub, 360, y + h + 13, 40, { bg: INK, fg: BONE, k: a, max: 480 });
    }
    if (this.intro) this.intro.front(g, t);
    if (p) p.front(g, t);
    if (fall) fall.front(g, t);
    this.drawCommon(g, t);
  }

  drawVillain(g, t) {
    if (!this.show) return;
    const v = this.villain, r = this.panel, calm = this.s.calm;
    g.save(); g.globalAlpha = this.show;
    if (this.vr) {
      const { items, pos } = this.vr, n = Math.floor(pos), f = pos - n, step = r.h + r.over + 20;
      g.beginPath(); g.rect(r.x, r.y - r.over, r.w, r.h + r.over + 70); g.clip();
      for (const i of [n - 1, n, n + 1]) { const c = items[i]; if (!c) continue; const q = { ...r, y: r.y + (i - n - f) * step * -1 }; art.villainPanel(g, c, q, { breathe: false }); art.nameBar(g, c, q.x, q.y + q.h + 4, q.w, 62); }
      g.restore();
      g.fillStyle = YELLOW; const y = r.y + r.h / 2;
      for (const x of [r.x - 8, r.x + r.w + 8]) { const d = x < 360 ? 1 : -1; g.beginPath(); g.moveTo(x - d * 26, y - 22); g.lineTo(x, y); g.lineTo(x - d * 26, y + 22); g.fill(); }
      return;
    }
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, k = this.vk;
    g.translate(cx + this.vdx, cy); g.scale(k, k); g.translate(-cx, -cy);
    art.villainPanel(g, v, r, { t, flash: this.vflash, dy: this.vdy, breathe: !calm, mad: this.mad ? 0.5 + 0.5 * Math.sin(t * 9) : 0 });
    g.restore();
    const d = this.docked || 0, bw = lerp(r.w, BAR.w, d), by = r.y + r.h + 4;
    if (this.name) art.nameBar(g, v, r.x, by, bw, lerp(62, BAR.h, d), { hp: this.hp, ghost: this.ghost, k: this.name });
    if (this.threat != null) {
      const x = lerp(404, 409, d), y = lerp(r.y + r.h - 176, 770, d);
      if (d < 0.02) { g.fillStyle = 'rgba(20,17,15,.55)'; g.fillRect(x - 12, y - 12, 208, 178); }
      art.score(g, 'THREAT', this.threat, x, y, lerp(184, 154, d), { fill: BONE, bg: v.color, fg: art.readable(v.color), k: this.threatK || 1 });
    }
    if (this.power != null) { const p = this.powerAt; art.score(g, 'YOUR POWER', this.power, lerp(245, 409, p), lerp(204, 594, p) - Math.sin(p * Math.PI) * 40, lerp(230, 154, p), { fill: YELLOW, bg: YELLOW, fg: INK, k: this.powerK || 1, h: lerp(146, 118, p) }); }
  }

  drawDeck(g, t) {
    for (const [i, x] of [[0, 222], [2, 498], [1, 360]]) { const k = i === 1 ? 1.12 : 0.92, b = this.s.calm ? 0 : Math.sin(t * 2.6 + i) * 4, j = this.itch * 7; g.save(); g.translate(x + Math.sin(t * 61 + i * 2) * j, 292 + b + Math.cos(t * 53 + i) * j); g.rotate((i - 1) * 0.07 + Math.sin(t * 47 + i) * j * 0.006); g.scale(k, k); g.drawImage(art.cardBack(), -TILE.w / 2, -TILE.h / 2); g.restore(); }
  }

  drawOdds(g, t) {
    const o = this.odds, n = o.shown, c = n >= 60 ? '#5BE38B' : n >= 35 ? YELLOW : n >= 15 ? '#FF9A2E' : '#FF5A43', shiver = Math.abs(o.by) >= 12 && o.flash > 0.02 ? Math.sin(t * 60) * 4 * o.flash : 0;
    art.score(g, 'WIN CHANCE', `${n}%`, 409 + shiver, 606, 154, { fill: c, bg: INK, fg: BONE, k: Math.max(0.01, o.k), h: 92 });
    if (o.by && o.flash > 0.02) art.shout(g, `${o.by > 0 ? '+' : '-'}${Math.abs(o.by)}`, 486, 560 - (1 - o.flash) * 22, 46, { fill: o.by > 0 ? '#5BE38B' : '#FF5A43', u: 60, a: clamp(o.flash * 2.4), ew: 6 });
  }

  drawBanner(g, t) {
    const { team, k, a, who, final } = this.banner, y = 262;
    g.save(); g.globalAlpha = a;
    if (!this.s.calm) for (let i = 1; i < who.length; i++) { const p = mid(who[i - 1]), q = mid(who[i]); bolt(g, p.x, p.y, q.x, q.y, { color: team.color, w: 9, seed: Math.floor(t * 24) + i * 7, jag: 0.12, forks: 1 }); }
    for (const q of who) { g.strokeStyle = team.color; g.lineWidth = 7 + Math.sin(t * 24) * 3; g.strokeRect(q.x, q.y, TILE.w, TILE.h); }
    g.restore();
    if (final) { art.line(g, `${team.name} +${TEAM_BONUS}`, 360, 388, 46, { bg: team.color, fg: INK, k: k * a, max: 396 }); return; } // under the score, clear of the eyes
    art.line(g, 'TEAM-UP', 360, y - 34, 34, { bg: INK, fg: team.color, k: k * a, max: 200 });
    art.shout(g, team.name, 360, y + 4, 62, { w: 392, max: 84, fill: team.color, k: lerp(1.6, 1, clamp(k)), a: clamp(k * 2) * a, ew: 8, rot: -0.03 });
    art.line(g, `+${TEAM_BONUS} POWER`, 360, y + 78, 40, { bg: team.color, fg: INK, k: k * a, max: 240 });
  }

  /** This hero would complete a team: the ones already in place wave them over. */
  drawHint(g, t) {
    const { team, who } = this.hint, b = 0.5 + 0.5 * Math.sin(t * 7);
    for (const q of who) { g.strokeStyle = team.color; g.lineWidth = 5 + b * 5; g.strokeRect(q.x, q.y, TILE.w, TILE.h); }
    art.line(g, `+${TEAM_BONUS} ${team.name}`, 462, 178, 38, { bg: INK, fg: team.color, k: 1 + b * 0.05, max: 196 });
  }

  /** Light pouring down where the card is about to be. */
  drawBeam(g) {
    const { color, tier, p } = this.beam, a = Math.sin(clamp(p) * Math.PI), w = (tier ? 90 : 150) * (0.4 + 0.6 * ease.out(clamp(p * 2.4)));
    g.globalCompositeOperation = 'lighter';
    for (const [k, m] of [[1, 0.5], [0.55, 0.6], [0.2, 0.9]]) { const q = g.createLinearGradient(0, -40, 0, 560); q.addColorStop(0, art.alpha(k < 0.3 ? '#FFFFFF' : color, 0.95)); q.addColorStop(0.62, art.alpha(k < 0.3 ? '#FFFFFF' : color, 0.6)); q.addColorStop(1, art.alpha(color, 0)); g.globalAlpha = a * m; g.fillStyle = q; g.beginPath(); g.moveTo(360 - w * k * 0.55, -40); g.lineTo(360 + w * k * 0.55, -40); g.lineTo(360 + w * k, 560); g.lineTo(360 - w * k, 560); g.fill(); }
    g.globalAlpha = a; put(g, glow(color), 360, 290, tier ? 170 : 280); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  }

  drawReel(g) {
    const r = this.reel, x0 = 157, x1 = 563, cy = 290;
    g.save(); g.globalAlpha = r.a;
    g.beginPath(); g.rect(x0, 176, x1 - x0, 232); g.clip();
    g.fillStyle = 'rgba(20,17,15,.55)'; g.fillRect(x0, 200, x1 - x0, 182);
    const n = Math.floor(r.pos + 0.5), blur = clamp(Math.abs(r.v) * 1.7);
    for (const i of [n - 2, n + 2, n - 1, n + 1, n]) {
      const c = r.items[i]; if (!c) continue;
      const d = i - r.pos, near = clamp(1 - Math.abs(d)), k = 0.9 + near * 0.3, x = 360 + d * 146;
      const sp = art.tileSprite(c);
      g.save(); g.translate(x, cy); g.scale(k * (1 + blur * 0.35), k);
      g.globalAlpha = r.a * (blur > 0.45 ? 0.6 : 1);
      g.drawImage(sp, -TILE.w / 2, -TILE.h / 2 - TILE.top);
      if (blur > 0.45) { g.globalAlpha = r.a * 0.35; g.drawImage(sp, -TILE.w / 2 + 34, -TILE.h / 2 - TILE.top); g.drawImage(sp, -TILE.w / 2 - 34, -TILE.h / 2 - TILE.top); }
      if (near < 0.98) { g.globalAlpha = r.a * 0.5 * (1 - near); g.fillStyle = INK; g.fillRect(-TILE.w / 2, -TILE.h / 2, TILE.w, TILE.h); }
      g.restore();
    }
    g.fillStyle = BONE; g.fillRect(x0, 196, x1 - x0, 4); g.fillRect(x0, 382, x1 - x0, 4);
    g.fillStyle = YELLOW;
    g.beginPath(); g.moveTo(342, 180); g.lineTo(378, 180); g.lineTo(360, 206); g.fill();
    g.beginPath(); g.moveTo(342, 404); g.lineTo(378, 404); g.lineTo(360, 376); g.fill();
    g.restore();
  }

  drawReroll(g) {
    const x = 404, y = 398, w = 160, h = 46, k = this.s.press === 'reroll' ? 0.94 : 1;
    g.save(); g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2);
    g.fillStyle = INK; g.fillRect(0, 0, w, h); g.strokeStyle = BONE; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
    g.lineWidth = 4; g.beginPath(); g.arc(25, 23, 9.5, -0.5, 4.1); g.stroke(); g.fillStyle = BONE; g.beginPath(); g.moveTo(27, 9); g.lineTo(41, 14); g.lineTo(30, 24); g.fill();
    art.lettering(g, `${this.rerolls} REROLL${this.rerolls > 1 ? 'S' : ''}`, 48, 13, 20, { w: 100, fill: BONE, track: 3 });
    g.restore();
  }
}

// ---- game two: build a character ---------------------------------------------------------

export class BuildMatch extends Match {
  constructor(stage, line, opt) {
    super(stage, opt);
    this.mode = 'build';
    this.pool = ready([...line.cast.heroes, ...line.cast.villains]);
    this.roster = opt.roster;
    this.slots = makeSlots(BUILD_SLOTS, BUILD_AT);
    this.done = null;
  }

  async run() {
    const s = this.s;
    sfx.bell(1);
    await this.dealIn(this.slots);
    await s.wait(200);
    let shown = null;
    for (let round = 1; round <= 12; round++) {
      const open = this.slots.filter((q) => !q.locked), last = open.length === 1;
      this.tag = `${round} OF 12`;
      this.prompt(null);
      shown = deal(open.map((q) => q.id), this.pool, this.slots.filter((q) => q.locked).map((q) => q.who), shown);
      await this.shuffleAll(open, shown, last ? 2100 : Math.max(620, 1050 - round * 38), last);
      for (const q of open) { q.who = shown[q.id]; q.value = statOf(q.who, q.id); }
      let slot = open[0];
      if (!last) {
        for (const q of open) q.live = true;
        this.prompt(round === 1 ? 'TAP ONE TO LOCK' : round === 11 ? 'PICK ONE. LOSE ONE.' : 'LOCK ONE', 290, 954, 56, { max: 500 });
        const id = await s.choose(open.map((q) => ({ id: q.id, x: q.x - 5, y: q.y - 6, w: TILE.w + 10, h: TILE.h + TILE.label + 10, label: `Lock ${q.who.name} as ${q.id}` })));
        slot = open.find((q) => q.id === id);
      }
      this.prompt(null);
      for (const q of open) { q.live = false; if (q !== slot) q.who = null; }
      await this.slam(slot);
      await s.wait(last ? 500 : 130);
    }
    this.tag = '';
    return this.finale();
  }

  async shuffleAll(open, shown, ms, last) {
    const s = this.s;
    if (s.calm) { sfx.whoosh(); await s.wait(260); return; }
    await Promise.all(open.map(async (q, i) => {
      const n = last ? 15 : 6 + i, items = Array.from({ length: n }, () => this.pool[Math.floor(Math.random() * this.pool.length)]);
      items.push(shown[q.id]);
      q.reel = { items, pos: 0 };
      let tick = 0;
      await s.tween(ms + i * 58, (e, p) => { q.reel.pos = n * (last ? spinCurve(p) : ease.outQuart(p)); const k = Math.floor(q.reel.pos + 0.5); if (k !== tick) { tick = k; if (last || i === 0) sfx.tick(p); } }, ease.linear);
      q.reel = null; q.who = shown[q.id];
      sfx.note(i); if (i % 3 === 0) haptic(5);
      s.tween(170, (e) => { q.k = lerp(1.07, 1, e); }).catch(() => {});
    }));
  }

  async finale() {
    const s = this.s, picks = this.slots.map((q) => ({ who: q.who, value: q.value }));
    const overall = average(picks.map((p) => p.value)), villains = this.roster.filter((c) => c.role === 'villain').sort((a, b) => a.threat - b.threat);
    const beaten = villains.filter((v) => beats(overall, v.threat)).length, nemesis = villains.find((v) => !beats(overall, v.threat));
    this.head = 'FINAL BELL'; sfx.bell(2, 0.26); await s.wait(800);
    this.count = 0; let sum = 0;
    for (const [i, q] of this.slots.entries()) {
      sum += q.value; q.num = q.value; this.count = Math.round(sum / (i + 1)); this.countK = 1.18;
      sfx.punch(i / 11, q.value); haptic(8); s.bump(3);
      s.tween(170, (e) => { q.numk = lerp(1.7, 1, e); q.k = lerp(1.12, 1, e); this.countK = lerp(1.18, 1, e); }, ease.back).catch(() => {});
      await s.wait(i > 9 ? 330 : 170);
    }
    this.head = null; this.count = overall;
    sfx.riser(0.9); await s.wait(980);
    const good = overall >= 85;
    const d = this.done = { name: mashName(picks), tier: tier(overall), beaten, total: villains.length, nemesis, k: 3, a: 0, sub: 0, good };
    if (good) { sfx.win(); this.pop('#fff', 0.85, 380); this.fx.burst(150, [YELLOW, BONE, RED, '#58B2EC', '#4BB257'], 360, 780); } else { sfx.lose(); this.pop(RED, 0.6, 380); }
    haptic([30, 40, 90]); s.bump(24);
    await s.tween(230, (e) => { d.k = lerp(3, 1, e); d.a = clamp(e * 2); }, ease.in);
    await s.wait(700); sfx.slam(good ? 0.9 : 0.3);
    await s.tween(260, (e) => { d.sub = e; }, ease.back);
    return { mode: 'build', win: good, power: overall, name: d.name };
  }

  draw(g, t) {
    for (const q of this.painted) if (q.a > 0) this.drawTile(g, q, t);
    if (this.head) art.shout(g, this.head, 360, 672, 62, { w: 380 });
    if (this.count != null && !this.done) art.shout(g, String(this.count), 290, 948, 66, { fill: YELLOW, k: this.countK, u: 62, ew: 7 });
    if (this.done) {
      const d = this.done;
      art.line(g, 'INTRODUCING', 360, 612, 28, { bg: INK, fg: BONE, k: d.a, max: 200 });
      art.shout(g, d.name, 360, 647, 78, { w: 396, max: 96, fill: YELLOW, k: d.k, a: d.a, ew: 8, rot: -0.02 });
      if (d.sub) {
        art.line(g, d.beaten === d.total ? 'BEATS EVERY VILLAIN' : d.beaten ? `BEATS ${d.beaten} OF ${d.total} VILLAINS` : 'BEATS NOBODY', 360, 737, 32, { bg: BONE, fg: INK, k: d.sub, max: 396 });
        g.save(); g.translate(290, 981); g.scale(d.sub, d.sub);
        g.fillStyle = INK; g.fillRect(-276, -34, 552, 68); g.fillStyle = YELLOW; g.fillRect(-272, -30, 116, 60);
        art.lettering(g, String(this.count), -264, -22, 44, { w: 100, fill: INK, max: 74 });
        art.lettering(g, d.tier, -138, -20, 40, { w: 398, fill: BONE, max: 74 });
        g.restore();
      }
    }
    this.drawCommon(g, t);
  }
}

export { CANCELLED };
