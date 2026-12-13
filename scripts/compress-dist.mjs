import { readdir, readFile, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { gzip, brotliCompress } from 'node:zlib';

const gzipAsync = promisify(gzip);
const brAsync = promisify(brotliCompress);
const root = path.resolve('client/dist');
const ok = new Set(['.js', '.css', '.html', '.svg', '.json', '.txt', '.wasm']);

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(full)));
    else files.push(full);
  }
  return files;
}

const files = await walk(root);
let count = 0;
for (const file of files) {
  const ext = path.extname(file);
  if (!ok.has(ext)) continue;
  const info = await stat(file);
  if (info.size < 64) continue;
  const buf = await readFile(file);
  await writeFile(file + '.gz', await gzipAsync(buf, { level: 9 }));
  await writeFile(file + '.br', await brAsync(buf));
  count += 1;
}
console.log(`precompressed ${count} files in client/dist`);
