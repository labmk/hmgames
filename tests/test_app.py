"""Every route authenticates itself, and every game on the home screen is complete."""
import hashlib
import json

import hmc
import pytest
from conftest import ROOT, auth
from fastapi.testclient import TestClient

from hmgames import i18n
from hmgames.games import GAMES, RETRO
from hmgames.main import create_app

OPEN = {"/healthz", "/.well-known/hm-app.json"}


def test_every_route_asks_for_a_token(client):
    client.headers.pop("Authorization")
    for path, ops in client.app.openapi()["paths"].items():
        for method in ops:
            r = client.request(method, path.replace("{game}", "dino"), follow_redirects=False)
            assert r.status_code == (200 if path in OPEN else 401), (method, path)


def test_who_is_refused(client):
    assert client.get("/", headers=auth("stranger")).status_code == 403
    assert client.get("/", headers=auth("hmc")).status_code == 403
    client.headers.pop("Authorization")
    r = client.get("/play/dino", headers={"Accept": "text/html"}, follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/_hmc/login?next=/play/dino"
    hmc.sign_in(client, "anna", "user")
    assert client.get("/play/dino").status_code == 200


def test_app_settings_are_for_admins(client):
    assert "App settings" not in client.get("/").text
    assert "App settings" in client.get("/", headers=auth("boss")).text


@pytest.mark.parametrize("game", GAMES)
def test_a_game_is_complete(client, game):
    assert f'href="/play/{game}"' in client.get("/").text
    page = client.get(f"/play/{game}").text
    assert f'src="/static/games/{game}.js"' in page
    for ext in ("js", "svg"):
        r = client.get(f"/static/games/{game}.{ext}")
        assert r.status_code == 200 and r.headers["cache-control"] == "no-cache"


@pytest.mark.parametrize("game", RETRO)
def test_a_retro_game_is_complete(client, game):
    assert f'href="/play/{game}"' in client.get("/").text
    r = client.get(f"/play/{game}")
    assert f"game.{game}" not in r.text   # a missing string shows its key
    assert "'wasm-unsafe-eval'" in r.headers["content-security-policy"]
    assert client.get(f"/static/games/{game}.svg").status_code == 200
    if RETRO[game]:
        assert f'data-rom="/static/retro/{RETRO[game]}"' in r.text


def test_only_the_emulator_may_compile(client):
    for path in ("/", "/about", "/play/dino"):
        assert "wasm" not in client.get(path).headers["content-security-policy"]


def test_what_others_made_is_unchanged_and_credited(client):
    """Every file in static/retro is listed with its sum and its licence; a cartridge copied there by mistake is not."""
    folder = ROOT / "hmgames" / "static" / "retro"
    listed = dict(line.split()[::-1] for line in (folder / "LICENSES.txt").read_text().splitlines()
                  if len(line.split()) == 2 and len(line.split()[0]) == 64)
    assert {p.name: hashlib.sha256(p.read_bytes()).hexdigest() for p in folder.iterdir() if p.name != "LICENSES.txt"} == listed
    assert "CC BY 4.0" in client.get("/about").text
    assert client.get("/static/retro/binjgb.wasm").headers["content-type"] == "application/wasm"


def test_an_unknown_game_is_404(client):
    assert client.get("/play/chess").status_code == 404


def test_languages_have_the_same_strings():
    tables = i18n.tables()
    assert set(tables) == {"en", "de", "ru"} and all(t.keys() == tables["en"].keys() for t in tables.values())
    assert all("{n}" in t["home.count"] for t in tables.values())


@pytest.mark.parametrize("base", ["", "/hmgames"])
def test_mounted(base):
    with TestClient(create_app(base_path=base), headers=auth()) as c:
        d = c.get(f"{base}/.well-known/hm-app.json").json()
        assert d["base_path"] == (base or "/") and d["version"] == (ROOT / "VERSION").read_text().strip()
        page = c.get(f"{base}/").text
        assert f'href="{base}/play/dino"' in page and (not base or 'href="/play' not in page)


def test_the_deploy_label():
    label = json.loads((ROOT / "hm-deploy.json").read_text())
    assert label["run_as"] == 10155 and label["readonly_root"] is True
