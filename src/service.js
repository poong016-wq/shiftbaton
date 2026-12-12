/**
 * Use cases shared by the UI resolvers and the Rovo/MCP actions.
 *
 * Keeping them here means the agent, the MCP tool and the button on the board
 * run the same code path - a judge who calls the agent and then presses the
 * button sees consistent output, which is the point of the bonus categories.
 */
import { getSettings } from './config.js';
import { searchJql, getIssue, addLabels, addComment, jqlForLine, jqlForSimilar } from './jira/client.js';
import { normalizeIssue, computeRisk, parseTags, recurrenceKey, firstLine } from './domain/risk.js';
import { buildHandoffReport, renderMarkdown, renderStorage, collectRecurring } from './domain/brief.js';
import { resolveShift, shiftAt, nextShift, DEFAULT_SHIFTS } from './domain/shift.js';
import * as twg from './twg/client.js';
import { spaceIdForKey, createPage } from './confluence/client.js';
import { createWithUniqueTitle } from './domain/unique-title.js';

const FIELDS = ['summary', 'status', 'assignee', 'labels', 'priority', 'created', 'updated', 'comment'];

function lineTag(line) {
  const raw = String(line ?? '').trim();
  return raw.startsWith('line-') ? raw : `line-${raw}`;
}

/** Rank open work on one line. Two JQL calls: open items + closed repeats. */
export async function rankLine({ projectKey, line, now = new Date(), settings }) {
  const s = settings ?? (await getSettings());
  const project = projectKey ?? s.projectKey;
  const tag = lineTag(line ?? s.lines?.[2] ?? 'line-3');

  const openRaw = await searchJql(jqlForLine(project, tag), { fields: FIELDS, maxResults: 100 });
  const open = openRaw.map((i) => normalizeIssue(i, { now }));

  const repeatJql = `project = "${project}" AND labels = "${tag}" AND statusCategory = Done AND resolutiondate >= -${s.repeatWindowDays}d ORDER BY resolutiondate DESC`;
  let closed = [];
  try {
    const closedRaw = await searchJql(repeatJql, { fields: ['summary', 'labels', 'resolutiondate', 'status'], maxResults: 100 });
    closed = closedRaw.map((i) => normalizeIssue(i, { now }));
  } catch (e) {
    // Repeat counts are a signal, not a requirement: a failed second query must not
    // stop the handoff brief from being produced.
    console.warn('repeat query failed', e?.message);
  }

  const closedCounts = new Map();
  for (const c of closed) {
    const k = recurrenceKey(c);
    closedCounts.set(k, (closedCounts.get(k) ?? 0) + 1);
  }

  const ranked = open.map((issue) => ({
    issue,
    risk: computeRisk(issue, {
      now,
      repeatCount: closedCounts.get(recurrenceKey(issue)) ?? 0,
    }),
  }));

  const recurring = collectRecurring(
    [...ranked, ...closed.map((c) => ({ issue: c, risk: { level: 'P4' } }))],
    s.repeatWindowDays,
  );

  return { project, line: tag, ranked, recurring, closedCount: closed.length };
}

/** Everything the board needs in one round trip. */
export async function loadBoard({ projectKey, line, shiftId } = {}, { accountId, cloudId } = {}) {
  const settings = await getSettings();
  const now = new Date();
  const current = shiftAt(now, DEFAULT_SHIFTS, settings.tzOffsetMinutes);
  const from = resolveShift(shiftId, DEFAULT_SHIFTS) ?? current;
  const to = nextShift(from, DEFAULT_SHIFTS);

  const { project, ranked, recurring } = await rankLine({ projectKey: projectKey ?? settings.projectKey, line: line ?? settings.lines?.[2], now, settings });

  const graph = settings.twgEnabled && accountId
    ? await twg.probe(accountId)
    : { ok: false, error: 'Teamwork Graph is switched off in settings' };

  return {
    settings,
    now: now.toISOString(),
    project,
    line: lineTag(line ?? settings.lines?.[2]),
    fromShift: from,
    toShift: to,
    counts: ranked.reduce((acc, r) => ({ ...acc, [r.risk.level]: (acc[r.risk.level] ?? 0) + 1 }), { total: ranked.length }),
    rows: ranked
      .map(({ issue, risk }) => ({
        key: issue.key,
        summary: issue.summary,
        url: issue.url,
        level: risk.level,
        score: risk.score,
        status: issue.status,
        assignee: issue.assignee?.displayName ?? null,
        ageHours: issue.ageHours,
        machine: issue.tags?.machine ?? null,
        fault: issue.tags?.fault ?? null,
        reasons: risk.reasons,
      }))
      .sort((a, b) => ({ P1: 0, P2: 1, P3: 2, P4: 3 }[a.level] - { P1: 0, P2: 1, P3: 2, P4: 3 }[b.level] || b.score - a.score)),
    recurring,
    graph,
    hint: graph.ok && graph.empty
      ? 'Teamwork Graph is connected but returned no items - check that the site admin granted the graph scopes.'
      : null,
  };
}

