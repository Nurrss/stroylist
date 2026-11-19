#!/bin/sh
# Container entrypoint: migrate, optionally load demo data (never in prod), then serve.
set -e
alembic upgrade head
if [ "$SEED_ON_START" = "true" ] && [ "$ENV" != "prod" ]; then
  python -m app.cli seed || echo "seed skipped"
fi
exec uvicorn app.main:app --host 0.0.0.0 --port "${PORT:-8000}" --workers "${WEB_CONCURRENCY:-2}" \
  --proxy-headers --forwarded-allow-ips='*'
