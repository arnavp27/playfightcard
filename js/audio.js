// Every sound is synthesised here. Game sounds go to the speaker and into the recording;
// the microphone goes only into the recording, so there is no feedback.

let ctx = null, game = null, speaker = null, mixed = null, tape = null, micNode = null, hiss = null;
let muted = false;
// The soundtrack has a channel of its own, so it can step back for a big hit or for the player's voice.
let score = null, dip = null, step = null, ear = null, earTimer = 0, tune = true, into = null;
let desk = null, aside = null; // in the recording only: where voice and game meet, and the game stepping aside for the voice
const LOUD = 0.42; // the soundtrack next to the effects
// Opening the microphone can change an iPhone's sample rate, which makes an engine built earlier crackle.
const REBUILD = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Android/.test(navigator.userAgent);

/**
 * What the phone thinks this page is. An iPhone on silent mutes a page that only plays sounds, unless it says it is a player ('playback').
 * With the camera on, the phone knows best by itself ('auto').
 */
export function session(type) { try { if (navigator.audioSession) navigator.audioSession.type = type; } catch { /* only Safari has it */ } }
let told = false;

export const audio = {
  get ready() { return !!ctx && ctx.state === 'running'; },
  get stream() { return tape && tape.stream; },
  get muted() { return muted; },
  onhalt: null, // called when the phone takes the sound away: a call, an alarm, Siri

  /** Call from a tap: phones only allow sound after one. */
  unlock() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return Promise.resolve();
      if (!told) { told = true; session('playback'); }
      try { ctx = new AC({ latencyHint: 'interactive' }); } catch { return Promise.resolve(); }
      game = ctx.createGain(); game.gain.value = muted ? 0 : 0.8;
      const squash = ctx.createDynamicsCompressor();
      squash.threshold.value = -14; squash.ratio.value = 5; squash.attack.value = 0.003; squash.release.value = 0.16;
      speaker = ctx.createGain(); mixed = ctx.createGain(); mixed.gain.value = 0.9;
      // A ceiling just under the limit, so the big finish never crackles. It leaves everything quieter alone.
      const ceiling = ctx.createDynamicsCompressor(), even = ctx.createGain();
      ceiling.threshold.value = -1; ceiling.knee.value = 0; ceiling.ratio.value = 20; ceiling.attack.value = 0.001; ceiling.release.value = 0.1; even.gain.value = 0.9;
      game.connect(squash); squash.connect(ceiling); ceiling.connect(even); even.connect(speaker); even.connect(mixed); speaker.connect(ctx.destination);
      score = ctx.createGain(); dip = ctx.createGain(); step = ctx.createGain(); score.gain.value = muted || !tune ? 0 : LOUD;
      score.connect(dip); dip.connect(step); step.connect(ceiling);
      const n = ctx.sampleRate * 2, buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      hiss = buf;
      if (ctx.createMediaStreamDestination) {
        tape = ctx.createMediaStreamDestination(); aside = ctx.createGain(); desk = ctx.createDynamicsCompressor();
        // A shout on top of a fanfare must not crackle: nothing leaves the desk louder than this.
        const trim = ctx.createGain(); trim.gain.value = 0.94;
        desk.threshold.value = -2; desk.knee.value = 0; desk.ratio.value = 20; desk.attack.value = 0.001; desk.release.value = 0.09;
        mixed.connect(aside); aside.connect(desk); desk.connect(trim); trim.connect(tape);
        // Safari stops writing the video when no sound is arriving, and skips time on exact silence.
        // A hiss far too faint to hear (80 dB down), in the recording only, keeps every quiet moment.
        const idle = ctx.createBufferSource(), faint = ctx.createGain();
        idle.buffer = hiss; idle.loop = true; faint.gain.value = 0.0001;
        idle.connect(faint); faint.connect(mixed); idle.start();
      }
      const made = ctx;
      made.onstatechange = () => { if (made === ctx && made.state !== 'running' && made.state !== 'closed' && audio.onhalt) audio.onhalt(); };
    }
    return ctx.state === 'running' ? Promise.resolve() : ctx.resume().catch(() => {});
  },

  /** Put a voice in the recording, or take it out with null. fresh: nothing is being filmed, so the engine may restart. */
  mic(stream, fresh = false) {
    if (micNode) { micNode.disconnect(); micNode = null; clearInterval(earTimer); if (step) for (const g of [step, aside]) if (g) g.gain.setTargetAtTime(1, ctx.currentTime, 0.2); }
    if (fresh && REBUILD && stream && ctx) { ctx.close().catch(() => {}); ctx = null; this.unlock(); }
    if (!ctx || !tape || !stream || !stream.getAudioTracks().length) return;
    micNode = ctx.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
    // The voice is why people watch: rumble out, quiet words up, loud ones held.
    const cut = ctx.createBiquadFilter(), even = ctx.createDynamicsCompressor(), g = ctx.createGain();
    cut.type = 'highpass'; cut.frequency.value = 90;
    even.threshold.value = -24; even.knee.value = 12; even.ratio.value = 3; even.attack.value = 0.004; even.release.value = 0.2; g.gain.value = 0.85;
    micNode.connect(cut); cut.connect(even); even.connect(g); g.connect(desk);
    listen(micNode);
  },

  /** Is the sound clock moving? A stuck one (a phone call, an odd microphone) keeps the recorder from saving anything. */
  async alive(ms) { if (!ctx) return false; const t = ctx.currentTime; await new Promise((ok) => { setTimeout(ok, ms); }); return !!ctx && ctx.currentTime > t; },

  mute(v) { muted = v; if (game) { game.gain.setTargetAtTime(v ? 0 : 0.8, ctx.currentTime, 0.02); score.gain.setTargetAtTime(v || !tune ? 0 : LOUD, ctx.currentTime, 0.02); } },

  /** The soundtrack on its own, for people who want to add their own song later. */
  get music() { return tune; },
  tune(v) { tune = v; if (score) score.gain.setTargetAtTime(v && !muted ? LOUD : 0, ctx.currentTime, 0.06); },
  /** Where the soundtrack plays, or null while there is no sound at all. */
  get score() { return ctx && ctx.state === 'running' ? { ctx, out: score } : null; },
};

/** While the player is talking the soundtrack goes down, and in the recording everything else does too. */
function listen(node) {
  ear = ctx.createAnalyser(); ear.fftSize = 512; node.connect(ear);
  const d = new Uint8Array(512); let calm = 0;
  clearInterval(earTimer);
  earTimer = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    ear.getByteTimeDomainData(d); let e = 0; for (const x of d) e += (x - 128) ** 2;
    if (Math.sqrt(e / 512) / 128 > 0.045) { calm = 8; step.gain.setTargetAtTime(0.42, ctx.currentTime, 0.07); aside.gain.setTargetAtTime(0.66, ctx.currentTime, 0.06); } else if (calm && --calm === 0) for (const g of [step, aside]) g.gain.setTargetAtTime(1, ctx.currentTime, 0.4);
  }, 90);
}

