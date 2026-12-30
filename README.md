# Thousand Eaves

A tile game for two to four players, on phones, tablets and computers. You plant a hidden valley with maple, grain and iris, raise
many-eaved towers over your gardens, and win over the villages around them. Whoever places their last tower first wins.

**Play:** https://jeremyeic.github.io/thousand-eaves/

An original game in a familiar family: its world, maps, names, words, models, sounds and music
are its own.

## A turn
Place one of your three tiles, and a new one is drawn for you. Each tile covers two spaces, and one half must touch something planted.
- **A garden** is two or more spaces of the same plant. Start one, and it is yours: put a tower on it.
- **A great garden** has five spaces or more. It gets a second tower, and nobody can take it over.
- **Joining gardens:** the largest one takes the others in, and their towers go back to their owners. Two great gardens can never join.
- **Villages** go to whoever has the most towers in the gardens around them, and that is another tower placed.

The valley counts for everybody: a tile can place towers for other players, or send them home. When the pile is empty or
nothing fits, the player with the fewest towers left wins.

## What’s in it
- A living 3D valley: maples and grain in the wind, water, mist, lanterns and a day that passes as the game goes on. A simple view
  shows the same game flat.
- Several maps, each with its own shape, and four things to switch on: **open tiles** to draw from, **wind gates** that let you place
  a second tile, **an even start**, where whoever starts last has one tower fewer to place, and **the long road**, two to four maps in a row.
- Computer players in three levels, which only know what a player in their seat would know.
- One device passed around, several devices online with a code, nearby in the Pocket Table app, by sound for two, and a spare
  device as the table that never shows a hand. Games can move from one device to several and between online and nearby.
  Turn alerts, rematch, and it works without internet.
- *Report a problem* in the menus and on the home page: it sends your words, and the game if you like, to the people making it.
- **Look first:** a touch only shows what a place would do: every tower placed or sent home, for everybody. Only the *Build* button does it.
  Undo takes your tile back until the new one is drawn, about two seconds later.
- Six short lessons in the valley, a guide with every rule and worked examples, ideas when you are stuck, and *Explain everything*.
  None of them ever plays for you.

## How sync works
All devices build the same game from a seed made from the game code, then replay the same short move codes. Each move carries its number and a
checksum of the resulting state, so a device that falls out of step notices and asks for what it missed. *Resend everything* in the connection
menu sends the whole game again. The relay keeps a game’s moves for 30 days after the last one. No accounts.

## Work on it
`src/` is the source. `python3 build.py` (needs Pillow) writes `index.html`, `sw.js`, the manifest and the icons at the root, which
GitHub Pages serves. Don’t edit those by hand. `DESIGN.md` has the rules in short, the look, and what each file promises the others.

| File | What it is |
|---|---|
| `src/engine.js`, `src/maps.js` | the rules; the maps as data |
| `src/ai.js` | the computer players and the ideas |
| `src/eaves.src.html`, `src/proto.js`, `src/link.js` | the page, move codes, everything between devices |
| `src/world.js`, `src/models.js` | the 3D valley; its towers, villages, plants and creatures |
| `src/flat.js` | the simple view |
| `src/sfx.js` | sounds and music, all made in code |
| `src/guide.js`, `src/deep.js`, `src/lessons.js`, `src/learn.js` | the guide, the explanations, the lessons and how they are shown |
| `src/ui1.js` to `src/ui4.js`, `src/style.css` | everything you tap |

NET, NEAR, SYNC and SND are shared with the other games: change their masters, not this copy (`tools/blocks.py --check` compares them).
Map ids and move codes are for life once released: add at the end, never reuse one. `tools/icon.py` renders the icon from the game’s own models.

## Tests
Rules, without a page: `tests/run_engine.py`, `tests/run_second.py` (a second, separately written engine side by side), `tests/run_words.py`, `tests/run_ai.py`.
On the page (need Playwright): `tests/e2e.py` devices together, `tests/layout.py` every screen at every device size,
`tests/touch.py` fingers, mouse and keys, `tests/learn.py` the lessons, `tests/offline.py` no internet and updates,
`tests/cards.py` the card for thousands of places (never over the map, buttons in view), `tests/ideas.py` the longest ideas, `tests/grow.py` a page that widens while it starts, as in Safari held sideways.
