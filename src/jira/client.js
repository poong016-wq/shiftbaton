/**
 * Jira REST access.
 *
 * Two details that bite Forge apps written from old tutorials:
 *  1. `/rest/api/3/search` has been removed from Jira Cloud. The live endpoint is
 *     `/rest/api/3/search/jql` and it paginates with `nextPageToken`, not `startAt`.
 *  2. The app acts as the user (`asUser`), so the board only shows what the shift
 *     leader can already see. That is also what makes the Teamwork Graph results
 *     match the Jira results.
 */
import api, { route } from '@forge/api';

const FIELDS = ['summary', 'status', 'assignee', 'labels', 'priority', 'created', 'updated', 'comment'];

function assertProjectKey(projectKey) {
  if (!/^[A-Z][A-Z0-9_]{1,9}$/i.test(String(projectKey ?? ''))) {
    throw new Error(`Invalid project key: ${projectKey}`);
  }
  return String(projectKey).toUpperCase();
}

async function readJson(res, what) {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${what} failed: ${res.status} ${text.slice(0, 300)}`);
  }
  return res.json();
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * JQL search with a short retry on an empty answer. On young sites the
 * /search/jql index is eventually consistent and can answer "no issues" for a
 * query that matches a second later (seen on our dev site, 2026-12-08). An empty
 * result is cheap to re-ask, so we try up to eight times before believing it.
 */
export async function searchJql(jql, opts = {}) {
  let issues = [];
  for (let attempt = 0; attempt < 8; attempt++) {
    issues = await searchJqlOnce(jql, opts);
    if (issues.length > 0) return issues;
    await sleep(250);
  }
  return issues;
}

/** One JQL search pass, paging until `maxResults` is reached. */
async function searchJqlOnce(jql, { maxResults = 100, fields = FIELDS } = {}) {
  const issues = [];
  let nextPageToken;
  do {
    const res = await api.asUser().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jql,
        fields,
        maxResults: Math.min(100, maxResults - issues.length),
        ...(nextPageToken ? { nextPageToken } : {}),
      }),
    });
    const body = await readJson(res, 'JQL search');
    issues.push(...(body.issues ?? []));
    nextPageToken = body.nextPageToken;
  } while (nextPageToken && issues.length < maxResults);
  return issues;
}

export async function getIssue(issueKey) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,status,assignee,labels,priority,created,updated,comment`, {
    headers: { Accept: 'application/json' },
  });
  return readJson(res, `getIssue ${issueKey}`);
}

/** Add labels without dropping the ones already on the issue. */
export async function addLabels(issueKey, labels) {
  const issue = await getIssue(issueKey);
  const existing = issue.fields?.labels ?? [];
  const merged = [...new Set([...existing, ...labels])];
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}`, {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ fields: { labels: merged } }),
  });
  if (!res.ok) throw new Error(`addLabels failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return merged;
}

export async function addComment(issueKey, text) {
  const body = {
    body: {
      type: 'doc',
      version: 1,
      content: [{ type: 'paragraph', content: [{ type: 'text', text }] }],
    },
  };
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/comment`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return readJson(res, `addComment ${issueKey}`);
}

export async function assignTo(issueKey, accountId) {
  const res = await api.asUser().requestJira(route`/rest/api/3/issue/${issueKey}/assignee`, {
    method: 'PUT',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ accountId }),
  });
  if (!res.ok) throw new Error(`assign failed: ${res.status} ${(await res.text()).slice(0, 300)}`);
}

/** Open work on one line, oldest update first. */
export function jqlForLine(projectKey, line) {
  const project = assertProjectKey(projectKey);
  const lineTag = String(line).startsWith('line-') ? String(line) : `line-${line}`;
  return `project = "${project}" AND labels = "${lineTag}" AND statusCategory != Done ORDER BY updated ASC`;
}

/** Closed work with the same machine/fault labels inside the repeat window. */
export function jqlForRepeats(projectKey, machine, fault, windowDays = 7) {
  const project = assertProjectKey(projectKey);
  const clauses = [];
  if (machine) clauses.push(`labels = "machine-${machine}"`);
  if (fault) clauses.push(`labels = "fault-${fault}"`);
  if (!clauses.length) return null;
  return `project = "${project}" AND ${clauses.join(' AND ')} AND statusCategory = Done AND resolutiondate >= -${Number(windowDays)}d ORDER BY resolutiondate DESC`;
}

/** Text search for the same fault on the issue panel. */
export function jqlForSimilar(issue) {
  const project = assertProjectKey(issue.projectKey ?? issue.key?.split('-')[0]);
  const clauses = [`project = "${project}"`, `key != "${issue.key}"`];
  if (issue.tags?.machine) clauses.push(`labels = "machine-${issue.tags.machine}"`);
  if (issue.tags?.fault) clauses.push(`labels = "fault-${issue.tags.fault}"`);
  return `${clauses.join(' AND ')} ORDER BY created DESC`;
}
