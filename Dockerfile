# HMGames: one Python stage, no frontend build. The games are plain scripts under hmgames/static/games.
FROM docker.io/library/python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1 PIP_DISABLE_PIP_VERSION_CHECK=1

# The base image is rebuilt on its own schedule; take the distribution's fixes now.
RUN apt-get update && apt-get upgrade -y && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt ./
# pip is a build tool; the app never runs it, so it leaves the image.
RUN pip install --no-cache-dir -r requirements.txt && pip uninstall -y pip

COPY hmgames/ ./hmgames/
COPY VERSION LICENSE THIRD-PARTY.md ./
# A broken source fails the build, not the pod.
RUN python -m compileall -q hmgames/ && python -c "import hmgames.main"

EXPOSE 8000
CMD ["python", "-m", "uvicorn", "hmgames.main:create_app", "--factory", "--host", "0.0.0.0", "--port", "8000"]
