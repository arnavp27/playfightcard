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
import { tiny, show, comet, shoot, TRICK } from './moves.js';
import { quietly, glow, rays, put, bolt, hash, flatTop } from './fx.js';
import { SLIM, WHEEL, LINE, FOE, CORNER, place, middle, foeAt, champion, bust, drawSpot, drawWheel, drawHero, drawBacks, drawBar, drawFoe, say } from './hud.js';
import { typeWidth } from './type.js';
import * as art from './art.js';

const { TILE, CARD } = art;
const COLS = [18, 157, 296, 435, 574];
const ROWS = [204, 391, 578, 765];
const LABEL = { 'x-gene': 'X-GENE' };
const label = (s) => LABEL[s] || s.toUpperCase();

// A frame around the player's face, open at the lower right.
const BUILD_AT = { strength: [0, 0], speed: [1, 0], durability: [2, 0], combat: [3, 0], power: [4, 0], magic: [0, 1], 'x-gene': [4, 1], regeneration: [0, 2], intelligence: [0, 3], leadership: [1, 3], weapons: [2, 3], technology: [3, 3] };

const mid = (s) => ({ x: s.x + TILE.w / 2, y: s.y + TILE.h / 2 });
const makeSlots = (names, at) => names.map((n, i) => ({ id: n, label: label(n), x: COLS[at[n][0]], y: ROWS[at[n][1]], i, who: null, value: 0, k: 1, a: 0, rot: 0, num: null, word: null, locked: false, dim: 0, reel: null }));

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

  say(text, x, y, color, h = 34, hold = 760) {
    const w = { text, x, y, color, h, k: 2.2, a: 0, rot: -0.09 };
    this.words.push(w);
    this.s.tween(170, (e) => { w.k = lerp(2.2, 1, e); w.a = e; }, ease.in).then(() => this.s.wait(hold)).then(() => this.s.tween(220, (e) => { w.a = 1 - e; w.y = y - e * 24; })).then(() => { this.words = this.words.filter((q) => q !== w); }).catch(() => {});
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
const spinCurve = (p) => 1 - Math.pow(1 - p, 3.4);
const HURRY = 600; // how long the deck waits for a tap in the middle of the game

// ---- game one: beat the villain -----------------------------------------------------
// The player's face is the show, so the middle stays empty (see js/hud.js), and only one thing happens at a time:
// a hero is rolled, a hero shows their power, the bar moves. Big effects are rare, and when one comes it gets the time to be looked at.

const seven = () => VILLAIN_SLOTS.map((n, i) => ({ id: n, stat: label(n), label: label(n), ...place(n), i, who: null, value: 0, k: 1, a: 0, rot: 0, dx: 0, dy: 0, num: null, tag: '', locked: false, dim: 0 }));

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
    this.slots = seven(); this.inside = flatTop(this.villain.cut); // a head cut off by its photo may not stick out of the frame
    this.show = 0;                                                  // the bar along the top: 0 not there, 1 there
    this.bar = { p: 0, label: 'WIN CHANCE', hot: 0, k: 1 }; this.foe = { flash: 0, dx: 0, dy: 0, k: 1, a: 1 };
    this.intro = null; this.head = null; this.reel = null; this.card = null; this.idle = 0; this.itch = 0; this.beam = null; this.rank = null; this.act = null; this.comets = []; this.champ = null;
    this.odds = null; this.power = null; this.powerK = 1; this.teams = []; this.banner = null; this.gasp = null; this.jumped = -9; this.hint = null; this.strip = null; this.party = null; this.fall = null;
  }

  async run() {
    this.intro = new Entrance(this);
    await this.intro.run();
    this.intro = null; this.tag = '';
    music.play('play', 0);
    await this.dealIn(this.slots);
    this.tally();
    let first = true;
    while (this.slots.some((s) => !s.who)) {
      const left = this.slots.filter((s) => !s.who).length;
      this.tag = `${8 - left} OF 7`;
      await this.askRoll(first ? 'TAP TO ROLL' : left === 1 ? 'LAST ONE' : 'ROLL AGAIN', first);
      let who = await this.spin(first ? 1500 : left === 1 ? 1900 : 920 - (7 - left) * 30); // it speeds up, until the last one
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
        await this.s.tween(200, (e) => { old.y = WHEEL.y - e * 260; old.rot = -e * 0.5; old.a = 1 - e; }, ease.in);
        this.card = null;
        who = await this.spin(1100);
      }
    }
    this.tag = '';
    return this.finale();
  }

  /** A hero lands in a spot and shows what they can do. Nothing else happens until they are done. */
  async slam(slot, from) {
    const { s } = this, m = middle(slot), who = slot.who, v = slot.value, q = v / 100, f = slot.fly = { ...from };
    await s.tween(300, (e) => { f.x = lerp(from.x, m.x, 1 - (1 - e) * (1 - e)); f.y = lerp(from.y, m.y, e * e); f.k = lerp(from.k, SLIM.w / WHEEL.card, e); }, ease.inOut); // along the top first, then down the side
    slot.fly = null; slot.locked = true;
    sfx.slam(0.5); haptic(q > 0.84 ? [18, 40, 18] : 22); s.bump(4);
    const said = shoutFor(v), tell = () => this.stamp(said, slot, q > 0.84 ? YELLOW : q < 0.42 ? '#FF6A55' : BONE, 390);
    if (s.calm) { tell(); await s.wait(780); return; }
    const act = this.act = { slot, who, p: 0 }, trick = TRICK[who.sig], pose = (k, dx = 0, dy = 0) => { slot.k = k; slot.dx = dx - slot.side * (Math.max(1, k) - 1) * 34; slot.dy = dy; }; // a big card moves in from the edge a little
    sfx.move(who.sig, who.id, 0.75);
    if (!trick) quietly(s.tween(170, (e) => { pose(lerp(1, 1.4, e)); }, ease.back).then(() => s.wait(600)).then(() => s.tween(220, (e) => { pose(lerp(1.4, 1, e)); }, ease.inOut)));
    quietly(s.wait(640).then(tell));
    await s.tween(1000, (e) => { act.p = e; if (trick) pose(...trick(e, slot)); }, ease.linear);
    this.act = null; for (const z of this.slots) z.dx = z.dy = z.rot = 0; slot.k = 1;
    await s.wait(330); // the word has the floor until it is gone
  }

  /** One word across a card. It never gets wide enough to reach the player's face. */
  stamp(text, slot, color, hold) { const m = middle(slot), h = Math.min(42, 42 * (196 / typeWidth(text, 42, { u: 54, track: 2 }))), half = typeWidth(text, h, { u: 54, track: 2 }) / 2 + 12; this.say(text, clamp(m.x, half, W - half), m.y - h / 2 + 4, color, h, hold); }

  // ---- what the viewers follow: the odds, the player's face, and who belongs together ----

  get placed() { return this.slots.filter((q) => q.who); }

  /** Everything that happens because of the hero who just landed, one thing after the other. */
  async after(slot) {
    const { s } = this, v = slot.value, n = this.placed.length;
    if (!s.calm && (v >= 96 || v < 16) && n - this.jumped > 2) { this.jumped = n; await this.react(v); } // two or three times in a fight, or it stops being special
    for (const team of teamUps(this.placed.map((q) => q.who))) if (!this.teams.includes(team)) { this.teams.push(team); await this.teamUp(team); }
    this.tally();
  }

  /** The chance of winning from here, worked out by playing the rest a few hundred times. */
  tally() {
    const { s } = this, open = this.slots.filter((q) => !q.who).map((q) => q.id), picks = this.placed.map((q) => ({ who: q.who, value: q.value }));
    if (!open.length) return; // the last word belongs to the final bell
    const n = chance({ heroes: this.everyone, picks, open, rerolls: this.rerolls, threat: this.villain.threat }), was = this.odds;
    const from = was ? was.n : 0, by = was ? n - was.n : 0, o = this.odds = { n, shown: from, by, k: 1, flash: 0 };
    if (was && Math.abs(by) >= 4) { sfx.odds(by > 0); if (Math.abs(by) >= 12) haptic(24); }
    quietly(s.tween(was ? 520 : 460, (e) => { o.shown = Math.round(lerp(from, n, clamp(e))); this.bar.p = lerp(from, n, e) / 100; o.k = was ? 1 + Math.sin(clamp(e) * Math.PI) * 0.3 : 1; o.flash = 1 - clamp(e); this.bar.hot = was ? 1 - clamp(e) : 0; }, was ? ease.out : ease.back));
  }

  /** The camera moves in on the player when something wonderful or terrible happens. Their face gets bigger and nothing gets in front of it. */
  async react(v) {
    const { s } = this, good = v >= 95, gasp = this.gasp = { a: 0 };
    if (good) { sfx.ooh(); haptic([20, 30, 50]); } else { sfx.scratch(); music.hold(true); haptic([60, 40, 60]); }
    if (!good) s.lens = (g, t, paint) => { paint(g, t); if (gasp.a) { g.globalCompositeOperation = 'saturation'; g.globalAlpha = gasp.a; g.fillStyle = '#808080'; g.fillRect(-90, -90, W + 180, H + 180); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; } };
    await s.tween(good ? 240 : 120, (e) => { s.push = 0.2 * e; gasp.a = e; }, ease.out);
    await s.tween(good ? 700 : 750, (e) => { s.push = 0.2 + 0.08 * e; }, ease.linear);
    music.hold(false);
    await s.tween(360, (e) => { s.push = 0.28 * (1 - e); gasp.a = 1 - e; }, ease.inOut);
    s.push = 0; s.lens = null; this.gasp = null;
  }

  /** The team lights up, and the line of words says so. */
  async teamUp(team, final = false) {
    const { s } = this, who = this.placed.filter((q) => team.ids.includes(q.who.id)), b = this.banner = { team, k: 0, who };
    sfx.team(); haptic([30, 30, 70]);
    for (const q of who) quietly(s.tween(420, (e) => { q.dy = -Math.sin(e * Math.PI) * 18; }, ease.linear));
    await s.tween(200, (e) => { b.k = e; }, ease.back);
    await s.wait(final ? 640 : 900);
    await s.tween(150, (e) => { b.k = 1 - e; }, ease.in); if (this.banner === b) this.banner = null;
  }

  // ---- rolling ----

  async askRoll(text, first) {
    this.idle = 1; this.live = false;
    this.prompt(text, WHEEL.x, WHEEL.y - 28, first ? 60 : 54, { id: 'roll', max: 340 });
    // The deck gets impatient and deals by itself, so the video keeps moving. The first and the last roll wait for the player.
    if (!first && text !== 'LAST ONE' && !this.s.calm) { const roll = this.rolls; quietly(this.s.tween(HURRY, (e) => { this.itch = this.rolls === roll && this.idle ? e : 0; }, ease.in).then(() => { this.itch = 0; if (this.idle && this.rolls === roll && this.s.answer) this.s.answer('roll'); })); }
    await this.s.choose([{ id: 'roll', x: 0, y: 0, w: W, h: H, label: text === 'LAST ONE' ? 'Roll the last hero' : 'Roll a hero' }]);
    this.prompt(null); this.idle = 0; sfx.tap(); haptic(10);
  }

  next() { const c = this.deck[this.rolls % this.deck.length]; this.rolls++; return c; }

  async spin(ms) {
    const s = this.s, who = this.next(), placed = new Set(this.slots.filter((q) => q.who).map((q) => q.who.id));
    const others = shuffle((this.pool || this.deck).filter((c) => c !== who && !placed.has(c.id))), stars = others.slice().sort((a, b) => b.stats.power - a.stats.power).slice(0, 6);
    const n = s.calm ? 4 : ms > 1500 ? 20 : 15, items = Array.from({ length: n + 3 }, (_, i) => others[i % others.length]);
    items[n] = who; items[n + 1] = stars[Math.floor(Math.random() * stars.length)] || others[0]; // the one that got away
    const over = s.calm ? 0 : (Math.random() < 0.6 ? 1 : -1) * (0.12 + Math.random() * 0.34);
    const r = this.reel = { items, pos: 0, a: 1, v: 0 };
    let tick = 0, prev = 0;
    await s.tween(s.calm ? 700 : ms, (e, p) => {
      const pos = (n + over) * spinCurve(p); r.v = pos - prev; prev = pos; r.pos = pos;
      const k = Math.floor(pos + 0.5); if (k !== tick) { tick = k; sfx.tick(p); if (p > 0.55) haptic(5); }
    }, ease.linear);
    if (!s.calm) await s.wait(90);
    const at = r.pos;
    await s.tween(110, (e) => { r.pos = lerp(at, n, e); r.v = 0; }, ease.out);
    const tier = rarity(who), [, name, color] = RARITY[tier];
    if (!s.calm) quietly(s.tween(160, (e) => { r.a = 1 - e * 0.75; }));
    if (!s.calm && tier === 0) { // only for a legend: light bursts out before the card appears
      this.beam = { color, p: 0 }; sfx.rarity(0); haptic([20, 30, 40]);
      quietly(s.tween(1000, (e) => { if (this.beam) this.beam.p = e; }, ease.linear).then(() => { this.beam = null; }));
      await s.wait(420);
    }
    sfx.land(); haptic(20);
    this.card = { who, tier, x: WHEEL.x, y: WHEEL.y, k: 0.5, rot: 0, a: 1 };
    this.rank = { name, color, k: 0 }; quietly(s.wait(170).then(() => s.tween(220, (e) => { if (this.rank) this.rank.k = e; }, ease.back)));
    quietly(s.wait(200).then(() => sfx.motif(who.id, 0.8)));
    await s.tween(280, (e, p) => { this.card.k = lerp(0.5, 1, e); r.a = Math.min(r.a, 1 - clamp(p * 2.2)); }, ease.back);
    this.reel = null;
    return who;
  }

  async askSlot(who) {
    const here = this.placed.map((q) => q.who), fresh = teamUps([...here, who]).filter((t) => t.ids.includes(who.id) && !this.teams.includes(t));
    const can = this.rerolls > 0;
    if (!this.s.calm) await this.s.wait(260); // a finger still tapping for the roll must not place anybody
    this.live = true; this.hint = fresh.length ? { team: fresh[0], n: fresh.length, who: this.placed.filter((q) => fresh.some((t) => t.ids.includes(q.who.id))) } : null;
    this.prompt('TAP A STAT', can ? 267 : LINE.cx, LINE.y, 46, { max: can ? 188 : 300, small: true });
    const open = this.slots.filter((s) => !s.who).map((s) => ({ id: s.id, x: s.side < 0 ? 0 : W - 132, y: s.y - 13, w: 132, h: SLIM.h + SLIM.label + 24, label: `Put ${who.name} in ${s.id}` }));
    if (can) open.push({ id: 'reroll', x: 367, y: LINE.y - 14, w: 188, h: 74, label: `Reroll, ${this.rerolls} left` });
    const pick = await this.s.choose(open);
    this.hint = null;
    return pick;
  }

  // ---- the final bell: the bar empties, and seven heroes have to push it all the way across ----

  /** What somebody has runs down the side of the picture to the villain. */
  send(slots, color, ms, weak = false) {
    for (const [i, q] of slots.entries()) { const c = { from: middle(q), color: color || q.who.glow, p: 0, weak, i }; this.comets.push(c); quietly(this.s.tween(ms, (e) => { c.p = e; }, ease.linear).then(() => { this.comets = this.comets.filter((z) => z !== c); })); }
  }

  /** The number climbs and the bar with it. */
  async fill(to, ms, e = ease.out) {
    const { s, bar } = this, from = this.power, p0 = bar.p, p1 = clamp(to / this.villain.threat);
    await s.tween(ms, (k) => { this.power = Math.round(lerp(from, to, clamp(k))); this.powerK = 1 + Math.sin(clamp(k) * Math.PI) * 0.08; bar.p = lerp(p0, p1, k); bar.hot = 1 - k; }, e);
    this.power = to; this.powerK = 1; bar.p = p1; bar.hot = 0;
  }

  /** Closer to the player's face. */
  lean(to, ms) { const { s } = this, a = s.push; if (!s.calm) quietly(s.tween(ms, (e) => { s.push = lerp(a, to, e); }, ease.inOut)); }

  /** The best hero of the seven steps out into their own corner and does their thing at full size, low along the bottom. Then everybody watches the bar. */
  async lastHit(slot, to) {
    const { s, foe } = this, who = slot.who, c = this.champ = { who, side: slot.side, up: 0, q: 0, hit: 0 }, line = this.strip = { text: `${who.label}: ${slot.value} IN ${slot.label}`, bg: YELLOW, fg: INK, k: 0 };
    const sure = this.power >= this.villain.threat; // six of them were enough: then this is the finishing blow, not a question
    sfx.heart(); this.lean(0.1, 900); champion(who); bust(who);
    await s.wait(300);
    slot.away = true; sfx.cutin(); haptic([14, 30, 14]);
    quietly(s.tween(240, (e) => { line.k = e; }, ease.back));
    await s.tween(s.calm ? 200 : 460, (e) => { c.up = e; }, ease.back);
    await s.wait(430); if (!sure) { sfx.heart(); await s.wait(430); }
    music.stop(); sfx.move(who.sig, who.id, 1); haptic(30);
    if (!s.calm) {
      await s.tween(560, (e) => { c.q = e; }, ease.linear); c.q = 0;
      quietly(s.tween(1250, (e) => { c.hit = e; }, ease.linear).then(() => { c.hit = 0; }));
      quietly(s.tween(700, (e) => { foe.flash = 1 - clamp(e * 2); foe.dx = Math.sin(e * 30) * 12 * (1 - e); foe.dy = (1 - e) * 12; })); s.bump(14);
    }
    sfx.punch(1, 99); haptic(45); slot.num = slot.value;
    if (sure) await this.fill(to, 450); else { sfx.riser(1.1); this.lean(0.2, 1300); await this.fill(to, 1350, ease.inOut); } // is it going to be enough?
    quietly(s.tween(200, (e) => { line.k = 1 - e; }, ease.in).then(() => { if (this.strip === line) this.strip = null; }));
  }

  async finale() {
    const { s, bar } = this, p0 = bar.p, head = this.head = { text: 'FINAL BELL', k: 1.5, a: 0 };
    this.odds = null; this.power = 0; bar.label = 'YOUR POWER';
    music.stop(); sfx.bell(2, 0.26); haptic(30);
    quietly(s.tween(700, (e) => { bar.p = p0 * (1 - e); }, ease.inOut));
    await s.tween(240, (e) => { head.k = lerp(1.5, 1, e); head.a = e; });
    await s.wait(620);
    await s.tween(180, (e) => { head.a = 1 - e; }); this.head = null;
    const order = this.slots.slice().sort((a, b) => a.value - b.value), best = order[6], worst = order[0], power = powerOf(order), win = beats(power, this.villain.threat);
    let sum = 0, extra = 0; music.play('bell');
    // Six of them add up, one on every beat.
    for (const [i, slot] of order.slice(0, 6).entries()) {
      await s.wait(music.beat(i ? 0 : 200)); sum += slot.value; slot.num = slot.value;
      quietly(s.tween(260, (e) => { slot.numk = lerp(1.6, 1, e); slot.dy = -Math.sin(clamp(e) * Math.PI) * 16; }, ease.back));
      sfx.punch(i / 6, slot.value * 0.6); haptic(12); bust(slot.who); // ready for the ending, one at a time if (!s.calm) this.send([slot], null, 520, slot.value < 40);
      await this.fill(Math.round(sum / 7), 260);
    }
    for (const team of this.teams) { // friends go in together, for a few points more
      const who = this.placed.filter((q) => team.ids.includes(q.who.id)); quietly(this.teamUp(team, true)); extra += TEAM_BONUS;
      await s.wait(420); if (!s.calm) this.send(who, team.color, 620); await s.wait(300);
      await this.fill(Math.min(power, Math.round(sum / 7) + extra), 420);
    }
    if (this.teams.length) await s.wait(260);
    await this.lastHit(best, power);
    if (!win) await s.wait(620); // it stopped. Nobody says anything.
    const could = bestLineUp(order.map((q) => q.who)), facts = { villain: this.villain.label, mvp: best.who.label, worst: worst.who.label, power, threat: this.villain.threat, best: could.power, n: new Set([...Object.keys(this.record.beaten), this.villain.id]).size, all: this.total, try: this.attempt };
    if (this.today) facts.best = this.today.best;
    const kind = this.today ? (win ? 'dailywin' : 'dailylose') : win ? (power - this.villain.threat < 2 ? 'close' : 'win') : could.power >= this.villain.threat ? 'lose' : 'hopeless', ask = ending(kind, facts);
    const result = { mode: 'villain', win, power, threat: this.villain.threat, name: this.villain.label, id: this.villain.id, day: this.today ? this.today.day : '', kind, facts: { ...facts, villain: this.villain.name, mvp: best.who.name, worst: worst.who.name } };
    this.early = result; // whoever stops filming before the ending is over still gets it
    // The closest finishes get their own line.
    const gap = power - this.villain.threat, close = gap === 0 ? 'BY A HAIR.' : gap === -1 ? 'ONE. POINT.' : '';
    if (win) {
      const { beaten, streak, high, fights } = this.record;
      const news = this.today ? (power >= this.today.best ? 'PERFECT SCORE' : `BEST POSSIBLE: ${this.today.best}`) : this.attempt > 2 && !beaten[this.villain.id] ? `IT ONLY TOOK ${this.attempt} TRIES` : power === could.power ? 'PERFECT LINE-UP' : this.revenge ? 'REVENGE' : fights > 3 && power > high ? `NEW BEST: ${power}` : streak > 1 ? `${streak + 1} WINS IN A ROW` : beaten[this.villain.id] ? 'BEATEN AGAIN' : `VILLAIN ${facts.n} OF ${facts.all} DOWN`;
      this.party = new Victory(this, { best, power, text: close || this.villain.win, news, ask });
      await this.party.run();
      return result;
    }
    this.fall = new Defeat(this, { best, worst, power, text: close || this.villain.lose, could, ask });
    await this.fall.run();
    return result;
  }

  // ---- drawing ----

  draw(g, t) {
    const { s, party: p, fall, intro } = this, dt = clamp(t - this.last, 0, 0.05), end = p || fall; this.last = t;
    if (intro) intro.behind(g, t);
    if (end) end.behind(g, t);
    // down both sides. Whoever is showing their power is drawn last, with it behind them.
    const act = this.act && this.act.slot, mind = act && this.act.who.sig === 'psychic' ? this.act.p : 0;
    for (const q of [...this.slots.filter((z) => z !== act).sort((x, y) => y.y - x.y), ...(act ? [act] : [])]) if (q.a > 0) {
      if (mind && q !== act) { const far = Math.hypot(q.y - act.y, (q.x - act.x) * 0.4), w = Math.sin(clamp(mind * 1.5 - far / 900) * Math.PI) * clamp((1 - mind) * 3); q.dy = -24 * w * Math.exp(-far / 420); q.rot = 0.14 * w * Math.exp(-far / 420) * (q.i % 2 ? 1 : -1); } // a mind reaches out, and every card feels it
      if (q === act) show(g, this.act.who, this.act.p, t, q.x + SLIM.w / 2 + q.dx, q.y + SLIM.h / 2, 128);
      drawSpot(g, q, t, { live: this.live && !q.who, pressed: s.press === q.id, stars: q.who ? this.teams.filter((z) => z.ids.includes(q.who.id)).map((z) => z.color) : [] });
    }
    if (this.hint) this.drawHint(g, t);
    if (this.banner) this.drawBanner(g, t);
    // at the top
    if (this.idle) drawBacks(g, t, this.itch, s.calm);
    if (this.reel) drawWheel(g, this.reel);
    if (this.beam) this.drawBeam(g, t);
    if (this.card && this.card.tier === 0 && !s.calm) { g.save(); g.globalAlpha = 0.5 * this.card.a; g.translate(this.card.x, this.card.y); g.rotate(t * 0.5); put(g, rays('#FFD65A'), 0, 0, 170); g.restore(); }
    if (this.card) drawHero(g, this.card, t, s.calm);
    for (const q of this.slots) if (q.fly) drawHero(g, { who: q.who, rot: 0, a: 1, ...q.fly }, t, true);
    if (this.rank && this.rank.k > 0.01) this.beside(g, this.rank.name, -1, this.rank.color, INK, this.rank.k);
    if (this.live && this.rerolls > 0) this.drawReroll(g);
    // at the bottom
    if (end) end.drawTeam(g, t);
    if (this.show) this.drawVillain(g, t);
    for (const c of this.comets) comet(g, c, t, foeAt.x, foeAt.y);
    if (this.champ) this.drawChamp(g, t);
    if (this.strip && !this.banner) say(g, this.strip.text, this.strip);
    if (this.head) { const q = this.head, h = q.h || 70, y = q.y || 768; art.shout(g, q.text, 360, y, h, { w: q.w || 440, k: q.k, a: q.a, fill: q.fill || BONE }); if (q.sub) art.line(g, q.sub, 360, y + h + 13, 40, { k: Math.max(0.01, q.a), max: 480 }); }
    for (const w of this.words) art.shout(g, w.text, w.x, w.y, w.h, { fill: w.color, k: w.k, a: w.a, rot: w.rot, u: 54 });
    if (this.note) art.prompt(g, this.note.text, this.note.cx, this.note.y, this.note.h, t, { pressed: this.note.id && s.press === this.note.id, calm: s.calm, max: this.note.max, small: this.note.small });
    if (intro) intro.front(g, t);
    if (end) end.front(g, t);
    this.fx.draw(g, dt);
    if (!intro || !intro.boss) art.masthead(g, APP.title, this.handle);
    if (this.tag) art.strip(g, this.tag, 602, 159, 106, 31, { bg: INK, fg: BONE, cap: 0.55, max: 54 });
  }

  /** The villain, their threat, and how the player is doing. */
  drawVillain(g, t) {
    const { villain: v, bar, foe, odds: o, show: a } = this, n = o ? o.shown : 0, c = n >= 60 ? '#5BE38B' : n >= 35 ? YELLOW : n >= 15 ? '#FF9A2E' : '#FF5A43';
    // Never quite nothing and never quite sure, so nobody knows the ending before the bell.
    const big = this.power != null ? { big: this.power, color: YELLOW, bigK: this.powerK } : o ? { big: n < 3 ? '<3%' : n > 97 ? '>97%' : `${n}%`, color: c, bigK: o.k, by: o.by && o.flash > 0.02 ? `${o.by > 0 ? '+' : '-'}${Math.abs(o.by)}` : '' } : {};
    drawBar(g, v, { p: bar.p, label: bar.label, hot: bar.hot, k: bar.k, a, need: v.threat, nudge: o && Math.abs(o.by) >= 12 && o.flash > 0.02 ? Math.sin(t * 60) * 5 * o.flash : 0, ...big });
    if (foe.a > 0.01) drawFoe(g, v, FOE, { t, calm: this.s.calm, ...foe, a: foe.a * a, over: this.inside ? 0 : FOE.over });
  }

  /** The best hero in their corner, what they send along the bottom, and where it lands. */
  drawChamp(g, t) {
    const { who, side, up, q, hit } = this.champ, cv = champion(who), x = CORNER.x(side);
    if (up > 0.01) { g.save(); g.beginPath(); g.rect(-20, 0, W + 40, CORNER.y); g.clip(); g.globalAlpha = clamp(up * 2); g.drawImage(cv, x - cv.width / 2, CORNER.y - cv.height + (1 - up) * 240 + (this.s.calm ? 0 : Math.sin(t * 2.2) * 3)); g.restore(); }
    if (q) shoot(g, who, q, t, { x: x - side * 40, y: CORNER.y - 70 }, foeAt);
    if (hit) tiny(g, who, hit, t, foeAt.x, foeAt.y, 150);
  }

  /** A small strip to the left (-1) or right (1) of the card at the top. */
  beside(g, text, side, bg, fg, k = 1) { const h = 30, max = 122, w = Math.min(max, typeWidth(text, h * 0.56, { u: 48, track: 3 }) + h * 0.9); art.line(g, text, WHEEL.x + side * (WHEEL.card / 2 + 9 + w / 2), WHEEL.y - 14, h, { bg, fg, k, max }); }

  drawBanner(g, t) {
    const { team, k, who } = this.banner;
    if (!this.s.calm) for (const side of [-1, 1]) { const l = who.filter((q) => q.side === side).sort((a, b) => a.y - b.y); for (let i = 1; i < l.length; i++) { const p = middle(l[i - 1]), q = middle(l[i]); bolt(g, p.x, p.y, q.x, q.y, { color: team.color, w: 8, seed: Math.floor(t * 24) + i * 7, jag: 0.12, forks: 0 }); } } // down the side, never across
    for (const q of who) { g.strokeStyle = team.color; g.lineWidth = 6 + Math.sin(t * 24) * 3; g.strokeRect(q.x, q.y + q.dy, SLIM.w, SLIM.h); }
    say(g, `${team.name} TEAM-UP +${TEAM_BONUS}`, { k, bg: team.color, fg: INK });
  }

  /** This hero would complete a team: the ones already in place wave them over. */
  drawHint(g, t) {
    const { team, n, who } = this.hint, b = 0.5 + 0.5 * Math.sin(t * 7);
    for (const q of who) { g.strokeStyle = team.color; g.lineWidth = 4 + b * 4; g.strokeRect(q.x, q.y, SLIM.w, SLIM.h); }
    this.beside(g, n > 1 ? `+${TEAM_BONUS * n} TWO TEAMS` : `+${TEAM_BONUS} ${team.name}`, 1, INK, team.color, 1 + b * 0.04);
  }

  /** Light bursting out of the spot where the card is about to be. */
  drawBeam(g, t) {
    const { color, p } = this.beam, a = Math.sin(clamp(p) * Math.PI), r = 190 * ease.out(clamp(p * 2.2));
    g.save(); g.translate(WHEEL.x, WHEEL.y - 14); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a; g.save(); g.rotate(t * 0.9); put(g, rays('#FFE9A8'), 0, 0, r); g.restore(); put(g, glow(color), 0, 0, r * 0.7);
    g.lineCap = 'round'; for (let i = 0; i < 16; i++) { const q = clamp(p * 1.7 - hash(i, 2) * 0.5), an = hash(i, 5) * 6.3, d = 70 + 110 * ease.out(q); if (!q || q >= 1) continue; g.globalAlpha = 1 - q; g.strokeStyle = i % 2 ? '#FFFFFF' : color; g.lineWidth = 5 * (1 - q) + 1; g.beginPath(); g.moveTo(Math.cos(an) * d, Math.sin(an) * d); g.lineTo(Math.cos(an) * (d + 24), Math.sin(an) * (d + 24)); g.stroke(); }
    g.restore(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.lineCap = 'butt';
  }

  drawReroll(g) {
    const x = 375, y = LINE.y, w = 172, h = 46, k = this.s.press === 'reroll' ? 0.94 : 1;
    g.save(); g.translate(x + w / 2, y + h / 2); g.scale(k, k); g.translate(-w / 2, -h / 2);
    g.fillStyle = INK; g.fillRect(0, 0, w, h); g.strokeStyle = BONE; g.lineWidth = 3; g.strokeRect(1.5, 1.5, w - 3, h - 3);
    g.lineWidth = 4; g.beginPath(); g.arc(27, 23, 9.5, -0.5, 4.1); g.stroke(); g.fillStyle = BONE; g.beginPath(); g.moveTo(29, 9); g.lineTo(43, 14); g.lineTo(32, 24); g.fill();
    art.lettering(g, `${this.rerolls} REROLL${this.rerolls > 1 ? 'S' : ''}`, 52, 13, 20, { w: 108, fill: BONE, track: 3 });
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
