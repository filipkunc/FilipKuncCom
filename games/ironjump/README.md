# IronJump in Blood

The [original IronJump repository](https://github.com/filipkunc/IronJump/tree/67a068656647e0cbf21549038256c0a259d4fb4d/Blood)
contains the standalone Blood project. Start there to run the game independently
or change its physics. This directory keeps the specific version used by the post.

The [article](https://filipkunc.com/posts/ironjump-blood) runs the original
30 campaign levels. To preview the [source](../../src/content/posts/ironjump-blood/index.mdx),
start `npm run dev` from the website root and open
[the local page](http://localhost:4321/posts/ironjump-blood). The checked-in
`ironjump.wasm` keeps the website build independent of the Blood toolchain.

Try level 18 with **Collision boxes** and **¼ speed**. Hold right until the
bottom crate hits the wall. The other crate lands behind the ball. Use **R**
to restart, **Escape** to pause or pick another level. On level 4, holding right
and jump together from the start is enough to reach the exit.

## Try a change

Use [Blood 0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28)
with Clang and `wasm-ld` on your path. On Linux the standalone archive contains
the compiler and its standard library. Keep them together. If you unpacked
it in `.tools/blood-0.0.28` in the website checkout, run
`export PATH="$PWD/.tools/blood-0.0.28:$PATH"` from the website root.

```sh
cd games/ironjump/blood
blood --version
blood check
blood lint
blood test
blood test -k 'a falling stack' --seeds 1024
```

The [same property on GitHub](https://github.com/filipkunc/IronJump/blob/67a068656647e0cbf21549038256c0a259d4fb4d/Blood/src/experiment.blood#L77-L90)
runs from the `Blood/` directory in IronJump. In the website copy of
[experiment.blood](blood/experiment.blood), change the call to `update_crates`
**inside the last test** to `snapshot_step`. Now try the following commands.

```sh
blood check
blood test -k 'a falling stack' --fuzz 1024
blood test -k 'a falling stack' --seed 0 --shrink-probes 0
blood test -k 'a falling stack' --seed 0 --shrink-probes 4
blood test -k 'a falling stack' --seed 0
```

The checker still accepts the program. The three runs of seed 0 in Blood
0.0.28's VM reproduce [the diagram](http://localhost:4321/posts/ironjump-blood#shrinking).
The picks go from `[2, 4]` to `[0, 4]` to `[0, 0]`. Add two to the first
pick to get the stack height. The last run prints a `blood test --replay`
command for two crates initially at rest. The upper crate hits the bottom
crate's old position, leaving a gap of 0.22 pixels.

Restore `update_crates` in the test. Comment out `bodies[i] = next` in
[collision.blood](blood/collision.blood) and compare the two tests.

```sh
blood test -k 'a falling stack' --seeds 1024
blood test -k 'the top crate follows' --engine vm
```

The property passes all 1,024 cases, but the unit test reports
`64.0 != 65.22`. Add `assert bodies[0].rect.y > 256.0` after the update
in the property and rerun it. It now fails on the first case. Restore
both files before rebuilding the game.

For a second experiment, copy the `@budget(max_heap_allocs: 0)` line above
`update_crates` in [collision.blood](blood/collision.blood) to just above
`snapshot_step` in [experiment.blood](blood/experiment.blood).

```sh
blood test -k 'leaves a gap' --engine vm
blood test -k 'leaves a gap' --engine native
```

In 0.0.28 the VM passed this test and native execution trapped with
`heap_budget_exceeded` during the vector clone. Remove the added attribute
from `snapshot_step` before rebuilding. The two-crate demo uses both paths.

## Rebuild the browser module

Run these commands from `games/ironjump/blood` after editing the simulation.

```sh
blood test --engine vm
blood test --engine native
blood build ironjump --emit cdylib --target wasm32-unknown-unknown \
  --release --opt z -o ../ironjump.wasm
```

Refresh the article. Its excerpts come from the source files. The falling-crate
diagram gets its positions from this same module at page generation time.
The [browser host](game.ts) advances
the simulation at 60 Hz and interpolates drawing between ticks.
[engine.ts](engine.ts) passes a level to `ij_load`, keeps the returned handle
as a BigInt, reads the output of `ij_tick` and releases it with `ij_free`.
The two-crate diagram calls `ij_compare`. The [level 27 replay](../../src/content/posts/ironjump-blood/Tower.astro)
loads the same level twice with opposite values of the snapshot flag. The
playable game always uses the in-order update. [abi.blood](blood/abi.blood) defines the buffer
layouts. All positions are in the original 480 × 320 screen coordinates.

## Check the comparisons

Run from the **website root** with Blood on the path. The first script needs a
C++20 compiler and Rust 2024. It checks both crate orders in C++ and both
Rust fixes, then verifies where Rust and Blood reject the attempted loops.
The C++ `push_back` example is compiled but never run. The script also tries
removing `Copy` in a temporary Blood package. The browser tests use the site's
Playwright setup.

```sh
games/ironjump/test/borrow.sh
npx playwright test e2e/ironjump.spec.ts
```

For the full comparison use Node 24+, Cargo and a local checkout of
[IronJump](https://github.com/filipkunc/IronJump) next to this repository.

```sh
games/ironjump/test/compare.sh ../IronJump
```

The script extracts [04302c6](https://github.com/filipkunc/IronJump/tree/04302c6a0a22735b14fead000e2eecd44cce8b84)
with `git archive` and adds [one recording test](test/reference.rs) to that
temporary copy. The Rust game receives three sequences of 600 ticks per level.
On the tick after a fall or an exit the test reloads the level in both engines.
The browser UI separately implements the original 31-tick transition delay.

[compare.mjs](test/compare.mjs) runs the shipped Wasm in Node and checks
object positions, visibility and animation frames, ball velocity and rotation,
background offset, boost timer, diamond count, completion and fall flags at
every tick. With the pinned
inputs there are 54,000 ticks and 1,549,800 object observations. This checks
the simulation, leaving rendering, input timing and device behavior to the
browser tests. Rebuild the Wasm before comparing a source change.

The script also runs a second instance with `snapshot_crates` enabled.
It reports the first and largest differences in object y coordinates. Holding
right produces the first on level 18, tick 18 (about 0.000015 pixels), and
the largest on level 27, tick 86 (23.10 pixels). The tick numbers start at
one, matching the game counter after the first update.

## Call Blood from C++

The [small C++ host](test/host.cpp) loads a level with two crates at rest
and a separate platform under the ball. It advances the game one tick and
compares it with the diagram. On Linux, run from `games/ironjump/blood`.

```sh
out=$(mktemp -d)
blood build ironjump --emit cdylib --release \
  --emit-header "$out/ironjump.h" -o "$out/libironjump.so"
c++ -std=c++20 -I"$out" ../test/host.cpp -L"$out" -lironjump \
  -Wl,-rpath,'$ORIGIN' -o "$out/host"
"$out/host"
```

Expected output is `Upper 32.22, lower 64.22, snapshot gap 0.22`.
The generated header also documents which buffers may overlap.

## Phone targets

The web demo supports simultaneous steering and jumping with touch. It omits
the original accelerometer controls, campaign locks and progress saves.
The same Blood package also builds as an ARM64 Android library. With
`ANDROID_NDK_HOME` pointing to the NDK (tested with 28.2.13676358) run the
following from `games/ironjump/blood`.

```sh
out=$(mktemp -d)
blood build ironjump --target android-arm64 --emit cdylib --release \
  --emit-header "$out/ironjump.h" -o "$out/libironjump.so"
tools="$ANDROID_NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
"$tools/aarch64-linux-android28-clang++" -std=c++20 -static-libstdc++ \
  -I"$out" ../test/host.cpp -L"$out" -lironjump -Wl,-rpath,'$ORIGIN' -o "$out/host"
readelf --dyn-syms -W "$out/libironjump.so" | grep ij_
```

This links the same command-line host for ARM64 Android. An APK would still
need input handling and rendering. Blood also lists [iOS static library targets](https://github.com/anomalyco/blood/blob/v0.0.28/docs/targets.md)
that require the Xcode SDK. No native device run is assumed here.

## Source and assets

[upstream.json](upstream.json) pins the IronJump commit and maps the local
source files to their original paths. The article uses that same map for
the GitHub line links. The original sprites, levels and code are covered
by the [MIT license](LICENSE.TXT).

To check the article against IronJump, run from the website root with Git,
Python 3, Node 24, Blood 0.0.28, Clang and `wasm-ld` on your path.

```sh
python3 games/ironjump/sync.py --check ../IronJump
```

The script extracts the pinned commit into a temporary directory, runs that
revision's standalone build and compares the sources, levels, sprites and Wasm.
Neither checkout needs to be on the pinned revision. To refresh the website
copy after updating the pin, omit `--check`. This replaces local edits to
the mirrored files.
