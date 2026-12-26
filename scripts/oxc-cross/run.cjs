const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const os = require('node:os')
process.chdir(__dirname)
const mode = process.argv[2]
assert.ok(['test', 'bench'].includes(mode))
delete process.env.NAPI_RS_FORCE_WASI
delete process.env.NAPI_RS_NATIVE_LIBRARY_PATH
const results = []
const samples = 12
const backends = ['native', 'wasi']
for (let i = 0; i < (mode === 'test' ? 1 : samples); i++) {
  for (const backend of backends) {
    const row = JSON.parse(execFileSync(process.execPath, [
      '--no-global-search-paths', '--disable-warning=ExperimentalWarning',
      'sample.cjs', mode, backend,
    ], { encoding: 'utf8' }))
    results.push(row)
    if (mode === 'test') {
      console.log(row.platform, row.arch, row.version, row.backend, row.artifact)
      console.log('SHA-256', row.sha256)
      console.log(row.status, 'behavior and diagnostics')
    }
  }
  backends.reverse()
}
if (mode === 'test') {
  assert.equal(results[0].output, results[1].output)
  console.log('Identical output from both backends')
} else {
  const summary = {}
  for (const backend of backends) {
    summary[backend] = {}
    for (const key of ['loadMs', 'firstMs', 'perSecond']) {
      const values = results.filter(r => r.backend === backend).map(r => r[key]).sort((a, b) => a - b)
      summary[backend][key] = { min: values[0], median: (values[samples / 2 - 1] + values[samples / 2]) / 2, max: values.at(-1) }
    }
  }
  console.log(JSON.stringify({
    cpu: os.cpus()[0].model, cores: os.cpus().length, ram: os.totalmem(),
    release: os.release(), summary, results,
  }, null, 2))
}
