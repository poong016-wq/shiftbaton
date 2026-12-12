# ShiftBaton — nothing dropped at shift change

**Codegeist 2026 · Category: Apps for Specialized Industries (manufacturing)**
**Bonus entry: Best apps with Teamwork Graph integration**
(The app also ships `rovo:agent`, `rovo:skill` and `rovo:mcp` modules; they are validated but not shown in the
demo video, because Rovo is not enabled on the demo site.)

A Forge app for plants that run three shifts a day. It answers one question at 05:55 and 13:55 and 21:55:
*what is the outgoing shift handing over, and in what order should the incoming shift pick it up?*

> Status 2026-12-12: deployed and running on a test site (board, issue panel, Teamwork Graph list,
> Confluence handoff page). 27 automated checks pass.
>
> A personal project by an independent developer; not affiliated with, funded by, or built for any employer.
> All demo data is synthetic.

---

## The problem (the reason this app exists)

In a plant, a work item does not get lost because nobody wrote it down. It gets lost **at the shift
boundary**: the press is down and waiting on a heater band that arrives tomorrow; the resin lot is on
quality hold; a guard interlock is bypassed with a permit that expires at 06:00. The outgoing shift leader
knows all of it. Twenty minutes later they are gone, and the incoming shift starts from zero: re-diagnosing
the same fault, re-ordering the same part, and occasionally re-opening the same safety permit.

Jira holds the items. Confluence holds the standard work. The comments hold the decisions. None of it is
assembled into the one document the incoming shift actually reads.

The usual fix is a hand-written shift report — which is exactly the thing that gets skipped on a bad night.
ShiftBaton builds it from context the plant already has, ranks it by rules the plant can audit, and makes
the handover a first-class action instead of a favour.

## What it does

| Surface | What the shift leader gets |
| --- | --- |
| **Shift Board** (`jira:globalPage`) | Every open item on the line, ranked P1–P4, each with *why it ranks there* (label evidence, age, idle time, 7-day repeat count). One button builds the brief, one files it to Confluence. |
| **Continuity panel** (`jira:issuePanel`) | On any anomaly: prior occurrences of the same `machine-*` + `fault-*` pair, their median time to resolve and what fixed them, plus a one-line "hand this to the next shift" action that labels, comments and records the next action. |
| **Rovo agent** (`rovo:agent`) | "Write the night-shift handoff for Line 3." The agent calls the same actions the UI calls, so its answer and the board cannot disagree. |
| **MCP tools** (`rovo:mcp`) | `get-shift-brief`, `find-similar-faults`, `mark-carryover` exposed to Rovo Studio custom agents and third-party MCP clients. |
| **Reusable skill** (`rovo:skill`) | The handoff procedure as a portable `SKILL.md` other agents can adopt, with its tool dependencies declared. |
| **Teamwork Graph** | The board's cross-project queue comes from `atlassianUserAssignedJiraWorkItems`, permission-filtered for the person doing the handover — not a project-scoped search. |

## Why the ranking is rule-based

Judges and plant managers ask the same question: *why is this first?* A language model's answer is not
auditable at 06:00. So the ranking is a scoring table (`src/domain/risk.js`) with a stable order of
precedence:

```
safety 100 > quality hold 55 > customer impact 35 > blocked 25 > open ≥72h 20 > open ≥24h 12
          > no update 8h 10 > unassigned 8 > 3 repeats/week 15 > 2 repeats/week 8
P1 ≥ 100 · P2 ≥ 55 · P3 ≥ 25 · P4 below
```

Every score is paired with the sentence that produced it, and the brief quotes those sentences. The Rovo
agent is instructed never to re-rank and never to state a number that did not come from a tool result.
The prompt is not decoration: it is the guardrail that keeps the LLM from inventing a P1.

## Install convention (why labels, not custom fields)

A judge installs this on a fresh site in under a minute; nothing needs an admin. Issues are tagged by
label:

