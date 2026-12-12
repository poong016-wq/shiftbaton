/**
 * Handoff brief: one structured report, three renderers (board UI, Markdown for
 * the Rovo agent's answer, Confluence storage format for the filed page).
 *
 * The brief is assembled by rules, not by a language model. The Rovo agent may
 * rephrase the summary, but the numbers, the ranking and the reasons come from
 * here, so two shift leaders who press "Build brief" at the same minute get the
 * same document.
 */
import { carryOverReason, recurrenceKey } from './risk.js';

const SECTION_ORDER = [
  { id: 'p1', heading: 'P1 — do not hand this over blind', hint: 'Safety, quality hold or a customer is exposed.' },
  { id: 'p2', heading: 'P2 — hand over with a name on it', hint: 'Open long enough, or blocked, or coming back.' },
  { id: 'p3', heading: 'P3 — watch', hint: 'Open, but nothing external is waiting yet.' },
  { id: 'p4', heading: 'P4 — routine', hint: 'Carry-over for the record.' },
];

const LEVEL_TO_SECTION = { P1: 'p1', P2: 'p2', P3: 'p3', P4: 'p4' };

export function buildHandoffReport({
  projectKey,
  siteUrl = '',
  line,
  fromShift,
  toShift,
  ranked, // [{ issue, risk }]
  recurring = [], // [{ machine, fault, count, lastKey, lastResolvedBy }]
  now = new Date(),
  generatedBy = 'ShiftBaton',
}) {
  const ordered = [...ranked].sort((a, b) => {
    const rank = { P1: 0, P2: 1, P3: 2, P4: 3 };
    return rank[a.risk.level] - rank[b.risk.level] || b.risk.score - a.risk.score || b.issue.ageHours - a.issue.ageHours;
  });

  const rows = ordered.map(({ issue, risk }) => ({
    key: issue.key,
    summary: issue.summary,
    url: issue.url || (siteUrl ? `${siteUrl.replace(/\/$/, '')}/browse/${issue.key}` : ''),
    level: risk.level,
    score: risk.score,
    status: issue.status,
    assignee: issue.assignee?.displayName ?? null,
    ageHours: issue.ageHours,
    idleHours: issue.idleHours,
    machine: issue.tags?.machine ?? null,
    fault: issue.tags?.fault ?? null,
    reasons: risk.reasons,
    whyStillOpen: carryOverReason(issue),
  }));

  const sections = SECTION_ORDER.map((s) => ({
    ...s,
    rows: rows.filter((r) => LEVEL_TO_SECTION[r.level] === s.id),
  })).filter((s) => s.rows.length);

  const levelCounts = rows.reduce((acc, r) => ({ ...acc, [r.level]: (acc[r.level] ?? 0) + 1 }), {});
  const lineLabel = String(line ?? '').replace(/^line-/, '');
  const stamp = now.toISOString().slice(0, 16).replace('T', ' ');

  return {
    title: `ShiftBaton handoff — Line ${lineLabel} — ${fromShift?.id ?? '?'} → ${toShift?.id ?? '?'} — ${now.toISOString().slice(0, 10)}`,
    subtitle: `${projectKey} · line-${lineLabel} · ${fromShift?.name ?? ''} ${fromShift?.id ?? ''} shift → ${toShift?.name ?? ''} ${toShift?.id ?? ''} shift · built ${stamp}Z by ${generatedBy}`,
    projectKey,
    line: `line-${lineLabel}`,
    fromShift: fromShift?.id ?? null,
    toShift: toShift?.id ?? null,
    generatedAt: now.toISOString(),
    counts: { total: rows.length, ...levelCounts },
    sections,
    recurring: [...recurring].sort((a, b) => b.count - a.count).slice(0, 5),
  };
}

