#!/bin/sh
# Puts a backup back. It replaces everything in the running database and photo folder.
# Usage: deploy/restore.sh ~/profit-backups/2026-12-29_0215
set -eu

source_dir="$(cd "${1:?name the backup folder}" && pwd)"
test -s "$source_dir/database.dump"
test -f "$source_dir/media.tar"
cd "$(dirname "$0")"

printf 'This replaces ALL current ProFit data with %s. Type RESTORE to go on: ' "$source_dir"
read -r answer
[ "$answer" = "RESTORE" ] || { echo "Nothing was changed."; exit 1; }

docker compose stop api
docker compose exec -T db dropdb -U profit --force profit
docker compose exec -T db createdb -U profit profit
docker compose exec -T db pg_restore -U profit -d profit --no-owner --exit-on-error \
  < "$source_dir/database.dump"
docker compose run --rm -T --no-deps --entrypoint sh api \
  -c 'rm -rf /data/media/* && tar -C /data -xf -' < "$source_dir/media.tar"
docker compose up -d api
echo "Restored. Check: docker compose logs --tail 20 api"
