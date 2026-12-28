import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "tests"), str(ROOT / "vendor" / "hmkit" / "tools")]

import hmc  # noqa: E402

hmc.install_env()   # the environment HMC sets on the pod: create_app() reads its keys from it
from hmgames.main import create_app  # noqa: E402

LEVELS = {"boss": "admin", "stranger": None, "hmc": None}


def auth(sub: str = "anna", lang: str = "en") -> dict:
    return {"Authorization": "Bearer " + hmc.token(sub, LEVELS.get(sub, "user")), "Accept-Language": lang}


@pytest.fixture
def client():
    with TestClient(create_app(base_path=""), headers=auth()) as c:
        yield c