/** Markdown — what the Rovo agent and the issue panel show. */
export function renderMarkdown(report) {
  const out = [`# ${report.title}`, '', `_${report.subtitle}_`, ''];

  if (!report.counts.total) {
    out.push('No open items on this line. Nothing to hand over.', '');
  }

  for (const section of report.sections) {
    out.push(`## ${section.heading}`, `_${section.hint}_`, '');
    for (const row of section.rows) {
      const owner = row.assignee ? `owned by ${row.assignee}` : 'unassigned';
      const link = row.url ? `[${row.key}](${row.url})` : row.key;
      out.push(`- **${link}** ${row.summary} — ${row.status}, ${owner}, open ${formatHours(row.ageHours)}`);
      out.push(`  - Why it ranks ${row.level}: ${row.reasons.join(' ') || 'no risk signals'}`);
      out.push(`  - Last state: ${row.whyStillOpen}`);
    }
    out.push('');
  }

  if (report.recurring.length) {
    out.push('## Recurring this week', '');
    for (const r of report.recurring) {
      out.push(`- ${r.machine ?? 'unknown machine'} / fault ${r.fault ?? '?'} — ${recurringText(r)}`);
    }
    out.push('');
  }

  out.push('_Ranking is rule-based: safety > quality hold > customer impact > blocked > age > idle time > repeat count._');
  return out.join('\n');
}

/** Confluence storage format — what gets filed as the shift-log page. */
export function renderStorage(report) {
  const parts = [
    `<h1>${esc(report.title)}</h1>`,
    `<p><em>${esc(report.subtitle)}</em></p>`,
  ];

  if (!report.counts.total) {
    parts.push('<p>No open items on this line. Nothing to hand over.</p>');
  }

  for (const section of report.sections) {
    parts.push(`<h2>${esc(section.heading)}</h2>`, `<p><em>${esc(section.hint)}</em></p>`, '<ul>');
    for (const row of section.rows) {
      const owner = row.assignee ? `owned by ${esc(row.assignee)}` : '<strong>unassigned</strong>';
      const key = row.url ? `<a href="${esc(row.url)}">${esc(row.key)}</a>` : esc(row.key);
      const body = [
        `<strong>${key}</strong> ${esc(row.summary)} — ${esc(row.status)}, ${owner}, open ${esc(formatHours(row.ageHours))}`,
        `<br/><em>Why ${esc(row.level)}:</em> ${esc(row.reasons.join(' ') || 'no risk signals')}`,
        `<br/><em>Last state:</em> ${esc(row.whyStillOpen)}`,
      ].join('');
      parts.push(`<li>${body}</li>`);
    }
    parts.push('</ul>');
  }

  if (report.recurring.length) {
    parts.push('<h2>Recurring this week</h2>', '<ul>');
    for (const r of report.recurring) {
      parts.push(`<li>${esc(r.machine ?? 'unknown machine')} / fault ${esc(r.fault ?? '?')} — ${esc(recurringText(r))}</li>`);
    }
    parts.push('</ul>');
  }

  parts.push('<p><em>Ranking is rule-based: safety &gt; quality hold &gt; customer impact &gt; blocked &gt; age &gt; idle time &gt; repeat count.</em></p>');
  return parts.join('\n');
}

/** Count repeats per machine+fault for the recurring section. */
// Closed items arrive newest-first (ORDER BY resolutiondate DESC), so the first
// closed item seen per key is the latest fix. Open and closed are counted apart:
// "closed 3x this week, 2 still open" is the signal; a sum of both is not.
export function collectRecurring(ranked) {
  const byKey = new Map();
  for (const { issue } of ranked) {
    const key = recurrenceKey(issue);
    const existing = byKey.get(key) ?? { machine: issue.tags?.machine ?? null, fault: issue.tags?.fault ?? null, count: 0, closed: 0, open: 0, lastKey: null };
    existing.count += 1;
    if (issue.statusCategory === 'done') {
      existing.closed += 1;
      existing.lastKey ??= issue.key;
    } else {
      existing.open += 1;
    }
    byKey.set(key, existing);
  }
  return [...byKey.values()].filter((r) => r.count > 1);
}

/** One line of the recurring section, shared by the Markdown and storage renderers. */
export function recurringText(r) {
  const closed = r.closed ?? r.count; // older callers only carry `count`
  const parts = [];
  if (closed > 0) parts.push(`closed ${closed}x in 7 days`);
  if (r.open) parts.push(closed > 0 ? `${r.open} still open` : `${r.open} open at once, none fixed this week`);
  if (r.lastKey) parts.push(`last fixed ${r.lastKey}`);
  return parts.join(', ');
}

function formatHours(h) {
  if (h == null) return 'unknown';
  if (h < 24) return `${Math.round(h)}h`;
  return `${Math.round(h / 24)}d`;
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
