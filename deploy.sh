#!/bin/sh
# Publishes the last commit to the Pada Sprite, after the tests pass.
set -eu
cd "$(dirname "$0")"
SPRITE="${1:-pada}"
npm test >/dev/null || { echo "Tests failed. Nothing was published."; exit 1; }
FILE="$(mktemp)"
trap 'rm -f "$FILE"' EXIT
git archive --format=tar.gz -o "$FILE" HEAD
chmod 644 "$FILE" # the Sprite keeps this mode, and its own user must be able to read it
fly sprites file push -o personal -s "$SPRITE" "$FILE" /home/sprite/pada.tgz
fly sprites exec -o personal -s "$SPRITE" -- sh -c 'mkdir -p /home/sprite/pada && tar -xzf /home/sprite/pada.tgz -C /home/sprite/pada && rm -f /home/sprite/pada.tgz'
NODE="$(fly sprites exec -o personal -s "$SPRITE" -- bash -lc 'command -v node' | tr -d '\r' | tail -1)"
PADA_INBOX="" PADA_WORKOS="" PADA_KEEPERS="" PADA_KEEPER_EMAIL=""
[ ! -f .env ] || . ./.env # without PADA_INBOX the site works, but offers no email
SITE="https://$(fly sprites url -o personal -s "$SPRITE" --json | sed -n 's|.*https://\([^"/]*\).*|\1|p' | head -1)"
DATA=/home/sprite/pada-data # outside the release, so publishing never touches people's cases
set -- "PADA_INBOX=$PADA_INBOX" "PADA_SITE=$SITE" "PADA_DATA=$DATA" "PADA_WORKOS=$PADA_WORKOS" "PADA_KEEPERS=$PADA_KEEPERS" "PADA_KEEPER_EMAIL=$PADA_KEEPER_EMAIL"
fly sprites services register -o personal -s "$SPRITE" http --port 8080 --cwd /home/sprite/pada --env PORT=8080 --env "$1" --env "$2" --env "$3" --env "$4" --env "$5" --env "$6" -- "$NODE" src/server.ts
fly sprites services restart -o personal -s "$SPRITE" http

# Every morning at 8:00 in Lagos, Fly wakes the Sprite and Pada looks at each case.
fly sprites automations delete -o personal -s "$SPRITE" morning --yes >/dev/null 2>&1 || true
fly sprites automations create -o personal "$SPRITE" morning --cron "0 8 * * *" --timezone Africa/Lagos --exec --after sleep_if_woken --timeout 5m -- env "$@" "$NODE" /home/sprite/pada/src/morning.ts
