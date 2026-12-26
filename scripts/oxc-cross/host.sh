#!/usr/bin/env bash
set -euo pipefail
# Keep the loader's package lookup outside the checkout.
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
cp -r out/bundle/{linux,wasi,fixture.mjs,sample.cjs,run.cjs,manifest.json} "$work/"
node "$work/run.cjs" "$1"
