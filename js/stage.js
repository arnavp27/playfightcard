// The canvas, the frame loop, timing helpers and the touch targets that sit on top.
import { W, H } from './config.js';

export const CANCELLED = Symbol('cancelled');

export const ease = {
  out: (t) => 1 - Math.pow(1 - t, 3),
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  in: (t) => t * t * t,
  inOut: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  linear: (t) => t,
  back: (t) => { const c = 1.9; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
  // Drops in, hits at 70%, squashes and settles.
  slam: (t) => (t < 0.55 ? Math.pow(t / 0.55, 3) : 1 + Math.sin(((t - 0.55) / 0.45) * Math.PI * 2) * 0.07 * (1 - (t - 0.55) / 0.45)),
};
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

export class Stage {
  constructor(canvas, hits) {
    this.canvas = canvas;
    canvas.width = W; canvas.height = H;
    this.ctx = canvas.getContext('2d', { alpha: false, desynchronized: false });
    this.hits = hits;
    this.scene = null;
    this.backdrop = null;
    this.time = 0;            // seconds of game time; stops while the page is hidden
    this.jobs = new Set();
    this.shake = 0;
    this.push = 0;            // how far the camera picture leans in, 0.1 is ten percent
    this.cam = 0;             // 1: the camera picture shakes along
    this.lens = null;         // a scene can take over how the camera picture is painted: (g, time, paint)
    this.press = null;
    this.answer = null;       // answers the question on screen, as if it had been tapped
    this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.token = 0;
    this.slow = 0; this.half = false; this.frames = 0;
    this.last = 0;
    this.running = false;
    this.onframe = null;
    this.loop = this.loop.bind(this);
  }

  start() { if (!this.running) { this.running = true; this.last = 0; this.raf = requestAnimationFrame(this.loop); } }
  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  loop(ts) {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.loop);
    if (this.half && this.last && ts - this.last < 30) return; // struggling phones draw thirty times a second
    const dt = this.last ? Math.min(60, ts - this.last) : 16;
    this.last = ts;
    this.time += dt / 1000;
    const t0 = performance.now();
    for (const j of [...this.jobs]) j(dt);
    this.shake = Math.max(0, this.shake - dt * 0.055);
    this.draw();
    const cost = performance.now() - t0;
    this.slow = this.slow * 0.96 + cost * 0.04;
    this.frames = this.half ? (this.slow < 7 ? this.frames + 1 : 0) : (this.slow > 15 ? this.frames + 1 : 0);
    if (this.frames > (this.half ? 180 : 90)) { this.half = !this.half; this.frames = 0; } // and go back when it gets easier
    if (this.onframe) this.onframe();
  }

  draw() {
    const g = this.ctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    if (this.backdrop) {
      const a = this.cam && !this.calm ? this.shake * this.cam : 0, z = 1 + Math.max(0, this.push) + a * 0.0018; // leaning in hides the edges while it shakes
      if (z > 1) g.setTransform(z, 0, 0, z, W / 2 - (W / 2) * z + Math.sin(this.time * 83) * a * 0.4, H * 0.45 - H * 0.45 * z + Math.cos(this.time * 71) * a * 0.4);
      if (this.lens) this.lens(g, this.time, this.backdrop); else this.backdrop(g, this.time);
      g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1;
    }
    if (!this.scene) return;
    g.save();
    if (this.shake > 0.3 && !this.calm) {
      const a = this.shake;
      g.translate(Math.sin(this.time * 91) * a, Math.cos(this.time * 77) * a);
    }
    this.scene.draw(g, this.time);
    g.restore();
  }

  bump(a) { this.shake = Math.max(this.shake, a); }

  /** Forget everything that was going on; anything waiting is cancelled. */
  reset() {
    this.token++;
    const old = [...this.jobs];
    this.jobs.clear();
    for (const j of old) if (j.cancel) j.cancel();
    this.shake = 0; this.push = 0; this.cam = 0; this.lens = null;
    this.setHits([]); this.answer = null;
  }

  tween(ms, fn, e = ease.out) {
    return new Promise((ok, no) => {
      let t = 0;
      const job = (dt) => {
        t += dt;
        const p = ms ? clamp(t / ms) : 1;
        fn(e(p), p);
        if (p >= 1) { this.jobs.delete(job); ok(); }
      };
      job.cancel = () => no(CANCELLED);
      this.jobs.add(job);
      if (ms) fn(e(0), 0); else job(0);
    });
  }

  wait(ms) { return this.tween(ms, () => {}); }

  /** Run a callback every frame until it returns true. */
  until(fn) {
    return new Promise((ok, no) => {
      const job = (dt) => { if (fn(dt)) { this.jobs.delete(job); ok(); } };
      job.cancel = () => no(CANCELLED);
      this.jobs.add(job);
    });
  }

  /** Show touch targets and wait for one to be used. Each is { id, x, y, w, h, label }. */
  choose(list) {
    return new Promise((ok, no) => {
      const watch = () => {};
      watch.cancel = () => no(CANCELLED);
      this.jobs.add(watch);
      this.answer = (id) => { this.jobs.delete(watch); this.answer = null; this.setHits([]); ok(id); };
      this.setHits(list, this.answer);
    });
  }

  setHits(list, fire) {
    this.press = null;
    this.hits.replaceChildren(...list.map((z) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hit';
      b.dataset.id = z.id;
      b.setAttribute('aria-label', z.label);
      b.style.cssText = `left:${(z.x / W) * 100}%;top:${(z.y / H) * 100}%;width:${(z.w / W) * 100}%;height:${(z.h / H) * 100}%`;
      let used = false;
      const go = () => { if (!used) { used = true; fire(z.id); } };
      b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); this.press = z.id; go(); });
      b.addEventListener('click', go); // keyboards and screen readers
      return b;
    }));
  }
}
