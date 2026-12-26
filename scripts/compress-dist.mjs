// Precompresses compressible dist/ assets to .br and .gz siblings at build
// time, so the static server can serve them with zero runtime CPU. Skips
// already-compressed formats (images, video, woff2).
import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import { join, extname } from 'node:path';
import { availableParallelism } from 'node:os';
import { promisify } from 'node:util';
import { brotliCompress, gzip, constants } from 'node:zlib';

const compressBr = promisify(brotliCompress);
const compressGzip = promisify(gzip);

const DIST = new URL('../dist/', import.meta.url).pathname;
const COMPRESSIBLE = new Set([
  '.html', '.js', '.mjs', '.css', '.svg', '.json', '.xml', '.txt',
  '.wasm', '.ttf', '.map', '.ico',
]);
const MIN_BYTES = 1024;

async function* walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) yield* walk(p);
    else yield p;
  }
}

let files = 0;
let before = 0;
let afterBr = 0;
const pending = [];
for await (const file of walk(DIST)) {
  if (!COMPRESSIBLE.has(extname(file))) continue;
  const { size } = await stat(file);
  if (size < MIN_BYTES) continue;
  pending.push({ file, size });
}

// Start the largest files first to avoid leaving one large Wasm module
// at the end. Bound memory and use at most the default libuv pool size.
pending.sort((a, b) => a.size - b.size);
async function worker() {
  while (pending.length) await compress(pending.pop());
}

async function compress({ file, size }) {
  const data = await readFile(file);
  const br = await compressBr(data, {
    params: {
      [constants.BROTLI_PARAM_QUALITY]: 11,
      [constants.BROTLI_PARAM_SIZE_HINT]: data.length,
    },
  });
  const gz = await compressGzip(data, { level: 9 });
  // Only keep variants that actually save space.
  if (br.length < size) await writeFile(`${file}.br`, br);
  // Preserve gzip artifacts already shipped with a pinned release: their bytes
  // are covered by its manifest, even when this zlib produces another encoding.
  if (gz.length < size) {
    await writeFile(`${file}.gz`, gz, { flag: 'wx' }).catch(error => {
      if (error.code !== 'EEXIST') throw error;
    });
  }
  files++;
  before += size;
  afterBr += Math.min(br.length, size);
}

await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, worker));

console.log(
  `compress-dist: ${files} files, ${(before / 1024).toFixed(0)} KB -> ` +
  `${(afterBr / 1024).toFixed(0)} KB (brotli)`,
);
