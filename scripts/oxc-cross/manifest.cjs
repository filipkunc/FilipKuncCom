const { readdirSync, readFileSync, statSync } = require('node:fs')
const { hash } = require('node:crypto')
const manifest = { node: process.version }
for (const dir of ['linux', 'win32', 'wasi']) {
  const files = readdirSync(dir, { recursive: true })
  const artifact = files.find(file => /\.(node|wasm)$/.test(file))
  const sha256 = hash('sha256', readFileSync(dir + '/' + artifact))
  const bytes = files.reduce((total, file) => {
    const stat = statSync(dir + '/' + file)
    return total + (stat.isFile() ? stat.size : 0)
  }, 0)
  manifest[dir] = { artifact, sha256, bytes }
}
console.log(JSON.stringify(manifest, null, 2))
