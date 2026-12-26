// Screens and controls. Everything in here sits on top of the video and is never filmed.
import { APP, W, H } from './config.js';
import { typeSVG, covers } from './type.js';
import { loadRoster, load, trim, pose } from './roster.js';
import { shuffle, daily } from './rules.js';
import { Stage, CANCELLED, clamp } from './stage.js';
import { audio, sfx, haptic } from './audio.js';
import { music } from './music.js';
import { camera, inApp } from './camera.js';
import { full } from './full.js';
import { Take, canRecord } from './recorder.js';
import { lineUp, settle, VillainMatch, BuildMatch } from './game.js';
import { keep, record } from './record.js';
import { openAlbum, closeAlbum } from './album.js';
import { caption } from './lines.js';
import * as art from './art.js';

const $ = (id) => document.getElementById(id);
const body = document.body;
const stage = new Stage($('view'), $('hits'));

let voice = null; // null: nobody has touched the Voice button yet
let noCam = false, mode = 'villain', roster = [], lines = {}, take = null, clip = null, match = null, filming = false, wake = null, mood = 0;
let picked = '', special = false, last = null; // a villain chosen from the album, today's fight, and how the last one went

const iOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const handle = () => { const h = keep.get('handle', '').trim(); return h && covers(h) ? `@${h.toUpperCase()}` : ''; };
const lettered = (el, text, opt) => { el.innerHTML = typeSVG(text, opt); };
const say = (el, text) => { lettered(el.querySelector('span'), text, { u: 50, track: 5 }); el.setAttribute('aria-label', text.toLowerCase().replace(/^./, (c) => c.toUpperCase())); };
const show = (name) => { body.dataset.screen = name; };

let toastTimer = 0;
function toast(text, ms = 3200) { const t = $('toast'); t.textContent = text; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), ms); }

/** Anything that throws a video away takes two taps. */
let armed = null, armedTimer = 0;
function sure(key, risky, text, go) {
  clearTimeout(armedTimer);
  if (!risky || armed === key) { armed = null; $('toast').classList.remove('on'); go(); return; }
  armed = key; haptic(10); toast(text, 2800);
  armedTimer = setTimeout(() => { armed = null; }, 2800);
}
const filmed = () => !!take && take.elapsed > 4000;

// ---- layout: a 9:16 frame that fills the phone ------------------------------------

function fit() {
  const vw = $('app').clientWidth, vh = $('app').clientHeight, phone = vw < 560;
  let w = vw, h = (w * H) / W, x = 0, y = 0, rest = 0;
  if (h > vh) {
    // A little may hang off the top and bottom, where the apps put their own buttons anyway.
    const most = phone ? vh * 1.09 : vh;
    if (h > most) { h = most; w = (h * W) / H; x = (vw - w) / 2; }
    y = (vh - h) * 0.4;
  } else { const inset = parseFloat(getComputedStyle(body).getPropertyValue('--st')) || 0; y = Math.min(vh - h, inset); rest = vh - h - y; }
  const s = $('app').style;
  s.setProperty('--w', `${w}px`); s.setProperty('--h', `${h}px`); s.setProperty('--x', `${x}px`); s.setProperty('--y', `${y}px`); s.setProperty('--rest', `${rest}px`);
  $('app').classList.toggle('roomy', rest > 60 || x > 20);
  title();
}

function title() {
  const el = $('title'), w = Math.min($('app').clientWidth, 520) - 32, vh = $('app').clientHeight;
  const lh = Math.min(w * 0.27, vh * 0.125);
  el.innerHTML = APP.title.split(' ').map((word) => typeSVG(word, { fit: w / lh, max: 190 })).join('');
  el.setAttribute('aria-label', APP.title);
}

// ---- start -------------------------------------------------------------------------

// Who may stand on the poster: famous faces that read at a glance. One of the six Avengers is always up.
const FACES = {
  avengers: ['iron-man', 'captain-america', 'thor', 'hulk', 'black-widow', 'hawkeye'],
  heroes: ['spider-man', 'wolverine', 'deadpool', 'black-panther', 'doctor-strange', 'scarlet-witch', 'captain-marvel', 'star-lord', 'miles-morales', 'ant-man', 'rocket-raccoon', 'falcon', 'winter-soldier', 'okoye'],
  villains: ['thanos', 'loki', 'ultron', 'green-goblin', 'doctor-doom', 'magneto', 'venom', 'doctor-octopus', 'hela', 'killmonger', 'red-skull', 'galactus', 'kang', 'mysterio', 'kingpin', 'ronan', 'gorr'],
};
// Where the three stand: how far across, how tall the face is and how far down it sits.
const SPOTS = { left: [0.2, 0.3, 0.26], right: [0.8, 0.3, 0.26], front: [0.5, 0.36, 0.4] };
const ONLY = { 'iron-man': 'right' }; // on the left, his raised hand pokes up behind the other hero

/** One figure as black ink on yellow paper, solid, so figures cover each other cleanly. */
function print(c, w, h, fade) {
  const k = Math.min(2, devicePixelRatio || 1), cv = document.createElement('canvas'), g = cv.getContext('2d');
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  const put = () => g.drawImage(c.cut, 0, 0, cv.width, cv.height), wash = (op, color) => { g.globalCompositeOperation = op; g.fillStyle = color; g.fillRect(0, 0, cv.width, cv.height); };
  put(); wash('saturation', '#777'); wash('overlay', 'rgba(255,255,255,.38)'); wash('multiply', '#FFC91F');
  g.globalCompositeOperation = 'destination-in'; put();
  if (fade) { const q = g.createLinearGradient(0, cv.height * 0.65, 0, cv.height); q.addColorStop(0, '#000'); q.addColorStop(1, 'transparent'); g.fillStyle = q; g.fillRect(0, 0, cv.width, cv.height); }
  cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  return cv;
}

