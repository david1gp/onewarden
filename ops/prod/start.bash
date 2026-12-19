#!/usr/bin/env bash
# Production launcher: runs the bundled server (dist/server/server.js, built by install.bash) as a `bun-aot-run`
# .aot compiled on the host into $HOME/.bun-aot, with a shared Bun JIT fallback when the wrapper is missing.
# Roll back with `Environment=BUN_AOT=0` in a user-unit drop-in. The server resolves migrations/ and release.json
# from the cwd (the release's dist/); the release ships no .env there, so --no-env-file keeps the old behaviour.
set -euo pipefail

: "${PRODCTL_PORT_DEFAULT:?prodctl did not provide the default port}"
runtime_directory="$HOME/.local/share/onewarden"

export PORT="$PRODCTL_PORT_DEFAULT"
export DATABASE_PATH="${DATABASE_PATH:-$runtime_directory/onewarden.sqlite3}"
export SENDS_FOLDER="${SENDS_FOLDER:-$runtime_directory/sends}"
export ATTACHMENTS_FOLDER="${ATTACHMENTS_FOLDER:-$runtime_directory/attachments}"
export BACKUP_FOLDER="${BACKUP_FOLDER:-$runtime_directory/backups}"
export ICON_CACHE_FOLDER="${ICON_CACHE_FOLDER:-$runtime_directory/icon_cache}"
export WEB_VAULT_FOLDER="${WEB_VAULT_FOLDER:-$HOME/current/dist/build/web}"

install -d -m 700 "$runtime_directory"
cd -P "$HOME/current/dist"
entry=server/server.js
if command -v bun-aot-run >/dev/null 2>&1; then
	exec bun-aot-run --name onewarden --out-dir "$HOME/.bun-aot" --bun-arg --no-env-file -- "$entry"
fi
exec bun --no-env-file "$entry"
