# Thousand Eaves: design brief

A tile-laying game for two to four players on phones, tablets and computers. An empty valley lies under morning mist. Rival
houses of builders plant it with maple, grain and iris, and wherever a garden takes root its builder raises a tower. Gardens
grow, swallow one another and win over the villages around them, and towers change hands. Whoever raises their last tower first wins.

**Everything you see, read and hear here is ours**: name, world, maps, words, drawings, sound. The kind of game is a familiar one
(two-space tiles, areas, majorities); no art, wording, board layout or name is taken from any published game. Don't copy any.

App id, relay topics, alert topics (`eaves-turn-…`) and storage keys all use one word: **`eaves`**.

## Words we use
| Word | Means |
|---|---|
| space | one square of the map |
| meadow | an empty space you can build on |
| tile | two spaces side by side, each planted with maple (red), grain (gold) or iris (blue) |
| patch | one planted space on its own: no owner |
| garden | two or more connected spaces of the same plant (sides, not corners). It has one owner and that owner's tower |
| great garden | five spaces or more. Its tower is a tall one: two towers, one on top of the other |
| village | one or two spaces already on the map. Can't be built on. Holds at most one tower |
| lake, crag | can't be built on |
| tower | what you're trying to run out of |
Say "device", not "phone". Never "province", "pagoda", "kingdom", "conquer".

## The rules, exactly
**Set-up.** 72 tiles, 12 of each pair (maple-maple, grain-grain, iris-iris, maple-grain, maple-iris, grain-iris). Three each, kept hidden.
Towers each: `E.TOWERS` by number of players. Who begins is drawn by lot. Every map starts with one maple, one grain and one iris patch.

**A turn.** Place exactly one tile, settle what it does, draw one tile. Then the next player.
1. **Placing.** Both spaces must be meadow. At least one half must share a side with a planted space of any colour, the starting patches included.
   Villages, lakes and corners don't count. Tiles may be turned any way.
2. **New garden.** Where your tile makes a connected area of two or more of one plant that held no garden before, you own it: put one tower on it.
   One tile can start two gardens. A garden may begin with several patches at once.
3. **Growing.** A half next to a garden of its own plant makes that garden bigger, whoever owns it. The owner stays.
   You can't start a new garden right beside one of the same plant: it simply grows.
4. **Great garden.** At five spaces the owner puts a second tower on the first. Never more than two.
5. **Joining.** A half that touches two or more gardens of its plant joins them into one great garden.
   - Whoever had the most spaces in the gardens joined owns it. The tile's own spaces and lone patches don't count.
   - The other players take their towers back. The owner ends up with exactly two towers there, so may add one or take some back.
   - **Great gardens are safe**: a great garden always swallows the others, whatever their sizes.
   - **Not allowed**: joining two great gardens (even two of your own), or a join where the most spaces is a tie between players.
     A tie further down doesn't matter. Joining only your own gardens is always fine unless two are great.
6. **Villages.** After the gardens have settled, look at every village. Count the towers each player has on the gardens touching it: 1 for a garden, 2 for a great one,
   each garden once however many sides touch. The tower on the village itself doesn't count.
   - If one player has more than every other player, the village is theirs: they put a tower on it, and the one before takes theirs back.
   - On a tie for the most nothing changes: an empty village stays empty, and an owner keeps it. An owner who no longer touches it keeps it too, until somebody leads.
7. **Drawing.** Draw one tile. When none are left you play on with the ones you hold. On the page there is no button for it: with only one thing to do (`d3` with no open tiles, or `e`) it happens by itself after
   `DRAW_MS` (2 seconds), the time in which Undo works; at once when the player goes home or leaves the page. With open tiles the player chooses.

**In what order.** Towers go back and come out one at a time: first those taken off joined gardens, then towers on gardens, then the villages one by one.
Wherever several players place in the same step, the one whose turn it is goes first, then the others in turn order.
**The moment anybody places their last tower the game is over and they win**, even on somebody else's turn, and nothing after it happens.

**The other end.** If nobody can place a tile any more (none left, or no room), whoever has the fewest towers left wins. A tie is shared.
A player who can't place anything is passed over (hand empty, or no legal place for any tile) as long as somebody else still can.

Decisions where the family of games leaves room, all covered above: a tie below a clear leader doesn't block a join; a great garden wins every join it is in;
all villages are counted after each tile; "no place left" ends the game only when it is true for everybody.

