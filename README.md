# Fight Card

A phone game you film yourself playing. The front camera fills the screen, the game is drawn on top, and at the end you share or save the finished vertical video. "Fight Card" is a working title.

Two games:

- **Beat the villain**: a villain and a threat level are rolled. Roll 7 heroes, put each one in a stat, and hope the average beats the threat. Two rerolls. Heroes who belong together (`TEAMS` in `js/rules.js`) add 2 power per team.
- **Build a fighter**: 12 traits shuffle, you lock one per round, then your build gets a name and a rating.

Three ways into a villain fight:

- The big button spins a wheel. Villains you have not beaten yet come up first, and the one who beat you last time comes back now and then for revenge.
- **Villains** (top right) is the album: who is beaten, with what score, and a tap to fight anyone. The video then opens with "CAN I BEAT THANOS?" and counts the attempts, which suits a series.
- **Today's fight** gives everybody the same villain and the same heroes in the same order for one day, so scores can be compared. It works from the date alone, without a server, and can always be won.

## Run it on this Mac

    python3 -m http.server 8123 --bind 127.0.0.1

Then open http://localhost:8123. Add `?feed=dark`, `?feed=bright` or `?feed=busy` to use a drawn stand-in instead of the camera.

## Try it on a phone

    python3 tools/phone.py

Open the address it prints on a phone on the same Wi-Fi. The phone warns once about the certificate, because this Mac made it. Nothing is published, and Ctrl+C stops it.

## Change things

| What | Where |
| --- | --- |
| Name, longest take, video quality, how often the front page shuffles | `js/config.js` (also the title in `index.html` and `manifest.webmanifest`) |
| Stats, threat levels, win and loss lines | `data/stats.json` |
| Characters and pictures | `characters/` |
| Where the face is, for a picture that is framed badly | `"framing"` in `data/stats.json`: picture width, height, then the face as left, top, width, height (0 to 1) |
| Rules, number of rerolls, team-ups and what they are worth, how hard Today's fight is, rating names | `js/rules.js` |
| Words in the video and under the post: opening lines, closing questions, captions, hashtags | `js/lines.js` |
| Order and timing of each game | `js/game.js` |
| How a villain arrives, and the cover picture | `js/entrance.js` |
| What happens when you win | `js/victory.js` |
| What happens when you lose, and the "same 7, best spots" replay | `js/defeat.js` |
| What each hero's move looks like and the word on it | `js/moves.js` |
| Sparks, shattering, lightning, and each villain's style of destruction | `js/fx.js` |
| The soundtrack: melodies, instruments, which villain gets which, speed | `js/music.js` |
| Every other sound | `js/audio.js` |
| The villain album | `js/album.js` |
| What the phone remembers (beaten villains, attempts, settings) | `js/record.js` |
| Who can appear on the front page | `FACES` in `js/main.js` |
| Cards, colours, effects | `js/art.js` |
| Buttons and screens | `index.html`, `css/app.css`, `js/main.js` |

A character appears only if it is in both `characters/characters.json` and `data/stats.json` and its picture exists; one without a picture is skipped. The stats list one number per name in `"stats"`, in that order. After changing numbers, run `tools/simulate.sh` to see how often each villain gets beaten.

In `data/stats.json`, a hero's `sig` picks their move (the list is `WORD` in `js/moves.js`) and `glow` its colour. A villain's `fx` picks their style (fire, shock, claw, cosmic, magic, shadow, smash, goo, metal, dust or water), `nick` is the line under their name, and `color` and `glow` are their colours. A character without them still works and gets the plain version.

## Good to know

- Plain HTML, CSS and JavaScript. No build step, no libraries, no downloaded fonts: the lettering is drawn by `js/type.js`, and the sounds and the music are made live by `js/audio.js` and `js/music.js`. Nothing is sampled, so there is no song for a platform to mute.
- The app makes no requests to other sites. The video is made and kept on the phone.
- The camera needs `https://` or `localhost`.
- The Music button on the get-ready screen leaves the soundtrack out, for people who want to put a trending song over the video.
- Win chance is worked out live by playing the rest of the fight a few hundred times with the player's cards.
- Phones and browsers keep old copies of the scripts. After changing code, reload with Shift+Cmd+R, or close the tab on a phone and open it again.
- Unofficial fan project, not connected to Marvel or Disney. The character pictures belong to their owners, so check the rights before putting this online.
