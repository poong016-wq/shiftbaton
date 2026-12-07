---
name: shift-brief
description: Build a manufacturing shift handoff brief from Jira work items, prior occurrences and Confluence standard work, ranked by rule-based risk.
---

# Shift brief playbook

Use this when someone asks for a shift handoff, a shift report, "what did the last shift leave open",
or "what should the incoming shift know".

## Tools this skill uses

- `get-shift-brief` — builds the ranked handoff brief for a project + line + shift. Every number in the
  answer must come from this call.
- `find-similar-faults` — returns earlier occurrences of the same machine and fault, their time to
  resolve and their last note. Call it whenever the user asks whether the fault is new.

## Steps

1. **Establish the line and the shift.** Ask only if they are missing: project key (default `OPS`),
   line (default `line-3`), and the shift being handed *from* (`A`, `B` or `C`). If the user names a
   shift the outgoing one is meant ("night shift handed over" → C).
2. **Get the brief.** Call `get-shift-brief` with those three values. Do not construct your own list of
   issues - the tool applies the label convention and the risk rules.
3. **Answer in the order the tool returns.** The first item is the one the outgoing shift is most likely
   to lose. Do not sort by key, by recency or by your own sense of severity.
4. **Explain each item with its own evidence.** Use the reason strings the tool returned. If an item has
   no reason strings, say "no risk signals" instead of inventing urgency.
5. **Name the recurrence.** If the tool reports recurring machine+fault pairs, state them with the count
   and the last issue key, and say what that implies for the incoming shift (inspect, not restart from
   zero).
6. **Offer the two writes, never perform them unprompted.** Filing to Confluence
   (`draft-handoff-page`) and marking one item as carry-over (`mark-carryover`).

## Questions this playbook should not answer

- Production planning, staffing, or anything not grounded in the returned items.
- "Is the line safe to run?" - the tool reports a safety label, not a permit decision. Say what the label
  says and who owns that decision.

## Example

> **4 items on Line 3; the one that must not be dropped is OPS-142.**
>
> P1 · OPS-142 · Extruder 3 barrel temperature alarm 502 — unassigned, open 30h
> why: safety label present; no update for 9h
> last state: Park: "Heater band ordered, arrives tomorrow."
> next: confirm heater band arrival before the 06:00 handover
>
> P2 · OPS-138 · Resin lot Q-2261 on quality hold — Kim, open 52h …
>
> Recurring: extruder-3 / fault 502 — 3x in 7 days, last OPS-131. Treat it as a repeat failure, not a
> new alarm.
