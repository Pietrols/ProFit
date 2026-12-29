#!/bin/sh
# Backs up the database and the photos into one dated folder and removes copies older than 30 days.
# The privacy policy promises those 30 days: change both together.
# Usage: deploy/backup.sh [folder]     Default folder: ~/profit-backups
set -eu

target="${1:-$HOME/profit-backups}"
stamp="$(date -u +%Y-%m-%d_%H%M)"
cd "$(dirname "$0")"
umask 077
mkdir -p "$target"

# Built under another name first, so a folder with a date for a name is always a complete backup.
work="$target/.unfinished-$stamp"
rm -rf "$work"
mkdir "$work"
trap 'rm -rf "$work"' EXIT
docker compose exec -T db pg_dump -U profit -d profit --format=custom > "$work/database.dump"
docker compose exec -T api tar -C /data -cf - media > "$work/media.tar"
test -s "$work/database.dump"
mv "$work" "$target/$stamp"

find "$target" -mindepth 1 -maxdepth 1 -type d -name '20*' -mtime +29 -exec rm -rf {} +
echo "Backup finished: $target/$stamp"
