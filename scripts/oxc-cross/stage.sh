#!/usr/bin/env bash
set -euo pipefail
mkdir -p stage
if [[ ! -f stage/node.exe ]]; then
  curl -fsSL https://nodejs.org/dist/v26.8.2/win-x64/node.exe -o out/node.exe
  mv out/node.exe stage/
fi
echo '23062343ad39fc79f12ae39cfb324e93a20ced5f1d342e7b850c148c022ddbca  stage/node.exe' | sha256sum -c -
node -e "require('node:assert/strict').equal(process.version, 'v26.8.2')"

rm -rf out/bundle
bundle=out/bundle
mkdir -p "$bundle"/{linux,win32,wasi}
cp fixture.mjs run.cjs sample.cjs "$bundle"
cp out/linux/{index.js,probe.linux-x64-gnu.node} "$bundle/linux"
cp out/win/{index.js,probe.win32-x64-msvc.node} "$bundle/win32"
cp out/wasm/{index.js,probe.wasi.cjs,probe.wasm32-wasi.wasm,wasi-worker.mjs} "$bundle/wasi"
cp package{,-lock}.json "$bundle/wasi"
npm ci --prefix "$bundle/wasi" --omit=dev --ignore-scripts --no-audit --no-fund
(cd "$bundle" && node ../../manifest.cjs >manifest.json && cat manifest.json)
tar -C "$bundle" -cf stage/demo.tar.tmp win32 wasi fixture.mjs sample.cjs run.cjs manifest.json
mv stage/demo.tar{.tmp,}
cp guest.cmd stage/
