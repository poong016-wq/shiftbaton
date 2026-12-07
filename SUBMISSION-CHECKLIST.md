# Codegeist 2026 — submission checklist

Deadline **2026-12-22 12:00 PST = 2026-12-23 05:00 KST**. Judging 2027-01-05 → 02-03. Winners ~02-15.
Rules read directly from https://codegeist2026.devpost.com/rules and the overview page on 2026-12-06.

## A. Hard requirements (an entry fails without these)

- [ ] **Forge app that integrates at least one Atlassian capability** — Jira (✓ globalPage + issuePanel),
      plus the Teamwork Graph and Rovo modules.
- [ ] **Category selected** — Apps for Specialized Industries (manufacturing).
- [ ] **Installation link for judges** — created by sharing the app (Developer Console ▸ your app ▸
      Distribution / Sharing). Must install on a **fresh site** without our help.
- [ ] **All configuration steps documented** — the install page text must include the four things a judge
      must do: install on Jira, add the `line-3` label to at least one issue, set the Confluence space key
      if it is not `SHIFT`, and open Apps ▸ ShiftBaton.
- [ ] **Demo video < 5 minutes, public on YouTube** — screen recording + text/TTS narration, no face, no
      personal voice.
- [ ] **Text description in English** — features, audience, how it uses Forge/Jira/Rovo/TWG.
- [ ] **"How this meets the main technology requirement"** — one paragraph naming the Forge modules used.
- [ ] **Bonus write-ups** — one short paragraph per bonus category entered.
- [ ] **Original work, solely owned, no third-party IP** — no client data, no employer material, no
      employer name/logo in the repo or the video. Plant data in the demo is synthetic (`demo/seed-data.md`).

## B. Bonus-category evidence

| Bonus ($1,500 × 6 each) | What the submission must show |
| --- | --- |
| Best Agents | `rovo:agent` present; show the agent answering in Rovo chat in the video; `rovo:skill` declared with `dependencies.tools` documented in `SKILL.md` |
| Best app with Atlassian MCP | `rovo:mcp` module with ≥3 tools; show a Rovo Studio custom agent using one tool (or a third-party MCP client if the preview is enabled on the site) |
| Best apps with Teamwork Graph integration | `requestTeamworkGraph` call visible in the demo (the board's cross-project queue), and the scopes listed in the description |
| Best Marketplace published app | **stretch**: submit for Marketplace listing and put the review-ticket link in the form. Only if days 1–10 go smoothly — a review ticket created but rejected still needs to exist at submission time |

## C. Repository hygiene

- [ ] **Repository created after 2026-10-27** (start of the submission period) — the rules require the app to be
      newly created, or rebuilt on Forge during the period with a manifest that declares a Forge module. An
      initial commit dated 2026-12-06 is the evidence; do not back-date or import old history.
- [ ] Public GitHub repo, root `README.md` = this project's README (problem → demo → install).
- [ ] `LICENSE` at the repository root (MIT is in this folder; copy it to the repo root).
- [ ] **No secrets**: no Atlassian API tokens, no `.env`, no customer data. `manifest.yml` contains only the
      app id.
- [ ] A line in the README: *"A personal project by an independent developer; not affiliated with, funded
      by, or using data from any employer."* — this keeps the submission clean of employer IP questions.
- [ ] `node_modules/` ignored (`.gitignore` present).

## D. Install-link test (do this on a second account, day 12)

- [ ] Fresh Atlassian site, no admin help, install from the link only.
- [ ] Board loads on first open (defaults: project `OPS`, line `line-3`); if `OPS` does not exist, the error
      is readable and tells the judge what to create.
- [ ] Seed data from `demo/seed-data.md` produces four ranked items with P1 at the top.
- [ ] Agent + MCP tools appear in Rovo on that site.
- [ ] Uninstall cleanly (`forge uninstall`) — no orphan labels or pages left behind.

## E. Form fields (Devpost)

- [ ] Project name: **ShiftBaton**
- [ ] Elevator pitch: *"Builds the shift handoff brief from the plant's own Jira, Confluence and Teamwork
      Graph context — ranked by rules a shift leader can audit."*
- [ ] Built with: Forge, UI Kit 2, Jira REST v3, Confluence REST v2, Teamwork Graph API, Rovo agents, MCP
- [ ] Video URL, repo URL, install link, install instructions
- [ ] Category: Apps for Specialized Industries
- [ ] Bonus categories: Agents, MCP, Teamwork Graph (Marketplace if the ticket exists)

## F. What is already done (2026-12-06)

- [x] Concept fixed: shift-boundary context, not another issue summariser
- [x] `manifest.yml` validated by Forge's own FULL validator (`node scripts/validate-manifest.mjs`)
- [x] Domain core + 22 passing checks (`node --test`: 14 domain, 8 manifest↔code wiring) and an esbuild parse of every src file (`node scripts/check-syntax.mjs`)
- [x] Jira / Teamwork Graph / Confluence clients with explicit failure modes
- [x] Rovo agent prompt, `rovo:skill` playbook, 4 MCP-exposed actions
- [x] UI Kit board + issue panel (first pass, unpolished)
- [x] Architecture, milestone plan and risk register (`ARCHITECTURE.md`)

## G. Known blockers / open items

1. **`app.rovo` metadata** — announced by Atlassian, mandatory from 2027-01-05, **rejected today** by
   `@forge/manifest 13.9.1` (ships with `@forge/cli 16.0.0`: *"app should NOT have additional property
   'rovo'"*). Block is commented out in `manifest.yml`. Re-test after every CLI update.
2. **Teamwork Graph ARI format** for a work item (`workItemAri`) needs verification on day 1; only that
   function changes if it is wrong.
3. **Marketplace listing** — optional bonus; requires a review ticket before the deadline. Decide by 12-14.
4. **Video** — must be recorded without personal voice; use TTS/BGM-free narration and on-screen text.
