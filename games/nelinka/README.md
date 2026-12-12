# Nelinka — Rust campaign and classic game

The current game at `/nelinka/` is a pinned WASM release from the independent
[Nelinka repository](https://github.com/filipkunc/Nelinka). The player and workshop use wgpu with WebGPU/WebGL2 support. The website does not
compile Rust and has no build/runtime dependency on a sibling checkout.

- `public/nelinka/` at the website root contains the packaged player, workshop,
  WASM, audio and credits from Nelinka commit `57b86400ad90`.
- Its `release.json` identifies the source commit and SHA-256 of every packaged
  file. To upgrade, replace that directory with a fresh package and update the
  commit pin in `games/nelinka/test/release.mjs`. Run `npm run test:nelinka`.
- Earlier packages remain in `games/nelinka/releases/`.
- The former JavaScript game remains at `/nelinka-classic/`, including its old
  saved progress and the calm rescue mode. New campaign saves are separate.

The campaign opens in Czech. Choose **English** in the menu or while paused. The current campaign is **První tlapky → Za vodou → Skoky → Začátek → Poslední výprava**. It uses `nelinka-campaign-v5` saves and preserves earlier campaign saves. The finale has been reworked, Burrow remains available in the workshop, and activated checkpoints show a gold leaf emblem on the teal flag.

The 2026-11-01 campaign export update adds four platforms and a treat to Skoky,
and adjusts its waterfall, stepping stones and treat positions. Existing progress
remains compatible; the other four chapters are unchanged.

The workshop at `/nelinka/workshop.html` includes a browser-local level library,
validated JSON import/export, and a custom campaign builder with ordered chapters.
Customize built-in campaign creates a complete local five-chapter copy and opens
linked chapter tabs, ready for editing, saving, full campaign playback and export.
Browser tabs retain separate edits and undo history,
and save custom chapters directly. Rust owns library and campaign state; the
workshop browser host is compiled from strict TypeScript. Wheel zoom normalizes pixel/line/page deltas.
Campaigns share as self-contained JSON files; no server storage or database is used.

The 2026-11-30 release adds **Podzimní přeháňka** (Autumn Shower) and
**Stopy ve sněhu** (Tracks in the Snow). Open either from the workshop's **Level**
menu and press **Tab** to play. The **Tileset** menu also applies Autumn night
or Winter snow artwork, weather and Nelinka's seasonal outfit to authored levels.
In the campaign, **Začátek** uses the winter tileset and **Poslední výprava**
uses the autumn tileset with two leaf shelters.

The remaining source below belongs to that preserved classic game.

- `public/`: game code, HTML, CSS, images and audio. `index.html` is the
  platformer; `calm.html` preserves the earlier click-to-rescue game.
- `test/`: deterministic physics, five playable routes, saves and object mechanics.
- `e2e/`: Playwright browser, rendering, keyboard, touch and audio checks.
- `docs/`: artwork prompts, provenance and audio licensing.
- `.openai/`: preserved metadata from the original hosting placeholder; the
  current local workflow uses the website server.

`../../public/nelinka-classic` is a relative symlink to this folder's `public/`.
It contains no duplicate source. The Docker build includes `games/` before
building the website; only the game’s public files are shipped.

From the FilipKuncCom repository root:

```sh
npm run dev
npm run test:nelinka
npm run test:nelinka:e2e
npm run build
```

Play the current campaign at http://localhost:4321/nelinka.
Classic source changes appear at http://localhost:4321/nelinka-classic/.
The build copies both pinned release and classic files into `dist/`.
No separate game server, install or backend is needed.

## Classic levels and objects

1. Slunečná paseka: learn jumping, barking, mushrooms and moving logs.
2. Květinový háj: bark near the big musical flower to unfold a petal bridge.
3. Říční ostrůvky: logs followed by stones that sink underfoot.
4. Houbové stráně: ride large leaves up to the branches, with a mushroom at the key.
5. Lesní slavnost: combine sinking stones, a leaf lift and a flower bridge.

Sinking stones warn for 0.9 seconds, descend over 1.8 seconds, wait underwater,
then rise again. Falling resets them immediately at the checkpoint. Flower
bridges stay open and are included in saved progress. Leaves follow a gentle
6.5-second cycle and carry their rider in both directions.

Levels are authored in `public/levels.mjs`; physics and state live in
`public/engine.mjs`; object drawing lives in `public/objects.mjs`.
`public/sound.mjs` preloads a local bark recording and respects the sound toggle.
The recording’s source and CC0 license are documented in `docs/AUDIO.txt`.

Enemy counts increase across the five levels: 4, 6, 7, 8 and 10. Hedgehogs
patrol the ground and selected branches. Frogs crouch for 0.3 seconds before
each hop; bees fly horizontally with a gentle vertical bob. Barking calms
hedgehogs for 3–4 seconds, frogs for 2.2 seconds and bees for 1.6 seconds.
Contact returns Nelinka to her checkpoint while preserving collected items.
Enemy state, collision bounds and the original canvas frog/bee artwork live
in `public/enemies.mjs`. Patrols are authored in `public/levels.mjs`.

Existing version-2 first-level saves are migrated automatically. Version-3
saves without flower-bridge data continue to load with the bridges closed.
