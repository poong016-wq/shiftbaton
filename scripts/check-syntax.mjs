/**
 * Parse every source file the Forge bundler will touch.
 *
 * `forge deploy` bundles src/frontend/*.jsx and the backend modules with
 * esbuild; a syntax error or a JSX typo therefore only shows up at deploy time,
 * after a login and a 2-minute upload. This script runs the same parser locally:
 *
 *   node scripts/check-syntax.mjs
 *
 * It does not resolve imports (the Forge runtime supplies @forge/* and the
 * @forge/react component set), so it catches syntax — not missing exports.
 * Export/import wiring is covered by test/manifest.test.js.
 */
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import process from 'node:process';
import { createRequire } from 'node:module';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'src');

async function walk(dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...(await walk(full)));
    else if (/\.(js|jsx|mjs)$/.test(entry.name)) out.push(full);
  }
  return out;
}

let esbuild;
try {
  const require = createRequire(path.join(ROOT, 'package.json'));
  esbuild = require('esbuild');
} catch {
  console.error('Could not load esbuild. Run: npm install');
  process.exit(2);
}

const files = (await walk(SRC)).sort();
const failures = [];

for (const file of files) {
  try {
    await esbuild.transform(await (await import('node:fs/promises')).readFile(file, 'utf8'), {
      loader: file.endsWith('.jsx') ? 'jsx' : 'js',
      jsx: 'transform',
      sourcefile: path.relative(ROOT, file),
      logLevel: 'silent',
    });
  } catch (e) {
    failures.push({ file: path.relative(ROOT, file), message: e?.message ?? String(e) });
  }
}

if (failures.length) {
  console.error(`${failures.length} file(s) do not parse:`);
  for (const f of failures) console.error(`  ${f.file}\n    ${f.message}`);
  process.exit(1);
}

console.log(`syntax ok — ${files.length} source file(s) parsed (js/jsx).`);
