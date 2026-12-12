/**
 * UI resolvers — the only bridge between the React frontend and the backend.
 * Each one maps 1:1 to `invoke('...')` calls in src/frontend/*.
 */
import * as ResolverModule from '@forge/resolver';

// package.json has "type": "module", so the bundler hands us the CJS namespace
// object; unwrap to the actual Resolver class.
const Resolver =
  [ResolverModule.default?.default, ResolverModule.default, ResolverModule].find(
    (c) => typeof c === 'function',
  );
import { loadBoard, buildBrief, similarFaults, markCarryover } from './service.js';
import { fileBrief } from './service.js';
import { getSettings, saveSettings } from './config.js';

const resolver = new Resolver();

resolver.define('board.load', async (req) => {
  const ctx = req.context ?? {};
  return loadBoard(req.payload ?? {}, { accountId: ctx.accountId, cloudId: ctx.cloudId });
});

resolver.define('board.brief', async (req) => {
  const { report, markdown } = await buildBrief(req.payload ?? {});
  return { report, markdown };
});

resolver.define('board.fileBrief', async (req) => fileBrief(req.payload ?? {}));

resolver.define('issue.continuity', async (req) => similarFaults(req.payload ?? {}));

resolver.define('issue.markCarryover', async (req) => markCarryover(req.payload ?? {}));

resolver.define('settings.get', async () => getSettings());

resolver.define('settings.save', async (req) => saveSettings(req.payload ?? {}));

export const handler = resolver.getDefinitions();
