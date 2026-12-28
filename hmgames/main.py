"""HMGames' HTTP surface: a home screen of tiles, one page per game, and the contract document.

Every route except health, the contract document and static files authenticates itself with an
hm-access/1 token, from `Authorization: Bearer` or HMC's `hm_access` cookie. Never move this into the
reverse proxy: a Cloudflare Tunnel delivers WAN traffic on localhost, past Traefik (hmkit
blocks/architecture.md).

It runs only under HMC: the token's `apps` claim says who may open it. The app answers at `/` and at
`/<name>` mounted (HMGAMES_BASE_PATH, hmgames/mount.py). It stores nothing: the games run in the browser
and best scores stay there.
"""
from __future__ import annotations

import json
import os
import time
from pathlib import Path
from urllib.parse import quote

from fastapi import APIRouter, FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from . import hmstate, mount, sso, web

VERSION = web.VERSION   # one reader of the file (web.py), so About and the contract state the same number
CONTRACT = "2.33"
REGRANT = "hm_regrant"


class Refused(Exception):
    """A valid token without HMGames in its `apps` claim."""


def create_app(jwks: dict | None = None, aud: str | None = None, base_path: str | None = None) -> FastAPI:
    if jwks is None and os.environ.get("HMGAMES_HMC_JWKS"):
        jwks = json.loads(os.environ["HMGAMES_HMC_JWKS"])
    aud = aud or os.environ.get("HMGAMES_HMC_AUD")
    base = mount.BASE if base_path is None else base_path.rstrip("/")
    if base not in ("", f"/{mount.NAME}"):
        raise SystemExit(f"the base path must be empty or /{mount.NAME}")
    if not jwks or not aud:
        raise SystemExit("HMGAMES_HMC_JWKS and HMGAMES_HMC_AUD are required: HMGames runs only under HMC")

    app = FastAPI(title="HMGames", version=VERSION, docs_url=None, redoc_url=None, openapi_url=None)
    r = APIRouter()

    def person(request: Request) -> str:
        """The signed-in person's `sub`, on every request: no token is 401, a token without an HMGames entry
        in its `apps` claim is refused, and the governor's token (sub "hmc") is no person."""
        tok = sso.token_of(request)
        if not tok:
            raise sso.SignedOut("sign in through HMC")
        verdict, claims = sso.verify(tok, jwks, aud, int(time.time()))
        if verdict != "valid":
            raise sso.SignedOut(f"token {verdict}")
        if claims["sub"] == sso.GOVERNOR_SUB:
            raise HTTPException(403, "the governor's token is not a person's")
        request.state.level = hmstate.level(claims, mount.NAME)   # web reads it: App settings is for admins only
        if request.state.level is None:
            raise Refused()
        return claims["sub"]

    def is_page(request: Request) -> bool:
        return (request.method in ("GET", "HEAD") and not request.scope["path"].startswith(f"{base}/api/")
                and "text/html" in request.headers.get("accept", ""))

    def sign_in(request: Request) -> RedirectResponse:
        here = request.scope["path"] + ("?" + request.url.query if request.url.query else "")
        return RedirectResponse("/_hmc/login?next=" + quote(here, safe="/"), 303)

    @app.exception_handler(Refused)
    async def _refused(request: Request, _e: Refused):
        """Sign in once more, then 403 (hmkit governance.md). The `apps` claim is as old as `hm_access`, so
        a grant made in HMC after it was minted is not in it. A page GET drops the token, sets the one-shot
        `hm_regrant` marker and goes through `/_hmc/login`; refused again with the marker present is the 403,
        so it never loops. A bearer call keeps the plain 403."""
        secure = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
        bearer = request.headers.get("authorization", "")[:7].lower() == "bearer "
        if is_page(request) and not bearer and REGRANT not in request.cookies:
            resp = sign_in(request)
            resp.set_cookie(REGRANT, "1", max_age=60, path=f"{base}/", httponly=True, secure=secure, samesite="lax")
            resp.delete_cookie("hm_access", path="/", secure=secure, httponly=True, samesite="lax")
            return resp
        resp = JSONResponse({"detail": f"HMC has not given you access to {mount.DISPLAY}"}, status_code=403)
        resp.delete_cookie(REGRANT, path=f"{base}/", secure=secure, httponly=True, samesite="lax")
        return resp

    @app.exception_handler(sso.SignedOut)
    async def _signed_out(request: Request, e: sso.SignedOut):
        """No valid token. A page goes to HMC's sign-in and comes back; everything else is 401."""
        return sign_in(request) if is_page(request) else JSONResponse({"detail": str(e)}, status_code=401)

    @r.get("/healthz")
    def healthz():
        return {"ok": True, "version": VERSION}

    @r.get("/.well-known/hm-app.json")
    def contract():
        return {
            "contract": CONTRACT,
            "app": mount.NAME,
            "name": "HMGames",
            "version": VERSION,
            "base_path": base or "/",
            "icon": web.ICON,
            "health": "healthz",
            "managed_by": "hmc",
            "anonymous": False,
            "sso": {"accepts": "hm-access/1"},
            "settings": [],
        }

    web.routes(r, base, person)
    app.include_router(r, prefix=base)
    app.mount(f"{base}/static", StaticFiles(directory=Path(__file__).parent / "static"), name="static")
    web.headers(app)
    return app
