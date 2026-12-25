// The front camera and microphone, the reasons they might not work, and a stand-in picture for testing.
import { W, H } from './config.js';

const ua = navigator.userAgent;
/** The app whose built-in browser we are in, if any. These usually block the camera and saving. */
export const inApp = /Instagram/i.test(ua) ? 'Instagram' : /TikTok|musical_ly|Bytedance|BytedanceWebview/i.test(ua) ? 'TikTok' : /FBAN|FBAV/i.test(ua) ? 'Facebook' : /Snapchat/i.test(ua) ? 'Snapchat' : /Twitter/i.test(ua) ? 'X' : '';

export const camera = {
  video: null, stream: null, state: 'off', mic: false, feed: null,

  async start() {
    this.stop();
    const demo = new URLSearchParams(location.search).get('feed');
    if (demo) { this.feed = standIn(demo); this.state = 'on'; return true; }
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { this.state = inApp ? 'inapp' : isSecureContext ? 'unsupported' : 'insecure'; return false; }
    const video = { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } };
    const sound = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    let stream = null, why = null;
    try { stream = await md.getUserMedia({ video, audio: sound }); }
    catch (e) { why = e; try { stream = await md.getUserMedia({ video }); } catch (e2) { why = e2; } }
    if (!stream) {
      const n = why && why.name;
      this.state = inApp ? 'inapp' : n === 'NotFoundError' || n === 'OverconstrainedError' ? 'missing' : n === 'NotReadableError' || n === 'AbortError' ? 'busy' : 'denied';
      return false;
    }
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

  /** Voice only, for the no-camera game. */
  async startMic() {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      this.stream = s; this.mic = true; return true;
    } catch { return false; }
  },

  get alive() { return !!this.feed || (!!this.stream && this.stream.getVideoTracks().some((t) => t.readyState === 'live')); },
  get on() { return this.state === 'on'; },

  stop() {
    if (this.stream) for (const t of this.stream.getTracks()) t.stop();
    if (this.video) { this.video.srcObject = null; this.video.remove(); }
    this.video = null; this.stream = null; this.mic = false; this.feed = null; this.state = 'off';
  },

  /** Paint the mirrored picture so it fills the frame. */
  paint(g, t) {
    const src = this.feed ? this.feed(t) : this.video;
    const sw = src && (src.videoWidth || src.width), sh = src && (src.videoHeight || src.height);
    if (!sw || (this.video && this.video.readyState < 2)) { g.fillStyle = '#1b1815'; g.fillRect(0, 0, W, H); return; }
    const k = Math.max(W / sw, H / sh), w = sw * k, h = sh * k;
    g.save();
    g.translate(W, 0); g.scale(-1, 1);
    g.drawImage(src, (W - w) / 2, (H - h) / 2, w, h);
    g.restore();
  },
};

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
