#!/usr/bin/env bash
set -euo pipefail
mkdir -p out/tools stage
cd out/tools
curl -fsSL https://aka.ms/vs/17/release/vs_buildtools.exe -o vs_buildtools.exe
curl -fsSL https://nodejs.org/dist/v26.8.2/node-v26.8.2-win-x64.zip -o node.zip
echo 'cf02f5d0c06c794b84f277177d5cf3743d0924ca49f6641cd435dd7cb6ee9085  node.zip' | sha256sum -c -
rust=https://static.rust-lang.org/rustup/dist/x86_64-pc-windows-msvc/rustup-init.exe
curl -fsSL "$rust" -o rustup-init.exe
echo "$(curl -fsSL "$rust.sha256" | cut -d' ' -f1)  rustup-init.exe" | sha256sum -c -
tar -cf ../../stage/tools.tar node.zip rustup-init.exe vs_buildtools.exe
cd ../..
tar -cf stage/source.tar Cargo.toml Cargo.lock build.rs src package.json package-lock.json compare.cjs
cp build-here.cmd stage/
