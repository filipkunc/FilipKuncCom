// Rebuild the virtual floppy in PCjs. This is a local authoring tool.
// The site never runs the emulator at build time.
import { readFileSync, writeFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { chromium, expect } from '@playwright/test';
import { readText } from './screen.mjs';
import { bot, bug, jet, makePicture, paperProgram } from '../../src/content/posts/gw-basic/sprites.mjs';
import { dataOffset, directory, savedPicture } from '../../src/content/posts/gw-basic/floppy.mjs';

const post = new URL('../../src/content/posts/gw-basic/', import.meta.url);
const read = file => readFileSync(new URL(file, post), 'utf8');
const machine = JSON.parse(read('vendor/286.json'));
delete machine.state;
const system = Buffer.from(machine.disk, 'base64');
const sprites = { BOT: bot, JET: jet, BUG: bug };

function program(source) {
  const text = source.trimEnd().replace(/\r?\n/g, '\r\n') + '\r\n\x1a';
  assert.match(text, /^[\x00-\x7f]+$/);
  for (const line of text.split('\r\n')) assert.ok(line.length < 40, line);
  return Buffer.from(text, 'ascii');
}

// The 360 KiB FAT12 disk has two 2-sector FATs, a 7-sector directory and
// 2-sector clusters. Keep BDSYS, BDIO.SYS, BDOS.SYS and MSBASIC.EXE.
const firstEntry = directory + 4 * 32;
assert.equal(system.length, 360 * 1024);
assert.equal(system.toString('ascii', firstEntry - 32, firstEntry - 21), 'MSBASIC EXE');
const first = system.readUInt16LE(firstEntry + 26);
function floppy(files) {
  const disk = Buffer.from(system);
  const fat = disk.subarray(512, 3 * 512);
  // One FAT12 entry may share a byte with the last system file.
  fat.fill(0, Math.ceil(first * 1.5));
  if (first % 2) fat[Math.floor(first * 1.5)] &= 15;
  disk.fill(0, firstEntry, 12 * 512);
  disk.fill(0, dataOffset(first));
  let cluster = first;
  let entry = firstEntry;
  for (const [filename, bytes] of Object.entries(files)) {
    const [name, ext] = filename.split('.');
    disk.write(name.padEnd(8) + ext, entry, 'ascii');
    disk[entry + 11] = 32;
    disk.writeUInt16LE(0x5d9f, entry + 24); // Dec 31, 2026
    disk.writeUInt16LE(cluster, entry + 26);
    disk.writeUInt32LE(bytes.length, entry + 28);
    disk.set(bytes, dataOffset(cluster));
    const last = cluster + Math.ceil(bytes.length / 1024) - 1;
    for (; cluster <= last; ++cluster) {
      const pos = Math.floor(cluster * 1.5);
      const old = fat.readUInt16LE(pos);
      const next = cluster === last ? 0xfff : cluster + 1;
      fat.writeUInt16LE(cluster % 2 ? (next << 4) | (old & 15) : (old & 0xf000) | next, pos);
    }
    entry += 32;
  }
  fat.copy(disk, 3 * 512);
  return disk;
}

const browser = await chromium.launch({ channel: 'chromium' });
async function boot(disk, run) {
  const html = read('machine.html')
    .replace(",state:'ready.json'", '')
    .replace('/* MACHINE */ null', () => JSON.stringify({ ...machine, disk: disk.toString('base64') }));
  const page = await browser.newPage();
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: html });
    if (path === '/pcx86.js') return route.fulfill({ contentType: 'application/javascript', body: read('vendor/pcx86.js') });
    return route.abort();
  });
  await page.goto('http://gw-basic.test/');
  const screen = (scale = 2) => page.locator('canvas').evaluate(readText, { font: machine.font, scale });
  await expect.poll(() => screen(1), { timeout: 30_000 }).toContain('Bytes free\nOk');
  const keyboard = await page.evaluateHandle(() => PCjs.components.find(c => c.type === 'Keyboard'));
  async function type(...lines) {
    await keyboard.evaluate((k, text) => k.exports.type.call(k, text, 85), lines.join('\r') + '\r');
    await page.waitForFunction(k => k.exports.wait.call(k, null), keyboard);
  }
  await type('WIDTH 40', 'KEY OFF', 'CLS');
  await run(type, screen);
  const snapshot = await page.evaluate(() => {
    let saved;
    savePC('pc', '', ({ state }) => { saved = JSON.parse(state); return true; });
    return saved;
  });
  await page.close();
  for (const key of ['url', 'browser', 'timestamp']) delete snapshot[key];
  return snapshot;
}

try {
  // First let GW-BASIC draw the artwork and BSAVE it to a scratch disk.
  const makers = {};
  for (const [name, rows] of Object.entries(sprites)) makers[name + '.BAS'] = program(makePicture(name, rows));
  const scratch = floppy(makers);
  const saved = await boot(scratch, async (type, screen) => {
    for (const name of Object.keys(sprites)) {
      await type('RUN"' + name + '"');
      await expect.poll(screen, { timeout: 10_000 }).toContain(name + '.PIC SAVED\nOk');
    }
  });
  const pictures = {};
  for (const [name, rows] of Object.entries(sprites)) {
    const file = Buffer.from(savedPicture(scratch, saved, name));
    assert.equal(file.readUInt16LE(5), 4 + rows.length ** 2 / 4);
    assert.equal(file.readUInt16LE(7), rows.length * 2);
    assert.equal(file.readUInt16LE(9), rows.length);
    // The high pair of bits in each byte is the leftmost of four pixels.
    for (const [y, row] of rows.entries()) {
      for (let x = 0; x < row.length; x++) {
        const byte = file[11 + y * row.length / 4 + Math.floor(x / 4)];
        assert.equal((byte >> (6 - 2 * (x % 4))) & 3, Number(row[x]) || 0, `${name} at ${x},${y}`);
      }
    }
    pictures[name + '.PIC'] = file;
  }

  // Boot the reader's disk from scratch so the editor and all three games
  // start with identical pictures. NEW leaves the jump on an empty prompt.
  const programs = {};
  for (const name of ['JUMP', 'CLIMB', 'LASER', 'DRAW']) programs[name + '.BAS'] = program(read(name.toLowerCase() + '.bas'));
  programs['PAPER.BAS'] = program(paperProgram(read('jump.bas'), bot));
  const ready = floppy({ ...programs, 'MAKE.BAS': makers['BOT.BAS'], ...pictures });
  machine.state = await boot(ready, async (type, screen) => {
    await type('LOAD"JUMP"');
    await expect.poll(screen).toContain('LOAD"JUMP"\nOk');
    await type('140', '90 FOR WALK=0 TO 310 STEP 8', '150 IF WALK=96 THEN LIFT=9', '200 NEW', 'RUN');
    await expect.poll(screen).toMatch(/^Ok\n[· ]*\n\n/);
  });
  machine.disk = ready.toString('base64');
  for (const [name, bytes] of Object.entries(pictures)) writeFileSync(new URL(name.toLowerCase(), post), bytes);
  writeFileSync(new URL('vendor/286.json', post), JSON.stringify(machine) + '\n');
} finally {
  await browser.close();
}
