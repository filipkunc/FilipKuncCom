// Run from the example root on either system. Only edit disposable copies.
const { execFileSync } = require('node:child_process')
const { cpSync, mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { hash } = require('node:crypto')
const { performance } = require('node:perf_hooks')
const os = require('node:os')
const assert = require('node:assert/strict')
const cross = process.platform === 'linux'
const target = 'x86_64-pc-windows-msvc'
const cli = resolve('node_modules/@napi-rs/cli/dist/cli.js')
const rows = []
mkdirSync('out', { recursive: true })

// #region clock
function build(cwd) {
  const args = [cli, 'build', '--platform', '--release', '--target', target]
  if (cross) args.push('--cross-compile')
  const env = {
    ...process.env,
    CARGO_NET_OFFLINE: 'true',
    CARGO_TARGET_DIR: join(cwd, 'target'),
    CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_RUSTFLAGS: '-C target-feature=+crt-static',
  }
  const start = performance.now()
  execFileSync(process.execPath, args, { cwd, env, stdio: 'inherit' })
  return (performance.now() - start) / 1000
}
// #endregion

for (let i = 0; i < 3; i++) {
  const cwd = mkdtempSync(resolve('out/trial-'))
  try {
    for (const file of ['Cargo.toml', 'Cargo.lock', 'build.rs', 'src', 'package.json']) {
      cpSync(file, join(cwd, file), { recursive: true })
    }
    const rust = join(cwd, 'src/lib.rs')
    const addon = join(cwd, 'probe.win32-x64-msvc.node')
    const original = readFileSync(rust, 'utf8')
    const clean = build(cwd)
    const before = hash('sha256', readFileSync(addon))
    writeFileSync(rust, original.replace("'hit'", "'edited'"))
    const edit = build(cwd)
    const after = hash('sha256', readFileSync(addon))
    assert.notEqual(before, after)
    if (!cross) {
      // Each DLL gets its own process so Windows releases the file.
      execFileSync(process.execPath, ['-e', `
        const { instrument } = require('./index.js')
        const code = instrument('export function handler() {return 42}')
        import('data:text/javascript,' + encodeURIComponent(code)).then(mod =>
          require('node:assert/strict').deepEqual(mod.handler(), ['edited', 42]))
      `], { cwd, stdio: 'inherit' })
    }
    rows.push({ clean, edit, before, after })
    console.log(rows.at(-1))
  } finally {
    rmSync(cwd, { recursive: true, force: true, maxRetries: 3 })
  }
}
writeFileSync('build-' + process.platform + '.json', JSON.stringify({
  platform: process.platform, cores: os.cpus().length, node: process.version,
  jobs: process.env.CARGO_BUILD_JOBS || 'default',
  msvc: process.env.VCToolsVersion,
  sdk: process.env.WindowsSDKVersion,
  linker: process.env.CARGO_TARGET_X86_64_PC_WINDOWS_MSVC_LINKER,
  rust: execFileSync('rustc', ['-V'], { encoding: 'utf8' }).trim(), rows,
}, null, 2) + '\n')