/** Make room for something big. */
function room(t, v, dur) { if (into || !dip || v < 0.45) return; const g = dip.gain, low = Math.max(0.22, 1 - v * 0.8); g.cancelScheduledValues(t); g.setTargetAtTime(low, t, 0.012); g.setTargetAtTime(1, t + 0.09 + dur * 0.4, 0.16); }

/** The same instruments, played into the soundtrack's channel. */
export function through(fn) { into = score; try { fn({ tone, noise, thud, clang, ctx, out: score }); } finally { into = null; } }

// ---- building blocks ----------------------------------------------------------

const on = () => ctx && !muted && ctx.state === 'running';
const now = () => ctx.currentTime + 0.004;

function shape(t, a, hold, r, peak) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + a);
  g.gain.setValueAtTime(Math.max(0.0002, peak), t + a + hold);
  g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + r);
  g.connect(into || game);
  return g;
}

function tone(t, f0, f1, dur, vol, type = 'sine', { a = 0.003, hold = 0, lp = 0, det = 0 } = {}) {
  const o = ctx.createOscillator(), g = shape(t, a, hold, dur, vol);
  o.type = type; o.detune.value = det;
  o.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(18, f1), t + a + hold + dur);
  if (lp) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; o.connect(f); f.connect(g); } else o.connect(g);
  o.start(t); o.stop(t + a + hold + dur + 0.03);
  return o;
}

function noise(t, dur, vol, { type = 'bandpass', f0 = 1000, f1 = f0, q = 1, a = 0.002, hold = 0 } = {}) {
  const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = shape(t, a, hold, dur, vol);
  s.buffer = hiss; s.loop = true;
  f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + hold + dur);
  s.connect(f); f.connect(g);
  s.start(t, Math.random() * 1.5); s.stop(t + a + hold + dur + 0.03);
}

function brass(t, freqs, dur, vol, { a = 0.03, bright = 1900 } = {}) {
  for (const f of freqs) for (const d of [-9, 0, 8]) tone(t, f, f, dur * 0.4, vol / freqs.length, 'sawtooth', { a, hold: dur * 0.6, lp: bright, det: d });
}

function crowd(t, dur, vol, up) {
  // Many voices at once is close to noise pushed through a few vowel-shaped bands.
  for (const [f, v] of [[520, 1], [900, 0.8], [1700, 0.45], [2900, 0.25]]) noise(t, dur * 0.6, vol * v, { f0: up ? f * 0.8 : f * 1.1, f1: up ? f * 1.12 : f * 0.6, q: 1.6, a: up ? 0.25 : 0.12, hold: dur * 0.4 });
}

let fuzz = null;
/** A deep hit, driven hard. A phone's speaker cannot play the low part, so the overtones have to carry the weight. */
function thud(t, f0, f1, dur, vol, drive = 0.8) {
  if (!fuzz) { fuzz = new Float32Array(513); for (let i = 0; i < 513; i++) fuzz[i] = Math.tanh((i / 256 - 1) * 4.5); }
  room(t, vol, dur);
  const o = ctx.createOscillator(), pre = ctx.createGain(), w = ctx.createWaveShaper(), f = ctx.createBiquadFilter(), g = shape(t, 0.002, 0.02, dur, vol);
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.75);
  pre.gain.value = drive; w.curve = fuzz; f.type = 'lowpass'; f.frequency.setValueAtTime(2600, t); f.frequency.exponentialRampToValueAtTime(320, t + dur * 0.8);
  o.connect(pre); pre.connect(w); w.connect(f); f.connect(g);
  o.start(t); o.stop(t + dur + 0.06);
}

const any = (a, b) => a + Math.random() * (b - a);
/** Struck metal: partials that do not agree with each other. */
function clang(t, f, dur, vol) { for (const [m, v] of [[1, 1], [2.56, 0.8], [4.18, 0.6], [6.23, 0.42], [9.6, 0.25]]) tone(t, f * m, f * m * 0.996, dur / (1 + m * 0.12), vol * v, 'triangle'); }

/** What each style of villain sounds like when it hits. */
const STYLE = {
  fire(t, v) { noise(t, 0.85, 0.5 * v, { type: 'lowpass', f0: 280, f1: 2600, q: 0.7, a: 0.05 }); thud(t + 0.04, 130, 34, 0.5, 0.5 * v); for (let i = 0; i < 14 * v; i++) noise(t + any(0.05, 0.9), 0.012, 0.16 * v, { f0: any(1800, 5200), q: 2 }); },
  shock(t, v) { for (let i = 0; i < 18 * v; i++) tone(t + any(0, 0.5), any(1400, 5600), any(260, 900), 0.035, 0.2 * v, 'sawtooth'); for (let i = 0; i < 7; i++) noise(t + i * 0.055 + any(0, 0.03), 0.035, 0.34 * v, { type: 'highpass', f0: any(2600, 5000), q: 0.6 }); tone(t, 98, 92, 0.4, 0.22 * v, 'sawtooth', { lp: 3200 }); thud(t, 160, 44, 0.3, 0.5 * v); },
  claw(t, v) { for (let i = 0; i < 4; i++) noise(t + i * 0.052, 0.11, 0.5 * v, { f0: 6800, f1: 1500, q: 2.2 }); for (const f of [3900, 5230]) tone(t + 0.05, f, f * 0.99, 0.4, 0.04 * v, 'triangle'); thud(t + 0.1, 150, 44, 0.24, 0.4 * v); },
  cosmic(t, v) { noise(t, 0.03, 0.3 * v, { f0: 180, f1: 4400, q: 1, a: 0.22 }); thud(t + 0.23, 105, 25, 1.1, 0.75 * v); for (const [i, m] of [1, 1.5, 2.01, 3.02, 4.5].entries()) tone(t + 0.23 + i * 0.03, 392 * m, 392 * m, 1, 0.055 * v); },
  magic(t, v) { for (const [i, f] of [523, 659, 831, 1047, 1319, 1661, 2093].entries()) tone(t + i * 0.04, f, f * 1.01, 0.5, 0.2 * v, 'triangle'); noise(t, 0.3, 0.6 * v, { f0: 700, f1: 5200, q: 1.1, a: 0.12 }); tone(t + 0.2, 131, 98, 0.7, 0.22 * v, 'sawtooth', { lp: 900 }); },
  shadow(t, v) { for (let i = 0; i < 7; i++) noise(t + i * 0.028, 0.13, 0.24 * v, { f0: 1900 + i * 320, f1: 7200, q: 4 }); for (const f of [49, 51.9, 73.4]) tone(t, f, f * 0.94, 0.7, 0.18 * v, 'sawtooth', { a: 0.04, hold: 0.2, lp: 360 }); thud(t + 0.05, 120, 30, 0.6, 0.5 * v); },
  smash(t, v) { thud(t, 160, 27, 0.95, 0.85 * v, 1); thud(t + 0.13, 96, 30, 0.6, 0.5 * v); noise(t, 1, 0.55 * v, { type: 'lowpass', f0: 1400, f1: 70, q: 0.5 }); for (let i = 0; i < 10 * v; i++) noise(t + any(0.1, 0.9), 0.03, 0.2 * v, { f0: any(260, 900), q: 1.6 }); },
  goo(t, v) { for (let i = 0; i < 9; i++) noise(t + any(0, 0.5), 0.13, 0.42 * v, { f0: any(320, 1000), f1: any(110, 240), q: 6 }); tone(t, 170, 62, 0.4, 0.3 * v, 'sawtooth', { lp: 500 }); thud(t + 0.06, 110, 36, 0.4, 0.4 * v); },
  metal(t, v) { clang(t, 208, 1.5, 0.36 * v); clang(t + 0.05, 311, 1.1, 0.22 * v); noise(t, 0.05, 0.5 * v, { type: 'highpass', f0: 2600, q: 0.5 }); thud(t, 140, 40, 0.34, 0.55 * v); },
  dust(t, v) { noise(t, 0.6, 0.42 * v, { f0: 420, f1: 3000, q: 0.6, a: 0.26 }); noise(t + 0.2, 0.7, 0.24 * v, { type: 'highpass', f0: 3800, f1: 6500, q: 0.4, a: 0.1 }); thud(t + 0.12, 100, 34, 0.5, 0.45 * v); },
  water(t, v) { noise(t, 1, 0.55 * v, { type: 'lowpass', f0: 420, f1: 3400, q: 0.6, a: 0.12 }); noise(t + 0.25, 0.8, 0.24 * v, { type: 'highpass', f0: 3000, f1: 5200, q: 0.4 }); for (let i = 0; i < 10 * v; i++) { const f = any(280, 620); tone(t + any(0.2, 1), f, f * 2, 0.06, 0.08 * v); } thud(t + 0.06, 110, 32, 0.5, 0.4 * v); },
};

