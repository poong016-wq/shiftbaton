/**
 * Teamwork Graph access (Forge Preview).
 *
 * Why a graph call at all, when JQL already answers "what is open on line-3"?
 * Because the handoff question is not about one project. It is "what did the
 * outgoing shift touch, and what is connected to it" - work items the shift
 * leader is on, and the discussion attached to them. The graph gives that
 * cross-project, permission-filtered view; JQL cannot.
 *
 * Ground rules that shaped this file (from the Teamwork Graph docs, 2026-12):
 *  - Raw cypherQuery is unavailable to new apps; use curated queries.
 *  - A missing scope does NOT error: the query succeeds and returns nothing.
 *    So "empty" must never be reported to a user as "there is nothing here".
 *  - Every call runs as the current user, so results are filtered twice
 *    (scopes, then the user's own permissions).
 *
 * `probe()` exists for the install experience: the board shows an honest
 * "graph unavailable" state instead of an empty list when the site admin has
 * not granted the graph scopes yet.
 */
import * as forgeApi from '@forge/api';

// ESM/CJS interop: take whichever object actually carries asUser().
const api = typeof forgeApi.default?.asUser === 'function' ? forgeApi.default : forgeApi;

export function userAri(accountId) {
  if (!accountId) throw new Error('accountId is required to build a user ARI');
  return `ari:cloud:identity::user/${accountId}`;
}

/**
 * Work item ARI. The graph's `id` is an ARI while Jira's numeric issue id is
 * exposed separately as `issueId`, so a work item ARI needs the cloud id.
 * VERIFY ON DAY 1 against the GraphiQL playground (see README "Day-1 spikes");
 * if the format differs, only this function changes.
 */
export function workItemAri(cloudId, issueId) {
  return `ari:cloud:jira:${cloudId}:issue/${issueId}`;
}

const MY_QUEUE_QUERY = `
  query shiftbaton_myOpenQueue($userId: ID!, $first: Int) {
    atlassianUserAssignedJiraWorkItems(userId: $userId, first: $first) {
      edges {
        node {
          ... on JiraWorkItem {
            id
            issueId
            key
            summary
            webUrl
            status { name statusCategory { key } }
          }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

const COMMENTS_QUERY = `
  query shiftbaton_recentComments($id: ID!, $since: String!) {
    jiraWorkItemComments(id: $id, since: $since, first: 25) {
      edges {
        node {
          id
          body
          createdAt
          author { name }
        }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
`;

async function run(query, variables) {
  try {
    // requestTeamworkGraph resolves to an APIResponse (like requestJira), not to
    // the GraphQL body - reading `.data` off it silently gave "no items".
    const res = await api.asUser().requestTeamworkGraph(query, variables);
    // A non-JSON error body must not hide the HTTP status behind a parse error.
    const result = typeof res?.json === 'function' ? await res.json().catch(() => null) : res;
    if (res?.ok === false && !result?.errors?.length) {
      return { ok: false, error: `Teamwork Graph HTTP ${res.status}`, data: null };
    }
    if (result?.errors?.length) {
      console.warn('teamwork graph errors', JSON.stringify(result.errors).slice(0, 800));
      return { ok: false, error: result.errors.map((e) => e.message).join('; '), data: null };
    }
    return { ok: true, data: result?.data ?? null };
  } catch (e) {
    return { ok: false, error: e?.message ?? String(e), data: null };
  }
}

/** Open work items assigned to the current shift leader, across projects. */
export async function myOpenQueue(accountId, first = 25) {
  const res = await run(MY_QUEUE_QUERY, { userId: userAri(accountId), first });
  if (!res.ok) return res;
  const edges = res.data?.atlassianUserAssignedJiraWorkItems?.edges ?? [];
  const items = edges
    .map((e) => e.node)
    .filter((n) => n && n.status?.statusCategory?.key !== 'done');
  // `returned` is the raw edge count: done items are filtered out above, so an
  // empty `data` alone cannot tell "all assigned work is closed" from "no scopes".
  return { ok: true, data: items, returned: edges.length };
}

/** Discussion attached to one work item (context for "why did this stall"). */
export async function recentComments(workItemAriValue, since = 'P7D') {
  const res = await run(COMMENTS_QUERY, { id: workItemAriValue, since });
  if (!res.ok) return res;
  const edges = res.data?.jiraWorkItemComments?.edges ?? [];
  return { ok: true, data: edges.map((e) => e.node) };
}

/**
 * Cheap availability test for the board. A successful-but-empty answer is
 * reported as `ok: true, empty: true` so the UI can distinguish
 * "no items" from "no permission".
 */
export async function probe(accountId) {
  const res = await myOpenQueue(accountId, 25);
  if (!res.ok) return { ok: false, error: res.error };
  const items = (res.data ?? []).map((n) => ({
    key: n.key,
    summary: n.summary,
    url: n.webUrl,
    status: n.status?.name ?? null,
  }));
  // Only a response with no edges at all means "maybe no scopes"; a queue whose
  // items are all done is a real, healthy answer.
  return { ok: true, empty: (res.returned ?? 0) === 0, items };
}
