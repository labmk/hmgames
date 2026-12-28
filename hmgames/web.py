"""The pages: the home screen of tiles, one page per game, About.

The home screen and About are server-rendered and work with JavaScript off; a game is a script on a
canvas (static/shell.js and static/games/<id>.js). Every URL is relative to the base path, built by `url()`.
"""
from __future__ import annotations

import hashlib
import html
import json
from pathlib import Path

from fastapi import APIRouter, Depends, FastAPI, Request
from fastapi.responses import HTMLResponse

from . import i18n, mount
from .bars import Bars
from .games import GAMES, RETRO

CSP = ("default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; "
       "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")
# The emulator is WebAssembly, which needs this one word more; only its own pages get it.
CSP_WASM = CSP.replace("script-src 'self'", "script-src 'self' 'wasm-unsafe-eval'")
HERE = Path(__file__).parent

# THE ICON'S URL CARRIES ITS HASH (hmkit contract §1 `icon`): HMC's tile and the phone cache the
# picture by URL, so a new drawing is a new URL; the plain path keeps working.
ICON = "static/icon.svg?v=" + hashlib.sha256((HERE / "static" / "icon.svg").read_bytes()).hexdigest()[:10]
# hmkit ui/icons.json, vendored byte-identical: this app renders in Python and cannot import icons.js.
KIT_ICONS = json.loads((HERE / "static" / "icons.json").read_text(encoding="utf-8"))["icons"]
# One reader of the file, shared with main.py: the About page and the contract state the same number.
VERSION = (HERE.parent / "VERSION").read_text().strip()


def icon(name: str) -> str:
    return (f'<svg class="ico" viewBox="0 0 24 24" width="20" height="20" fill="currentColor" '
            f'aria-hidden="true" focusable="false">{KIT_ICONS[name]}</svg>')


def _e(s) -> str:
    return html.escape(str(s), quote=True)


def headers(app: FastAPI) -> None:
    @app.middleware("http")
    async def _headers(request: Request, call_next):
        resp = await call_next(request)
        resp.headers["X-Content-Type-Options"] = "nosniff"
        if resp.headers.get("content-type", "").startswith("text/html"):
            resp.headers.setdefault("Content-Security-Policy", CSP)
            resp.headers["Referrer-Policy"] = "same-origin"
        elif "/static/" in request.scope["path"]:
            # Asked again each time (304 by ETag): a game imports shell.js by its plain name, and a browser
            # left to guess may pair a new game with an old shell.
            resp.headers["Cache-Control"] = "no-cache"
        return resp


