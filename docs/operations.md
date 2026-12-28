# Running HMGames

- Installed and updated by HMC; the image carries its own deploy label (`hm-deploy.json`).
- Port 8000 in the container, uid 10155, read-only root, 256 MiB.
- `HMGAMES_HMC_JWKS`, `HMGAMES_HMC_AUD` and `HMGAMES_BASE_PATH` come from HMC. Without the first two it does not start.
- Health: `/healthz` answers with the version.
- Nothing to back up: the data folder is empty.
- It makes no outgoing connections.
