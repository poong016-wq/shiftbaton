/**
 * Confluence Cloud v2 REST: resolve a space key to its id, then create the
 * shift-log page. The body is Confluence storage format (XHTML), produced by
 * `renderStorage` in src/domain/brief.js.
 */
import api, { route } from '@forge/api';

async function readJson(res, what) {
  if (!res.ok) throw new Error(`${what} failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

export async function spaceIdForKey(spaceKey) {
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}&limit=1`, {
    headers: { Accept: 'application/json' },
  });
  const body = await readJson(res, `space lookup ${spaceKey}`);
  const space = body?.results?.[0];
  if (!space) throw new Error(`Confluence space "${spaceKey}" not found or not visible to this user`);
  return space.id;
}

export async function createPage({ spaceId, title, storageValue, parentId }) {
  const payload = {
    spaceId,
    status: 'current',
    title: title.slice(0, 250),
    body: { representation: 'storage', value: storageValue },
    ...(parentId ? { parentId } : {}),
  };
  const res = await api.asUser().requestConfluence(route`/wiki/api/v2/pages`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const page = await readJson(res, 'create page');
  return { pageId: page.id, title: page.title, url: page._links?.webui ? `${page._links.base ?? ''}${page._links.webui}` : null };
}
