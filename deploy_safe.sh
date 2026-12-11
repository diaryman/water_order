#!/usr/bin/env bash
# Deploy Water2 while retaining a verified database snapshot and the previous image.
set -euo pipefail

SERVER=ckan@10.10.10.75
APP=/home/ckan/wateroder/water_order
TAG=$(date +%Y%m%d_%H%M%S)
ARCHIVE=$(mktemp /tmp/water2-release.XXXXXX.tar.gz)
trap 'rm -f "$ARCHIVE"' EXIT

cd "$(dirname "$0")"
npm test
npm run lint
npx tsc --noEmit

tar -czf "$ARCHIVE" app lib prisma/migrations prisma/schema.prisma \
  package.json package-lock.json .npmrc proxy.ts next.config.ts tsconfig.json \
  Dockerfile docker-compose.yml .dockerignore deploy.sh public/fonts

# The staging archive contains code only. No database, uploads, or .env is transferred.
scp "$ARCHIVE" "$SERVER:/home/ckan/water2-release-$TAG.tar.gz"

REMOTE_SCRIPT=$(cat <<'REMOTE'
set -euo pipefail
tag=$1
app=$2
backup=/home/ckan/water2-safety/$tag
archive=/home/ckan/water2-release-$tag.tar.gz
install -d -m 700 "$backup"
image=$(docker inspect water-ordering-system --format '{{.Image}}')
docker image tag "$image" "water2:before-$tag"
docker inspect water-ordering-system > "$backup/container-inspect.json"
cp -p "$app/.env" "$backup/env.bak"
python3 - "$app/prisma/dev.db" "$backup/database.sqlite" <<'PY'
import sqlite3, sys
source = sqlite3.connect(f'file:{sys.argv[1]}?mode=ro', uri=True)
target = sqlite3.connect(sys.argv[2])
with target:
    source.backup(target)
result = target.execute('PRAGMA quick_check').fetchone()[0]
source.close(); target.close()
if result != 'ok': raise SystemExit('Database backup failed integrity check: ' + result)
PY
tar -C "$app/public" -czf "$backup/uploads.tar.gz" uploads
tar -C "$app" --exclude='./node_modules' --exclude='./.next' \
  --exclude='./prisma/dev.db*' --exclude='./public/uploads' --exclude='./.git' \
  -czf "$backup/code.tar.gz" .
chmod 600 "$backup"/*
sha256sum "$backup/database.sqlite" "$backup/uploads.tar.gz" "$backup/code.tar.gz" > "$backup/SHA256SUMS"
(cd "$backup" && sha256sum -c SHA256SUMS >/dev/null)

tar -xzf "$archive" -C "$app"
rm -f "$archive"
cd "$app"
docker compose build app
docker compose stop app
if ! docker compose run --rm --no-deps app npx prisma migrate deploy; then
  echo "Migration failed; attempting to restart the existing application." >&2
  if ! docker compose start app; then
    echo "Could not restart the existing application; inspect docker logs." >&2
  fi
  exit 1
fi
docker compose up -d --no-deps --no-build app
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fsS http://127.0.0.1:3000/ >/dev/null; then
    echo "Deployed successfully; rollback tag: $tag"
    exit 0
  fi
  sleep 2
done
echo "Health check failed; rollback tag: $tag" >&2
exit 1
REMOTE
)
ENCODED=$(printf '%s' "$REMOTE_SCRIPT" | base64 | tr -d '\n')
if ! ssh -tt "$SERVER" "sudo bash -c 'echo $ENCODED | base64 -d | bash -s -- $TAG $APP'"; then
  echo "Deploy failed. The verified backup tag is $TAG." >&2
  echo "If the new container replaced the old one, run: bash rollback.sh $TAG" >&2
  exit 1
fi