const piles = {};
let parade = 0, onPoster = [];

/** Where someone stands on the poster, or null if a side their photo cut off would show there as a straight edge. */
function place(c, spot) {
  const box = $('poster'), bw = box.clientWidth, bh = Math.min(box.clientHeight, bw * 0.86), top = box.clientHeight - bh; // on a tall page they stand at the bottom instead of growing
  const [cx, size, at] = SPOTS[spot], s = c.shape;
  const whole = (p) => !(s.l && p.x > 0.5) && !(s.r && p.x + p.w < bw - 0.5);
  if (spot === 'front') {
    for (const grow of [1, 1.15, 1.3, 1.45]) { // drawn a little bigger, the cut often runs off the page
      const p = pose(c, bw * 0.6, bh, size * grow, at);
      p.x += bw * (cx - 0.3); p.y += top;
      if (whole(p)) return p;
    }
    return null;
  }
  if (ONLY[c.id] && ONLY[c.id] !== spot) return null;
  // At the back every face is about the same size. A close-up that ends above the bottom of the page fades into the paper.
  const k = (size * bh) / (s.fh * c.cut.height), reach = (bh * (1 - at)) / ((1 - s.cy) * c.cut.height), grow = clamp(reach / k, 1, 1.15);
  const w = c.cut.width * k * grow, h = c.cut.height * k * grow, p = { x: cx * bw - s.cx * w, y: (at + (grow - 1) * 0.27) * bh - s.cy * h, w, h };
  p.fade = p.y + h < bh - 1; p.y += top;
  if (spot === 'left' && s.l) p.x = Math.min(p.x, 0);
  if (spot === 'right' && s.r) p.x = Math.max(p.x, bw - w);
  return whole(p) && Math.abs(p.x + s.cx * w - cx * bw) < bw * 0.08 ? p : null;
}

/** Next in line from a shuffled pile: everyone gets a turn before anyone comes back, and whoever does not fit now keeps their place. */
async function next(group, fits) {
  for (let deal = 0; deal < 2; deal++) {
    for (const c of piles[group] || []) {
      if (onPoster.includes(c) || !await load(c, true) || !fits(c)) continue;
      piles[group] = piles[group].filter((q) => q !== c);
      return c;
    }
    piles[group] = shuffle(roster.filter((q) => FACES[group].includes(q.id)));
  }
  return null;
}

/** An Avenger and another hero, on whichever sides suit their pictures. */
const sides = (a, b) => shuffle([[a, b], [b, a]]).find(([l, r]) => place(l, 'left') && place(r, 'right'));
async function heroes() {
  const a = await next('avengers', (c) => place(c, 'left') || place(c, 'right')), b = a && await next('heroes', (c) => sides(a, c));
  return b ? sides(a, b) : [a, null];
}

/** Put three figures up and send the last three off. */
function hang(left, right, front) {
  const box = $('poster'), old = [...box.children], trio = document.createElement('div');
  trio.className = 'trio';
  if (box.clientHeight >= 90) {
    for (const [c, spot] of [[left, 'left'], [right, 'right'], [front, 'front']]) {
      const p = c && place(c, spot);
      if (!p) continue;
      const cv = print(c, p.w, p.h, p.fade);
      cv.style.left = `${p.x}px`; cv.style.top = `${p.y}px`;
      trio.append(cv);
    }
  }
  box.append(trio);
  // Empty the old canvases by hand: phones hold on to that memory long after a canvas has left the page.
  const clear = () => { for (const t of old) { for (const cv of t.children) cv.width = cv.height = 0; t.remove(); } };
  if (stage.calm) clear(); else { for (const t of old) t.classList.add('gone'); setTimeout(clear, 260); }
  onPoster = [left, right, front].filter(Boolean);
}

/** The front page: three fighters, and three new ones every few seconds for as long as it is on screen. */
async function poster() {
  const mine = ++parade, here = () => mine === parade && body.dataset.screen === 'start';
  let since = $('poster').children.length ? performance.now() : -Infinity; // coming back: the last three get their full time first
  while (here()) {
    const [[left, right], front] = await Promise.all([heroes(), next('villains', (c) => place(c, 'front'))]);
    const rest = since + Math.max(0.1, APP.posterSeconds || 3) * 1000 - performance.now();
    if (rest > 0) await new Promise((ok) => { setTimeout(ok, rest); });
    if (document.hidden) await new Promise((ok) => { document.addEventListener('visibilitychange', ok, { once: true }); });
    if (!here()) return;
    if (left || right || front) hang(left, right, front);
    since = performance.now();
  }
}

function home() {
  leave(); noCam = false; closeAlbum();
  if (picked || special) { picked = ''; special = false; lines.villain = null; }
  camera.stop(); audio.mic(null);
  show('start'); standing(); lobby();
  if (roster.length) requestAnimationFrame(poster);
}

/**
 * Music while nobody is fighting. It starts with the very first tap, so you know the sound works before the film rolls.
 * A villain you picked brings their own theme. Build a Fighter keeps its quiet.
 */
