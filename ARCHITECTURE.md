# ShiftBaton — architecture

## 1. Module wiring

```
                     ┌──────────────────────────────────────────────┐
 Jira (Apps ▸ ShiftBaton)              Rovo chat / Rovo Studio      │
      │  jira:globalPage               / third-party MCP client      │
      │  src/frontend/board.jsx              │                       │
      │      │ invoke('board.load')          │ rovo:agent (prompt)   │
      │      ▼                               │ rovo:mcp (tools)      │
      │  src/resolvers.js                    │ rovo:skill (playbook) │
      │      └────────────► src/service.js ◄─┴── src/actions.js      │
      │                         │                                    │
      │        ┌────────────────┼─────────────────┬──────────────┐   │
      │        ▼                ▼                 ▼              ▼   │
      │   jira/client.js   twg/client.js   confluence/client.js  config.js
      │   /rest/api/3/…    GraphQL twg     /wiki/api/v2/…        storage
      └──────────────────────────────────────────────────────────────┘
```

Everything that decides *what the brief says* lives in `src/domain/` and is pure. Everything that talks to
Atlassian lives in `src/{jira,twg,confluence}/`. `service.js` is the only place the two meet, which is why
the button, the Rovo agent and the MCP tool cannot drift apart.

## 2. Request paths

**Board**
1. `invoke('board.load', { line })`
2. `service.loadBoard` → settings → `shiftAt(now)` → `nextShift`
3. `rankLine`: JQL #1 open items on the line (`statusCategory != Done`), JQL #2 closed items in the repeat
   window (failure of #2 is non-fatal, repeat signals are optional)
4. `computeRisk` per item with `repeatCount` from the closed set
5. `twg.probe(accountId)` → `{ ok, empty }`, surfaced honestly in the UI
6. rows sorted P1→P4 then score then age

**Brief**
`buildBrief` = same ranking → `buildHandoffReport` (structured) → `renderMarkdown` (UI + agent) and
`renderStorage` (Confluence). One report object, two renderings; deterministic and covered by tests.

**Write paths (only two, both explicit user actions)**
- `markCarryover`: read issue → merge labels (`carryover`, `handoff-<nextShift>`) → comment with next action.
  Status, priority and assignee are untouched by design.
- `fileBrief`: space key → space id → create page with storage-format body.

## 3. Why UI Kit 2 (and why plain JS/JSX)

- UI Kit 2 (`render: native`) renders Atlassian's own components, so the app looks native in Jira without a
  design system of our own — the judging criterion "Design" is 20%.
- Atlassian's own docs record that **TypeScript in resolver files causes deployment failures** in UI Kit
  apps (`TS2304: Cannot find the name "Forge UI"`). With 16 days to the deadline, a JS/JSX scaffold removes
  a whole class of build failures. Types remain in JSDoc where they help.
- No separate bundler: the Forge CLI bundles on deploy, so there is no webpack config to debug.

## 4. Day-1 spikes (do these before writing UI polish)

| # | Spike | Why it can sink the project | Time |
| --- | --- | --- | --- |
| 1 | `forge register` + `forge deploy` + `forge install` on a fresh dev site | proves CLI 16 / nodejs24.x / UI Kit 2 are happy together | 45 min |
| 2 | `jira:globalPage` renders, `invoke('board.load')` returns rows from real JQL | proves `/rest/api/3/search/jql` and the as-user call path | 60 min |
| 3 | `requestTeamworkGraph` with `atlassianUserAssignedJiraWorkItems` | the MCP/graph bonus depends on it; confirm the ARI formats | 60 min |
| 4 | `rovo:agent` appears in Rovo and its action returns text | "Best Agents" bonus; agents must be visible to judges | 45 min |
| 5 | `rovo:mcp` tools visible in Rovo Studio ("Add tools ▸ Connected apps") | "Best MCP" bonus; Preview may be gated per site | 30 min |
| 6 | Confluence page creation into the shift-log space | v2 page creation + storage format escaping | 45 min |

If spike 3 fails, ship the app without the graph bonus and say so in the description: 3 bonus categories
are still open (agents, MCP, Marketplace) and the main category does not need the graph.

## 5. Judging criteria → where the app answers them

| Criterion (20% each) | Evidence in this build |
| --- | --- |
| Technological Implementation | real JQL with `nextPageToken` paging; two write paths with label merging; TWG curated queries; rule engine with 14 tests; honest degradation instead of fake data |
| Design | native UI Kit components, P1–P4 lozenges, reasons beside every row, empty state that explains *why* it is empty |
| Potential Impact | one named audience (shift leaders / maintenance planners in discrete manufacturing) and one quantified cost (repeat diagnosis per handover) |
| Innovation/Idea | "context at the shift boundary" — not another issue-summariser; the artifact is a handover document the plant already needs, with an auditable ranking |
| Presentation | scripted 5-minute demo with a live call-free UI flow; the first 20 seconds show the P1 safety item with no owner |

## 6. Risk register

| Risk | Likelihood | Mitigation |
| --- | --- | --- |
| Teamwork Graph Preview changes / scopes withheld | Medium | graph is additive; board renders without it; `probe()` reports state |
| Rovo agent/MCP preview gated on the judge's site | Medium | core value is on the board and the issue panel; bonuses are extras |
| Forge deploy friction (first app) | Medium | day-1 spike #1; keep manifest small (validated offline already) |
| 16 days is short | High | milestone plan below; the Twilio project (D-51) absorbs whatever time Codegeist does not need |
| `app.rovo` not yet accepted by CLI | Known | commented in `manifest.yml` with the date it becomes mandatory (2027-01-05) |

## 7. 16-day milestone plan (2026-12-06 → 2026-12-22 12:00 PST)

| Day | Date | Deliverable |
| --- | --- | --- |
| 0 | 12-06 | scaffold, manifest validated, domain tests green, submission checklist ✓ |
| 1 | 12-07 | spikes 1–2; board renders real data on dev site |
| 2 | 12-08 | seed data in a demo project; risk ordering visible; empty states |
| 3 | 12-09 | issue panel + `markCarryover` write path working |
| 4 | 12-10 | Confluence filing (spike 6) + brief formatting |
| 5 | 12-11 | `rovo:agent` live (spike 4), prompt tuned, conversation starters verified |
| 6 | 12-12 | `rovo:mcp` tools visible (spike 5); skill dependency check |
| 7 | 12-13 | TWG spike 3 + board queue; fallback decision recorded |
| 8 | 12-14 | design pass: lozenges, spacing, i18n strings, icon |
| 9 | 12-15 | edge cases: unassigned, no labels, 200-item line, forbidden project |
| 10 | 12-16 | record demo video (screen only), 4:30 target |
| 11 | 12-17 | English description + install instructions written from a fresh site |
| 12 | 12-18 | fresh-site install test by a second Atlassian account |
| 13 | 12-19 | Devpost submission form filled as a draft |
| 14 | 12-20 | buffer |
| 15 | 12-21 | submit (do not wait for 12-22 12:00 PST) |
| 16 | 12-22 | deadline 12:00 PST = 12-23 05:00 KST |
