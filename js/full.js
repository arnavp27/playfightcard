// The whole screen for the game. Browsers only allow it after a tap, so the first tap does it.
// iPhones do not let web pages do this at all: there it works from an icon on the Home Screen.
import { keep } from './record.js';

const page = document.documentElement, ua = navigator.userAgent;
const go = page.requestFullscreen || page.webkitRequestFullscreen, end = document.exitFullscreen || document.webkitExitFullscreen;
const can = !!go && !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const app = !!navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches; // opened from the Home Screen
const apple = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const phone = matchMedia('(pointer: coarse)').matches && !apple; // an iPad has its own exit button on top and closes on a swipe, so there it waits for the button

let busy = null; // on its way in
export const full = {
  onchange: null,
  get on() { return !!(document.fullscreenElement || document.webkitFullscreenElement); },
  /** 'yes': there is a button for it. 'icon': only from the Home Screen. '': nothing to offer, or it is already there. */
  get way() { return app && !this.on ? '' : can ? 'yes' : apple ? 'icon' : ''; },
  enter() {
    if (!can || this.on) return Promise.resolve();
    busy = Promise.race([Promise.resolve().then(() => go.call(page, { navigationUI: 'hide' })).catch(() => {}), new Promise((ok) => { setTimeout(ok, 900); })]).then(() => { busy = null; });
    return busy;
  },
  leave() { if (this.on) try { Promise.resolve(end.call(document)).catch(() => {}); } catch { /* already out */ } },
  /** From a tap into the game: go full screen, unless this player has said no with the button. */
  auto() { return phone && !app && !keep.get('nofull', '') ? this.enter() : Promise.resolve(); },
  /** The button: whatever they choose is remembered. */
  flip() { keep.set('nofull', this.on ? '1' : ''); if (this.on) this.leave(); else this.enter(); },
  /** A question from the phone must not come up while the screen is still changing. */
  settled() { return busy || Promise.resolve(); },
};
for (const ev of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(ev, () => full.onchange && full.onchange());