/** One sound for each kind of hero move. k: a little higher or lower for every hero. */
const MOVE = {
  beam(t, v, k) { tone(t, 700 * k, 2300 * k, 0.16, 0.34 * v, 'sawtooth', { lp: 6000 }); tone(t + 0.12, 1500 * k, 380 * k, 0.32, 0.3 * v, 'sawtooth', { lp: 5000 }); noise(t + 0.1, 0.3, 0.6 * v, { type: 'highpass', f0: 3200, q: 0.6 }); thud(t + 0.14, 190 * k, 48, 0.3, 0.6 * v); },
  shield(t, v, k) { clang(t, 520 * k, 1.5, 0.42 * v); clang(t + 0.13, 780 * k, 0.8, 0.2 * v); noise(t, 0.04, 1 * v, { type: 'highpass', f0: 3000, q: 0.5 }); thud(t, 210, 60, 0.18, 0.6 * v); },
  thunder(t, v, k) { STYLE.shock(t, v); noise(t + 0.05, 1.1, 1.1 * v, { type: 'lowpass', f0: 1300 * k, f1: 70, q: 0.6 }); thud(t + 0.03, 120 * k, 28, 0.8, 0.8 * v); },
  smash(t, v, k) { for (const d of [0, 11]) tone(t, 92 * k, 52 * k, 0.24, 0.42 * v, 'sawtooth', { lp: 520, hold: 0.06, det: d }); STYLE.smash(t + 0.08, v); },
  guns(t, v, k) { for (let i = 0; i < 5; i++) { const at = t + i * 0.075; noise(at, 0.07, 1.5 * v, { type: 'lowpass', f0: 5200 * k, f1: 420, q: 0.7 }); thud(at, 200 * k, 62, 0.09, 0.6 * v); } },
  arrow(t, v, k) { noise(t, 0.05, 0.9 * v, { f0: 1100, f1: 5600, q: 1.6, a: 0.09 }); thud(t + 0.14, 340 * k, 88, 0.12, 0.9 * v); for (let i = 0; i < 4; i++) tone(t + 0.16 + i * 0.045, 250 * k, 205 * k, 0.04, (0.26 - i * 0.05) * v, 'triangle'); },
  gust(t, v, k) { noise(t, 0.4, 1.5 * v, { f0: 260 * k, f1: 2900 * k, q: 0.8, a: 0.1 }); noise(t + 0.18, 0.3, 0.8 * v, { f0: 3400, f1: 500, q: 1 }); },
  metal(t, v, k) { clang(t, 165 * k, 1.5, 0.52 * v); thud(t, 170, 40, 0.34, 0.8 * v); noise(t, 0.05, 1 * v, { type: 'highpass', f0: 2300, q: 0.5 }); },
  hex(t, v, k) { for (const m of [1, 1.06, 1.5]) tone(t, 210 * k * m, 470 * k * m, 0.3, 0.2 * v, 'sawtooth', { a: 0.1, lp: 1900 }); for (let i = 0; i < 9; i++) tone(t + any(0, 0.45), any(900, 2600), any(500, 3000), 0.05, 0.12 * v, 'square', { lp: 4000 }); noise(t, 0.4, 0.7 * v, { f0: 300, f1: 2400, q: 3 }); },
  blur(t, v, k) { noise(t, 0.1, 1.5 * v, { f0: 340, f1: 7000 * k, q: 1.3, a: 0.06 }); noise(t + 0.15, 0.2, 1.3 * v, { f0: 7000 * k, f1: 300, q: 1.3 }); tone(t, 300 * k, 1600 * k, 0.14, 0.16 * v, 'sawtooth', { lp: 2600 }); },
  shrink(t, v, k) { tone(t, 1900 * k, 190 * k, 0.17, 0.34 * v, 'square', { lp: 3400 }); tone(t + 0.22, 110 * k, 760 * k, 0.17, 0.42 * v, 'square', { lp: 3400 }); thud(t + 0.38, 210 * k, 50, 0.26, 0.8 * v); },
  web(t, v, k) { for (const d of [0, 0.085]) { noise(t + d, 0.075, 2 * v, { f0: 3600 * k, f1: 800, q: 1.8 }); tone(t + d, 2000 * k, 480 * k, 0.07, 0.26 * v, 'square', { lp: 4600 }); } noise(t + 0.17, 0.09, 1 * v, { type: 'lowpass', f0: 1800, f1: 260, q: 1 }); },
  claw(t, v, k) { for (let i = 0; i < 3; i++) noise(t + i * 0.036, 0.09, 1.7 * v, { f0: 4300 * k, f1: 8200, q: 4 }); clang(t + 0.05, 1500 * k, 0.8, 0.26 * v); noise(t + 0.16, 0.13, 1.4 * v, { f0: 6400, f1: 1300, q: 1.8 }); },
  sonic(t, v, k) { for (let i = 0; i < 5; i++) tone(t + i * 0.075, 118 * k, 78 * k, 0.05, 0.5 * v, 'square', { lp: 520 + i * 480 }); thud(t, 150 * k, 44, 0.3, 0.5 * v); },
  blade(t, v, k) { noise(t, 0.1, 1.3 * v, { f0: 1900, f1: 7600, q: 2.4, a: 0.04 }); clang(t + 0.05, 1240 * k, 1, 0.24 * v); tone(t + 0.05, 4950 * k, 4900 * k, 0.6, 0.06 * v); },
  spell(t, v, k) { for (const [i, m] of [1, 1.26, 1.5, 2, 2.52, 3].entries()) tone(t + i * 0.045, 440 * k * m, 444 * k * m, 0.55, 0.2 * v, 'triangle'); noise(t, 0.34, 0.8 * v, { f0: 600, f1: 4800, q: 1.2, a: 0.13 }); thud(t + 0.2, 130 * k, 46, 0.4, 0.5 * v); },
  cosmic(t, v, k) { noise(t, 0.04, 0.8 * v, { f0: 200, f1: 4600, q: 1, a: 0.16 }); thud(t + 0.17, 125 * k, 28, 0.8, 0.8 * v); for (const m of [1, 1.5, 2, 3]) tone(t + 0.17, 440 * k * m, 440 * k * m, 0.9, 0.1 * v); },
  boom(t, v, k) { noise(t, 0.04, 0.6 * v, { f0: 900, f1: 2400, q: 2, a: 0.13 }); thud(t + 0.15, 190 * k, 27, 0.9, 1 * v, 1); noise(t + 0.15, 0.7, 1.2 * v, { type: 'lowpass', f0: 3800, f1: 90, q: 0.6 }); STYLE.fire(t + 0.2, 0.5 * v); },
  wood(t, v, k) { for (let i = 0; i < 6; i++) tone(t + i * 0.055, 150 * k * (1 + i * 0.13), 190 * k * (1 + i * 0.13), 0.045, 0.34 * v, 'sawtooth', { lp: 1100 }); for (let i = 0; i < 8; i++) noise(t + any(0, 0.4), 0.016, 0.9 * v, { f0: any(700, 2100), q: 3 }); thud(t + 0.3, 130 * k, 46, 0.24, 0.7 * v); },
  psychic(t, v, k) { for (const [f, d] of [[494, 0], [499.5, 0], [740, 0.06], [246, 0.02]]) tone(t + d, f * k, f * k * 1.03, 0.65, 0.2 * v, 'sine', { a: 0.1 }); noise(t, 0.4, 0.4 * v, { f0: 1400, f1: 2300, q: 7, a: 0.1 }); },
  rings(t, v, k) { for (let i = 0; i < 6; i++) clang(t + i * 0.055, 660 * k * Math.pow(1.122, i), 0.7, 0.18 * v); thud(t + 0.3, 150 * k, 48, 0.28, 0.6 * v); },
  moon(t, v, k) { for (const d of [0, 0.09, 0.18]) noise(t + d, 0.09, 0.9 * v, { f0: 1500, f1: 6200, q: 2.6, a: 0.03 }); for (const m of [1, 2.01, 2.99]) tone(t + 0.2, 659 * k * m, 659 * k * m, 0.95, 0.12 * v / m); },
  stretch(t, v, k) { tone(t, 100 * k, 520 * k, 0.2, 0.5 * v, 'triangle'); for (let i = 0; i < 5; i++) tone(t + 0.22 + i * 0.05, (330 - i * 34) * k, (230 - i * 24) * k, 0.045, (0.46 - i * 0.07) * v, 'triangle'); thud(t + 0.2, 200, 58, 0.2, 0.7 * v); },
  fire(t, v, k) { STYLE.fire(t, 1.2 * v); tone(t, 90 * k, 180 * k, 0.4, 0.26 * v, 'sawtooth', { lp: 520, a: 0.08 }); },
  force(t, v, k) { for (const m of [1, 1.005, 2]) tone(t, 150 * k * m, 310 * k * m, 0.4, 0.28 * v, 'sine', { a: 0.07 }); noise(t, 0.4, 0.6 * v, { type: 'lowpass', f0: 260, f1: 1500, q: 2.4, a: 0.08 }); clang(t + 0.3, 1050 * k, 0.6, 0.08 * v); },
  bamf(t, v, k) { noise(t, 0.16, 1.9 * v, { type: 'lowpass', f0: 4200, f1: 170, q: 0.9 }); thud(t, 250 * k, 52, 0.24, 0.8 * v); noise(t + 0.16, 0.05, 0.9 * v, { f0: 320, f1: 3600, q: 1.1, a: 0.12 }); },
  cards(t, v, k) { for (let i = 0; i < 3; i++) { noise(t + i * 0.055, 0.03, 1.5 * v, { f0: 4600, q: 1 }); thud(t + 0.2 + i * 0.075, (230 - i * 20) * k, 48, 0.2, 0.66 * v); noise(t + 0.2 + i * 0.075, 0.14, 0.7 * v, { type: 'lowpass', f0: 2600, f1: 260, q: 0.7 }); } },
  ice(t, v, k) { for (let i = 0; i < 14; i++) { const f = any(2400, 7200) * k; tone(t + any(0, 0.3), f, f * 0.99, any(0.04, 0.16), 0.15 * v, 'triangle'); } noise(t, 0.3, 0.8 * v, { type: 'highpass', f0: 4800, q: 0.6 }); clang(t + 0.04, 1180 * k, 0.8, 0.2 * v); },
};

