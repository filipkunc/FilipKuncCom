#!/usr/bin/env bash
# Start with a working 2022 build and the guest provisioned by build-here.cmd.
set -euo pipefail

# #region selection
export XWIN_VERSION=18
export XWIN_SDK_VERSION=10.0.26100
export XWIN_CACHE_DIR="$PWD/out/xwin-18-26100"
# #endregion

if [[ ${1:-} == time ]]; then
  test -s "$XWIN_CACHE_DIR/xwin/DONE"
  node compare.cjs
  cp build-linux.json out/build-linux-2026.json
  CARGO_BUILD_JOBS=4 node compare.cjs
  cp build-linux.json out/build-linux-four-2026.json
  exit
fi

test -f out/bundle/manifest.json
CARGO_TARGET_DIR="$PWD/target/win18" \
CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_RUSTFLAGS="-C target-feature=+crt-static" \
  npm exec -- napi build --platform --release --output-dir out/win18 \
    --target x86_64-pc-windows-msvc --cross-compile

# Keep the original loader, Wasm, runtime and fixture available for comparison.
bundle=out/bundle-2026
rm -rf "$bundle"
cp -r out/bundle "$bundle"
cp out/win18/{index.js,probe.win32-x64-msvc.node} "$bundle/win32"
(cd "$bundle" && node ../../manifest.cjs >manifest.json && cat manifest.json)
mkdir -p stage/2026
tar -C "$bundle" -cf stage/2026/demo.tar win32 wasi fixture.mjs sample.cjs run.cjs manifest.json
cp stage/node.exe guest.cmd stage/2026/
curl -fsSL https://aka.ms/vs/18/stable/vs_buildtools.exe -o stage/vs18.exe
tar -cf stage/source.tar Cargo.toml Cargo.lock build.rs src package.json package-lock.json compare.cjs
cp install-2026.cmd build-here.cmd stage/
