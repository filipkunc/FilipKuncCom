# The 286 in the GW-BASIC post

The post lives in `src/content/posts/gw-basic`. Start `npm run dev` and open
`/posts/gw-basic` directly. The page runs entirely from local assets.

## Editing the type-in, games and artwork

Change `jump.bas` for the six-step game. The guide looks up final lines by
number in that file. Only intermediate versions live in `TypeIn.astro`.
The other programs are `laser.bas`, `climb.bas` and `draw.bas`. Keep each
numbered line under 40 columns. The downloads use DOS line endings.

`Basic.astro` colors the GW-BASIC vocabulary used in the post at build
time. It leaves whitespace and source text intact. The buttons send the
original strings to the PCjs keyboard. **Type & run** sends only the
current step's lines and the final RUN. Stop clears the unfinished line.

The three floppy examples read the extended two-byte arrow codes with
INKEY$. The first byte is zero (`EXT$`). The second is 75 for left, 77
for right, 72 for up or 80 for down. For LASER, the page shortens the
initial key repeat delay and sends ordinary arrow presses while held.
The game's movement, deceleration and hit detection all run in BASIC.

CLIMB uses `DEFINT A-Z` like LASER. With the default floating-point
variables, CLIMB occasionally missed a turn in PCjs. With integers,
the 286 picked up every turn in repeated tests and still took about
40 ms per step.

The hand-drawn rows in `sprites.mjs` use dots for black and digits for the
other three CGA colors. They drive both the previews and the DATA lines
in `PAPER.BAS` and `MAKE.BAS`. Use `/posts/gw-basic#graph-paper` to draw
on the sheet. Use `/posts/gw-basic?play=draw#type-in` to open the separate
BASIC editor. The same link works with `jump`, `paper`, `laser` and `climb`.

`paperProgram` replaces line 30 of JUMP with a pair of loops reading ink
numbers. The eight DATA rows start at 210. Both graph-paper views share
one drawing and update its highlighted listing and download together.
PCjs loads the original program and types the modified rows into GW-BASIC.
While PAPER is loaded, subsequent runs send only newly changed rows.
The lesson and the reader's saved BOT.PIC stay separate from the drawing.

The built-in image generator used [photos of a Toshiba T1200](https://zelandeth.org/oldtech/toshiba-t1200/index.htm)
and an 80-column text screen as references for `toshiba.png`. The family
laptop's model is unknown. The grid for `graph-paper.png` comes from `bot`
and `paperData(bot)[0]`. The illustration and both editors count from 1 to 8.
The BASIC loops count from 0 to 7. If you change the robot, check the shaded
squares, handwritten line 210 and antenna exercise against the new drawing.
Astro serves responsive WebP versions of both illustrations.

Run these from the repository root with the project's Playwright Chromium installed.

```sh
node scripts/gw-basic/refresh.mjs
npx playwright test e2e/gw-basic.spec.ts --project=chromium-webgpu
```

Run the first command after changing a program or the artwork. It keeps
the system files from the bundled FAT12 floppy and boots PCjs twice.

1. On a scratch disk, GW-BASIC draws each sprite with PSET, captures it
   with GET and saves the array with BSAVE. The script reads BOT.PIC,
   JET.PIC and BUG.PIC back from the modified disk. They are also the
   downloads in `Floppy.astro`.
2. The reader's floppy contains all six BASIC programs and three saved
   pictures. The script loads JUMP.BAS, enters the extra-credit changes and
   ends the program with `200 NEW`. This leaves the drawing on screen and
   the program empty. It saves the machine to `vendor/286.json`. The
   emulator clock makes the snapshot bytes vary.

The site build never runs the refresh script. Each file has a seven-byte
BSAVE header. In SCREEN 1, the GET array starts with the width in bits and
the height in pixels, then four pixels per byte. The 8×8 robot uses 20
bytes and each 16×16 sprite uses 68. This build of GW-BASIC writes a full
128-byte disk record, including the end marker and unused bytes. The game
supplies VARPTR when loading, so the array can live at a different address.

The tests read the emulated CGA framebuffer, compare both versions of
`LIST` with the source, play all three games, check error recovery and
compare the graph-paper numbers with the emulated pixels and verify that
edited pixels survive a download and a trip back to the lesson.
If the opening picture changes, capture the strip around the jump on the
LCD at 1030 × 322 for `jump.png` (social card and no-script fallback).

## Repeating the speed experiment

Use the cold boot in `refresh.mjs` with `model:8088,cycles:4772727` and
`busWidth:20` in the in-memory HTML. Keep the 5160 chipset, CGA and disk.
After `LOAD"JUMP"`, run the unmodified game, press Space just before the
brick and time from the first appearance of the floor to `MADE IT!`.
Repeat after entering `120 FOR PAUSE=1 TO 10`. For the fast run, use
`cycles:9545454` and the original pause. Stop before saving a snapshot so
the post still uses the 286. The times are approximate wall times on an
emulated 8088. The clock rates correspond to the T1200's two settings.
That laptop used an 80C86, and the family laptop's identity is uncertain.

## Where the files came from

- [PCjs PCx86 2.32](https://www.pcjs.org/machines/pcx86/releases/2.32/pcx86.js)
  is the upstream release with its source map reference removed.
- The [MSBASIC demo disk](https://msbasic.pcjs.org/machines/pcx86/disks/BASIC-DOS.json)
  provided MSBASIC.EXE, [Jeff Parsons’s build](https://msbasic.pcjs.org/)
  of [Microsoft GW-BASIC](https://github.com/microsoft/GW-BASIC).
- [BASIC-DOS 2.37, release disk 1](https://basicdos.com/disks/release/)
  supplied the boot sector, BDIO.SYS and BDOS.SYS. The older demo OS
  could read files but returned a device I/O error for BSAVE. The new
  360 KiB floppy boots straight into BASIC with two lines in BDSYS,
  `CPU=8088` (real mode on the 286) and `SHELL=MSBASIC.EXE`. Its first
  four directory entries are BDSYS, BDIO.SYS, BDOS.SYS and MSBASIC.EXE.
- The ROM is [GLaBIOS 0.8.0, 8X](https://github.com/640-KB/GLaBIOS/releases/download/v0.8.0/GLABIOS_0.8.0_8X.ROM).
  The corresponding assembly source, build files and notices from the
  [release tag](https://github.com/640-KB/GLaBIOS/tree/v0.8.0) are in
  `vendor/glabios-0.8.0-source.zip`.
- The character set is Bm437 Apricot 200L from
  [VileR’s v2.2 font pack](https://int10h.org/oldschool-pc-fonts/download/).
  The bitmap was read from the FON with FreeType, one byte per row,
  8 rows per character in CP437 order, with a blank 0xFF.

`vendor/286.json` holds the PCjs state, ROM and font byte arrays, and the
base64 floppy. `machine.html` supplies those resources to PCjs. Each preview
gets a separate iframe so demos cannot overwrite a reader's work.
`vendor/licenses.txt` contains the licenses and attributions linked in the post.
