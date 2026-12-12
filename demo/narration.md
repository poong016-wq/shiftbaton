# ShiftBaton demo video: narration

About 3 minutes 45 seconds. All data shown is synthetic.

## 1. The problem (on screen: the Jira issue list)

Every factory hands over work three times a day. The outgoing shift leader has ten minutes to tell the next one what is still burning. Jira knows every open issue, but it does not know which three must not be dropped.

The faults are already in Jira and the procedures are already in Confluence. ShiftBaton adds no new tool. It turns what the site already has into a two-minute handoff.

## 2. The board (on screen: ShiftBaton Shift Board, Load line)

ShiftBaton is a Forge app inside Jira. It reads the line's open work items and ranks them with plain rules: safety first, then quality holds, customer impact, nobody assigned, and faults that keep coming back.

At the top: extruder 3, alarm 502. It carries a safety label, nobody owns it, and the same machine-and-fault pair was closed three times this week. That is the one item that must not be handed over blind.

Every rank comes with its reason, in words a shift leader can read out loud. No black box.

## 3. Teamwork Graph (on screen: "Also on your plate")

Below the line view, Teamwork Graph adds what JQL cannot: the work assigned to this shift leader across every project, filtered by their own permissions.

## 4. Handoff brief to Confluence (on screen: Build handoff brief, File to Confluence)

One click builds the handoff brief. Each item keeps its last real state. Here, the comment: "Heater band ordered, arrives tomorrow 09:00. Do not restart until replaced."

The recurring section shows the pattern: closed three times in seven days, two still open. That is a maintenance problem, not a shift problem.

File to Confluence writes the brief to the Shift Log space, next to the standard work for the same machine. The next shift starts from a page, not from memory.

## 5. Close (on screen: the full board)

ShiftBaton runs entirely on Atlassian: Forge functions, Jira, Confluence and Teamwork Graph. No outside servers, no data leaving the site.

Shift change in two minutes, and nothing important dropped.
