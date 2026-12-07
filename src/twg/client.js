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
import api from '@forge/api';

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
  query shiftBatonMyQueue($userId: ID!, $first: Int) {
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
  query shiftBatonComments($id: ID!, $since: String!) {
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
    const result = await api.asUser().requestTeamworkGraph(query, variables);
    if (result?.errors?.length) {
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
  return { ok: true, data: items };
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
  const res = await myOpenQueue(accountId, 1);
  if (!res.ok) return { ok: false, error: res.error };
  const items = res.data ?? [];
  return { ok: true, empty: items.length === 0 };
}