## Options (off to begin with; bits of `x`)
| Bit | Name | What it does |
|---|---|---|
| 1 | Open tiles | Three tiles lie face up. When you draw, take one of them or an unknown one from the pile. A taken one is replaced from the pile at once. |
| 2 | Wind gates | Four spaces of each map hold a gate. Cover one and, once the tile has settled, you may place a second tile straight away. Once a turn. Then draw back to three. |
| 4, 8 | The long road | Two, three or four maps in a row (bits 2 and 3 hold the number less one). Towers left over add up; the lowest total wins, ties are shared. The next map begins with whoever has most left over on the road so far (a tie: the one earliest in turn order after the last to begin). |
| 16 | Even start | Going first helps (about 58 to 42 with two players, middle level). With this, whoever starts last has one tower fewer to place; with four players, the last two do: `E.EVEN`, by turn order, worked out afresh for each map of a road. Measured at the middle level: 50/50, 36/32/32 and 27/23/27/23, instead of 58/42, 39/34/27 and 34/27/22/18. |

## State (`src/engine.js`)
Seats are letters `A`-`D`. Spaces are numbers `row * 12 + column`, 12 wide, 14 down. Plants are 1 maple, 2 grain, 3 iris (0: nothing).
Tile kinds `0`-`5` = maple-maple, grain-grain, iris-iris, maple-grain, maple-iris, grain-iris (`E.KINDS[k] = [first, second]`).
```
S = { v, n, map, x, round, on (whose turn), cur (who decides; null when over), first, by,
      b: { c: [168 plants], p: [168 garden numbers or -1], pr: [[plant, owner -1..3, towers 0-2, spaces, where the tower stands] | null, ...],
           v: [owner per village, -1 none], left: [towers left per seat] },
      hand: {A: [kinds]}, deck: [kinds], show: [kind | null x3] | null, need (tiles still to draw), twice (second tile used),
      ask: {k: 'place' | 'more' | 'draw' | 'end' | 'next', w}, sum: {A: towers left over so far}, past: [{map, left: {A: n}, win: [..]}], fx: [...], over: null | {win: [...], why: 'last' | 'full' | 'sum'} }
```
`pr` holds lone patches too (owner -1, 0 towers). A garden number stays the same while the garden lives; a join keeps the number of the owner's biggest garden.
- `E.legal(S)` move codes; `E.apply(S, code)` a new state, throws if not legal; `E.newGame({gid, n, map, x})`.
- Move codes: `p` kind, space of the first half (two base-36 digits), direction of the second half (`0` right, `1` down, `2` left, `3` up); a one-plant tile only uses 0 and 1.
  `d0`-`d2` take an open tile, `d3` draw from the pile, `e` end the turn (nothing to draw), `n` no second tile, `w` on to the next map, `u` undo (only in `proto.js`).
- `E.dec(code) -> {kind, a, b, dir, ca, cb}`, `E.enc(kind, a, dir)`, `E.why(S, kind, a, dir) -> '' | 'off' | 'built' | 'alone' | 'greats' | 'tie'`.
- `E.garden(S, space) -> {i, plant, w, towers, size, at, cells} | null`, `E.tally(S, village) -> {A: n, ...}`, `E.left(S, w)`.
- `E.MAPS[letter] = {id, name, line, rows, terrain[168] ('.' meadow, 'v' village, '~' lake, '^' crag), vill: [{cells, near: [spaces beside it]}], starts: [[space, plant]], gates: [spaces]}`.
- `S.fx`, what just happened, in order. `w` is a seat, `at` a space, `i` a garden number, `v` a village number:
  `place{w,kind,a,b}`, `grow{w (owner),i,at,from,to}`, `join{w (owner),i,gone:[garden numbers],at,plant}`, `back{w,at,n,v?}` towers taken back, `tower{w,at,n,i}` a tower placed on a garden (n is how many
  stand there now; 1 is a new garden, 2 a great one), `take{w,v,from|null}` a village, `gate{w,at}`, `draw{w,from:0-3}` (never says which tile), `pass{w}`, `next{map}`, `over{win,why}`.
Hidden: every hand but your own, and the pile's order. Counts are open.

**Frozen once live**: move codes, map letters and their layouts, tile order, option bits. New maps get new letters. New rules need a new set letter (`P.SETS`).

