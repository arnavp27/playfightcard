# Fight Card

A phone game you film yourself playing. The front camera fills the screen, the game is drawn on top, and at the end you share or save the finished vertical video.

**Play it: https://playfightcard.pages.dev**

Two games:

- **Beat the villain**: a villain and a threat level are rolled. Roll 7 heroes, put each one in a stat, and hope the average beats the threat. Two rerolls. Heroes who belong together (`TEAMS` in `js/rules.js`) add 2 power per team.
- **Build a fighter**: 12 traits shuffle, you lock one per round, then your build gets a name and a rating.

Three ways into a villain fight:

- The big button spins a wheel. Villains you have not beaten yet come up first, and the one who beat you last time comes back now and then for revenge.
- **Villains** (top right) is the album: who is beaten, with what score, and a tap to fight anyone. The video then opens with "CAN I BEAT THANOS?" and counts the attempts, which suits a series.
- **Today's fight** gives everybody the same villain and the same heroes in the same order for one day, so scores can be compared. It works from the date alone, without a server, and can always be won.

## How a villain fight looks

The player's face is the show, so the middle of the picture stays empty while they play. Four stats sit down the left edge and three down the right, the wheel of heroes runs small at the top, and the villain has a low strip at the bottom with their threat and the chance of winning. Everything is placed below 154 and above 1024 (of 1280), clear of the buttons TikTok and Instagram draw over a video.

Only one thing happens at a time. A hero is rolled, shows their own power once when they are placed, and then the bar moves. At the final bell six heroes add up quickly and the best one gets the last hit at full size. Big effects are saved for three moments: the villain arriving, the win and the loss. When a villain wins, the seven heroes leave one by one in that villain's own way, and after every ending there is a long, clear look at the player.

## Run it on this Mac

    python3 -m http.server 8123 --bind 127.0.0.1

Then open http://localhost:8123. A laptop's camera shows more of the room than a phone's; on the Get ready screen the picture can be dragged and zoomed until the player's face is in the outline, and it stays that way next time. Add `?feed=dark`, `?feed=bright` or `?feed=busy` to use a drawn stand-in instead of the camera.

## Try it on a phone

    python3 tools/phone.py

Open the address it prints on a phone on the same Wi-Fi. The phone warns once about the certificate, because this Mac made it. Nothing is published, and Ctrl+C stops it.

## Put it online

The game is at https://playfightcard.pages.dev, hosted by Cloudflare Pages. Every change on the `main` branch at GitHub goes online by itself:

    git add -A && git commit -m "What changed"
    git push

Cloudflare runs `python3 tools/publish.py` and shows what that makes in `public/playfightcard`: only what the game needs, without the tools, this file or the git history. The script also fills in the address, which goes into the caption under each post and into the preview other apps show for the link. If something is missing it stops, and the version that is online stays.

Run the script yourself to look at the result first. The address and whether search engines may list the page are at the top of it. How it went is under **Deployments** in the Cloudflare project, and as a tick or a cross next to the commit on GitHub.

## Change things

