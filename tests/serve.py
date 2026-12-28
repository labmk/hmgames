"""CI's live server for contract-check and mount-check: `python3 tests/serve.py <base> <port>`.

HMGames runs only under HMC, so the environment carries its side:
HMGAMES_HMC_JWKS and HMGAMES_HMC_AUD (the vendored mock-hmc's)."""
import sys
from pathlib import Path

sys.path[:0] = [str(Path(__file__).resolve().parent.parent)]
import uvicorn  # noqa: E402

from hmgames.main import create_app  # noqa: E402

uvicorn.run(create_app(base_path=sys.argv[1]), host="127.0.0.1", port=int(sys.argv[2]), log_level="warning")
