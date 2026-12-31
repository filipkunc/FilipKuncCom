#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT

"${CXX:-c++}" -std=c++20 -Wall -Wextra borrow.cpp -o "$temp/cpp"
"$temp/cpp"
echo "C++ accepted both loops. Tested both crate orders in fall() only."
rustc --edition 2024 --test borrow.rs -o "$temp/rust-tests"
"$temp/rust-tests"
if rustc --edition 2024 --crate-type lib --emit metadata --out-dir "$temp" \
    --cfg rejected borrow.rs 2>"$temp/rust"; then
    echo "Expected rustc to reject the two loops" >&2
    exit 1
fi
grep -F 'error[E0499]' "$temp/rust"
grep -F 'error[E0502]' "$temp/rust"
grep -F 'let other = &bodies[j];' "$temp/rust"

cp ../blood/{package,collision}.blood rejected.blood "$temp/"
cd "$temp"
if blood check --all-errors --no-color >diagnostics 2>&1; then
    echo "Expected Blood to reject the two loops" >&2
    exit 1
fi
grep -F 'rejected aliased_loop_source' diagnostics
grep -F 'rejected live_view' diagnostics
grep -F 'let other = bodies[j].rect' diagnostics

# Test the role of Copy separately. Keep every edit in the scratch package.
mv rejected.blood rejected.txt
mv collision.blood original.txt
sed '/^@derive(Copy)$/{N;s/@derive(Copy)\npriv struct Body/priv struct Body/;}' original.txt > collision.blood
if blood check --no-color >diagnostics 2>&1; then
    echo "Expected the move out of a read parameter to fail" >&2
    exit 1
fi
grep -F 'rejected moved_read_param' diagnostics
sed 's/let next = bodies\[i\]/let next = bodies[i].clone()/' collision.blood > owned.blood
mv collision.blood borrowed.txt
blood check
