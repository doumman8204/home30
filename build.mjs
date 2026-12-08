import { mkdir, readFile, writeFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [html, worker] = await Promise.all([read('./index.html'), read('./worker.mjs')]);
await mkdir(new URL('./dist/server/', import.meta.url), { recursive: true });
await writeFile(new URL('./dist/server/index.js', import.meta.url),
  worker.replace("/* PAGE */ ''", () => JSON.stringify(html)));
