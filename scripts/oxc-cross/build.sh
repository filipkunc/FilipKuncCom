#!/usr/bin/env bash
set -euo pipefail
mkdir -p out stage
cargo metadata --locked --format-version 1 >/dev/null

# #region targets
build() {
  local dir=$1 target=$2
  shift 2
  CARGO_TARGET_DIR="$PWD/target/$dir" \
    npm exec -- napi build --platform --release --output-dir "out/$dir" --target "$target" "$@"
}
if [[ ${1:-} != guest ]]; then
  build linux x86_64-unknown-linux-gnu
fi
CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_RUSTFLAGS="-C target-feature=+crt-static" \
  build win x86_64-pc-windows-msvc --cross-compile
build wasm wasm32-wasip1-threads
if [[ ${1:-} != guest ]]; then
  build gnu x86_64-unknown-linux-gnu --use-napi-cross
fi
# #endregion

bash stage.sh
