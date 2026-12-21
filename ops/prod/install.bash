#!/usr/bin/env bash
set -euo pipefail

ports_file="$HOME/.config/onewarden/prodctl-ports.env"
environment_file="$HOME/.config/onewarden/.env.production"
bun_path="$HOME/.bun/bin/bun"

export PATH="$HOME/.local/bin:$HOME/.bun/bin:$PATH"

# The host updater owns Bun; never replace the shared link with a private install.
[[ -x "$bun_path" ]] || {
	printf 'onewarden install: shared Bun missing at %s; provision it with ops/prod/provision-bun-aot.sh\n' "$bun_path" >&2
	exit 1
}
bun_version=$("$bun_path" --version)
if [[ ! "$bun_version" =~ ^([0-9]+)\.([0-9]+)\.([0-9]+) ]] || ((10#${BASH_REMATCH[1]} < 1 || (10#${BASH_REMATCH[1]} == 1 && 10#${BASH_REMATCH[2]} < 5))); then
	printf 'onewarden install: Bun 1.5 or later required (found %s); update the shared toolchain\n' "$bun_version" >&2
	exit 1
fi
command -v stat >/dev/null 2>&1 || {
	printf 'onewarden install: stat is required\n' >&2
	exit 1
}

[[ -f "$ports_file" && ! -L "$ports_file" ]] || {
	printf 'onewarden install: missing prodctl port file: %s\n' "$ports_file" >&2
	exit 1
}
# shellcheck disable=SC1090
source "$ports_file"
: "${PRODCTL_PORT_DEFAULT:?prodctl did not provide the default port}"

[[ -f "$environment_file" && ! -L "$environment_file" ]] || {
	printf 'onewarden install: missing protected environment file: %s\n' "$environment_file" >&2
	exit 1
}
[[ "$(stat -c '%a' "$environment_file")" == 600 ]] || {
	printf 'onewarden install: environment file must have mode 600: %s\n' "$environment_file" >&2
	exit 1
}

install -d -m 700 "$HOME/.local/share/onewarden"

# prodctl deploys a source archive. Build the bundled runtime package in the
# release so the service does not depend on release-local node_modules.
"$bun_path" install --ignore-scripts --os=linux --cpu=x64
"$bun_path" ./node_modules/vite/bin/vite.js build --config vite.web.config.ts
"$bun_path" run backend:package

# Bun AOT: prodctl compiles <release>/.bun-aot/onewarden.aot before the switch. The server runs from dist/
# (its migrations resolve from the cwd), so dist/.bun-aot links back to the release's .bun-aot.
mkdir -p .bun-aot
ln -sfn ../.bun-aot dist/.bun-aot
