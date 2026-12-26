const { instrument } = require('./probe.win32-x64-msvc.node')

const source = 'export function handler() { return 42 }'
const code = instrument(source)
console.log(process.platform, process.arch, process.version)

import('data:text/javascript,' + encodeURIComponent(code)).then(module => {
  console.log(module.handler())
})
