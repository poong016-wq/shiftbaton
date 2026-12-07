# Demo seed data (synthetic)

Four minutes of typing on a fresh site makes the board look like a real shift. Nothing here comes from any
employer — the plant, the people and the fault codes are invented.

## 1. Jira project

- Project key **OPS**, name *Plant Operations*, company-managed, board with default statuses.
- Create one issue type field? No — labels only, that is the whole point.

## 2. Issues

| Key (after creation) | Summary | Status | Assignee | Labels |
| --- | --- | --- | --- | --- |
| OPS-142 | Extruder 3 barrel temperature alarm 502 — heater band suspected | In Progress | *(unassigned)* | `line-3`, `machine-extruder-3`, `fault-502`, `safety` |
| OPS-138 | Resin lot Q-2261 on quality hold — moisture reading 0.14% | In Progress | Kim | `line-3`, `quality-hold`, `customer-impact` |
| OPS-135 | Line 3 case packer intermittent stop, 3–4 times per shift | In Progress | Park | `line-3`, `machine-packer-3` |
| OPS-129 | Night shift: conveyor 3B guard interlock bypass permit expires 06:00 | In Progress | *(unassigned)* | `line-3`, `machine-conveyor-3b`, `safety` |
| OPS-126 | Line 3 die change overran 40 min — setup sheet outdated | Done | Lee | `line-3`, `machine-extruder-3` |
| OPS-118 | Heater band replacement on extruder 3 — spare in MRO store? | In Progress | *(unassigned)* | `line-3`, `machine-extruder-3`, `fault-502` |
| OPS-112 | Extruder 3 alarm 502 — heater band replaced | Done | Choi | `line-3`, `machine-extruder-3`, `fault-502` |
| OPS-104 | Extruder 3 alarm 502 — thermocouple reseated | Done | Choi | `line-3`, `machine-extruder-3`, `fault-502` |
| OPS-097 | Extruder 3 alarm 502 — heater band replaced | Done | Choi | `line-3`, `machine-extruder-3`, `fault-502` |

Set the four `Done` items' **resolution date to within the last 7 days** so the repeat counter sees three
closed `extruder-3|502` items and the P1 item also gets the `3 repeats/week` signal.

Comments to add (they become the "last state" line in the brief):

- OPS-142 → `Park`: "Heater band ordered, arrives tomorrow 09:00. Do not restart until replaced."
- OPS-129 → `Kim`: "Permit extension not signed. Interlock stays bypassed only with a person at the guard."
- OPS-135 → `Park`: "Watching today; if it stops again replace the clutch."

## 3. Confluence

Space key **SHIFT** (name *Shift Log*), two pages:

1. **Standard work — extruder 3 heater band replacement** — steps, torque values, warm-up curve.
2. **Shift log 2026-12-05 night** — a previous night's brief, copied from the app's output, so the space
   does not look empty in the video.

## 4. What the board should show

With the settings defaults (`projectKey: OPS`, `line-3`), `board.load` returns 6 open items:

```
P1  OPS-142  safety + no update 9h + 3 repeats        ← the one that must not be dropped
P1  OPS-129  safety + unassigned
P2  OPS-138  quality hold + customer impact
P3  OPS-135  open 52h, repeat-free
P3  OPS-118  unassigned, machine+fault repeats
P4  (anything else)
```

If P1 does not appear at the top, the labels are wrong, not the code — the ranking is deterministic and
covered by `test/domain.test.js`.
