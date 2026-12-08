// Bundle a TS entry with esbuild (already a dependency of the Angular build) and run it in Node.
import { build } from 'esbuild';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [entry, ...args] = process.argv.slice(2);
const out = join(mkdtempSync(join(tmpdir(), 'cgj-')), 'run.mjs');
const res = await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', write: false, logLevel: 'error' });
writeFileSync(out, res.outputFiles[0].text);
process.argv = [process.argv[0], out, ...args];
await import(pathToFileURL(out).href);
