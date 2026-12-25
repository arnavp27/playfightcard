// What this phone remembers between games: settings, which villains have been beaten, and who is still owed one.
// Nothing leaves the phone.

export const keep = {
  get(k, d) { try { return localStorage.getItem(`fc.${k}`) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`fc.${k}`, v); } catch { /* private window */ } },
};

const EMPTY = { beaten: {}, tries: {}, owe: '', streak: 0, high: 0, fights: 0, today: { day: '', tries: 0, best: 0, won: false } };
let book = null;
function read() {
  if (book) return book;
  let saved = {}; try { saved = JSON.parse(keep.get('book', '{}')) || {}; } catch { /* unreadable: start a new one */ }
  book = { ...EMPTY, ...saved, beaten: { ...saved.beaten }, tries: { ...saved.tries }, today: { ...EMPTY.today, ...saved.today } };
  return book;
}

export const record = {
  /** Villain id → the best power they were beaten with. */
  get beaten() { return read().beaten; },
  /** The villain who won last time, until you settle it. */
  get owe() { return read().owe; },
  get streak() { return read().streak; },
  get high() { return read().high; },
  get fights() { return read().fights; },
  /** Which attempt the next fight against this villain would be. */
  attempt(id) { return (read().tries[id] || 0) + 1; },
  /** How today's fight has gone so far. */
  today(day) { const t = read().today; return t.day === day ? t : EMPTY.today; },
  add({ id, win, power, day }) {
    const b = read();
    if (day) { const t = this.today(day); b.today = { day, tries: t.tries + 1, best: Math.max(t.best, power), won: t.won || win }; }
    b.fights++; b.tries[id] = (b.tries[id] || 0) + 1; b.high = Math.max(b.high, power);
    if (win) { b.beaten[id] = Math.max(b.beaten[id] || 0, power); b.streak++; if (b.owe === id) b.owe = ''; } else { b.streak = 0; b.owe = id; }
    keep.set('book', JSON.stringify(b));
  },
};
