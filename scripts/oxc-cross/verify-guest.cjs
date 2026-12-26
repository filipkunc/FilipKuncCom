// Reject stale results from an earlier guest run, even if its own checks passed.
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { hash } = require('node:crypto')
const newer = process.argv[2] === '2026'
const bundle = newer ? 'out/bundle-2026' : 'out/bundle'
const stage = newer ? 'stage/2026' : 'stage'
const manifest = require('./' + bundle + '/manifest.json')
const log = readFileSync(stage + '/guest.log', 'utf8')
const { results } = JSON.parse(readFileSync(stage + '/win32.json', 'utf8'))
assert.match(log, /Identical output from both backends/)
assert.match(log, /Benchmark complete/)
for (const backend of ['native', 'wasi']) {
  const dir = backend === 'native' ? 'win32' : 'wasi'
  const { artifact, sha256 } = manifest[dir]
  assert.equal(hash('sha256', readFileSync(bundle + '/' + dir + '/' + artifact)), sha256)
  assert.ok(log.includes('SHA-256 ' + sha256), 'Guest log is missing ' + artifact)
  const rows = results.filter(row => row.backend === backend)
  assert.equal(rows.length, 12)
  for (const row of rows) {
    assert.equal(row.platform, 'win32')
    assert.equal(row.arch, 'x64')
    assert.equal(row.version, manifest.node)
    assert.equal(row.sha256, sha256)
  }
  console.log(artifact, sha256, 'matched')
}
