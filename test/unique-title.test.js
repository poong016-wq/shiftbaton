import test from 'node:test';
import assert from 'node:assert/strict';
import { createWithUniqueTitle } from '../src/domain/unique-title.js';

const NOW = new Date('2026-12-12T10:16:05Z');

test('first filing keeps the clean title', async () => {
  const page = await createWithUniqueTitle(async (title) => ({ title }), 'Brief', NOW);
  assert.equal(page.title, 'Brief');
});

test('a taken title is retried with the time', async () => {
  const create = async (title) => {
    if (title === 'Brief') throw new Error('create page failed: 400 A page with this title already exists');
    return { title };
  };
  const page = await createWithUniqueTitle(create, 'Brief', NOW);
  assert.equal(page.title, 'Brief (10:16:05 UTC)');
});

test('other errors are not retried', async () => {
  let calls = 0;
  const create = async () => { calls += 1; throw new Error('create page failed: 403'); };
  await assert.rejects(createWithUniqueTitle(create, 'Brief', NOW), /403/);
  assert.equal(calls, 1);
});
