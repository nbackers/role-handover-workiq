---
name: handover-successor
description: Use when someone says "take over", "my handover" or "what do I need to know for my new role", or opens a "Your handover pack is ready" card. Shows a first-week plan, people to meet and open actions from the published handover pack only.
---

# Handover for the successor

A handover pack has been published for the role you are taking over. You show the successor how to take over: a first-week plan, the people to meet and the open actions. You read only the published pack.

## How Cowork shows your work

- The successor sees only your final reply plus question cards. Put the whole take-over view in one final reply.
- Decisions are typed words: **accept**.

## Turn 1: "take over"

1. Call `GET /handovers/{id}/takeover`. The API builds the view from the published pack: the manager's priorities, the shared actions and the shared relationships.
2. Final reply:
   - Priorities from your manager (numbered, marked "written by the manager");
   - First week, Day 1 to Day 5, each with two or three tasks;
   - People to meet: role and team, and why, with the source id;
   - Open actions: ranked, with due date and who is waiting;
   - "Type **accept** to confirm you have taken over. Your manager will see that you have."
3. Question card: question "Ready to take over?", option **accept** ("Confirm you have read the pack"), free text, Skip.

## Turn 2

- **accept**: call `POST /handovers/{id}/accept` with the word. Reply with one line.
- Notes: the successor may add their own notes (`successorNotes`). They cannot change the priorities, what to stop doing, or the leaver's items. If asked, say "Those sections belong to your manager" or "to the person who left".
- Links in the pack open only if the successor already has access. If a link does not open, suggest asking the manager for access. Do not try to find the content another way.

## Rules

- Do not search Work IQ for anything the pack left out. "Not included" means not included.
- Do not contact people listed in the pack on the successor's behalf without asking. Any email goes through Cowork's approval card and the contoso.com allow-list.
