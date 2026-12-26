// The front camera and microphone, the reasons they might not work, and a stand-in picture for testing.
import { W, H } from './config.js';
import { session } from './audio.js';

const ua = navigator.userAgent;
/** The app whose built-in browser we are in, if any. These usually block the camera and saving. */
export const inApp = /Instagram/i.test(ua) ? 'Instagram' : /TikTok|musical_ly|Bytedance|BytedanceWebview/i.test(ua) ? 'TikTok' : /FBAN|FBAV/i.test(ua) ? 'Facebook' : /Snapchat/i.test(ua) ? 'Snapchat' : /Twitter/i.test(ua) ? 'X' : '';

// What we ask the phone for. A picture that lies on its side is only used in part, so there we ask for more of it.
const wish = () => { const big = innerWidth > innerHeight; return { video: { facingMode: 'user', width: { ideal: big ? 1920 : 1280 }, height: { ideal: big ? 1080 : 720 }, frameRate: { ideal: 30 } }, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }; };

/** Has this player answered the camera question before? 'granted', 'denied', or 'prompt' when the phone will ask. */
const permit = async () => { try { return await navigator.permissions.query({ name: 'camera' }); } catch { return null; } };

export const camera = {
  video: null, stream: null, state: 'off', mic: false, feed: null,
  frame: { x: 0, y: 0, k: 1 }, // how far the player has moved a laptop's picture, and how big they made it

  /** Can the picture be moved? Only one that lies on its side has something left to show. */
  get loose() { const s = this.feed ? this.feed(0) : this.video, w = s && (s.videoWidth || s.width), h = s && (s.videoHeight || s.height); return !!w && w > h * 1.2; },
  move(dx, dy, zoom = 1) { const f = this.frame, k = Math.max(0.72, Math.min(1.6, f.k * zoom)); Object.assign(f, { k, x: Math.max(-460, Math.min(460, f.x + dx)), y: Math.max(-430, Math.min(300, f.y + dy)) }); },

  async start() {
    this.stop(); session('auto');
    const demo = new URLSearchParams(location.search).get('feed');
    if (demo) { this.feed = standIn(demo); this.state = 'on'; return true; }
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { this.state = inApp ? 'inapp' : isSecureContext ? 'unsupported' : 'insecure'; return false; }
    const { video, audio } = wish();
    let stream = null, why = null;
    try { stream = await md.getUserMedia({ video, audio }); }
    catch (e) { why = e; try { stream = await md.getUserMedia({ video }); } catch (e2) { why = e2; } }
    if (!stream) {
      const n = why && why.name;
      this.state = inApp ? 'inapp' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'missing' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'denied';
      return false;
    }
    return this.use(stream);
  },

  /** Put a picture that has been allowed on screen. */
  async use(stream) {
    if (this.stream) this.stop();
    session('auto');
    const v = document.createElement('video');
    v.muted = true; v.playsInline = true; v.autoplay = true;
    v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
    v.className = 'feed';
    v.srcObject = stream;
    document.body.append(v); // iPhones pause a video that is not in the page
    try { await v.play(); } catch { /* starts on the next tap */ }
    this.video = v; this.stream = stream; this.mic = stream.getAudioTracks().length > 0; this.state = 'on';
    return true;
  },

  /** What the phone will say when we ask: 'granted', 'denied', 'prompt', or '' when it does not tell. */
  async answer() { if (new URLSearchParams(location.search).has('feed')) return 'granted'; if (!navigator.mediaDevices) return 'none'; const p = await permit(); return p ? p.state : ''; },

  /** Call back when the player changes their mind in the browser's own settings. */
  async onallow(fn) { const p = await permit(); if (p) { p.onchange = () => { if (p.state === 'granted') fn(); }; this.watch = p; } },

  /**
   * Chrome's own camera button. A page may never ask again after "Never allow", but this button may:
   * the browser draws it, so it knows that the player really tapped it. null where there is none.
   */
  button(got, not) {
    if (!('HTMLUserMediaElement' in window)) return null;
    try {
      const b = document.createElement('usermedia'); b.setConstraints(wish());
      b.addEventListener('stream', () => { if (b.stream) got(b.stream); });
      for (const ev of ['error', 'cancel']) b.addEventListener(ev, () => not());
      return b;
    } catch { return null; }
  },

  /** Voice only, for the no-camera game. */
  async startMic() {
    try {
      session('auto');
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.stream = s; this.mic = true; return true;
    } catch { return false; }
  },

  get alive() { return !!this.feed || (!!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live')); },
  get on() { return this.state === 'on'; },

  stop() {
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    if (this.video) { this.video.srcObject = null; this.video.remove(); }
    this.video = null; this.stream = null; this.mic = false; this.feed = null; this.state = 'off'; session('playback');
  },

  /** Paint the mirrored picture so it fills the frame. roomy: a picture that lies on its side is not cut down as far, so the player's face is not the whole frame. */
  paint(g, t, roomy = false) {
    const src = this.feed ? this.feed(t) : this.video;
    const sw = src && (src.videoWidth || src.width), sh = src && (src.videoHeight || src.height);
    if (!sw || (this.video && this.video.readyState < 2)) { g.fillStyle = '#1b1815'; g.fillRect(0, 0, W, H); return; }
    const k = Math.max(W / sw, H / sh), w = sw * k, h = sh * k;
    if (roomy && sw > sh * 1.2) { wide(g, src, sw, sh, this.frame); return; }
    g.save();
    g.translate(W, 0); g.scale(-1, 1);
    g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
    g.restore();
  },
};

// A laptop's camera: the picture keeps more of the room. Where it ends, under the apps' own buttons, its last few lines run on softly.
const TALL = 948, FROM = 128;
let ends = null, slice = null, mask = null;
function wide(g, src, sw, sh, f) {
  if (!ends) {
    const make = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    ends = [make(20, 1), make(20, 1)]; slice = make(W, H); mask = make(1, 256);
    const m = mask.getContext('2d'), q = m.createLinearGradient(0, 0, 0, 256); q.addColorStop(0, 'transparent'); q.addColorStop(0.09, '#000'); q.addColorStop(0.86, '#000'); q.addColorStop(1, 'transparent'); m.fillStyle = q; m.fillRect(0, 0, 1, 256);
  }
  const tall = Math.max(TALL * f.k, (W * sh) / sw), k = tall / sh, cw = W / k, top = FROM + (TALL - tall) / 2 + f.y, end = top + tall, cx = Math.max(0, Math.min(sw - cw, (sw - cw) / 2 + f.x / k));
  g.save(); g.imageSmoothingQuality = 'high'; g.translate(W, 0); g.scale(-1, 1);
  ends.forEach((c, i) => { if (i ? end > H + 40 : top < -tall * 0.1) return; c.getContext('2d').drawImage(src, cx, i ? sh * 0.95 : 0, cw, sh * 0.05, 0, 0, 20, 1); const y = i ? end - tall * 0.17 : -30; g.drawImage(c, -30, y, W + 60, i ? H + 30 - y : top + tall * 0.14 + 30); });
  g.restore();
  const s = slice.getContext('2d');
  s.globalCompositeOperation = 'copy'; s.save(); s.translate(W, 0); s.scale(-1, 1); s.drawImage(src, cx, 0, cw, sh, 0, top, W, tall); s.restore();
  s.globalCompositeOperation = 'destination-in'; s.drawImage(mask, 0, top, W, tall);
  g.drawImage(slice, 0, 0);
}

// ---- stand-in feed (?feed=dark, bright or busy) ------------------------------------------

function standIn(kind) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const room = { dark: ['#1d1a1c', '#2c2527', '#3a2f2c'], bright: ['#e9eef2', '#f7f3ea', '#cfd8dd'], busy: ['#7a5a43', '#a97e58', '#5b6b4d'] }[kind] || ['#1d1a1c', '#2c2527', '#3a2f2c'];
  return (t) => {
    g.fillStyle = room[0]; g.fillRect(0, 0, W, H);
    g.fillStyle = room[1]; g.fillRect(40, 0, 250, 700); g.fillStyle = room[2]; g.fillRect(480, 120, 200, 420);
    if (kind === 'busy') for (let i = 0; i < 60; i++) { g.fillStyle = ['#d9b382', '#3d5a80', '#c1553b', '#e8e0d0', '#6d8f5b'][i % 5]; g.fillRect((i * 137) % W, (i * 211) % 760, 40 + (i * 13) % 70, 60 + (i * 29) % 110); }
    const x = 360 + Math.sin(t * 0.8) * 9, y = 560 + Math.sin(t * 1.3) * 5, skin = kind === 'bright' ? '#e9b890' : '#c98e66', dark = kind === 'bright' ? '#cf9870' : '#a66f4b';
    g.fillStyle = '#39543f'; g.beginPath(); g.moveTo(x - 330, H); g.bezierCurveTo(x - 330, 900, x - 210, 850, x - 90, 820); g.lineTo(x + 90, 820); g.bezierCurveTo(x + 210, 850, x + 330, 900, x + 330, H); g.fill();
    g.fillStyle = dark; g.fillRect(x - 72, y + 120, 144, 160);
    g.fillStyle = '#2b1c14'; g.beginPath(); g.ellipse(x, y - 70, 168, 178, 0, 0, 7); g.fill();
    g.fillStyle = skin; g.beginPath(); g.ellipse(x, y, 146, 194, 0, 0, 7); g.fill();
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(x + s * 147, y + 4, 22, 40, 0, 0, 7); g.fill(); }
    g.fillStyle = '#2b1c14'; g.beginPath(); g.ellipse(x, y - 142, 142, 66, 0, Math.PI, 0); g.fill();
    for (const s of [-1, 1]) {
      g.fillStyle = '#fff'; g.beginPath(); g.ellipse(x + s * 56, y - 24, 27, 17, 0, 0, 7); g.fill();
      g.fillStyle = '#31221a'; g.beginPath(); g.arc(x + s * 56 + Math.sin(t) * 6, y - 24, 12, 0, 7); g.fill();
      g.lineWidth = 11; g.strokeStyle = '#2b1c14'; g.beginPath(); g.moveTo(x + s * 26, y - 68); g.lineTo(x + s * 90, y - 74 - Math.sin(t * 1.7) * 6); g.stroke();
    }
    g.lineWidth = 7; g.strokeStyle = dark; g.beginPath(); g.moveTo(x, y - 10); g.lineTo(x - 14, y + 44); g.lineTo(x + 10, y + 46); g.stroke();
    g.fillStyle = '#7c2f2b'; g.beginPath(); g.ellipse(x, y + 98, 46, 9 + Math.abs(Math.sin(t * 5.3)) * 25, 0, 0, 7); g.fill();
    return c;
  };
}
