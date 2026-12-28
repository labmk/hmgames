# How HMGames is built

A small FastAPI app that serves pages and files. The games run in the browser.

- **Home and About** are rendered on the server (`hmgames/web.py`) and work with JavaScript off.
- **`hmgames/games.py`** lists the games in tile order. Nothing else names a game.
- **`static/shell.js`** is what every game shares: a loop of 60 ticks a second on any screen, sizing, start,
  pause and what can be done there, game over, best score, keys and one finger. A game is `static/games/<id>.js` with a world, one step
  and one drawing.
- **`static/retro.js`** is the Game Boy page: it runs the emulator `static/retro/binjgb.wasm` on the canvas, with
  a pad for several fingers, keys, sound and saves. Its games are files in `static/retro/`.
- **`hmgames/bars.py`** with `static/bars.css` and `static/bars.js` is hmkit's header (`ui/`), copied unchanged. A game has
  no header: `web.py` puts a line over it with the score and Pause.
- **Plain scripts on a canvas**, no build step, and no library besides the emulator.

What holds:

- It runs only under HMC, and every route except health, the contract document and static files checks the
  person's token itself.
- The app stores nothing about anybody. Best scores are in the browser's local storage under
  `<install name>.best.<game>`.
- A person's own cartridge files and all Game Boy saves are in the browser's IndexedDB, `<install name>:retro`.
  The server has no upload.
- `static/retro/` holds only files that may be passed on, each with its sum and licence in `LICENSES.txt`; a test
  refuses any other. Only the Game Boy pages may compile WebAssembly.
- Nothing is loaded from outside: the page's policy allows only this server's own scripts, styles and
  pictures, and no inline ones.
- Static files are asked for again on each visit, so a new game never runs on an old shell.
- The `data` volume exists because the deploy contract asks for one. It stays empty.
