/**
 * Issue normalisation and risk ranking.
 *
 * Design note (why labels, not custom fields): a judge installs this app on a
 * fresh site. Custom fields would need an admin to create and configure them
 * before anything renders, which makes the 5-minute video a setup video.
 * Label conventions cost nothing to install and survive project moves:
 *
 *   line-3                 production line
 *   machine-extruder-3     asset
 *   fault-502              fault code from the HMI / alarm log
 *   safety                 safety-relevant (lock-out, guard, hot work, injury risk)
 *   quality-hold           material or product on hold
 *   customer-impact        a customer or shipment is waiting
 *   carryover              explicitly handed to the next shift
 *
 * `parseTags` reads those; `computeRisk` turns them plus age, idle time and the
 * 7-day repeat count into a P1-P4 level with the exact reasons that produced it.
 * Every reason is a sentence a shift leader could read out loud, because the
 * brief is quoted by the Rovo agent and has to survive being repeated.
 */

const TAG_PREFIXES = {
  line: 'line-',
  machine: 'machine-',
  fault: 'fault-',
};

const FLAG_LABELS = {
  safety: 'safety',
  qualityHold: 'quality-hold',
  customerImpact: 'customer-impact',
  carryover: 'carryover',
};

const BLOCKED_STATUS_HINTS = ['blocked', 'on hold', 'waiting', 'pending vendor'];

/** Jira label list -> structured tags. Unknown labels are kept as-is. */
export function parseTags(labels = []) {
  const tags = { line: null, machine: null, fault: null, safety: false, qualityHold: false, customerImpact: false, carryover: false, other: [] };
  for (const raw of labels) {
    const label = String(raw).toLowerCase();
    let matched = false;
    for (const [key, prefix] of Object.entries(TAG_PREFIXES)) {
      if (label.startsWith(prefix) && label.length > prefix.length) {
        tags[key] = label.slice(prefix.length);
        matched = true;
      }
    }
    for (const [key, value] of Object.entries(FLAG_LABELS)) {
      if (label === value) {
        tags[key] = true;
        matched = true;
      }
    }
    if (!matched) tags.other.push(label);
  }
  return tags;
}

function hoursBetween(from, to) {
  return Math.max(0, Math.round(((to.getTime() - from.getTime()) / 3_600_000) * 10) / 10);
}

/**
 * Normalise a Jira REST issue (fields only) into the shape the rest of the app uses.
 * `url` is built from siteUrl when Jira does not return a self link we can reuse.
 */
export function normalizeIssue(issue, { now = new Date(), siteUrl = '' } = {}) {
  const f = issue.fields ?? {};
  const labels = f.labels ?? [];
  const tags = parseTags(labels);
  const status = f.status ?? {};
  const updated = f.updated ? new Date(f.updated) : now;
  const created = f.created ? new Date(f.created) : updated;
  const lastComment = pickLastComment(f.comment);
  const key = issue.key ?? 'UNKNOWN';
  return {
    id: issue.id,
    key,
    summary: f.summary ?? '(no summary)',
    url: siteUrl ? `${siteUrl.replace(/\/$/, '')}/browse/${key}` : '',
    labels,
    tags,
    status: status.name ?? 'Unknown',
    statusCategory: status.statusCategory?.key ?? 'undefined',
    assignee: f.assignee ? { accountId: f.assignee.accountId, displayName: f.assignee.displayName } : null,
    priority: f.priority?.name ?? null,
    created,
    updated,
    ageHours: hoursBetween(created, now),
    idleHours: hoursBetween(updated, now),
    lastComment,
  };
}

function pickLastComment(commentField) {
  const comments = commentField?.comments ?? [];
  if (!comments.length) return null;
  const last = comments[comments.length - 1];
  return {
    author: last.author?.displayName ?? 'someone',
    created: last.created ? new Date(last.created) : null,
    body: firstLine(last.body),
  };
}

/**
 * Jira Cloud returns comment bodies as Atlassian Document Format.
 * The brief only needs the first sentence, so walk the text nodes.
 */
export function firstLine(adf) {
  if (!adf) return '';
  if (typeof adf === 'string') return adf.split('\n')[0].slice(0, 180);
  const out = [];
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'text' && typeof node.text === 'string') out.push(node.text);
    if (Array.isArray(node.content)) node.content.forEach(walk);
  };
  walk(adf);
  return out.join(' ').replace(/\s+/g, ' ').trim().slice(0, 180);
}

/**
 * Risk of letting this item cross the shift boundary.
 *
 * @param item       normalised issue
 * @param options.now          reference instant
 * @param options.repeatCount  same machine+fault closed in the last N days
 * @returns {{ level: 'P1'|'P2'|'P3'|'P4', score: number, reasons: string[], triggers: string[] }}
 */
export function computeRisk(item, { now = new Date(), repeatCount = 0 } = {}) {
  let score = 10;
  const reasons = [];
  const triggers = [];
  const add = (points, code, reason) => {
    score += points;
    triggers.push(code);
    reasons.push(reason);
  };

  if (item.tags?.safety) add(100, 'safety', 'Carries the `safety` label - a person or a permit is exposed while this stays open.');
  if (item.tags?.qualityHold) add(55, 'quality_hold', 'Material is on quality hold, so stock is blocked until this clears.');
  if (item.tags?.customerImpact) add(35, 'customer', 'A customer or shipment is waiting (`customer-impact`).');

  const statusText = `${item.status ?? ''}`.toLowerCase();
  if (BLOCKED_STATUS_HINTS.some((h) => statusText.includes(h))) {
    add(25, 'blocked', `Status is "${item.status}" - it is waiting on something outside the shift.`);
  }

  if (item.ageHours >= 72) add(20, 'age_72h', `Open ${Math.round(item.ageHours / 24)} days without being closed.`);
  else if (item.ageHours >= 24) add(12, 'age_24h', `Open ${Math.round(item.ageHours)} hours - it has already outlived a full shift cycle.`);

  if (item.idleHours >= 8) add(10, 'idle_8h', `No update for ${Math.round(item.idleHours)} hours.`);

  if (!item.assignee) add(8, 'unassigned', 'Nobody is assigned, so it will not move on its own.');

  if (repeatCount >= 3) add(15, 'repeat_3', `This machine+fault pair has come back ${repeatCount} times in the last week.`);
  else if (repeatCount === 2) add(8, 'repeat_2', 'This machine+fault pair has come back twice this week.');

  if (item.tags?.carryover) reasons.push('Already flagged as carry-over by the outgoing shift.');

  const level = score >= 100 ? 'P1' : score >= 55 ? 'P2' : score >= 25 ? 'P3' : 'P4';
  return { level, score, reasons, triggers, computedAt: now.toISOString() };
}

/** Human sentence for "why is this still open" - used on the board and in the brief. */
export function carryOverReason(item) {
  // The last comment is the handoff ("part arrives 09:00, do not restart"), so it
  // is never hidden - an unassigned item gets the warning in front of it.
  if (item.lastComment) {
    const said = `${item.lastComment.author}: "${item.lastComment.body}"`;
    return item.assignee ? said : `Unassigned - ${said}`;
  }
  if (!item.assignee) return 'Unassigned - nobody owns the next action.';
  if (item.idleHours >= 8) return `No comment for ${Math.round(item.idleHours)}h - last state "${item.status}".`;
  return `In progress with ${item.assignee.displayName}.`;
}

/** Group key used to count repeats: machine + fault code. */
export function recurrenceKey(item) {
  return `${item.tags?.machine ?? 'no-machine'}|${item.tags?.fault ?? 'no-fault'}`;
}
