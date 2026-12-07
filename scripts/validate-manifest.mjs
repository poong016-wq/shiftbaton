/**
 * Offline manifest validation.
 *
 * `forge lint` needs an Atlassian login, which makes it useless in CI or on a
 * machine without credentials. The same validator that ships inside the Forge
 * CLI can be called directly: this script runs the FULL validation pass against
 * ./manifest.yml and prints every error with its line.
 *
 *   node scripts/validate-manifest.mjs
 *
 * FULL validation is not a schema check. It also verifies that every referenced
 * file exists — `function` handlers (`src/index.js`, `src/actions.js`), UI
 * `resources` (`src/frontend/*.jsx`), `resource:` assets, and the `rovo:skill`
 * directory — so a green run means the bundle will not fail on a missing path.
 *
 * Resolution order (first hit wins):
 *   1. ./node_modules/@forge/manifest        (devDependency, no login, no CLI)
 *   2. $(npm root -g)/@forge/cli/node_modules/@forge/manifest   (global CLI)
 *   3. ./node_modules/@forge/cli/node_modules/@forge/manifest   (local CLI)
 *
 * Exit codes: 0 valid, 1 invalid manifest, 2 validator not installed.
 */
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';

function candidates() {
  const here = process.cwd();
  const list = [path.join(here, 'node_modules', '@forge', 'manifest')];
  try {
    const npmRoot = execFileSync('npm', ['root', '-g'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    list.push(path.join(npmRoot, '@forge', 'cli', 'node_modules', '@forge', 'manifest'));
  } catch {
    // npm not on PATH: keep going with the local copies.
  }
  list.push(path.join(here, 'node_modules', '@forge', 'cli', 'node_modules', '@forge', 'manifest'));
  return list;
}

function loadValidator() {
  for (const dir of candidates()) {
    if (!existsSync(path.join(dir, 'package.json'))) continue;
    const require = createRequire(path.join(dir, 'package.json'));
    try {
      // @forge/manifest 13.9.1 imports tslib at runtime but does not declare it,
      // so a bare install throws MODULE_NOT_FOUND. Fall back to whatever tslib
      // resolution we can find next to the project.
      return require(dir);
    } catch (e) {
      if (!/tslib/.test(String(e?.message))) {
        console.warn(`Skipping validator at ${dir}: ${e?.message}`);
        continue;
      }
      try {
        const local = createRequire(path.join(process.cwd(), 'package.json'));
        local.resolve('tslib');
        // Register the project's tslib so the validator's require() sees it.
        require(path.join(process.cwd(), 'node_modules', 'tslib', 'tslib.js'));
        return require(dir);
      } catch {
        console.warn(`Skipping validator at ${dir}: needs tslib (npm install tslib)`);
      }
    }
  }
  return null;
}

const manifest = loadValidator();
if (!manifest?.ProcessorBuilder) {
  console.error(
    [
      'Could not load @forge/manifest.',
      'Fix one of:',
      '  npm install                       # installs the devDependency used by this script',
      '  npm install -g @forge/cli@latest   # or use the CLI copy',
    ].join('\n'),
  );
  process.exit(2);
}

const { ProcessorBuilder, ValidationTypes } = manifest;
const result = await ProcessorBuilder.instance().withValidation(ValidationTypes.FULL).build().process();

if (result.success) {
  const { app } = result.manifest ?? {};
  console.log(`manifest.yml is valid (Forge FULL validation)${app?.id ? ` — app ${app.id}` : ''}.`);
  process.exit(0);
}

console.error('manifest.yml has validation errors:');
for (const e of result.errors ?? []) {
  console.error(`  [${e.level}] line ${e.line ?? '?'}: ${e.message}`);
}
process.exit(1);