let theirs = null;
function lobby() {
  const screen = body.dataset.screen, on = screen === 'start' ? audio.ready : screen === 'album' || (screen === 'check' && mode === 'villain');
  if (!on) { if (music.part === 'menu') music.stop(); return; }
  const foe = screen !== 'check' || !roster.length ? '' : special ? daily(day(), roster).villain.id : picked;
  if (music.part === 'menu' && theirs === foe) return;
  theirs = foe; music.theme(roster.find((c) => c.id === foe)); music.play('menu');
}

const day = () => { const d = new Date(), two = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const options = () => ({ beaten: record.beaten, owe: record.owe, pick: picked, today: special ? daily(day(), roster) : null });
function prepare(m) { if (roster.length && !lines[m]) lines[m] = lineUp(roster, m, m === 'villain' ? options() : {}); return lines[m]; }

/** Pictures that are about to be needed. Everything else can go. */
const needed = (...more) => new Set([...more, ...Object.values(lines)].filter(Boolean).flatMap((l) => [...l.cast.heroes, ...l.cast.villains]));

// ---- the villains, beaten and not ----

/** How the player is doing, on the front page. */
function standing() {
  const all = roster.filter((c) => c.role === 'villain').length, n = roster.filter((c) => record.beaten[c.id]).length, rival = roster.find((c) => c.id === record.owe);
  $('book').hidden = !all; $('book').querySelector('b').textContent = `${n}/${all}`;
  $('progress').style.width = `${all ? (n / all) * 100 : 0}%`;
  const now = all && daily(day(), roster), went = record.today(day());
  $('today').hidden = !all; if (now) $('today-who').textContent = !went.tries ? `vs ${now.villain.name}` : went.won ? `Won with ${went.best}` : `${went.best} so far, needs ${now.villain.threat}`;
  $('dare').textContent = !record.fights ? 'Roll 7 heroes, place them right, out-punch the threat.' : rival ? `${rival.name} beat you last time. ${n} of ${all} villains down.` : n === all ? 'Every villain beaten. Now do it again, better.' : `${n} of ${all} villains down. Who is next?`;
}

function album() {
  show('album'); lobby();
  const all = roster.filter((c) => c.role === 'villain'), n = all.filter((c) => record.beaten[c.id]).length;
  $('album-count').textContent = n ? `${n} of ${all.length} beaten. Tap one to fight them.` : 'Tap one to fight them.';
  openAlbum($('foes'), all, { pick: (c) => { haptic(); closeAlbum(); picked = c.id; lines.villain = null; getReady('villain'); }, done: (c) => trim(needed({ cast: { heroes: onPoster, villains: roster.filter((q) => q !== c && q.pending) } })) });
}

/** Enough of this one: somebody else, even if this one was picked by hand. */
function onward() { picked = ''; const line = prepare('villain'), foe = roster.find((c) => c.id === last.id); settle(line, foe, { win: true }); }
const lost = () => !!last && last.mode === 'villain' && !last.win && !special;
/** The same villain again, straight away. */
const rematch = () => settle(prepare('villain'), roster.find((c) => c.id === last.id), { win: false, known: true });

// ---- get ready -----------------------------------------------------------------------

const WHY = {
  wait: ['Tap Allow to film your reaction', 'Your phone is asking for the camera and microphone. The video never leaves this phone.', ''],
  first: ['Your camera is the show', 'Your phone asks next. Choose “Allow”, not “Never allow”. The video never leaves this phone.', 'TURN ON CAMERA'],
  closed: ['The camera is still off', 'Tap below and the question comes up again. This time choose “Allow”.', 'ASK ME AGAIN'],
  denied: ['The camera is blocked for this page', 'It takes a few seconds to fix:', 'TRY AGAIN'],
  chrome: ['The camera is blocked for this page', 'No problem. Tap this button and choose “Allow”.', ''],
  missing: ['No camera found', 'Plug one in, or play without it. The game still films.', 'TRY AGAIN'],
  busy: ['Another app is using the camera', 'Close it, then try again.', 'TRY AGAIN'],
  inapp: [`${inApp || 'This app'} is blocking the camera`, 'Tap the ••• menu and choose “Open in browser”. Everything works there.', 'COPY LINK'],
  insecure: ['The camera needs a secure page', 'Open this page with https:// at the front of the address.', 'TRY AGAIN'],
  unsupported: ['This browser has no camera access', 'Open the page in Safari or Chrome.', 'TRY AGAIN'],
};

/** The way back in after "Never allow", in the words this browser uses. */
const once = { get(k) { try { return sessionStorage.getItem(`fc.${k}`) || ''; } catch { return ''; } }, set(k, v) { try { if (v) sessionStorage.setItem(`fc.${k}`, v); else sessionStorage.removeItem(`fc.${k}`); return true; } catch { return false; } } };
const STEPS = (() => {
  const ua = navigator.userAgent, other = /CriOS/.test(ua) ? 'Chrome' : /FxiOS/.test(ua) ? 'Firefox' : /EdgiOS/.test(ua) ? 'Edge' : '';
  if (iOS && navigator.standalone) return ['Close the game completely', 'Open it from your Home Screen again', 'Choose <b>Allow</b> when it asks'];
  if (iOS && other) return [`Open your phone's <b>Settings</b> and find <b>${other}</b>`, 'Turn on <b>Camera</b> and <b>Microphone</b>', 'Come back here'];
  if (iOS) return ['Tap the button at the left of the address bar', 'Open <b>Website Settings</b> (it may be behind •••)', 'Set <b>Camera</b> and <b>Microphone</b> to <b>Allow</b>'];
  if (/Android/i.test(ua)) return ['Tap the small icon at the <b>left of the address</b>', 'Open <b>Permissions</b>', 'Switch on <b>Camera</b> and <b>Microphone</b>, then come back'];
  return ['Click the small icon at the <b>left of the address</b>', 'Set <b>Camera</b> and <b>Microphone</b> to <b>Allow</b>'];
})();

/** Say what is wrong with the camera, with a button that helps. */
function ask(kind) {
  $('set').hidden = true; $('ask').hidden = false; $('toast').classList.remove('on');
  $('allow').replaceChildren(); $('ask-steps').innerHTML = '';
  if (kind === 'denied') {
    full.leave(); // the way back in is next to the address, so the address has to be on screen
    const b = camera.button(gotCamera, () => toast('Still off. The steps under the button always work.', 5000));
    if (b) { kind = 'chrome'; $('allow').append(b); }
    $('ask-steps').innerHTML = (b ? '<p>Or do it by hand:</p>' : '') + STEPS.map((t) => `<li>${t}</li>`).join('');
  }
  $('ask').dataset.kind = kind;
  const [t, p, b] = WHY[kind];
  $('ask-title').textContent = t; $('ask-text').textContent = p; $('ask-go').hidden = !b; if (b) say($('ask-go'), b);
  body.classList.remove('cam');
}

async function getReady(m) {
  mode = m;
  const foe = m === 'villain' && picked && roster.find((c) => c.id === picked);
  $('why').textContent = special ? 'Everyone gets the same villain and the same heroes today.' : foe ? `Threat ${foe.threat}. Attempt ${record.attempt(foe.id)}.` : '';
  lettered($('which'), special ? 'TODAY\'S FIGHT' : foe ? `VS ${foe.label}` : m === 'villain' ? 'BEAT THE VILLAIN' : 'BUILD A FIGHTER', { u: 50, track: 5 });
  prepare(m);
  audio.unlock();
  stage.scene = null; mood = 0;
  stage.backdrop = backdrop;
  stage.start();
  show('check'); lobby();
  if (audio.muted) toast('Sound is off. Tap Sound to turn it on.', 4200);
  body.classList.toggle('open', m === 'villain');
  if (noCam && voice && !camera.mic && await camera.startMic()) audio.mic(camera.stream, true);
  if (noCam || (camera.on && camera.alive)) return settings();
  $('ask').hidden = true; $('set').hidden = true;
  await full.settled();
  // Nobody should meet the phone's own question unprepared: a wrong tap there is hard to undo.
  const known = await camera.answer(), fresh = known !== 'granted' && known !== 'denied' && known !== 'none' && !keep.get('cam', '');
  if (body.dataset.screen !== 'check' || !$('ask').hidden || !$('set').hidden) return;
  if (fresh) ask('first'); else await openCamera();
}

let asking = 0;
async function openCamera(again = false) {
  const mine = ++asking, since = performance.now();
  // Say what to do while the phone's own question is up; skip it when the answer is already known.
  const hint = setTimeout(() => { if (mine === asking) ask('wait'); }, 450);
  const ok = await camera.start();
  clearTimeout(hint);
  if (mine !== asking) { if (ok && !noCam && body.dataset.screen === 'start') camera.stop(); return; }
  const screen = body.dataset.screen;
  if (screen !== 'check' && (screen !== 'play' || $('fix').hidden)) { camera.stop(); return; }
  if (ok) { cameraOn(); return; }
  if (camera.state !== 'denied') { ask(camera.state); return; }
  keep.set('cam', '');
  if (!iOS) { ask(await camera.answer() === 'prompt' ? 'closed' : 'denied'); return; }
  // An iPhone forgets a "Don't Allow" when the page is loaded again. No answer that quick comes from a person, so it was not even asked.
  if (again && screen === 'check' && !once.get('fresh') && performance.now() - since < 700 && once.set('fresh', '1') && once.set('back', JSON.stringify({ mode, picked, special }))) { location.reload(); return; }
  ask(once.get('fresh') || screen === 'play' && again ? 'denied' : 'closed');
}

/** The camera works: carry on where the player was. */
function cameraOn() {
  keep.set('cam', '1'); noCam = false; audio.unlock();
  if (!camera.mic && !camera.feed) toast('No microphone, so the video will only have game sounds.');
  if (!$('fix').hidden) { body.classList.add('cam'); audio.mic(voice === false ? null : camera.stream); unfix(); return; }
  audio.mic(voice === false ? null : camera.stream, true); settings();
}
async function gotCamera(stream) {
  asking++;
  if ($('ask').hidden) { for (const t of stream.getTracks()) t.stop(); return; }
  await camera.use(stream); cameraOn();
}
/** They allowed it in the browser's settings: no need to tap anything here. */
const allowed = () => { if (!$('ask').hidden && !camera.on && !document.hidden) openCamera(); };

/** The camera button during a round: everything waits while the phone asks. */
function fix() {
  if (!$('fix').hidden) return;
  if (take) take.pause(); stage.stop(); music.hold(true);
  $('ask').hidden = true; $('fix').firstElementChild.append($('ask')); $('fix').hidden = false;
  openCamera(true);
}
function unfix(go = true) {
  $('ask').hidden = true; $('fix').hidden = true; document.querySelector('#check .sheet').prepend($('ask'));
  if (go) { $('pause').hidden = false; comeBack(); }
}

function settings() {
  $('ask').hidden = true; $('set').hidden = false; $('camoff').hidden = camera.on; lobby();
  body.classList.toggle('cam', camera.on); body.classList.toggle('loose', camera.on && mode === 'villain' && camera.loose);
  $('handle').value = keep.get('handle', '');
  press($('mic'), camera.mic && voice !== false); press($('snd'), !audio.muted); press($('snd2'), !audio.muted); press($('tunes'), audio.music); $('tunes').hidden = mode !== 'villain';
  const can = canRecord();
  $('practice').hidden = !can;
  const line = prepare(mode), film = $('film');
  const update = (p) => { $('load').style.width = `${p * 100}%`; film.disabled = p < 1; say(film, p < 1 ? 'GETTING FIGHTERS' : can ? 'START FILMING' : 'START'); };
  if (!line) { update(0); boot.then(() => { if (!$('set').hidden) settings(); }); return; }
  line.onprogress = update; update(line.progress);
  line.ready.then((got) => { if (got < 14) { film.disabled = true; toast('Pictures could not be loaded. Check your connection and reload.', 6000); } else update(1); });
}

const press = (b, v) => b.setAttribute('aria-pressed', v ? 'true' : 'false');

function backdrop(g, t) {
  if (camera.on) { camera.paint(g, t, mode === 'villain'); art.scrim(g, mode === 'villain'); } else art.arenaBackdrop(g, t, match ? '' : handle() ? handle().slice(1) : 'YOU', mood, stage.calm);
}

// ---- play -------------------------------------------------------------------------------

async function play(film) {
  const line = lines[mode];
  await line.ready;
  filming = film && canRecord();
  if (clip) { URL.revokeObjectURL(clip.url); clip = null; }
  body.classList.toggle('dry', !filming);
  music.stop(); show('play');
  over(false);
  stage.reset(); stage.scene = null; mood = 0;
  if (navigator.wakeLock) navigator.wakeLock.request('screen').then((w) => { wake = w; }).catch(() => {});
  try {
    let sound = true;
    if (filming) { [, sound] = await Promise.all([countdown(), audio.alive(1200)]); if (mode !== 'villain') startTake(sound); }
    await fight(line, sound);
  } catch (e) { if (e !== CANCELLED) { console.error(e); toast('Something went wrong. Start that round again.'); leave(); show('check'); settings(); } }
}

async function countdown() {
  const el = $('count');
  for (const n of ['3', '2', '1']) {
    el.innerHTML = typeSVG(n, { u: 70, pad: 6 }); el.classList.add('on');
    sfx.count(n === '1' ? 1 : 0.3); haptic(8);
    try { await stage.wait(n === '1' ? 620 : 700); } finally { el.classList.remove('on'); }
  }
}

/**
 * Start filming. If the sound is stuck the recorder saves nothing at all, so when nothing arrives
 * film again with the next best sound: everything, then voice only, then none.
 */
function startTake(sound = true) {
  const plain = camera.mic && voice !== false ? camera.stream : null;
  const ways = [sound ? audio.stream : null, plain].filter(Boolean);
  const roll = () => {
    const src = ways.shift() || null;
    try {
      take = new Take(stage.canvas, src);
      take.onlimit = () => { toast('That is the longest a take can be. Your video is ready.'); finish(); };
      take.start();
      $('clock').hidden = false;
    } catch (e) { console.error(e); take = null; filming = false; body.classList.add('dry'); toast('This browser would not record. You can still play.'); return; }
    if (src !== audio.stream) toast(src ? 'Game sounds could not join the video. Your voice still will.' : 'Sound could not join the video this time.');
    const mine = take; let saved = 0, since = 0;
    const watch = setInterval(async () => {
      if (take !== mine) { clearInterval(watch); return; }
      if (!mine.live) return;
      if (mine.chunks.length !== saved) { saved = mine.chunks.length; since = mine.elapsed; return; }
      // Some phones save in big, slow lumps, so only a stopped sound clock counts as stuck this early.
      const quiet = mine.elapsed - since;
      if (quiet < 5000 || (quiet < 25000 && await audio.alive(400))) return;
      if (take !== mine || !mine.live || mine.chunks.length !== saved) return;
      clearInterval(watch);
      if (!saved && src) { mine.drop(); roll(); } // nothing saved yet: start again with simpler sound
      else if (saved) { toast('The phone stopped the recording here. This much was saved.', 5000); finish(); }
    }, 1000);
  };
  roll();
}

/** Write a fight down, once: after the ending, or earlier if they stop filming before it is over. */
function book(m) {
  const r = m && (m.result || m.early); if (!r || m.booked) return r;
  m.booked = true; m.result = last = r; mood = r.win ? 1 : -1;
  if (r.mode === 'villain') { record.add(r); if (r.win) picked = ''; if (!special) settle(prepare('villain'), m.villain, { win: r.win, known: !!picked }); }
  return r;
}

async function fight(line, sound) {
  const opt = { handle: handle(), roster, record };
  match = mode === 'villain' ? new VillainMatch(stage, line, opt) : new BuildMatch(stage, line, opt);
  stage.scene = match;
  if (special && !match.today) toast('Some of today\'s pictures did not load, so this is a normal fight.', 5000);
  lines[mode] = null; prepare(mode); // start fetching the next cast while this one plays
  trim(needed(line));
  const run = match.run();
  // The first frame of the video is what people see before they press play, so the opening line is on screen before the film rolls.
  if (filming && mode === 'villain') { stage.draw(); startTake(sound); }
  match.result = await run; book(match);
  over(true);
}

function over(yes) {
  document.querySelector('.live').hidden = yes; document.querySelector('.over').hidden = !yes;
  if (yes && special) { say($('finish'), take ? 'WATCH IT BACK' : 'TRY AGAIN'); say($('again'), take ? 'TRY AGAIN' : 'MENU'); } else if (yes) { const foe = last && last.mode === 'villain'; say($('finish'), take ? 'WATCH IT BACK' : !foe ? 'PLAY AGAIN' : last.win ? 'NEXT FIGHT' : 'REMATCH'); say($('again'), foe ? (take ? (last.win ? 'NEXT FIGHT' : 'REMATCH') : last.win ? 'MENU' : 'NEXT FIGHT') : take ? 'REMATCH' : 'MENU'); }
}

function leave() {
  if (mode === 'villain') book(match);
  if (music.part !== 'menu') music.stop(); // the tune between fights plays on while you look around
  stage.reset(); stage.scene = null; match = null;
  if (take) { take.drop(); take = null; }
  $('clock').hidden = true; $('pause').hidden = true; if (!$('fix').hidden) unfix(false);
  if (wake) { wake.release().catch(() => {}); wake = null; }
}

async function finish() {
  if (!take) return;
  const t = take, result = book(match) || null, { cover = null } = match || {}; take = null;
  $('clock').hidden = true;
  const r = await t.stop();
  if (r.blob.size < 2000) { toast('That take did not save. Try once more.'); leave(); show('check'); settings(); return; }
  leave();
  const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const file = new File([r.blob], `${APP.fileName}-${stamp}.${r.ext}`, { type: r.type });
  clip = { ...r, file, url: URL.createObjectURL(r.blob), cover, words: result && result.facts ? caption(result) : '' };
  review();
}

// ---- the finished clip -----------------------------------------------------------------------

function review() {
  show('review');
  stage.stop();
  // Let go of the camera and microphone: phones also play sound louder once the microphone is free.
  camera.stop(); audio.mic(null);
  const now = clip;
  if (clip.cover) clip.cover.toBlob((b) => { if (b) now.coverFile = new File([b], clip === now ? now.file.name.replace(/\.\w+$/, '-cover.jpg') : 'cover.jpg', { type: 'image/jpeg' }); now.cover.width = 0; }, 'image/jpeg', 0.92);
  const v = $('clip');
  v.muted = false; v.src = clip.url; v.currentTime = 0;
  const canShare = !!(navigator.canShare && navigator.canShare({ files: [clip.file] }));
  $('share').dataset.act = canShare ? 'share' : 'save';
  say($('share'), canShare ? 'SHARE THE VIDEO' : 'SAVE THE VIDEO');
  $('save').hidden = !canShare;
  $('words').hidden = !clip.words; $('cover').hidden = !clip.cover; $('post').hidden = !clip.words && !clip.cover;
  document.querySelector('.row.three').style.gridTemplateColumns = canShare ? '' : '1fr 1fr';
  v.play().catch(() => { v.muted = true; v.play().catch(() => {}); });
}

function download(url, name) { const a = document.createElement('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); }

/** What to write under the post, ready to paste. */
async function copyWords() {
  try { await navigator.clipboard.writeText(clip.words); toast(`Copied: ${clip.words.split('\n')[0]}`, 4200); }
  catch { toast(clip.words, 9000); }
}

/** The picture people see before they press play. */
async function saveCover() {
  if (!clip.coverFile) { // made ahead of time, because phones only open the share sheet straight after a tap
    toast('The cover is still being made. Try again in a second.'); return;
  }
  const f = clip.coverFile;
  if (navigator.canShare && navigator.canShare({ files: [f] })) { try { await navigator.share({ files: [f] }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  const url = URL.createObjectURL(f); download(url, f.name); setTimeout(() => URL.revokeObjectURL(url), 20000);
  toast('Cover saved. Pick it when you post the video.', 4500);
}

function save() {
  download(clip.url, clip.file.name);
  clip.kept = true;
  toast(iOS ? 'Saved to Files. For Photos, tap Share, then Save Video.' : 'Saved. Look in your downloads.', 4500);
}

async function share() {
  if ($('share').dataset.act === 'save') return save();
  try { await navigator.share({ files: [clip.file] }); clip.kept = true; }
  catch (e) { if (e.name !== 'AbortError') { toast('Sharing did not open, so the video was saved instead.'); save(); } }
}

function backToSet() { $('clip').pause(); $('clip').removeAttribute('src'); $('clip').load(); getReady(mode); }

// ---- being interrupted -------------------------------------------------------------------------

/** Stop the clock, the game and the film together, so nothing happens off camera. */
function hold() { if (take) take.pause(); stage.stop(); music.hold(true); $('pause').hidden = false; }

/** Nobody is looking and nothing is being filmed: let go of the camera and the microphone. An open microphone makes a Mac turn every other sound down. */
const REST = 30000; let resting = 0, rested = false;
function letGo() { if (!document.hidden || take) return; audio.rest(); if (!camera.stream) return; rested = true; camera.stop(); audio.mic(null); }

function away() {
  music.hold(document.hidden); clearTimeout(resting);
  if (document.hidden) { if (take) { take.pause(); stage.stop(); } else resting = setTimeout(letGo, REST); return; }
  audio.unlock();
  const screen = body.dataset.screen, back = rested; rested = false;
  if (!$('ask').hidden && /denied|chrome|closed/.test($('ask').dataset.kind)) camera.answer().then((a) => { if (a === 'granted') allowed(); });
  if (!$('fix').hidden) return; // the round waits for the camera
  if (back && screen === 'check' && !noCam) openCamera();
  else if (back && screen === 'play') camera.start().then((ok) => { if (ok) audio.mic(voice === false ? null : camera.stream, true); });
  if (screen === 'play' && ((take && take.paused) || (camera.on && !camera.alive))) hold();
  else if (screen === 'play' || screen === 'check') stage.start();
}

let stubborn = 0;
async function comeBack() {
  // Sound first: the film cannot run without it.
  await Promise.race([audio.unlock(), new Promise((ok) => { setTimeout(ok, 900); })]);
  if (take && audio.stream && !(await audio.alive(200)) && stubborn++ < 2) { toast('Your phone is still using the sound. Try again in a moment.'); return; }
  stubborn = 0;
  $('pause').hidden = true; music.hold(false);
  if (camera.on && !camera.alive) { const ok = await camera.start(); if (ok) audio.mic(voice === false ? null : camera.stream); else toast('The camera did not come back. The round carries on without it.'); }
  else if (camera.video) camera.video.play().catch(() => {});
  stage.start();
  if (take) { take.resume(); if (!take.live) { toast('Filming stopped when you left. Here is what was saved.'); finish(); } }
}
audio.onhalt = () => { if (take && take.live) hold(); };

// ---- wiring ----------------------------------------------------------------------------------------

const click = (id, fn) => $(id).addEventListener('click', fn);
for (const b of document.querySelectorAll('.bout')) b.addEventListener('click', () => { haptic(); getReady(b.dataset.mode); });
click('book', () => { haptic(); audio.unlock(); album(); });
click('today', () => { haptic(); picked = ''; special = true; lines.villain = null; getReady('villain'); });
$('start').addEventListener('click', () => { audio.unlock().then(() => { if (body.dataset.screen === 'start') lobby(); }); }); // a tap on the poster is enough
click('album-back', home);
click('back', () => { asking++; const from = picked; home(); if (from) album(); });
click('ask-go', async () => {
  audio.unlock();
  if ($('ask').dataset.kind === 'inapp') { try { await navigator.clipboard.writeText(location.href); toast('Link copied. Paste it into Safari or Chrome.'); } catch { toast(location.href, 8000); } return; }
  openCamera(true);
});
click('ask-skip', () => { asking++; noCam = true; audio.unlock(); camera.stop(); if (!$('fix').hidden) unfix(); else settings(); });
click('camoff', () => { haptic(); noCam = false; $('set').hidden = true; openCamera(true); });
click('cam2', () => { haptic(); fix(); });
$('start').addEventListener('click', () => { full.auto(); }, true); // before anything else, so the phone's camera question waits for it
click('full', () => { haptic(); if (full.way === 'icon') toast('iPhones only allow this from the Home Screen. Tap Share, then “Add to Home Screen”, and open the game there.', 9000); else full.flip(); });
click('film', () => { full.auto(); audio.unlock(); haptic(); $('handle').blur(); play(true); });
click('practice', () => { full.auto(); audio.unlock(); $('handle').blur(); play(false); });
click('quit', () => sure('quit', filmed(), 'Tap again to stop. This take will be lost.', () => { leave(); show('check'); getReady(mode); }));
click('stop', finish);
click('again0', () => sure('again0', filmed(), 'Tap again to start over. This take will be lost.', () => { const f = filming; leave(); play(f); }));
click('finish', () => { if (take) { finish(); return; } if (lost()) rematch(); play(false); });
click('again', () => { if (take) sure('again', true, `Tap again for ${special ? 'another try' : last && last.win && last.mode === 'villain' ? 'the next fight' : 'a rematch'}. This take will be lost.`, () => { leave(); if (lost()) rematch(); play(true); }); else if (lost()) { onward(); play(false); } else home(); });
click('share', share); click('save', save); click('words', copyWords); click('cover', saveCover); click('replay', () => sure('replay', clip && !clip.kept, 'Not saved yet. Tap again to play on without it.', backToSet));
click('bin', () => sure('bin', true, 'Tap again to delete this video.', () => { if (clip) { URL.revokeObjectURL(clip.url); clip = null; } backToSet(); toast('Deleted.'); }));
click('play', () => { const v = $('clip'); if (v.muted && !v.paused) { v.muted = false; return; } if (v.paused) v.play().catch(() => {}); else v.pause(); });
for (const ev of ['play', 'pause']) $('clip').addEventListener(ev, () => $('play').classList.toggle('going', !$('clip').paused));
document.querySelector('#pause button').addEventListener('click', comeBack);
const flip = () => { audio.unlock(); audio.mute(!audio.muted); keep.set('muted', audio.muted ? '1' : ''); press($('snd'), !audio.muted); press($('snd2'), !audio.muted); };
click('snd', flip); click('snd2', flip);
click('tunes', () => { audio.unlock(); audio.tune(!audio.music); keep.set('nomusic', audio.music ? '' : '1'); press($('tunes'), audio.music); }); // off: room for a song added later
click('mic', async () => {
  const b = $('mic'), was = b.getAttribute('aria-pressed') === 'true';
  voice = !was;
  if (was) { audio.mic(null); press(b, false); return; }
  if (camera.stream && camera.stream.getAudioTracks().length) { audio.mic(camera.stream); press(b, true); return; }
  if (await (camera.on ? Promise.resolve(false) : camera.startMic())) { audio.mic(camera.stream, true); press(b, true); } else { voice = null; toast('The microphone is blocked for this page.'); }
});
// Get ready: a laptop's picture can be dragged and sized until the player's face is in the outline.
const fingers = new Map();
try { Object.assign(camera.frame, JSON.parse(keep.get('frame', '{}'))); camera.move(0, 0); } catch { /* never moved */ }
const framing = () => body.dataset.screen === 'check' && body.classList.contains('loose'), framed = () => keep.set('frame', JSON.stringify(camera.frame));
$('stage').addEventListener('pointerdown', (e) => { if (!framing()) return; fingers.set(e.pointerId, [e.clientX, e.clientY]); try { $('stage').setPointerCapture(e.pointerId); } catch { /* it still follows while over the picture */ } });
$('stage').addEventListener('pointermove', (e) => {
  const was = fingers.get(e.pointerId); if (!was || !framing()) return;
  const k = W / $('stage').clientWidth, others = [...fingers].filter(([id]) => id !== e.pointerId).map(([, p]) => p), far = (p) => (others.length ? Math.hypot(p[0] - others[0][0], p[1] - others[0][1]) : 0), now = [e.clientX, e.clientY], share = others.length ? 0.5 : 1;
  camera.move((now[0] - was[0]) * k * share, (now[1] - was[1]) * k * share, others.length && far(was) > 20 ? far(now) / far(was) : 1); fingers.set(e.pointerId, now);
});
for (const ev of ['pointerup', 'pointercancel']) $('stage').addEventListener(ev, (e) => { if (fingers.delete(e.pointerId)) framed(); });
$('stage').addEventListener('wheel', (e) => { if (!framing()) return; e.preventDefault(); camera.move(0, 0, Math.exp(-e.deltaY * 0.0022)); framed(); }, { passive: false });
$('handle').addEventListener('input', (e) => { const v = e.target.value.replace(/^@+/, '').replace(/[^A-Za-z0-9._-]/g, ''); if (v !== e.target.value) e.target.value = v; keep.set('handle', v); });
$('handle').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });

document.addEventListener('visibilitychange', away);
document.addEventListener('pointerdown', () => { if (take && !audio.ready) audio.unlock(); }, true);
addEventListener('pageshow', () => audio.unlock && body.dataset.screen !== 'start' && audio.unlock());
addEventListener('resize', fit);
addEventListener('orientationchange', () => setTimeout(fit, 250));
for (const ev of ['gesturestart', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(ev, (e) => { if (e.target.tagName !== 'INPUT') e.preventDefault(); }, { passive: false });

// The room's own colours, spread behind the frame on screens taller than the video.
const amb = $('ambient').getContext('2d'); let lastAmb = 0;
stage.onframe = () => {
  if (take && !$('clock').hidden) { const s = Math.floor(take.elapsed / 1000), t = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, e = $('clock').lastElementChild; if (e.textContent !== t) e.textContent = t; }
  if (stage.time - lastAmb > 0.4 || stage.time < lastAmb) { lastAmb = stage.time; amb.drawImage(stage.canvas, 0, 0, 18, 36); }
};

document.title = APP.title.toLowerCase().replace(/\b./g, (c) => c.toUpperCase());
for (const el of document.querySelectorAll('[data-type]')) lettered(el, el.dataset.type, { u: 50, track: 3 });
lettered(document.querySelector('#pause span'), 'KEEP GOING', { u: 50, track: 5 });
if (keep.get('muted', '')) audio.mute(true);
if (keep.get('nomusic', '')) audio.tune(false);
if (inApp) $('slogan').textContent = 'To save videos, tap ••• then Open in browser';
fit();
const corner = () => { const w = full.way, b = $('full'); b.hidden = !w || (w === 'icon' && !!inApp); b.classList.toggle('on', full.on); b.setAttribute('aria-label', full.on ? 'Leave full screen' : 'Full screen'); body.classList.toggle('hasfull', !b.hidden); };
full.onchange = () => { corner(); fit(); }; corner();
camera.onallow(allowed);

const boot = loadRoster().then((r) => {
  roster = r;
  standing(); poster();
  // Loaded again only so that an iPhone asks for the camera once more: back to where they were.
  try { const b = JSON.parse(once.get('back') || 'null'); once.set('back', ''); if (b) { picked = b.picked; special = b.special; getReady(b.mode); } } catch { /* start at the front */ }
  // Fetch the first cast quietly while the poster is up.
  setTimeout(() => prepare('villain'), 500);
}).catch((e) => { console.error(e); toast('The characters could not be loaded. Reload to try again.', 9000); });

// For testing only: open the page with ?test (or a stand-in camera, ?feed=dark) to look inside.
if (/[?&](test|feed)/.test(location.search)) window.__app = { stage, camera, audio, poster, place, hang, FACES, get trio() { return onPoster; }, get match() { return match; }, get take() { return take; }, get clip() { return clip; }, get roster() { return roster; }, get lines() { return lines; }, get picked() { return picked; }, record, load };
