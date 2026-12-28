"""The games on the home screen, in tile order.

One game is one line here, one script `static/games/<id>.js`, one tile picture `static/games/<id>.svg`
and three strings in each `i18n/*.json`: `game.<id>` (name), `game.<id>.touch` and `game.<id>.keys` (how to
play); `game.<id>.score` only when it counts something other than points. Nothing else knows a game by name.

A Game Boy game is one line in RETRO instead: its file in `static/retro/`, or None for the shelf where a person
puts their own cartridge files, which stay in the browser. Same tile picture and strings, no script of its own.
"""
GAMES = ("dino", "blocks", "snake", "2048", "bricks", "mines", "bird", "pairs", "aliens", "four")
RETRO = {"libbet": "libbet.gb", "tobu": "tobu.gb", "cartridge": None}
