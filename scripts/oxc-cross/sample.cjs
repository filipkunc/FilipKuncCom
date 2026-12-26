const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { resolve } = require('node:path')
const { hash } = require('node:crypto')
const { performance } = require('node:perf_hooks')

const [mode, backend] = process.argv.slice(2)
const { platform, arch, version } = process
const manifest = require('./manifest.json')
assert.equal(version, manifest.node)
assert.equal(arch, 'x64')
const source = readFileSync('fixture.mjs', 'utf8').trimEnd()
const wasm = backend === 'wasi'
const dir = wasm ? 'wasi' : platform
const { artifact, sha256, bytes } = manifest[dir]
const actual = hash('sha256', readFileSync(resolve(dir, artifact)))
assert.equal(actual, sha256)

// #region load
const expected = resolve(dir, wasm ? 'probe.wasi.cjs' : artifact)
const start = performance.now()
const { instrument } = require(resolve(dir, 'index.js'))
const loaded = performance.now()
const output = instrument(source)
const first = performance.now()
assert.ok(require.cache[expected], `Didn't load ${expected}`)
assert.equal(require.cache[expected].exports.instrument, instrument)
// #endregion

async function run() {
  const result = { platform, arch, version, backend, artifact, sha256, bytes }
  if (mode === 'test') {
    // #region behavior
    const load = code => import('data:text/javascript,' + encodeURIComponent(code))
    assert.equal((await load(source)).handler('Ada'), 'Hello, Ada!')
    assert.deepEqual((await load(output)).handler('Ada'), ['hit', 'Hello, Ada!'])
    for (const input of [
      '// export function handler() {}',
      '"export function handler() {}"',
      'function handler() {}',
      'export const handler = () => 1',
      'export function other() {}',
    ]) {
      assert.throws(() => instrument(input), { message: 'expected export function handler' })
    }
    assert.throws(() => instrument('export function handler( {'), { message: 'invalid syntax' })
    // #endregion
    return { ...result, output, status: 'passed' }
  }
  for (let i = 0; i < 2000; i++) instrument(source)
  const count = 50000
  const begin = performance.now()
  for (let i = 0; i < count; i++) instrument(source)
  const perSecond = count * 1000 / (performance.now() - begin)
  return { ...result, loadMs: loaded - start, firstMs: first - loaded, perSecond }
}
run().then(result => console.log(JSON.stringify(result)))
