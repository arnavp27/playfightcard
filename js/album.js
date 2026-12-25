// The villain album: everyone there is to beat, the ones already beaten, and a way to pick a fight.
import { load, pose } from './roster.js';
import { record } from './record.js';
import { drawType } from './type.js';
import { INK, BONE, YELLOW, RED } from './config.js';
import { flatTop } from './fx.js';
import * as art from './art.js';

const CELL = { w: 224, h: 262 }, PANEL = { x: 4, y: 40, w: 216, h: 176, over: 40 };
let watch = null, queue = Promise.resolve(), round = 0;

function paint(cv, c) {
  const g = cv.getContext('2d'), best = record.beaten[c.id];
  g.clearRect(0, 0, CELL.w, CELL.h);
  const seen = c.state === 'ready', tall = seen && (pose(c, PANEL.w - 10, PANEL.h, 0.44, 0.3).y < -PANEL.over || flatTop(c.cut)); // a close-up stays inside its frame
  art.villainPanel(g, seen ? c : { ...c, cut: null }, { ...PANEL, over: tall ? 0 : PANEL.over }, { breathe: false });
  art.nameBar(g, c, 4, 220, 216, 38);
  g.fillStyle = INK; g.fillRect(166, 178, 54, 38); drawType(g, String(c.threat), 171, 184, 26, { w: 44, fill: BONE, max: 70 });
  if (!best) return;
  // Dealt with: the colour goes, and the stamp says how.
  g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(20,17,15,.55)'; g.fillRect(0, 0, CELL.w, CELL.h); g.globalCompositeOperation = 'source-over';
  g.save(); g.translate(112, 122); g.rotate(-0.17); g.lineJoin = 'round';
  g.fillStyle = 'rgba(20,17,15,.5)'; g.fillRect(-94, -31, 188, 62); g.strokeStyle = RED; g.lineWidth = 7; g.strokeRect(-94, -31, 188, 62);
  drawType(g, `BEATEN ${best}`, -82, -18, 36, { w: 164, fill: YELLOW, max: 66 });
  g.restore();
}

/** Fill the page. villains: everybody, pick: called with the one that was tapped, done: called when a picture is no longer needed. */
export function openAlbum(box, villains, { pick, done }) {
  closeAlbum();
  const mine = ++round, cells = new Map();
  for (const c of villains.slice().sort((a, b) => b.threat - a.threat)) {
    const b = document.createElement('button'), cv = document.createElement('canvas'), best = record.beaten[c.id];
    b.type = 'button'; b.className = 'foe'; b.dataset.id = c.id; b.setAttribute('aria-label', `Fight ${c.name}, threat ${c.threat}, ${best ? `beaten with ${best}` : 'not beaten yet'}`);
    cv.width = CELL.w; cv.height = CELL.h; paint(cv, c); b.append(cv); b.addEventListener('click', () => pick(c));
    cells.set(b, [cv, c]);
  }
  box.replaceChildren(...cells.keys()); box.scrollTop = 0;
  // Pictures come in as they are scrolled to, a few at a time, and only the small copy is kept.
  watch = new IntersectionObserver((seen) => {
    for (const e of seen) if (e.isIntersecting) {
      watch.unobserve(e.target); const [cv, c] = cells.get(e.target);
      queue = queue.then(async () => { if (mine === round && await load(c, true) && mine === round) { paint(cv, c); done(c); } }).catch(() => {});
    }
  }, { root: box, rootMargin: '300px' });
  for (const b of cells.keys()) watch.observe(b);
}

export function closeAlbum() { round++; if (watch) { watch.disconnect(); watch = null; } }
