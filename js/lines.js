// The words that get a video watched: the line it opens with, the question it ends on, and the caption for the post.
// Change, add or remove anything. The first two lists are drawn by the game's own lettering, which knows
// capitals, digits and . , ! ? ' - + % & : and nothing else. Keep the lines short.

// What {boss}, {villain}, {mvp}, {worst}, {power}, {threat}, {best}, {n} and {all} mean:
// the scariest villain on the wheel, the one you fought, your best hero, your worst one, your power, their threat,
// the most your seven could have scored, how many villains you have beaten, and how many there are.
// {try} is how often you have fought this villain, this time included.

/** The first thing anyone sees: a big line, and a smaller one that explains the game. */
const HOOKS = [
  ['7 RANDOM HEROES', 'CAN I STILL WIN?'],
  ['PLEASE NOT {boss}', '7 RANDOM HEROES VS 1 VILLAIN'],
  ['WHO AM I FIGHTING?', 'I ONLY GET 7 RANDOM HEROES'],
  ['COULD YOU WIN THIS?', '7 RANDOM HEROES VS 1 VILLAIN'],
  ['GUESS MY SCORE', '7 RANDOM HEROES VS 1 VILLAIN'],
  ['ANYONE BUT {boss}', 'I ONLY GET 7 RANDOM HEROES'],
  ['I CAN\'T PICK MY TEAM', 'ONLY WHERE THEY FIGHT'],
];
/** When you picked the villain yourself. From the second try on, the small line counts the attempts: good for a series. */
const PICKED = [['CAN I BEAT {villain}?', '7 RANDOM HEROES VS 1 VILLAIN'], ['TODAY I BEAT {villain}', '7 RANDOM HEROES VS 1 VILLAIN']];
const AGAIN = [['CAN I BEAT {villain}?', 'ATTEMPT {try}'], ['I WANT REVENGE', 'ATTEMPT {try} VS {villain}'], ['{villain} AGAIN', 'ATTEMPT {try}']];

/** Today's fight, the one where everybody gets the same villain and the same heroes. */
const DAILY = [['TODAY\'S FIGHT', 'SAME HEROES FOR EVERYONE'], ['TODAY IT\'S {villain}', 'SAME HEROES FOR EVERYONE']];

/** The last thing they see, on the strip under VICTORY or DEFEATED. */
const ENDS = {
  win: ['WHO SHOULD I FIGHT NEXT?', 'CAN YOU BEAT MY {power}?', 'WHO WAS THE REAL MVP?', 'RATE THIS TEAM 1 TO 10', 'COULD YOU BEAT {villain}?'],
  close: ['WAS THAT LUCK OR SKILL?', 'WHO SHOULD I FIGHT NEXT?', 'CAN YOU BEAT MY {power}?'],
  lose: ['WHERE DID I GO WRONG?', 'WHAT WOULD YOU CHANGE?', 'WOULD YOU HAVE WON?', 'WHO DO YOU BLAME?'],
  hopeless: ['WHO WOULD YOU NEED?', 'COULD ANYONE WIN THIS?', 'WHO DO YOU BLAME?'],
  dailywin: ['SAME HEROES. BEAT MY {power}?', 'WHAT DID YOU GET TODAY?'],
  dailylose: ['IT CAN BE DONE. CAN YOU?', 'WHAT DID YOU GET TODAY?'],
};

/** Ready to paste under the post. Any characters are fine here. */
const CAPTIONS = {
  win: ['7 random heroes vs {villain}. {power} beats {threat} 🏆 Who should I fight next?', '{mvp} carried this whole team. {power} vs {villain}\'s {threat}. Can you beat that?', '{villain} looked unbeatable. {power} to {threat} 💪 Who is next?'],
  lose: ['Lost to {villain}, {power} to {threat} 💀 Yes, I blame {worst}. What would you change?', 'Same 7 heroes, better spots: {best}. I got {power}. Would you have seen it?', '{villain} did not even break a sweat. {power} vs {threat}. Where did I go wrong?'],
  again: ['Attempt {try} at {villain} with 7 random heroes: {power} vs {threat} 💀 What would you change?', 'Attempt {try}. {villain} still standing. Got {power}, needed {threat}.'],
  dailywin: ['Today\'s fight: {villain}. Everyone gets the same heroes. {power} on try {try}, best possible is {best} 🏆 What did you get?', 'Same villain, same heroes for everyone today. I got {power}. Beat that 👇'],
  dailylose: ['Today\'s fight: {villain}. Everyone gets the same heroes and it can be won. I got {power} on try {try} 💀 What did you get?', 'Same villain, same heroes for everyone today. {villain} got me, {power} to {threat}. Can you do it?'],
  hopeless: ['7 random heroes vs {villain} and not one line-up wins it 💀 Who would you need?', 'Lost to {villain}, {power} to {threat}. Yes, I blame {worst}.'],
};
const TAGS = ['marvel', '{villain}', '{mvp}', 'marvelfan', 'beatthevillain'];

// ---- choosing ----

const last = {};
/** One from the list, never the same twice in a row. */
function any(key, list) { let i; do i = Math.floor(Math.random() * list.length); while (list.length > 1 && i === last[key]); last[key] = i; return list[i]; }
const fill = (text, facts) => text.replace(/\{(\w+)\}/g, (_, k) => facts[k] ?? '');

/** known: the villain is no secret, because the player picked them or asked for a rematch. */
export const hook = (facts, known, today) => { const [key, list] = today ? ['today', DAILY] : !known ? ['wheel', HOOKS] : facts.try > 1 ? ['again', AGAIN] : ['picked', PICKED]; return any(key, list).map((t) => fill(t, facts)); };
export const ending = (kind, facts) => fill(any(kind, ENDS[kind]), facts);
/** r: what a fight returned. */
export function caption({ kind: how, facts }) {
  const kind = how === 'close' ? 'win' : (how === 'lose' || how === 'hopeless') && facts.try > 1 && Math.random() < 0.6 ? 'again' : how;
  const tag = (t) => fill(t, facts).toLowerCase().replace(/[^a-z0-9]/g, '');
  return `${fill(any(`post ${kind}`, CAPTIONS[kind]), facts)}\n\n${[...new Set(TAGS.map(tag))].filter(Boolean).map((t) => `#${t}`).join(' ')}`;
}
/** Everything that gets drawn, for checking that the lettering can write it. */
export const drawn = () => [...HOOKS.flat(), ...PICKED.flat(), ...AGAIN.flat(), ...DAILY.flat(), ...Object.values(ENDS).flat()];
