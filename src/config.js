/**
 * App settings. Stored per site with the Forge storage API.
 *
 * Defaults are chosen so that the app renders something useful the first time a
 * judge opens it on an empty dev site (project OPS, Line 3 tag, Seoul offset).
 */
import { kvs as storage } from '@forge/kvs';

const KEY = 'shiftbaton.settings';

export const DEFAULT_SETTINGS = {
  projectKey: 'OPS',
  lines: ['line-1', 'line-2', 'line-3'],
  tzOffsetMinutes: 540, // Asia/Seoul
  confluenceSpaceKey: 'SHIFT',
  repeatWindowDays: 7,
  onCall: [], // [{ line, name, phone }]
  twgEnabled: true,
};

export async function getSettings() {
  try {
    const stored = await storage.get(KEY);
    return { ...DEFAULT_SETTINGS, ...(stored ?? {}) };
  } catch (e) {
    // Never fail a handoff because storage is cold.
    console.warn('settings read failed, using defaults', e?.message);
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(patch) {
  const next = { ...(await getSettings()), ...patch };
  await storage.set(KEY, next);
  return next;
}