export async function buildBrief({ projectKey, line, shiftId, generatedBy = 'ShiftBaton' } = {}) {
  const settings = await getSettings();
  const now = new Date();
  const from = resolveShift(shiftId, DEFAULT_SHIFTS) ?? shiftAt(now, DEFAULT_SHIFTS, settings.tzOffsetMinutes);
  const to = nextShift(from, DEFAULT_SHIFTS);
  const { project, ranked, recurring } = await rankLine({ projectKey, line, now, settings });

  const report = buildHandoffReport({
    projectKey: project,
    line: lineTag(line ?? settings.lines?.[2]),
    fromShift: from,
    toShift: to,
    ranked,
    recurring,
    now,
    generatedBy,
  });

  return { report, markdown: renderMarkdown(report), storage: renderStorage(report) };
}

/** Prior occurrences of the same machine/fault, plus how they were resolved. */
export async function similarFaults({ issueKey }) {
  const raw = await getIssue(issueKey);
  const now = new Date();
  const issue = normalizeIssue(raw, { now });
  const projectKey = issueKey.split('-')[0];
  issue.projectKey = projectKey;

  const similarRaw = await searchJql(jqlForSimilar(issue), { fields: FIELDS, maxResults: 10 });
  const similar = similarRaw.map((i) => normalizeIssue(i, { now }));

  const resolved = similar.filter((s) => s.statusCategory === 'done');
  const durations = resolved
    .map((s) => (s.updated.getTime() - s.created.getTime()) / 3_600_000)
    .filter((h) => Number.isFinite(h) && h > 0)
    .sort((a, b) => a - b);
  const medianHours = durations.length ? Math.round(durations[Math.floor(durations.length / 2)]) : null;

  return {
    issue: { key: issue.key, summary: issue.summary, machine: issue.tags.machine, fault: issue.tags.fault, labels: issue.labels },
    similar: similar.slice(0, 5).map((s) => ({
      key: s.key,
      summary: s.summary,
      status: s.status,
      resolution: s.lastComment?.body ?? null,
      ageHours: s.ageHours,
    })),
    resolvedCount: resolved.length,
    medianHours,
    standardWork: standardWorkHint(issue.tags),
  };
}

/** Hand one item to the next shift: label + comment. Nothing else is changed. */
export async function markCarryover({ issueKey, note, shiftId } = {}) {
  const settings = await getSettings();
  const now = new Date();
  const from = resolveShift(shiftId, DEFAULT_SHIFTS) ?? shiftAt(now, DEFAULT_SHIFTS, settings.tzOffsetMinutes);
  const to = nextShift(from, DEFAULT_SHIFTS);

  const labels = await addLabels(issueKey, ['carryover', `handoff-${to.id.toLowerCase()}`]);
  const comment = [
    `Handed over to the ${to.name} (${to.id}) shift by ShiftBaton.`,
    note ? `Next action: ${note}` : 'Next action: not stated - the incoming shift leader must set one.',
    `Reasons: see the Shift Board brief for ${now.toISOString().slice(0, 10)}.`,
  ].join(' ');
  await addComment(issueKey, comment);

  return { issueKey, labels, comment, toShift: to };
}

/** File the brief as a page in the plant's shift-log space. */
export async function fileBrief({ projectKey, line, shiftId } = {}) {
  const settings = await getSettings();
  const { report, storage } = await buildBrief({ projectKey, line, shiftId, generatedBy: 'ShiftBaton' });
  const spaceId = await spaceIdForKey(settings.confluenceSpaceKey);
  const page = await createWithUniqueTitle(
    (title) => createPage({ spaceId, title, storageValue: storage }),
    report.title,
  );
  return { report, page };
}

/** One line the panel shows under the history: what to look up, and why. */
export function standardWorkHint(tags = {}) {
  const terms = [tags.machine, tags.fault].filter(Boolean).join(' ').trim();
  return terms
    ? `Search Confluence for "standard work ${terms}" before the incoming shift re-diagnoses this.`
    : 'No machine or fault tag on this issue, so standard work cannot be matched. Add machine-* and fault-* labels.';
}

export { firstLine, parseTags };
