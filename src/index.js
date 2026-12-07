/**
 * Entry point referenced by `function: - key: resolver / handler: index.handler`.
 * UI Kit resolvers live in resolvers.js; Rovo actions live in actions.js and are
 * wired to their own function modules in manifest.yml.
 */
export { handler } from './resolvers.js';
