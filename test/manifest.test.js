/**
 * Manifest ↔ code wiring.
 *
 * Forge's FULL validator checks that the *files* named in manifest.yml exist.
 * It does not check that those files export the *symbols* the manifest names,
 * nor that the frontend and the Rovo tools call resolvers/actions that exist.
 * Both mistakes only surface at runtime — on the judge's site, mid-demo.
 *
 * This test closes that gap without a Forge runtime or a login:
 *   node --test test/manifest.test.js
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat, access } from 'node:fs/promises';
import path from 'node:path';

// `yaml` is a devDependency. Without `npm install` the manifest cannot be parsed,
// so the wiring checks are skipped rather than reported as failures - the Forge
// FULL validator (scripts/validate-manifest.mjs) still covers the manifest itself.
let parse = null;
try {
  ({ parse } = await import('yaml'));
} catch {
  parse = null;
}
const skip = parse ? false : 'yaml is not installed - run npm install to enable the wiring checks';

const ROOT = path.resolve(import.meta.dirname, '..');
const read = (p) => readFile(path.join(ROOT, p), 'utf8');
const manifest = parse ? parse(await read('manifest.yml')) : { modules: {}, resources: [], permissions: {} };
const modules = manifest.modules ?? {};

/** All exported names in a source file, from its `export` statements. */
function exportedNames(source) {
  const names = new Set();
  for (const m of source.matchAll(/export\s+(?:async\s+)?function\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of source.matchAll(/export\s+(?:const|let|var)\s+([A-Za-z0-9_$]+)/g)) names.add(m[1]);
  for (const m of source.matchAll(/export\s*\{([^}]+)\}/g)) {
    for (const part of m[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop()?.trim();
      if (name) names.add(name);
    }
  }
  if (/export\s+default\b/.test(source)) names.add('default');
  return names;
}

const moduleFile = (name) => (name.startsWith('src/') ? name : `src/${name}.js`);

test('every function handler names a file that exports it', { skip }, async () => {
  const functions = modules.function ?? [];
  assert.ok(functions.length >= 5, 'expected the resolver + 4 action functions');

  for (const fn of functions) {
    const [file, ...rest] = String(fn.handler).split('.');
    const symbol = rest.join('.') || 'default';
    const filePath = moduleFile(file);
    const source = await read(filePath);
    const names = exportedNames(source);
    assert.ok(
      names.has(symbol),
      `${filePath} does not export "${symbol}" (declared by function "${fn.key}") — names found: ${[...names].join(', ')}`,
    );
  }
});

test('every action points at a declared function, and the module set is what the description claims', { skip }, () => {
  const functionKeys = new Set((modules.function ?? []).map((f) => f.key));
  const actions = modules.action ?? [];
  assert.ok(actions.length >= 4, 'expected 4 Rovo/MCP actions');

  for (const action of actions) {
    assert.ok(functionKeys.has(action.function), `action "${action.key}" points at missing function "${action.function}"`);
    assert.ok(['GET', 'CREATE', 'UPDATE', 'DELETE'].includes(action.actionVerb), `action "${action.key}" has an invalid actionVerb`);
  }
});

test('Rovo agent and MCP tools only expose declared actions', { skip }, () => {
  const actionKeys = new Set((modules.action ?? []).map((a) => a.key));
  const agent = (modules['rovo:agent'] ?? [])[0];
  const mcp = (modules['rovo:mcp'] ?? [])[0];

  assert.ok(agent, 'rovo:agent module is missing');
  assert.ok(mcp, 'rovo:mcp module is missing — the Atlassian MCP bonus entry depends on it');
  assert.ok(mcp.tools.length >= 3, 'the MCP bonus needs at least 3 tools');

  for (const key of [...agent.actions, ...mcp.tools]) {
    assert.ok(actionKeys.has(key), `agent/MCP references undeclared action "${key}"`);
  }
  assert.ok(agent.skills?.length, 'the agent should declare the reusable skill');
});

test('the skill folder has a SKILL.md whose tool dependencies exist', { skip }, async () => {
  for (const skill of modules['rovo:skill'] ?? []) {
    const dir = skill.source?.dir ?? '';
    await access(path.join(ROOT, dir, 'SKILL.md'));
    const body = await read(path.join(dir, 'SKILL.md'));
    const frontmatter = /^---\s*\n([\s\S]*?)\n---/.exec(body)?.[1] ?? '';
    assert.match(frontmatter, /^name:/m, `${dir}/SKILL.md needs YAML frontmatter with a name`);
    assert.match(frontmatter, /^description:/m, `${dir}/SKILL.md needs a description`);

    const actionKeys = new Set((modules.action ?? []).map((a) => a.key));
    for (const tool of skill.dependencies?.tools ?? []) {
      assert.ok(actionKeys.has(tool), `skill "${skill.key}" depends on undeclared action "${tool}"`);
    }
  }
});

test('resources exist and the agent prompt resolves through a declared resource key', { skip }, async () => {
  const byKey = new Map((manifest.resources ?? []).map((r) => [r.key, r.path]));
  const assetKeys = new Set(
    [...JSON.stringify(manifest).matchAll(/resource:([A-Za-z0-9_-]+);/g)].map((m) => m[1]),
  );
  for (const [key, p] of byKey) {
    const info = await stat(path.join(ROOT, p));
    // UI Kit resources point at a bundle entry file; asset resources (prompts,
    // icons) legitimately point at a directory that `resource:<key>;<path>` reads into.
    assert.ok(
      info.isFile() || (info.isDirectory() && assetKeys.has(key)),
      `resource "${key}" -> ${p} is neither a file nor an asset directory`,
    );
  }

  const prompt = (modules['rovo:agent'] ?? [])[0]?.prompt ?? '';
  const m = /^resource:([^;]+);(.+)$/.exec(prompt);
  assert.ok(m, `agent prompt should be "resource:<key>;<path>", got "${prompt}"`);
  const [, key, relative] = m;
  assert.ok(byKey.has(key), `agent prompt uses resource key "${key}" which is not declared under resources:`);
  await access(path.join(ROOT, byKey.get(key), relative));
});

test('every invoked resolver is defined, and the issue panel is in the manifest', { skip }, async () => {
  const resolvers = await read('src/resolvers.js');
  const defined = new Set([...resolvers.matchAll(/resolver\.define\(\s*'([^']+)'/g)].map((m) => m[1]));
  assert.ok(defined.size >= 6, 'expected the board/issue/settings resolvers');

  const frontends = (manifest.resources ?? []).filter((r) => r.path?.endsWith('.jsx'));
  assert.ok(frontends.length >= 2, 'expected the board and the issue panel');

  const invoked = new Set();
  for (const frontend of frontends) {
    const source = await read(frontend.path);
    for (const m of source.matchAll(/invoke\(\s*'([^']+)'/g)) invoked.add(m[1]);
  }
  // Board: load/brief/fileBrief. Panel: continuity/markCarryover. The settings
  // resolvers are reserved for the settings page (milestone day 8).
  assert.ok(invoked.size >= 5, 'expected the frontend to call the resolvers');
  for (const key of invoked) {
    assert.ok(defined.has(key), `frontend invokes "${key}" but src/resolvers.js never defines it`);
  }
});

test('scopes cover every API the code calls', { skip }, async () => {
  const scopes = new Set(manifest.permissions?.scopes ?? []);
  const needed = {
    'read:jira-work': 'JQL search and issue reads',
    'write:jira-work': 'markCarryover label + comment',
    'read:page:confluence': 'standard work lookup',
    'write:page:confluence': 'filing the brief',
    'read:space:confluence': 'space key -> id',
    'read:graph:issue:jira': 'Teamwork Graph queue',
    'storage:app': 'per-site settings',
  };
  for (const [scope, why] of Object.entries(needed)) {
    assert.ok(scopes.has(scope), `manifest is missing scope ${scope} (${why})`);
  }

  // The graph scopes must be present exactly when the code calls the graph.
  const twg = await read('src/twg/client.js');
  if (twg.includes('requestTeamworkGraph')) {
    assert.ok([...scopes].some((s) => s.startsWith('read:graph:')), 'code calls the Teamwork Graph but no read:graph:* scope is declared');
  }
});

test('the app id is still the register placeholder or a real ARI', { skip }, () => {
  const id = String(manifest.app?.id ?? '');
  assert.match(id, /^ari:cloud:ecosystem::app\/[0-9a-f-]{36}$/, 'app.id must be an ARI; forge register writes it');
});
