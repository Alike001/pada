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
fly sprites services register -o personal -s "$SPRITE" http --port 8080 --cwd /home/sprite/pada --env PORT=8080 -- "$NODE" src/server.ts
fly sprites services restart -o personal -s "$SPRITE" http