def routes(r: APIRouter, base: str, person) -> None:
    bars = Bars(icon, {})

    def url(path: str) -> str:
        return f"{base}/{path.lstrip('/')}"

    def account(t) -> str:
        """Account, About, App settings (admins), Reload, Sign out (hmkit blocks/ui.md, "Behind the account button")."""
        items = bars.link(t("menu.account"), "/_hmc/account") + bars.link(t("menu.about"), url("about"))
        if t.admin:
            items += bars.link(t("menu.app_settings"), f"/_hmc/registry/{mount.NAME}")
        items += (bars.RULE + f'<button type="button" role="menuitem" data-reload hidden>{_e(t("menu.reload"))}</button>'
                  f'<form method="post" action="/_hmc/logout" role="none"><button type="submit" role="menuitem">{_e(t("menu.signout"))}</button></form>')
        return bars.menu("account", t("menu.label"), items)

    def page(t, title: str, body: str, status: int = 200, back: bool = False, context: str = "", cls: str = "",
             script: str = "", before: str = "") -> HTMLResponse:
        """The frame of every page: the shared bars (bars.py), except in a game, which has the whole screen."""
        header = "" if cls == "playing" else Bars(icon, {"home": "HMC", "back": t("nav.back")}).header(
            title if back else mount.PRODUCT, context, back=url("") if back else "", account=account(t))
        extra = before + f'<script type="module" src="{url(script)}"></script>' if script else ""
        return HTMLResponse(f"""<!doctype html>
<html lang="{t.lang}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{_e(title)} · {_e(mount.DISPLAY)}</title>
<link rel="icon" href="{url(ICON)}">
<link rel="stylesheet" href="{url('static/tokens.css')}">
<link rel="stylesheet" href="{url('static/primitives.css')}">
<link rel="stylesheet" href="{url('static/hm-bar.css')}">
<link rel="stylesheet" href="{url('static/bars.css')}">
<link rel="stylesheet" href="{url('static/app.css')}">
<script type="module" src="{url('static/hm-bar.js')}"></script>
<script defer src="{url('static/bars.js')}"></script>
<script defer src="{url('static/app.js')}"></script>{extra}
</head><body class="{cls}" data-app="{mount.NAME}">
<hm-bar></hm-bar>
{header}
<main>{body}</main>
</body></html>""", status_code=status, headers={"Vary": "Accept-Language", "Cache-Control": "no-store"})

    def hud(t, left: str, right: str = "") -> str:
        """The line over a game, which has the whole screen: what is counted, and Pause in the far corner."""
        return (f'<div class="hud">{left}<span class="sp"></span>{right}'
                f'<button type="button" class="pause" id="pause">{_e(t("play.pause"))}</button></div>')

    def choices(t, again: bool = True) -> str:
        """Under the veil's own answer (a tap goes on): start again while paused, and the way out."""
        restart = f'<button type="button" class="btn" id="restart">{_e(t("play.restart"))}</button>' if again else ""
        return f'<div class="choices" id="choices">{restart}<a class="btn" href="{url("")}">{_e(t("play.leave"))}</a></div>'

    def lang(request: Request):
        t = i18n.translator(i18n.pick(request.headers.get("accept-language")))
        t.admin = getattr(request.state, "level", None) == "admin"
        return t

    @r.get("/", response_class=HTMLResponse)
    def home(request: Request, _: str = Depends(person)):
        t = lang(request)
        tiles = "".join(
            f'<li><a href="{url(f"play/{g}")}"><img src="{url(f"static/games/{g}.svg")}" alt="" width="160" height="160">'
            f'<strong>{_e(t(f"game.{g}"))}</strong>'
            f'<span class="meta" data-best="{g}" data-label="{_e(t("play.best"))}"></span></a></li>' for g in (*GAMES, *RETRO))
        return page(t, t("nav.home"), f'<ul class="tiles">{tiles}</ul>', context=t("home.count", n=len(GAMES) + len(RETRO)))

    def retro(t, game: str) -> HTMLResponse:
        """A Game Boy game (static/retro.js): the screen, the pad and, for the person's own cartridges, the shelf."""
        name, rom = _e(t(f"game.{game}")), RETRO[game]
        words = "".join(f' data-{k.replace("_", "-")}="{_e(t(f"play.{k}"))}"' for k in ("start", "paused", "loading", "broken", "go_on"))
        source = f' data-rom="{url(f"static/retro/{rom}")}"' if rom else " hidden"
        cross = "".join(f'<button type="button" tabindex="-1" data-key="{k}" aria-label="{_e(t(f"pad.{k}"))}">{sign}</button>'
                        for k, sign in (("up", "▴"), ("left", "◂"), ("right", "▸"), ("down", "▾")))
        key = lambda k, label: f'<button type="button" tabindex="-1" data-key="{k}">{label}</button>'  # noqa: E731
        shelf = "" if rom else (
            f'<section class="shelf" id="shelf" data-remove="{_e(t("shelf.remove"))}" data-sure="{_e(t("shelf.sure"))}" '
            f'data-wrong="{_e(t("shelf.wrong"))}" data-full="{_e(t("shelf.full"))}">'
            f'<p>{_e(t("shelf.what"))}</p><ul id="shelf-list"></ul>'
            f'<input type="file" id="shelf-file"><label class="btn btn-primary" for="shelf-file">{_e(t("shelf.add"))}</label>'
            f'<p id="shelf-note" role="status"></p></section>')
        body = (f'<h1 class="sr-only">{name}</h1>'
                + hud(t, "", f'<button type="button" class="sound" id="sound" aria-pressed="true">{_e(t("play.sound"))}</button>') +
                f'{shelf}<div class="gb" id="stage" data-game="{game}"{words}{source}><div class="screen">'
                f'<canvas id="canvas" width="160" height="144" tabindex="0" role="img" aria-label="{name}"></canvas>'
                f'<button type="button" class="veil" id="veil"><strong id="veil-title">{name}</strong>'
                f'<span id="veil-action">{_e(t("play.start"))}</span>'
                f'<span class="how how-touch">{_e(t(f"game.{game}.touch"))}</span>'
                f'<span class="how how-keys">{_e(t(f"game.{game}.keys"))}</span></button>{choices(t, again=False)}</div>'
                f'<div class="pad" id="pad"><div class="cross" id="cross">{cross}</div>'
                f'<div class="ab">{key("B", "B")}{key("A", "A")}</div>'
                f'<div class="small">{key("select", "Select")}{key("start", "Start")}</div></div></div>'
                f'<noscript><p>{_e(t("play.noscript"))}</p></noscript>')
        resp = page(t, t(f"game.{game}"), body, back=True, cls="playing" if rom else "playing shelved", script="static/retro.js",
                    before=f'<script defer src="{url("static/retro/binjgb.js")}"></script>')
        resp.headers["Content-Security-Policy"] = CSP_WASM
        return resp

    @r.get("/play/{game}", response_class=HTMLResponse)
    def play(game: str, request: Request, _: str = Depends(person)):
        t = lang(request)
        if game in RETRO:
            return retro(t, game)
        if game not in GAMES:
            return page(t, t("gone.title"), f'<p>{_e(t("gone.body"))}</p>', 404, back=True)
        name, count = _e(t(f"game.{game}")), f"game.{game}.score"   # what is counted, when it is not points
        words = "".join(f' data-{k.replace("_", "-")}="{_e(t(f"play.{k}"))}"' for k in ("start", "paused", "go_on", "again", "over", "won", "draw", "red", "yellow"))
        body = (f'<h1 class="sr-only">{name}</h1>'
                + hud(t, f'<span>{_e(t(count if count in i18n.tables()["en"] else "play.score"))} <output id="score">0</output></span>'
                         f'<span>{_e(t("play.best"))} <output id="best">–</output></span>') +
                f'<div class="stage" id="stage" data-game="{game}"{words}>'
                f'<canvas id="canvas" tabindex="0" role="img" aria-label="{name}"></canvas>'
                f'<button type="button" class="veil" id="veil"><strong id="veil-title">{name}</strong>'
                f'<span id="veil-action">{_e(t("play.start"))}</span>'
                f'<span class="how how-touch">{_e(t(f"game.{game}.touch"))}</span>'
                f'<span class="how how-keys">{_e(t(f"game.{game}.keys"))}</span></button>{choices(t)}</div>'
                f'<noscript><p>{_e(t("play.noscript"))}</p></noscript>')
        return page(t, t(f"game.{game}"), body, back=True, cls="playing", script=f"static/games/{game}.js")

    @r.get("/about", response_class=HTMLResponse)
    def about(request: Request, _: str = Depends(person)):
        t = lang(request)
        body = (f'<p>{_e(t("about.what"))}</p><p>{_e(t("about.scores"))}</p>'
                f'<h2>{_e(t("about.credits"))}</h2><p>{_e(t("about.retro"))}</p><ul>'
                '<li><a href="https://github.com/binji/binjgb">binjgb</a>, Ben Smith, MIT</li>'
                '<li><a href="https://github.com/pinobatch/libbet">Libbet and the Magic Floor</a>, Damian Yerrick, zlib</li>'
                '<li><a href="https://github.com/SimonLarsen/tobutobugirl">Tobu Tobu Girl</a>, Tangram Games, MIT; '
                f'{_e(t("about.assets"))} <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></li></ul>'
                f'<p><a href="{url("static/retro/LICENSES.txt")}">{_e(t("about.licences"))}</a></p>'
                f'<p>{_e(t("about.version"))} {_e(VERSION)}</p>')
        return page(t, t("menu.about"), body, back=True)
