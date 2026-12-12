/**
 * Confluence refuses a second page with the same title in one space. A brief
 * title carries the date, so filing twice on one day would fail. Keep the clean
 * title for the first filing and add the time only when it is already taken.
 */
export async function createWithUniqueTitle(create, title, now = new Date()) {
  try {
    return await create(title);
  } catch (e) {
    if (!/title already exists/i.test(e?.message ?? '')) throw e;
    return create(`${title} (${now.toISOString().slice(11, 19)} UTC)`);
  }
}