// Every character has a tune of their own: a few notes picked by their name, all in E minor so it fits the soundtrack.
const SCALE = [329.6, 392, 440, 493.9, 587.3, 659.3, 784, 880], BEATS = [[0, 1, 2, 3], [0, 1.5, 2, 3.5], [0, 0.75, 2.25, 3], [0, 1, 3, 3.5], [0, 0.5, 1, 3]];
export function tuneOf(id) { let h = 2166136261; for (const c of `${id}!`) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; h >>>= 0; const at = (i) => (h >>> (i * 3)) & 7, notes = [at(0), at(1), at(2), at(3)]; if (notes[1] === notes[0]) notes[1] = (notes[1] + 2) % 8; return { notes: notes.map((n) => SCALE[n]), beat: BEATS[(h >>> 13) % 5], pitch: 0.88 + ((h >>> 17) % 31) / 100 }; }

// ---- the sounds -----------------------------------------------------------------

export const sfx = {
  /** One card passing the marker. p: 0 at full speed, 1 when nearly stopped. */
  tick(p = 0) { if (!on()) return; const t = now(); tone(t, 1500 - p * 620, 900 - p * 360, 0.03 + p * 0.03, 0.1 + p * 0.16, 'triangle'); noise(t, 0.018, 0.1 + p * 0.12, { f0: 3800 - p * 1400, q: 1.2 }); },
  tap() { if (!on()) return; const t = now(); tone(t, 420, 640, 0.07, 0.16, 'triangle'); },
  whoosh(v = 0.2) { if (!on()) return; noise(now(), 0.24, v, { f0: 500, f1: 3400, q: 0.9, a: 0.05 }); },
  land() { if (!on()) return; const t = now(); tone(t, 210, 84, 0.16, 0.5); noise(t, 0.06, 0.28, { f0: 2400, q: 0.7 }); for (const [i, f] of [659, 988, 1319].entries()) tone(t + 0.02 + i * 0.045, f, f, 0.3, 0.1, 'triangle'); },
  bell(times = 1, gap = 0.21) {
    if (!on()) return;
    for (let i = 0; i < times; i++) { const t = now() + i * gap; for (const [m, v, d] of [[1, 0.24, 1.5], [2.01, 0.15, 1.1], [2.74, 0.13, 0.8], [3.76, 0.08, 0.5], [5.42, 0.06, 0.3]]) tone(t, 622 * m, 620 * m, d, v); noise(t, 0.03, 0.26, { f0: 5200, q: 0.8 }); }
  },
  /** Locked in. q: 0 awful to 1 perfect. */
  slam(q = 0.5) {
    if (!on()) return;
    const t = now();
    tone(t, 190, 42, 0.24, 0.85); noise(t, 0.09, 0.5, { type: 'lowpass', f0: 3800, f1: 420, q: 0.5 });
    for (const f of [1180, 1730, 2410]) tone(t, f, f * 0.985, 0.09, 0.07, 'square');
    if (q > 0.84) for (const [i, f] of [784, 988, 1175, 1568].entries()) tone(t + 0.09 + i * 0.055, f, f, 0.26, 0.13, 'triangle');
    else if (q < 0.42) { tone(t + 0.12, 196, 174, 0.14, 0.26, 'sawtooth', { lp: 900, hold: 0.05 }); tone(t + 0.33, 156, 116, 0.34, 0.28, 'sawtooth', { lp: 800, hold: 0.06 }); }
  },
  /** The villain arrives. */
  boom() { if (!on()) return; const t = now(); tone(t, 118, 27, 1.05, 1); noise(t, 0.5, 0.5, { type: 'lowpass', f0: 2600, f1: 90, q: 0.4 }); brass(t + 0.03, [98, 146.8, 155.6], 0.85, 0.42, { bright: 1150 }); },
  count(p) { if (!on()) return; tone(now(), 260 + p * 520, 260 + p * 520, 0.035, 0.14, 'square', { lp: 2600 }); },
  note(i) { if (!on()) return; const s = [523, 587, 659, 784, 880, 1047, 1175, 1319, 1568, 1760, 2093, 2349], t = now(); tone(t, s[i % 12], s[i % 12], 0.17, 0.17, 'triangle'); noise(t, 0.02, 0.14, { f0: 2700, q: 1 }); },
  /** A hero lands a punch in the finale. */
  punch(p, v) { if (!on()) return; const t = now(); tone(t, 150 + p * 60, 48, 0.2, 0.8); noise(t, 0.07, 0.55, { f0: 1500 + p * 900, q: 0.6 }); const f = 330 * Math.pow(2, p * 1.1); tone(t + 0.02, f, f, 0.2, v > 60 ? 0.17 : 0.08, 'sawtooth', { lp: 2400 }); },
  heart() { if (!on()) return; const t = now(); tone(t, 74, 40, 0.15, 0.95); tone(t + 0.21, 64, 36, 0.19, 0.7); },
  riser(d) { if (!on()) return; const t = now(); noise(t, 0.05, 0.22, { f0: 300, f1: 4200, q: 1.4, a: d }); tone(t, 110, 440, 0.06, 0.13, 'sawtooth', { a: d, lp: 1500 }); },
  win() {
    if (!on()) return;
    const t = now();
    sfx.bell(3, 0.17);
    brass(t + 0.1, [392, 494, 587], 0.15, 0.4); brass(t + 0.3, [392, 494, 587], 0.12, 0.38); brass(t + 0.47, [523, 659, 784], 0.95, 0.52, { bright: 2800 });
    crowd(t + 0.12, 3.4, 0.36, true);
    for (const d of [0, 0.23, 0.46]) for (const f of [466, 554, 698]) tone(t + 1.45 + d, f, f * 0.985, d > 0.4 ? 0.3 : 0.05, 0.085, 'sawtooth', { a: 0.012, hold: d > 0.4 ? 0.42 : 0.1, lp: 3200 });
  },
  // Heroes. id picks the pitch and the tune, so no two sound quite the same.
  move(kind, id, v = 1) { if (!on()) return; (MOVE[kind] || MOVE.blade)(now(), v, tuneOf(id).pitch); },
  /** A character's own few notes. low: for villains. */
  motif(id, v = 1, low = false) {
    if (!on()) return;
    const t = now(), { notes, beat } = tuneOf(id), step = low ? 0.17 : 0.105;
    notes.forEach((f, i) => { const at = t + beat[i] * step, last = i === 3; if (low) { brass(at, [f / 4, f / 2, (f / 2) * 1.498], last ? 0.5 : 0.13, 0.5 * v, { a: 0.012, bright: 1500 }); } else { tone(at, f, f, last ? 0.42 : 0.13, 0.26 * v, 'triangle'); tone(at, f * 2, f * 2, last ? 0.3 : 0.08, 0.07 * v, 'square', { lp: 3600 }); } });
  },
  /** The light before the card. 0 is legendary, 3 is an underdog. */
  rarity(n) {
    if (!on()) return;
    const t = now();
    if (n === 3) { for (const [i, f] of [220, 164.8].entries()) tone(t + i * 0.13, f, f * 0.96, 0.16, 0.3, 'sawtooth', { lp: 800, hold: 0.04 }); return; }
    const up = [[329.6, 493.9, 659.3, 987.8, 1318.5, 1975.5], [329.6, 493.9, 784, 987.8], [392, 587.3, 784]][n];
    up.forEach((f, i) => { tone(t + i * 0.055, f, f, n ? 0.3 : 0.7, 0.2, 'triangle'); if (!n) tone(t + i * 0.055, f * 2, f * 2, 0.5, 0.05); });
    noise(t, 0.12, n ? 0.4 : 0.9, { f0: 500, f1: 6000, q: 1, a: 0.24 });
    if (!n) { thud(t + 0.34, 150, 34, 0.7, 0.7, 1); crowd(t + 0.2, 1.5, 0.3, true); }
  },
  /** Two or more who know each other. */
  team() { if (!on()) return; const t = now(); noise(t, 0.1, 1.1, { f0: 400, f1: 5200, q: 1, a: 0.16 }); thud(t + 0.16, 170, 38, 0.6, 0.9, 1); for (const [i, c] of [[164.8, 247, 329.6], [196, 293.7, 392], [246.9, 329.6, 493.9, 659.3]].entries()) brass(t + 0.16 + i * 0.12, c, i === 2 ? 0.7 : 0.1, 0.6, { a: 0.012, bright: 3000 }); for (const [i, f] of [659, 784, 988, 1319].entries()) tone(t + 0.42 + i * 0.05, f, f, 0.4, 0.13, 'triangle'); },
  /** The odds move. */
  odds(up) { if (!on()) return; const t = now(); const l = up ? [392, 494, 587, 784] : [330, 294, 247, 196]; l.forEach((f, i) => tone(t + i * 0.06, f, f, 0.12, 0.36, up ? 'triangle' : 'sawtooth', { lp: up ? 0 : 900 })); },
  /** The needle leaves the record. */
  scratch() { if (!on()) return; const t = now(); noise(t, 0.13, 2.4, { f0: 700, f1: 3400, q: 2.2, a: 0.02 }); noise(t + 0.14, 0.2, 2.6, { f0: 3400, f1: 260, q: 2.2, a: 0.01 }); tone(t + 0.02, 180, 620, 0.1, 0.24, 'sawtooth', { lp: 1800 }); tone(t + 0.14, 620, 90, 0.2, 0.28, 'sawtooth', { lp: 1600 }); },
  ooh() { if (!on()) return; const t = now(); crowd(t, 1.3, 0.6, true); for (const f of [659, 988, 1319]) tone(t + 0.04, f, f, 0.7, 0.12, 'triangle'); },
  /** An attack that goes wrong. */
  fizzle() { if (!on()) return; const t = now(); noise(t, 0.3, 3, { type: 'lowpass', f0: 1500, f1: 200, q: 1.2 }); tone(t, 330, 100, 0.34, 0.7, 'sawtooth', { lp: 900 }); },
  // A villain arrives.
  powerdown() { if (!on()) return; const t = now(); noise(t, 0.04, 0.5, { type: 'highpass', f0: 2600, q: 0.5 }); tone(t, 420, 26, 0.75, 0.34, 'sawtooth', { lp: 1000 }); thud(t + 0.02, 130, 38, 0.34, 0.5); },
  /** Their half of the screen slams up. */
  wall() { if (!on()) return; const t = now(); noise(t, 0.05, 0.26, { type: 'lowpass', f0: 160, f1: 1200, q: 0.6, a: 0.26 }); noise(t, 0.04, 0.12, { f0: 2800, f1: 900, q: 3, a: 0.24 }); thud(t + 0.28, 110, 32, 0.6, 0.72); clang(t + 0.28, 92, 0.7, 0.12); },
  drone(d) { if (!on()) return; const t = now(); for (const f of [55, 55.6, 82.4]) tone(t, f, f * 1.04, 0.05, 0.13, 'sawtooth', { a: d, lp: 420 }); noise(t, 0.03, 0.2, { f0: 160, f1: 3600, q: 1.2, a: d }); },
  /** One blow in a villain's own style. v: how loud. */
  strike(kind, v = 1) { if (!on()) return; const t = now(); (STYLE[kind] || STYLE.smash)(t, v); },
  tack(p) { if (!on()) return; const t = now(); thud(t, 150 + p * 70, 56, 0.1, 0.36); noise(t, 0.022, 0.2, { f0: 2600 + p * 900, q: 1 }); },

  // The big finish, in the order it plays.
  /** The best hero cuts in. */
  cutin() {
    if (!on()) return;
    const t = now();
    noise(t, 0.2, 0.4, { f0: 500, f1: 5600, q: 0.8, a: 0.05 }); thud(t + 0.06, 170, 48, 0.36, 0.7);
    brass(t + 0.07, [147, 220, 294, 440], 0.42, 0.5, { a: 0.012, bright: 2500 });
    for (const f of [2637, 3520, 4699]) tone(t + 0.07, f, f * 0.996, 0.55, 0.045, 'triangle');
    for (const [i, d] of [0.34, 0.46, 0.58, 0.68, 0.76].entries()) thud(t + d, 120 + i * 14, 62, 0.1, 0.24 + i * 0.05);
  },
  /** Winding up. d: seconds until it lands. */
  charge(d) { if (!on()) return; const t = now(); noise(t, 0.03, 0.3, { f0: 180, f1: 5600, q: 1.1, a: d }); for (const f of [70, 105.5]) tone(t, f, f * 8.5, 0.03, 0.15, 'sawtooth', { a: d, lp: 1900 }); },
  /** The punch that ends it: the hit, the glass, and somebody leaving quickly. */
  knockout() {
    if (!on()) return;
    const t = now();
    noise(t, 0.03, 0.6, { type: 'highpass', f0: 1500, q: 0.4 }); thud(t, 210, 34, 0.7, 0.72, 1); thud(t + 0.08, 130, 30, 0.8, 0.5);
    noise(t, 0.6, 0.48, { type: 'lowpass', f0: 5600, f1: 110, q: 0.5 }); noise(t + 0.03, 0.5, 0.26, { type: 'highpass', f0: 4200, f1: 6800, q: 0.5 });
    for (let i = 0; i < 16; i++) { const f = 2100 + Math.random() * 5200; tone(t + 0.03 + Math.random() * 0.45, f, f * 0.985, 0.04 + Math.random() * 0.14, 0.03 + Math.random() * 0.03, 'triangle'); }
    tone(t + 0.15, 420, 2300, 0.05, 0.15, 'sine', { a: 0.05, hold: 0.52 });
  },
  ding() { if (!on()) return; const t = now(); for (const [f, v] of [[2093, 0.13], [3136, 0.09], [4186, 0.07], [6272, 0.035]]) tone(t, f, f, 0.95, v); },
  /** One letter of the word lands. They climb. */
  letter(i) {
    if (!on()) return;
    const t = now(), f = [392, 440, 494, 523, 587, 659, 784][i];
    thud(t, 135 + i * 10, 46, 0.2, 0.54); noise(t, 0.045, 0.36, { f0: 2000 + i * 260, q: 0.7 });
    brass(t, [f / 2, f, f * 1.5], 0.17, 0.34, { a: 0.008, bright: 2700 });
  },
  victory() {
    if (!on()) return;
    const t = now();
    noise(t, 1.9, 0.26, { type: 'highpass', f0: 5400, f1: 3400, q: 0.4 }); thud(t, 165, 32, 1, 0.66, 1);
    sfx.bell(2, 0.17); crowd(t + 0.08, 4.8, 0.38, true);
    for (const [at, low, notes, d] of [[0, 49, [196, 247, 294, 392, 587], 0.52], [0.62, 65.4, [262, 330, 392, 523], 0.2], [0.86, 73.4, [294, 370, 440, 587], 0.2], [1.12, 98, [392, 494, 587, 784], 1.3]]) {
      brass(t + at, notes, d, 0.46, { a: 0.014, bright: 3100 }); tone(t + at, low * 2, low * 2, 0.12, 0.2, 'sawtooth', { hold: d, lp: 700 }); if (at) thud(t + at, 140, 58, 0.24, 0.5);
    }
    for (const d of [0, 0.23, 0.46]) for (const f of [466, 554, 698]) tone(t + 2.1 + d, f, f * 0.985, d > 0.4 ? 0.3 : 0.05, 0.075, 'sawtooth', { a: 0.012, hold: d > 0.4 ? 0.42 : 0.1, lp: 3200 });
  },
  /** The best hero bursts up. */
  hero() { if (!on()) return; const t = now(); noise(t, 0.22, 0.34, { f0: 420, f1: 4800, q: 0.8, a: 0.09 }); thud(t + 0.1, 180, 44, 0.4, 0.8); noise(t + 0.1, 0.8, 0.16, { type: 'highpass', f0: 6000, f1: 4200, q: 0.4 }); for (const [i, f] of [784, 988, 1175, 1568, 1976].entries()) tone(t + 0.12 + i * 0.045, f, f, 0.3, 0.09, 'triangle'); },
  firework(v = 1) { if (!on()) return; const t = now(); thud(t, 150, 52, 0.2, 0.3 * v); noise(t, 0.2, 0.24 * v, { f0: 1600, f1: 240, q: 0.5 }); for (let i = 0; i < 9; i++) noise(t + 0.16 + Math.random() * 0.75, 0.012, 0.08 * v, { f0: 3500 + Math.random() * 4500, q: 2 }); },
  // The end, one hero after the other. Quiet, so there is time to listen.
  /** The one thing the villain does. A snap of the fingers, or something like it. */
  sign(kind) {
    if (!on()) return; const t = now();
    if (kind === 'dust') { noise(t, 0.02, 2.2, { f0: 2100, f1: 3000, q: 1.6 }); noise(t + 0.012, 0.05, 1.5, { f0: 1500, q: 2.4 }); tone(t, 1750, 900, 0.05, 0.3, 'triangle'); noise(t + 0.03, 0.9, 0.16, { f0: 1700, f1: 700, q: 0.8 }); return; }
    STYLE[kind] ? STYLE[kind](t, 0.55) : STYLE.smash(t, 0.5);
  },
  /** One of them goes. p: 0 for the first, 1 for the last. */
  vanish(kind, p) {
    if (!on()) return; const t = now(), v = 0.55 + p * 0.25;
    if (kind === 'fire') { noise(t, 1.1, 0.5 * v, { type: 'lowpass', f0: 420, f1: 1700, q: 0.7, a: 0.35 }); for (let i = 0; i < 16; i++) noise(t + any(0.1, 1.6), 0.014, 0.2 * v, { f0: any(1800, 5200), q: 2 }); }
    else if (kind === 'cosmic') { tone(t, 520, 70, 0.5, 0.2 * v, 'sine', { a: 0.9 }); noise(t, 0.4, 0.34 * v, { f0: 2600, f1: 240, q: 1.6, a: 0.9 }); }
    else if (kind === 'magic') { for (let i = 0; i < 9; i++) { const f = any(900, 3200); tone(t + any(0, 1.2), f, f * 1.02, 0.4, 0.07 * v, 'triangle'); } noise(t, 0.8, 0.22 * v, { f0: 2400, f1: 5200, q: 2, a: 0.4 }); }
    else if (kind === 'shadow' || kind === 'goo') { tone(t, 150, 52, 1.1, 0.24 * v, 'sawtooth', { a: 0.2, lp: 420 }); for (let i = 0; i < 7; i++) noise(t + any(0.1, 1.2), 0.1, 0.4 * v, { f0: any(260, 760), f1: any(110, 200), q: 6 }); }
    else if (kind === 'smash') { thud(t, 150, 32, 0.8, 0.7 * v, 1); noise(t + 0.02, 0.9, 0.4 * v, { type: 'lowpass', f0: 1500, f1: 90, q: 0.5 }); }
    else if (kind === 'metal') { clang(t, 190 + p * 120, 1.3, 0.16 * v); noise(t, 0.7, 0.34 * v, { f0: 700, f1: 3600, q: 3, a: 0.5 }); }
    else if (kind === 'claw') { noise(t, 0.12, 0.8 * v, { f0: 6400, f1: 1600, q: 2 }); tone(t + 0.03, 4300, 4250, 0.7, 0.05 * v, 'triangle'); noise(t + 0.7, 0.5, 0.24 * v, { type: 'lowpass', f0: 900, f1: 120, q: 0.6 }); }
    else if (kind === 'shock') { for (let i = 0; i < 12; i++) tone(t + any(0, 1.1), any(900, 4200), any(200, 700), 0.05, 0.12 * v, 'square', { lp: 4200 }); }
    else if (kind === 'water') { noise(t, 1, 0.5 * v, { type: 'lowpass', f0: 500, f1: 2600, q: 0.6, a: 0.35 }); for (let i = 0; i < 6; i++) { const f = any(280, 620); tone(t + any(0.3, 1.3), f, f * 2, 0.06, 0.07 * v); } }
    else { noise(t, 1.1, 0.42 * v, { f0: 900, f1: 3200, q: 0.8, a: 0.55 }); noise(t + 0.3, 1.2, 0.16 * v, { type: 'highpass', f0: 4200, f1: 6800, q: 0.4, a: 0.4 }); } // sand on the wind
  },
  /** Their own tune once more, slowly and from far away. */
  farewell(id) { if (!on()) return; const t = now(), { notes } = tuneOf(id); notes.forEach((f, i) => tone(t + i * 0.26, f, f, 0.7, 0.085, 'sine', { a: 0.02 })); },
  // The big defeat, in the order it plays.
  /** Their health bar filling back up. */
  heal() { if (!on()) return; const t = now(); for (let i = 0; i < 7; i++) tone(t + i * 0.04, 330 * Math.pow(1.122, i), 330 * Math.pow(1.122, i), 0.06, 0.22, 'square', { lp: 2600 }); },
  lunge() { if (!on()) return; const t = now(); noise(t, 0.04, 0.42, { f0: 260, f1: 4200, q: 0.9, a: 0.24 }); for (const f of [62, 93.5]) tone(t, f, f * 3.4, 0.04, 0.24, 'sawtooth', { a: 0.22, lp: 900 }); },
  /** Straight through the screen. */
  crash() {
    if (!on()) return;
    const t = now();
    noise(t, 0.03, 0.62, { type: 'highpass', f0: 1700, q: 0.4 }); thud(t, 200, 28, 0.95, 0.8, 1); thud(t + 0.09, 120, 27, 0.8, 0.5); noise(t, 0.7, 0.45, { type: 'lowpass', f0: 5200, f1: 90, q: 0.5 });
    noise(t + 0.02, 0.9, 0.3, { type: 'highpass', f0: 5200, f1: 7600, q: 0.5 });
    for (let i = 0; i < 26; i++) { const f = any(2300, 8200); tone(t + 0.02 + Math.random() * 0.9, f, f * 0.985, any(0.04, 0.2), any(0.025, 0.06), 'triangle'); }
  },
  /** One letter of the sign comes down. It is heavy. */
  clank(i) { if (!on()) return; const t = now(), f = [196, 185, 175, 165, 156, 147, 139, 123][i % 8]; thud(t, 124, 34, 0.34, 1, 1); clang(t, f, 0.7, 0.24); noise(t, 0.06, 0.7, { type: 'lowpass', f0: 2600, f1: 300, q: 0.6 }); },
  /** high: 1 for a big man, more for a higher voice. */
  laugh(high = 1) {
    if (!on()) return;
    const t = now();
    for (let i = 0; i < 6; i++) {
      const at = t + i * 0.152, f = 128 * high * (1.06 - i * 0.045), g = shape(at + 0.02, 0.012, 0.05, 0.06, 0.62 - i * 0.05), o = ctx.createOscillator(), o2 = ctx.createOscillator();
      noise(at, 0.035, 0.12, { f0: 1500 * Math.sqrt(high), q: 0.7 });
      for (const [k, d] of [[o, 0], [o2, 14]]) { k.type = 'sawtooth'; k.detune.value = d; k.frequency.setValueAtTime(f * 1.12, at); k.frequency.exponentialRampToValueAtTime(f * 0.86, at + 0.14); }
      for (const [c, v, q] of [[760, 1, 7], [1180, 0.75, 8], [2600, 0.32, 9]]) { const b = ctx.createBiquadFilter(), a = ctx.createGain(); b.type = 'bandpass'; b.frequency.value = c * Math.pow(high, 0.28); b.Q.value = q; a.gain.value = v * 1.5; o.connect(b); o2.connect(b); b.connect(a); a.connect(g); }
      for (const k of [o, o2]) { k.start(at); k.stop(at + 0.18); }
    }
  },
  spot() { if (!on()) return; const t = now(); noise(t, 0.03, 1.1, { type: 'highpass', f0: 1500, q: 0.6 }); thud(t, 210, 60, 0.16, 0.95, 1); tone(t + 0.03, 118, 118, 0.3, 0.09, 'sawtooth', { lp: 700, hold: 0.1 }); },
  drum(d) { if (!on()) return; const t = now(), n = Math.round(d / 0.045); for (let i = 0; i < n; i++) { const v = 0.1 + 0.26 * (i / n); noise(t + i * 0.045, 0.05, v * 2.4, { f0: i % 2 ? 1500 : 1900, q: 0.7 }); if (i % 2 === 0) tone(t + i * 0.045, 168, 150, 0.05, v * 0.7); } },
  stamp() { if (!on()) return; const t = now(); thud(t, 180, 34, 0.42, 1.3, 1); thud(t + 0.03, 110, 40, 0.3, 0.7); noise(t, 0.08, 1.3, { type: 'lowpass', f0: 3400, f1: 500, q: 0.6 }); clang(t, 131, 0.4, 0.08); },
  toss() { if (!on()) return; noise(now(), 0.12, 0.55, { f0: 700, f1: 2400, q: 1.1, a: 0.16 }); },
  splat() { if (!on()) return; const t = now(); noise(t, 0.14, 2.2, { type: 'lowpass', f0: 2600, f1: 240, q: 1 }); noise(t + 0.03, 0.18, 1.8, { f0: 640, f1: 150, q: 4 }); thud(t, 230, 58, 0.16, 0.7); },
  creak() { if (!on()) return; const t = now(); clang(t, 620, 0.5, 0.2); for (let i = 0; i < 3; i++) { const f = [520, 430, 470][i]; tone(t + 0.16 + i * 0.42, f, f * (i % 2 ? 1.3 : 0.76), 0.05, 0.2, 'sawtooth', { a: 0.08, hold: 0.14, lp: 1500 }); } },
  boo() { if (!on()) return; const t = now(); for (const [f, v] of [[300, 1], [420, 0.8], [760, 0.4]]) noise(t, 1.4, 0.8 * v, { f0: f * 1.15, f1: f * 0.72, q: 3, a: 0.3, hold: 0.7 }); for (let i = 0; i < 7; i++) { const f = any(120, 230); tone(t + Math.random() * 0.4, f, f * 0.8, 0.5, 0.045, 'sawtooth', { a: 0.25, hold: 0.9, lp: 520 }); } },
  lose() {
    if (!on()) return;
    const t = now();
    tone(t, 104, 26, 1.1, 0.9); noise(t, 0.4, 0.42, { type: 'lowpass', f0: 1900, f1: 100, q: 0.4 });
    crowd(t + 0.18, 1.6, 0.24, false);
    // the sad trombone
    for (const [i, f] of [233, 220, 208, 196].entries()) {
      const at = t + 0.62 + i * 0.36, last = i === 3, d = last ? 1.15 : 0.24;
      const o = tone(at, f, last ? f * 0.9 : f * 0.985, 0.1, 0.36, 'sawtooth', { a: 0.045, hold: d, lp: 1050 });
      if (last) { const v = ctx.createOscillator(), k = ctx.createGain(); v.frequency.value = 5.6; k.gain.value = 7; v.connect(k); k.connect(o.frequency); v.start(at + 0.15); v.stop(at + 1.4); }
    }
  },
};

// ---- a tap you can feel --------------------------------------------------------------

let nub = null;
/** Android vibrates; recent iPhones give their switch tick when a hidden switch is flipped from a tap. */
export function haptic(ms = 12) {
  try {
    if (navigator.vibrate) { navigator.vibrate(ms); return; }
    if (!nub) {
      nub = document.createElement('label');
      nub.setAttribute('aria-hidden', 'true');
      nub.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
      nub.innerHTML = '<input type="checkbox" switch tabindex="-1">';
      document.body.append(nub);
    }
    nub.click();
  } catch { /* no haptics here */ }
}
