# Build on Linux, run on Windows

## Start with just MSVC

On x86-64 Linux, use Git, Python 3.11+, Docker Compose and access to /dev/kvm and /dev/net/tun. Allow 8 GB of guest RAM, a 64 GB virtual disk and several GB of downloads. Run these commands from scripts/oxc-cross. The unattended setup installs [Windows 11 via Dockur](https://github.com/dockur/windows) and [Microsoft Build Tools](https://visualstudio.microsoft.com/license-terms/).

```sh
python3 prepare.py --msvc
docker compose up -d
```

Open http://127.0.0.1:8006/ and let Windows finish its reboots. On first installation oem/install.bat looks for the staged msvc.cmd and logs setup to stage/msvc.log. Wait for the x64 environment message. If setup reports 3010, restart Windows.

If setup skipped the installation, for example on an existing Windows disk, run `Z:\msvc.cmd` once in an administrator prompt to install Build Tools.

For the build, open Command Prompt in Windows. If the share is missing, run `net use Z: \\host.lan\Data` in the same prompt. Run `Z:\msvc.cmd` once per prompt to set up the compiler.

```bat
cd /d "%USERPROFILE%"
Z:\msvc.cmd
cl /nologo Z:\hello.c && hello.exe
```

Expect the greeting and the compiler version. Edit stage/hello.c on Linux, save and repeat the last command in Windows. The executable stays on C:. The helper preserves edits to stage/hello.c. Use `docker compose stop` and `docker compose start` to keep the installation. Keep .env with the volume. Compose pins the Dockur container, while the Windows and Build Tools downloads can change.

## Optional Rust addon

Run everything below from `scripts/oxc-cross` on x86-64 glibc Linux. The project is independent of the site's npm install. The recorded host used Fedora 45, rustc 1.97.1, Node 26.8.2, npm 11.19.1, Clang/LLD 23.1.8 and cargo-xwin 0.25.0. Use rustup, a system C toolchain, LLVM (including clang-cl, lld-link and llvm-readobj), curl, Python 3.11+ and GNU tar. No separate WASI SDK was used. The pinned CLI and wasm runtime resolve matching emnapi 1.11.3 packages.

### Cross-compile on Linux

With [Dockur](https://github.com/dockur/windows), KVM and Docker Compose available, start in this directory. The first boot provisions Windows 11 on a new named volume. Budget for an ISO download, a 64 GB virtual disk and 8 GB of guest RAM. Read the [cargo-xwin setup notes](https://github.com/rust-cross/cargo-xwin) before the first build.

```sh
nvm install
npm ci
cargo install cargo-xwin --version 0.25.0 --locked
bash windows.sh
python3 prepare.py
docker compose up -d
```

Open http://127.0.0.1:8006/ and wait for the desktop. Open Command Prompt in Windows. If Z: isn't connected, run `net use Z: \\host.lan\Data`.

```bat
Z:\node.exe Z:\hello.cjs
```

Expect `win32 x64 v26.8.2` and `[ 'hit', 42 ]`. Change `'hit'` in src/lib.rs to `'Hello from Fedora'`, rerun `bash windows.sh` and `python3 prepare.py`, then repeat the same Windows command. Restore `'hit'` before the full suite. The small test reads the DLL straight from the share. The full suite uses a separate archive with a local copy of each backend.

## Compile and test

After the first run, compile both Linux variants, Windows and WASI. This also downloads a GNU toolchain. Rustup installs the targets from rust-toolchain.toml.

```sh
npm run build
npm test
npm run --silent bench >out/linux.json
file out/win/*.node
llvm-readobj --coff-imports out/win/*.node
```

All four builds use the release profile. The Windows target links the CRT statically. LLD can warn about missing Microsoft debug PDBs (LNK4099). Inspect the actual imports and test the DLL. For a guest-only rebuild after initial setup, run `npm run build -- guest`. This refreshes both Windows and Wasm, leaving Linux native outputs alone. Use a full build before running Linux tests on a changed transform. A full build also refreshes Wasm and Linux. The staging script checks the Node executable, installs just the six JS runtime packages from the lockfile, skips the debug Wasm and rewrites the manifest. Each test child verifies the local backend and artifact digest. Only trusted fixtures are imported.

## Windows without a reboot

The guest can write to stage. Keep credentials outside it. The console is accessible to other users of the local machine. The Python helper checks device access, verifies the [Windows Node download](https://nodejs.org/dist/v26.8.2/SHASUMS256.txt) and creates a private .env file on first use. Keep it with the disk.

This host used rootless Podman 6.2.1 behind docker and Compose 5.1.2. If the Compose provider needs a Podman API socket, start it with `systemctl --user start podman.socket`. Use the same user for subsequent runs. The SELinux :Z option relabels only the two demo folders. Visit http://127.0.0.1:8006/ and let setup finish through reboots. The web server comes up before Windows does. The OEM hook runs the suite on first installation only if the full archive and guest.cmd are already staged and msvc.cmd is absent. With just hello.cjs, it leaves the first test to you. On an existing disk or to repeat manually, open cmd.exe in the guest and run:

```bat
Z:\guest.cmd
```

If Z: is missing after a restart, run `net use Z: \\host.lan\Data` in the same Windows prompt. On this guest the mapping was remembered but disconnected. If new files are missing from `dir Z:\`, close programs using the share, run `net use Z: /delete` and reconnect it.

The script copies node.exe and demo.tar to a fresh directory under %LOCALAPPDATA% before testing. Run `node verify-guest.cjs` on Linux to check stage/guest.log and stage/win32.json against out/bundle/manifest.json and the original binaries. Each run leaves its local oxc-* scratch directory for inspection. Stop with `docker compose stop` and resume with `docker compose start`. Keep the volume when recreating the container. No host partition or RDP port is needed.

## Optional Windows compiler comparison

This reuses the 2022 compiler if installed, otherwise it adds a multi-GB Visual Studio Build Tools install to the guest. Review the [Microsoft terms](https://visualstudio.microsoft.com/license-terms/) first. Run `bash prepare-tools.sh` on Linux to stage the official VS 2022 bootstrapper, Rust installer, Node zip and a source archive. Run `Z:\build-here.cmd` from an administrator command prompt. The measured guest used Windows 11 build 26200, MSVC 14.44.35207, and the 26100 SDK component. When staged, guest.cmd also invokes it after the runtime checks if stage/build.log does not exist. Move build-here.cmd out of stage to turn that off. See stage/build.log for progress. The tools-ready marker in %LOCALAPPDATA%\oxc-build skips provisioning on subsequent runs.

Run `node compare.cjs` on Linux after the normal build has cached the SDK. Use `CARGO_BUILD_JOBS=4 node compare.cjs` for the extra four-job run (save the previous file first). Compare build-linux.json with stage/build-win32.json. Both time three pairs of builds in disposable project copies with Cargo offline, a new target directory per pair and a one-line Rust change. Setup, source transfer and execution checks are outside the clock. The Windows script tests the edited DLL. The main guest test always uses the Linux-produced artifact.

## Add Visual Studio 2026 alongside 2022

Start with the complete build and Windows compiler setup above. Review Microsoft's [Build Tools terms](https://visualstudio.microsoft.com/license-terms/) before installing another toolset. The scripts use the [2026 Stable bootstrapper](https://learn.microsoft.com/en-us/visualstudio/install/create-a-network-installation-of-visual-studio) and cargo-xwin channel 18. The Stable channel moves, so check the resolved CRT and MSVC versions when repeating the experiment.

1. On Fedora run `bash vs2026.sh`. This builds a second DLL, reuses the same Wasm file and stages a separate archive under stage/2026. Check `out/xwin-18-26100/xwin/DONE` for the CRT and SDK packages. The Linux linker remains LLD.
2. In an elevated Windows prompt run `Z:\install-2026.cmd` once. Wait for the installer and check stage/install-2026.log. It uses C:\BuildTools18, leaving the 2022 tools in their original location. Reboot the guest if the installer returns 3010.
3. Run `bash vs2026.sh time` on Fedora with the cache warm. It writes out/build-linux-2026.json and out/build-linux-four-2026.json. Run the timed configurations sequentially.
4. In Windows run `Z:\build-here.cmd 2026`. Check stage/build-2026.log and stage/build-win32-2026.json. To repeat the older build after installing both versions, run `Z:\build-here.cmd` again. Without the argument the script selects 2022. Each invocation loads the selected x64 developer environment and passes its absolute link.exe path to Cargo.
5. In Windows run `Z:\guest.cmd` and `Z:\2026\guest.cmd` separately. On Linux run `node verify-guest.cjs` and `node verify-guest.cjs 2026`. These test the two cross-built DLLs. The guest compiler comparison separately checks each locally built edited addon.

## Other checks

For Lambda, cache `public.ecr.aws/lambda/nodejs:22` and `:24` with podman pull, then run `bash lambda.sh`. It uses local tags with no network, prints image digests, inspects both ELFs and executes a trusted fixture directly through each addon. Recorded runs are in results/. These are container smoke tests only.

For dual boot or a Windows x64 CI runner, transfer just stage/{node.exe,demo.tar,guest.cmd} to a writable Windows folder and run guest.cmd there. Compare the hashes with the original manifest. No VM or compiler is required for this path.

## Reading the results

The original 2022 samples have no year suffix. The 2022 guest rerun with both toolsets installed uses -2022, and the newer build uses -2026. See results/cross-toolsets.txt for the two Linux caches and PE imports.

The recorded manifest belongs to the specific Linux build sent to Windows. New links can produce different hashes with identical source. Verify against the fresh out/bundle/manifest.json. The raw timing files contain milliseconds for module load and first transform, calls per second for warmed execution, and seconds for builds. A clean compile starts with downloaded packages and SDK files. It does not measure setting up Windows or fetching dependencies. The clock stops before the native Windows assertion. Compare runtime backends within an OS. The VM has four vCPUs and 8 GB of RAM on a 12-core Ryzen 9 3900X host with 24 logical CPUs.