## Look
A hidden valley seen from a hillside, like a miniature landscape that is alive. Early mist, long warm light, deep green meadow, layered mountains fading into haze.
Rich and painterly, never plastic or toy-like, never a board game lying on a table. The user's standard: "way more detail and beautiful", "super interactive and visually beautiful".
- **The day passes.** It is dawn when a game begins and turns to gold day, sunset and lantern-lit night as the leader nears their last tower (`model.day` 0 to 1). At night windows, village lamps and lanterns glow.
- **It must read at a glance.** On an upright phone (393x852) the whole map fits the width, so a space is about 32 px. From that far you must see: which plant (colour and shape: maple red
  and round, grain gold and in rows, iris blue-violet and fine-leaved), which spaces are one garden, who owns it (a low wall round the garden's outer edge in the owner's colour, none inside), one tower or a tall one, whose village it is.
  Colour is never the only sign: plants differ in shape and texture, houses have an emblem.
- **Houses** (players): A Jade `#2fb894`, emblem leaf; B Plum `#b765d6`, emblem moon; C Ivory `#f2ead6`, emblem wave; D Ink `#33323f` with bright gold trim, emblem mountain.
- **Everything answers a finger**: grass bends, leaves flutter up, grain parts, carp dart away, a tower's bells ring. Nothing plays for you.
- Titles in "Marcellus", everything else in "Figtree". Touch targets 44 px or more. Page colours: night `#10201f`, panel `#17302d`, line `#2c4a45`, text `#f3eee0`, soft text `#b9c7bd`, gold `#e9b95a`.
- Sizes to look at: 393x852, 360x640, 852x393 sideways, 466x678, 951x669, 834x1194, 1194x834, 1440x900. On broad pages the map lies turned by a quarter, so it fills the width.
- No text in the 3D picture. No writing in any real script, no real-world symbols, flags or religious signs. The place is invented.

## How the code fits together
`build.py` folds everything into one page: plain scripts in one scope, no imports, never the text `</script`. Each file is `const NAME = (() => {...})();`.
Taken names: MAPS_SRC, E, P, AI, NET, NEAR, SYNC, SND, ALERT, THREE, MODELS, WORLD, SFX, GUIDE, LESSONS, DEEP, $, esc, ic, ui, G, S, V. No network. THREE is r170, a global.
NET, NEAR, SYNC and SND are shared with the other games: their masters live elsewhere, never edit the copies here.

| File | Whose | What |
|---|---|---|
| `src/engine.js`, `src/proto.js`, `src/*.src.html`, `src/ui*.js`, `src/style.css`, `src/link.js`, `build.py` | main session | rules, page, touch, links |
| `src/maps.js`, `src/ai.js` | computer-player helper | maps and tower counts are tuned by playing thousands of games; computer players; advice |
| `src/world.js` | world helper | the 3D valley |
| `src/models.js` | models helper | towers, villages, plants, crags, animals, boats, lanterns: everything that stands in the valley |
| `src/sfx.js` | sound helper | sounds, ambience, music, all made in code |
| `src/guide.js`, `src/deep.js`, `src/lessons.js` | words helper | the guide, explanations in plain words, the lessons |

### MODELS (`src/models.js`): what stands in the valley. Shapes and materials only; it knows no rules, no camera and no spaces.
One space is 1 x 1 in the ground plane (x right, z towards the viewer), y up, ground at 0. Everything is made in code. Shared geometry and materials; few draw calls.
- `MODELS.init(THREE, {q})` once (q 0 low, 1 high). `MODELS.uni = {time, night, wind, touch}`: uniforms the world updates each frame (`night` 0..1 lights windows and lamps; `wind` 0..1;
  `touch` a vec4 x, z, radius, strength: plants bend away from it). `MODELS.HOUSE[seat] = {roof, trim, wall, glow}` colours.
- `MODELS.tower(seat) -> {obj, height, stage(n, k), tick(dt, t), ring()}`: a many-eaved tower in that house's own style. `stage(n, k)` draws it at n = 1 (about 1.05 high, three roofs, no wider than 0.62) or
  n = 2 (about 1.75, five or six roofs, a grander finial), k 0..1 is how far it has risen from the stage before (0 hidden at n = 1). `ring()` swings its bells. `MODELS.towerSmall(seat)` one for a village roof: about 0.7 high.