| What | Where |
| --- | --- |
| Name, longest take, video quality, how often the front page shuffles | `js/config.js` (also the title in `index.html` and `manifest.webmanifest`) |
| Stats, threat levels, win and loss lines | `data/stats.json` |
| Characters and pictures | `characters/`: the list, the pictures in `web/`, and smaller copies for older phones in `small/`. The large originals (`cutouts/`) are not in the repository, because the game does not need them |
| Where the face is, for a picture that is framed badly | `"framing"` in `data/stats.json`: picture width, height, then the face as left, top, width, height (0 to 1) |
| Rules, number of rerolls, team-ups and what they are worth, how hard Today's fight is, rating names | `js/rules.js` |
| Words in the video and under the post: opening lines, captions, hashtags | `js/lines.js` |
| Where everything sits in a villain fight, how big it is, and how the cards, the wheel and the villain's strip are drawn | `js/hud.js` |
| Order and timing of each game | `js/game.js` |
| How a villain arrives, and the cover picture | `js/entrance.js` |
| What winning and losing share: the big word, the long look at the player, the line of words, the team standing together | `js/ending.js` |
| What happens when you win | `js/victory.js` |
| What happens when you lose, and the "same 7, best spots" replay | `js/defeat.js` |
| How the heroes leave when a villain wins: dust, fire, ribbons and so on | `js/vanish.js` |
| What each hero's power looks like: `SHOW` when they are placed, `FLY` and `HIT` for the last hit | `js/moves.js` |
| Sparks, shattering, lightning, and each villain's style when they arrive | `js/fx.js` |
| The soundtrack: melodies, instruments, which villain gets which, speed | `js/music.js` |
| Every other sound, and how loud the effects, the music and the player's voice are (`EFFECTS`, `LOUD`, `UNDER`, `VOICE` at the top) | `js/audio.js` |
| Full screen: when it starts, and the button | `js/full.js` |
| What the game says when the camera is off or blocked | `WHY` and `STEPS` in `js/main.js` |
| The villain album | `js/album.js` |
| What the phone remembers (beaten villains, attempts, settings) | `js/record.js` |
| Who can appear on the front page | `FACES` in `js/main.js` |
| Cards, colours, effects | `js/art.js` |
| The address, the preview text and what goes online | `tools/publish.py`; the preview picture is `icons/preview.png` |
| Buttons and screens | `index.html`, `css/app.css`, `js/main.js` |

A character appears only if it is in both `characters/characters.json` and `data/stats.json` and its picture exists; one without a picture is skipped. The stats list one number per name in `"stats"`, in that order. After changing numbers, run `tools/simulate.sh` to see how often each villain gets beaten.

In `data/stats.json`, a hero's `sig` picks their power (the list is `HIT` in `js/moves.js`) and `glow` its colour. A villain's `fx` picks their style, for how they arrive and how the heroes go when they win (fire, shock, claw, cosmic, magic, shadow, smash, goo, metal, dust or water), `nick` is the line under their name, and `color` and `glow` are their colours. A character without them still works and gets the plain version.

## Go back to an older version

The folder is a git repository. To see what is saved:

    git log --oneline

To look at an older version, put its number from that list in place of `NUMBER`. `git switch main` brings the newest one back.

    git switch --detach NUMBER

To save the changes you have made since:

    git add -A && git commit -m "What changed"

## Good to know

- Plain HTML, CSS and JavaScript. No build step, no libraries, no downloaded fonts: the lettering is drawn by `js/type.js`, and the sounds and the music are made live by `js/audio.js` and `js/music.js`. Nothing is sampled, so there is no song for a platform to mute.
- The app makes no requests to other sites. The video is made and kept on the phone.
- The camera needs `https://` or `localhost`.
- After "Never allow" a page may not ask for the camera again. Chrome 151 and newer have a button of their own that may (`<usermedia>`), so that one is shown. On an iPhone the page is loaded again, which makes it ask once more. Everybody else gets the steps for their browser.
- On Android the first tap goes full screen. iPhones do not let web pages do that; there it works from an icon on the Home Screen.
- The Music button on the get-ready screen leaves the soundtrack out, for people who want to put a trending song over the video.
- Win chance is worked out live by playing the rest of the fight a few hundred times with the player's cards. It is never shown as nothing or as certain (`<3%` and `>97%` are the ends), so the ending stays open until the bell.
- There is music from the first tap, so you can hear that the sound works before you film.
- Phones and browsers keep old copies of the scripts. After changing code, reload with Option+Cmd+R in Safari or Shift+Cmd+R in Chrome and Brave, or close the tab on a phone and open it again.
- Unofficial fan project, not connected to Marvel or Disney. The character pictures belong to their owners, and nothing here gives you the right to use them.
