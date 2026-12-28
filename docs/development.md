# Working on HMGames

`pip install -r requirements.txt -r requirements-dev.txt`, Python 3.13.

## Add a game

1. Its id in `hmgames/games.py`.
2. `hmgames/static/games/<id>.js`, which calls `play({...})` from `static/shell.js`; the top of that file
   lists what a game provides.
3. `hmgames/static/games/<id>.svg`, a square tile picture, drawn for this project.
4. `game.<id>`, `game.<id>.touch` and `game.<id>.keys` in each `hmgames/i18n/*.json`.
5. A round in `tests/ui_check.py`, a line in `README.md` and `docs/user.md`.

It starts with one tap, needs no explanation longer than one line, and works with one finger. No names,
drawings, sounds or program files that belong to somebody else, except free Game Boy games (below).

## Add a Game Boy game

Only one whose licence allows passing it on. Its file goes to `hmgames/static/retro/` with source, sum and licence
in `LICENSES.txt`, a line in `RETRO` (`hmgames/games.py`), a tile picture, the three strings, and the credit on
About (`hmgames/web.py`). A copy of a bought cartridge never enters this repository: that is what the
"My cartridges" tile is for.

## Tests

- `python3 -m pytest -q`: access, pages, and that every listed game has its files and strings.
- `tests/ui_check.py` plays each game in Chromium and WebKit, phone, phone on its side and desktop. CI has no
  browser, so run it before a pull request that touches a game:

  ```sh
  podman run --rm --ipc=host -v "$PWD":/src:ro -w /src mcr.microsoft.com/playwright/python:v1.63.0-noble \
    sh -c 'pip install -q --break-system-packages playwright==1.63.0 -r requirements.txt && timeout 400 python3 tests/ui_check.py'
  ```

  `python3 tests/ui_check.py <folder> chromium-phone` runs one browser and screen, so several can go side by
  side. Where Playwright's Chromium is missing, the installed Chrome is used.
- `python3 tests/serve.py <base> <port>` runs the app against the vendored `mock-hmc`, as CI does.

## Release

Every change moves `VERSION` and adds a line to `CHANGELOG.md`. A push to `main` publishes the image. The
kit's files are pinned in `vendor/hmkit/PIN` and never edited here.
