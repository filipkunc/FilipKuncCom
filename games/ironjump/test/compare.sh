#!/usr/bin/env bash
set -euo pipefail

source_repo=$(realpath "${1:?Pass the path to an IronJump checkout}")
revision=04302c6a0a22735b14fead000e2eecd44cce8b84
cd "$(dirname "$0")"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT

git -C "$source_repo" archive "$revision" Rust/src Rust/Cargo.toml Rust/Cargo.lock \
    IronJump/XLevels/Converted Canvas/Levels/jstest.xlevel | tar -x -C "$temp"
cat reference.rs >> "$temp/Rust/src/game.rs"
TRACE="$temp/trace" cargo test --manifest-path "$temp/Rust/Cargo.toml" --locked \
    --no-default-features --lib game::record_ironjump -- --exact
node compare.mjs "$temp/trace"