- `MODELS.plants(plant) -> {add(x, z, seed, mask), clear(), commit(), obj, grow(x, z, k)}`: instanced plants for the planted spaces. `mask` bits 1 right, 2 down, 4 left, 8 up say which sides join the same garden, so woods and rows run on across spaces.
  `grow(x, z, k)` 0..1 for one space while it springs up. Never higher than 0.55. Leaves the middle freer where a tower stands (`add(..., {tower: true})`).
- `MODELS.village(cells, seed) -> {obj, glow(k), smoke}`: thatched and tiled little houses round a small square with room for a towerSmall, for one or two spaces.
- `MODELS.crag(seed)`, `MODELS.reeds(seed)`, `MODELS.gate() -> {obj, tick, open()}` (a slender wind gate with ribbons), `MODELS.boat()`, `MODELS.lantern(colour)`, `MODELS.crane() -> {obj, tick(dt), fly}`, `MODELS.carp() -> {obj, tick(dt)}`, `MODELS.tileBase() ` the slab a tile in the hand stands on.
- `tests/models.html` + `tests/models_shots.py`: every model on one page, near and at the size it has in the game, by day and by night.

### WORLD (`src/world.js`): the valley as the board. It draws, says what a finger is on, and acts out what happened. It knows no rules.
Drawn on `#world`, a full-screen canvas behind the page.
- `init(canvas, {gfx: 'auto'|'low'|'high', still: bool, onMove}) -> bool`, `gfx(level)`, `resize()`, `pause(bool)`, `frame({x, y, w, h})` the part of the page left free for the map; `frame2(rect|null)` the strip for the tiles in the hand.
- `turned` (getter): true when the map lies turned by a quarter because the free part is broad. Then a space's right-hand neighbour is above or below it on the page. `dirOnPage(dir)` gives the direction on the page (0 right, 1 down, 2 left, 3 up) of a direction on the map, `dirOnMap(dir)` the way back.
- `sync(model, {quiet})`: show this. `model = {map: letter, gates: bool, c: [168], gardens: [{i, plant, w, towers, size, at, cells}], v: [seat|null], on: seat, day: 0..1, over: seat list|null}`.
- `ghost(null | {kind, dir, a, ok, w} | {kind, dir, x, y})`: a tile being looked at hovers over its two spaces, plants and all (`ok` false: greyed with a red rim), or follows the finger at page point x, y.
- `marks([{cells, look, w}])`: spaces that stand out. `look`: `can` (a tile can go here: a quiet glow on the grass), `garden` (this garden, a bright outline), `gain` (what the tile would add), `lose`, `hint` (a lesson or advice points here), `last` (what was just placed), `pick`.
- `pick(x, y) -> {kind: 'space', at, fx, fy} | {kind: 'hand', k} | null`: `fx`, `fy` 0..1 say where in the space the finger is, in map directions. `at(space) -> {x, y, r}` page pixels at ground height; `top(space) -> {x, y}` above whatever stands there. `handAt(k) -> {x, y, r}`.
- `hand([{kind, dir, sel, can}] | null)`: this player's tiles as three small planted slabs standing in the strip `frame2`; a chosen one lifts and turns. The page only calls it when this screen may see that hand. `seen() -> [kinds ever handed]` for the leak tests.
- `play(fx) -> Promise`: act out one effect: `place` (the tile comes down, plants spring up), `grow`, `join` (a wave of colour runs through, inner walls sink), `back` (a tower folds up into lanterns that drift off to its owner's side), `tower` (rises floor by floor, dust, bells), `take` (banners and lamps change colour), `gate` (wind rushes through), `draw`, `pass`, `next` (mist covers the valley, the next one appears), `over` (lanterns rise from every tower of the winner). At most 1.1 s each, 3.5 s for `over`; several `tower`s in a row must not drag. `rush()` finishes at once.
- `home(ms)` a slow drifting view for the home page, `board(ms)`, `look(cells, ms)` nearer to some spaces; `drag(dx, dy)`, `zoom(k, x, y)`, `release()`; `touch(x, y)` the place answers a finger.
- Quick: 60 pictures a second on a recent iPhone, 30 on an old one; at most about 130 draw calls and 300,000 triangles; pixel ratio at most 2; nothing drawn while hidden or paused. A change to the land may not block for more than about 30 ms: build a space at a time.
- A scrolling page over it must stay visible on iPhones: the canvas is `position: fixed; z-index: 0`, never negative.
- In Pocket Table: `src/list.js` tells the app the games in progress and deletes one for it (`?applist=1`, `?appdelete=<gid>`, `__deleteSaved`), `sounds()` in `src/ui1.js` follows the app's sound settings (`__appAudio`, `appaudio`), `takeName()` and `tellName()` beside it share the player's name (`__appPlayer`, `appplayer`). The contract is games-ios/docs/LAYOUT.md, parts 3 to 6; `tests/e2e.py app audio player`.
- Words never lie over the map: `tight()` in `src/ui2.js` sets a card, a lesson or the ideas smaller (`lng`), then smaller still (`brief`), when they would; a card that is still too tall lets its sentences run on (`flow`). Beside the map the same steps, and the lesson folding away, keep a card’s buttons in view, and they stick to the bottom if even that is not enough. On a phone held sideways the lesson folds away, the card gets exactly the room there is (`--ph`), its buttons stand beside the words and only the words scroll. `#panel` needs `pointer-events:auto` there: iOS scrolls nothing whose touches go through to the map, though every desktop browser does. Once an open tile is picked, the question makes way for the "Take" button.
- Safari held sideways first lays out what is fixed to the screen 124 px too narrow and sends no `resize` when it widens it. `src/start.js` watches an empty fixed sheet, `src/world.js` its canvas.

### SFX (`src/sfx.js`; WebAudio, made in code)
`init()`, `unlock()`, `play(name, {v, pan, n, plant})`, `music('home'|'dawn'|'day'|'dusk'|'night'|null)`, `on(bool)`, `musicOn(bool)`, `hold(bool)`, `ready`.
Names: tap, no, page, lift (a tile is picked up), turn (turned round), snap (it finds a place), place (plant 1-3), grow (n = size), join, back, tower (n = 1 new, 2 tall), take, gate, draw, your (your turn), pass, next, over (you may have won or not: `n` 1 or 0), hello (a player joined), bell.

### AI (`src/ai.js`)
`AI.view(S, w)`: what that seat may know (other hands and the pile's order hidden: replaced by counts). `AI.move(view, level 0-2, budgetMs|null) -> code`, always legal, the same for the same view when the budget is null.
`AI.moveAsync(view, level, done) -> cancel()`, in slices of at most 12 ms. `AI.advice(view) -> [{code, why}]`, up to three good, really different moves, each with a short reason in plain words that is true.
`AI.levels = [[name, line] x3]`, `AI.names` seven short names (at most 8 letters). It plays by calling E, never by its own copy of the rules.

### GUIDE, DEEP, LESSONS (`src/guide.js`, `src/deep.js`, `src/lessons.js`)
- `GUIDE.toc = [[id, title]]`, `GUIDE.html({x, n}) -> html` (sections with `id="g-<id>"`, small pictures drawn as inline SVG by `GUIDE.pic(...)`). Numbers come from `E`.
- `DEEP.said(f, S, nm) -> text | ''`: one effect in words for the log and the line under the map (`nm(seat)` gives a name; "You" takes a plural verb).
- `DEEP.about(S, code) -> {t, lines: [text], left: {A: [before, after]}}`: what a placement would do, in a few short lines, most important first. Uses `E.apply(S, code).fx`; only what everybody could work out.
- `DEEP.why(reason, S, code) -> text`: why a tile can't go there. `DEEP.garden(S, i, nm)`, `DEEP.village(S, v, nm) -> {t, lines}`: whose it is, how it stands, what would change it. `DEEP.now(S, w, nm) -> text`: what to do now, and why.
- `LESSONS = [{id, title, line, n, x, map, start() -> S, steps: [{say, want: null | code | code list | function(S, code), mark: [spaces], reply, by}]}]`: short lessons played in the valley. `by` a seat: that move is made for the other player. `start()` builds its own state.

## Working together
Edit only the files you own. Keep `notes/<name>.md` up to date (what is done, what is next, what you found out), so the work can be picked up again. Commit only your own files, by name (`git commit <files>`), never `git add -A`, never stash or check out: others work in the same folder.
Don't push. Don't open the Browser pane; use Playwright from `../games-ios/.venv/bin/python` with `channel='chrome'`, headless, and look at your own pictures (in `shots/`). Anything that runs longer than a minute goes through `python3 ../games-ios/tools/slot.py <command>`.
This Mac is shared with other sessions: 16 GB of memory, 7 GB of free disk. One browser at a time, close it, delete what you don't need.
Say what is true in reports: what was tested and how, what wasn't.
