/**
 * Rovo agent actions and MCP tools.
 *
 * Every handler receives the Forge action payload: the declared inputs are on
 * the top level, plus a `context` object (cloudId, moduleKey, and - when the
 * agent was invoked from an issue - jira.issueKey). The return value goes back
 * to the agent as text, so each one returns a compact, self-contained answer:
 * the agent may quote it, so numbers and issue keys must be the real ones.
 *
 * 5 MB is the hard ceiling on an action payload, so every answer is trimmed.
 */
import { buildBrief, similarFaults, markCarryover as markCarryoverUseCase, fileBrief, loadBoard } from './service.js';

const MAX_CHARS = 6000;

function trim(text) {
  const t = String(text ?? '');
  return t.length <= MAX_CHARS ? t : `${t.slice(0, MAX_CHARS)}\n…(trimmed - ask for one line at a time)`;
}

function issueKeyFrom(payload) {
  return payload?.issueKey ?? payload?.context?.jira?.issueKey ?? null;
}

export async function getShiftBrief(payload) {
  const { projectKey, line, shift } = payload ?? {};
  if (!projectKey || !line) {
    return 'I need a project key and a production line (for example projectKey=OPS, line=line-3).';
  }
  const { markdown } = await buildBrief({ projectKey, line, shiftId: shift, generatedBy: 'Rovo agent' });
  return trim(markdown);
}

export async function findSimilarFaults(payload) {
  const issueKey = issueKeyFrom(payload);
  if (!issueKey) {
    return 'Tell me the issue key first (for example OPS-142), or open the issue and ask again.';
  }
  const result = await similarFaults({ issueKey });
  const lines = [
    `${result.issue.key} — machine ${result.issue.machine ?? 'untagged'}, fault ${result.issue.fault ?? 'untagged'}.`,
    result.resolvedCount
      ? `${result.resolvedCount} earlier item(s) with the same machine+fault are closed; median time to resolve ${result.medianHours}h.`
      : 'No earlier closed item with the same machine+fault labels.',
  ];
  for (const s of result.similar) {
    lines.push(`- ${s.key} ${s.summary} — ${s.status}${s.resolution ? `; last note: ${s.resolution}` : ''}`);
  }
  lines.push(`Standard work: ${result.standardWork}`);
  return trim(lines.join('\n'));
}

export async function markCarryover(payload) {
  const issueKey = issueKeyFrom(payload);
  if (!issueKey) return 'Tell me which issue to hand over (for example OPS-142).';
  const result = await markCarryoverUseCase({ issueKey, note: payload?.note, shiftId: payload?.shift });
  return trim(
    `${issueKey} is now carry-over to the ${result.toShift.name} (${result.toShift.id}) shift.\n` +
      `Labels: ${result.labels.join(', ')}\n` +
      `Comment posted: ${result.comment}`,
  );
}

export async function draftHandoffPage(payload) {
  const { projectKey, line, shift } = payload ?? {};
  if (!projectKey || !line) return 'I need a project key and a production line to file the brief.';
  const { page, report } = await fileBrief({ projectKey, line, shiftId: shift });
  return trim(`Filed "${report.title}" in Confluence.\n${page.url ?? `page id ${page.pageId}`}\n${report.counts.total} item(s) carried.`);
}

/** Used by the board's "graph status" footnote; not exposed as a tool. */
export async function graphStatus(payload, context) {
  return loadBoard(payload ?? {}, { accountId: context?.accountId, cloudId: context?.cloudId });
}
