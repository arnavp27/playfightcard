// Records the canvas together with the voice and the game sounds.
import { APP } from './config.js';

const TYPES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.4D401F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];

export const canRecord = () => typeof MediaRecorder === 'function' && !!HTMLCanvasElement.prototype.captureStream;
const pick = () => TYPES.find((t) => MediaRecorder.isTypeSupported(t)) || '';

export class Take {
  constructor(canvas, audioStream) {
    this.chunks = []; this.ms = 0; this.mark = 0; this.onlimit = null; this.failed = null;
    const v = canvas.captureStream(APP.fps);
    const tracks = [...v.getVideoTracks(), ...(audioStream ? audioStream.getAudioTracks() : [])];
    this.videoTracks = v.getVideoTracks();
    this.type = pick();
    const opt = { videoBitsPerSecond: APP.videoBits, audioBitsPerSecond: APP.audioBits };
    if (this.type) opt.mimeType = this.type;
    this.rec = new MediaRecorder(new MediaStream(tracks), opt);
    this.rec.ondataavailable = (e) => { if (e.data && e.data.size) this.chunks.push(e.data); };
    this.done = new Promise((ok) => { this.rec.onstop = ok; });
    this.rec.onerror = (e) => { this.failed = e.error || true; if (this.rec.state !== 'inactive') try { this.rec.stop(); } catch { /* already stopped */ } };
  }

  start() { this.rec.start(1000); this.mark = performance.now(); this.arm(); }
  arm() { clearTimeout(this.timer); this.timer = setTimeout(() => this.onlimit && this.onlimit(), Math.max(0, APP.maxSeconds * 1000 - this.elapsed)); }
  get elapsed() { return this.ms + (this.mark ? performance.now() - this.mark : 0); }
  get live() { return this.rec.state === 'recording'; }
  get paused() { return this.rec.state === 'paused'; }

  pause() { if (this.live) { try { this.rec.requestData(); this.rec.pause(); } catch { return; } this.ms = this.elapsed; this.mark = 0; clearTimeout(this.timer); } }
  resume() { if (this.paused) { this.rec.resume(); this.mark = performance.now(); this.arm(); } }

  async stop() {
    clearTimeout(this.timer);
    const seconds = this.elapsed / 1000;
    this.ms = this.elapsed; this.mark = 0;
    if (this.rec.state !== 'inactive') this.rec.stop();
    await Promise.race([this.done, new Promise((ok) => { setTimeout(ok, 5000); })]); // a stuck recorder must not freeze the app
    for (const t of this.videoTracks) t.stop();
    const type = (this.rec.mimeType || this.type || 'video/mp4').split(';')[0];
    return { blob: new Blob(this.chunks, { type }), type, seconds, ext: type.includes('webm') ? 'webm' : 'mp4' };
  }

  /** Throw the take away. */
  drop() { clearTimeout(this.timer); this.chunks = []; if (this.rec.state !== 'inactive') try { this.rec.stop(); } catch { /* already stopped */ } for (const t of this.videoTracks) t.stop(); }
}