| Label | Meaning |
| --- | --- |
| `line-3` | production line |
| `machine-extruder-3` | asset |
| `fault-502` | fault code from the HMI / alarm log |
| `safety` | lock-out, guard, hot work, injury risk |
| `quality-hold` | material or product blocked |
| `customer-impact` | a customer or shipment is waiting |
| `carryover` | explicitly handed to the next shift |

`demo/seed-data.md` contains six issues and two Confluence pages that make the board look like a real
shift in about four minutes of typing.

## Repository map

```
manifest.yml                  modules: globalPage, issuePanel, rovo:agent, rovo:skill, rovo:mcp, 4 actions
src/domain/shift.js           shift calendar (3x8), pure
src/domain/risk.js            label parsing, issue normalisation, risk scoring, pure
src/domain/brief.js           one report object -> Markdown + Confluence storage format, pure
src/jira/client.js            JQL (/rest/api/3/search/jql), labels, comments, assignee
src/twg/client.js             Teamwork Graph curated queries, degrades honestly
src/confluence/client.js      space lookup + page creation (v2 API)
src/config.js                 per-site settings in Forge storage
src/service.js                use cases shared by UI resolvers and Rovo actions
src/resolvers.js              UI bridge (invoke) handlers
src/actions.js                Rovo/MCP tool handlers
src/frontend/board.jsx        UI Kit 2 board
src/frontend/issue-panel.jsx  UI Kit 2 continuity panel
skills/shift-brief/SKILL.md   rovo:skill playbook
resource/prompts/…            Rovo agent system prompt (plain text resource)
test/domain.test.js          14 assertions on shift, risk and brief
 test/manifest.test.js       8 wiring checks: handlers export what the manifest names, tools exist,
                              resources resolve, invoked resolvers are defined, scopes cover the calls
scripts/check-syntax.mjs     esbuild parse of every src file (catches JSX typos before deploy)
scripts/validate-manifest.mjs offline FULL validation, no login needed
```

## Run it

```bash
node -v                     # 22.23.4+, or 24.x — Forge CLI 16 requires it
npm install -g @forge/cli@latest
cd shiftbaton
rm -rf node_modules   # if a previous install was interrupted
npm install           # ~440 MB of @forge/react transitively; allow a few minutes
forge login                 # needs an Atlassian account; creates a free dev site if needed
forge register              # writes app.id into manifest.yml  (see note below)
forge deploy
forge install               # choose Jira, then your-site.atlassian.net
forge install               # run again and choose Confluence, same site (File to Confluence needs it)
```

`forge register` replaces the placeholder `app.id` in `manifest.yml`. If the app was already registered,
keep the existing id — do not register twice.

Local checks that need no login:

```bash
npm install                         # needed once: yaml + esbuild for the checks below
node --test                         # 27 tests: domain rules + manifest-to-code wiring
node scripts/check-syntax.mjs        # parses every src/**/*.js(x) with esbuild, jsx included
node scripts/validate-manifest.mjs   # Forge FULL manifest validation
```

Status 2026-12-12: `manifest.yml is valid`, `syntax ok — 14 source file(s)`, `27 tests, 27 pass`. Without
`npm install` the domain tests still run and the wiring checks are skipped, because they import `yaml`. `forge lint`
performs the same manifest validation but refuses to run without an Atlassian login.

## Demo video

The narration, scene by scene, is in [`demo/narration.md`](demo/narration.md). The synthetic
seed data is described in [`demo/seed-data.md`](demo/seed-data.md).

## Honest limitations

- The Teamwork Graph is a Forge **Preview** surface. Scopes are per object type and a missing scope returns
  an empty result rather than an error, so the board shows a "graph unavailable / empty" state instead of
  pretending the queue is empty (`src/twg/client.js`).
- The Rovo agent, skill and MCP tools are declared and pass Forge's manifest validation, but they have not
  been exercised end to end, because Rovo is not enabled on the demo site.
- Shift definitions are fixed to 3×8 in this build; 2×12 and 4×6 are a settings field, not a rewrite.
- English UI only for the hackathon. Korean and Vietnamese labels are a post-submission task.
