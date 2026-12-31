import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Frame, IronJump } from '../engine.ts';
import levels from '../assets/levels.json' with { type: 'json' };

const bytes = readFileSync(new URL('../ironjump.wasm', import.meta.url));
const { instance } = await WebAssembly.instantiate(bytes);
const game = new IronJump(instance);
// Run a second world against the same inputs to measure the snapshot error.
const frozen = new IronJump((await WebAssembly.instantiate(bytes)).instance);
const trace = readFileSync(process.argv[2]);
let offset = 0;
const read = () => trace.readFloatLE((offset++) * 4);
let ticks = 0;
let objects = 0;
const seen = new Set();
let firstDifference, largestDifference;
while (offset * 4 < trace.length) {
  const index = read(), run = read(), tick = read(), reset = read();
  const level = levels[index];
  if (reset) {
    game.load(level.data);
    frozen.load(level.data, true);
  }
  const axis = read(), jump = Boolean(read());
  const out = game.step(axis, jump);
  const snapshot = frozen.step(axis, jump);
  const context = level.name + ' run ' + (run + 1) + ' tick ' + (tick + 1);
  for (const key of ['bgX', 'bgY', 'boost', 'vx', 'vy']) {
    assert.equal(out[Frame[key]], read(), context + ' ' + key);
  }
  // The Rust renderer gets radians. The Wasm frame carries degrees.
  const radians = Math.fround(out[Frame.angle] * Math.fround(Math.PI / 180));
  assert.equal(radians, read(), context + ' ball rotation');
  for (const key of ['picked', 'complete', 'fallen']) {
    assert.equal(out[Frame[key]], read(), context + ' ' + key);
  }
  const count = read();
  assert.equal(out.length, Frame.objects + count * Frame.stride, context);
  for (let i = 0; i < count; i++) {
    const k = Frame.objects + i * Frame.stride;
    const label = context + ' object ' + i;
    assert.equal(out[k], read(), label + ' x');
    assert.equal(out[k + 1], read(), label + ' y');
    assert.equal(out[k + 2], read(), label + ' animation frame or hidden');
    const dy = Math.abs(snapshot[k + 1] - out[k + 1]);
    if (dy > 0) {
      firstDifference ??= { label, dy };
      if (!largestDifference || dy > largestDifference.dy) largestDifference = { label, dy };
    }
    objects++;
  }
  seen.add(index);
  ticks++;
}
game.close();
frozen.close();
assert.equal(seen.size, 30);
assert.equal(ticks, 30 * 3 * 600);
console.log('Rust and Blood/Wasm agree on', ticks, 'ticks,', objects, 'object poses,', seen.size, 'levels');
assert(firstDifference && largestDifference, 'The snapshot should diverge in this campaign');
console.log('First snapshot y difference:', firstDifference);
console.log('Largest snapshot y difference:', largestDifference);
