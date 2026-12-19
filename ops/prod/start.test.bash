#!/usr/bin/env bash
# Launcher test: AOT via bun-aot-run when present, JIT fallback otherwise; both from the release's dist/.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/bin" "$tmp/home/releases/r1/dist"
ln -s "$tmp/home/releases/r1" "$tmp/home/current"
for command in bun bun-aot-run; do
	printf '#!/bin/bash\nprintf "%%s\\n" "$(basename "$0")" "$PWD" "$PORT" "$DATABASE_PATH" "$WEB_VAULT_FOLDER" "$@"\n' >"$tmp/bin/$command"
	chmod +x "$tmp/bin/$command"
done
dist="$(cd -P "$tmp/home/releases/r1/dist" && pwd)"
run() { env -i HOME="$tmp/home" PATH="$tmp/bin:/usr/bin:/bin" PRODCTL_PORT_DEFAULT=4321 bash "$root/ops/prod/start.bash"; }
common="$dist
4321
$tmp/home/.local/share/onewarden/onewarden.sqlite3
$tmp/home/current/dist/build/web"
output="$(run)"
expected="bun-aot-run
$common
--name
onewarden
--out-dir
$tmp/home/.bun-aot
--bun-arg
--no-env-file
--
server/server.js"
[[ "$output" == "$expected" ]] || { printf 'unexpected AOT output:\n%s\n' "$output" >&2; exit 1; }
[[ -d "$tmp/home/.local/share/onewarden" ]] || { echo 'runtime directory missing' >&2; exit 1; }
rm "$tmp/bin/bun-aot-run"
output="$(run)"
expected="bun
$common
--no-env-file
server/server.js"
[[ "$output" == "$expected" ]] || { printf 'unexpected JIT output:\n%s\n' "$output" >&2; exit 1; }
if env -i HOME="$tmp/home" PATH="$tmp/bin:/usr/bin:/bin" bash "$root/ops/prod/start.bash" 2>/dev/null; then
	echo 'missing PRODCTL_PORT_DEFAULT must fail' >&2
	exit 1
fi
echo 'launcher AOT and JIT fallback passed'
