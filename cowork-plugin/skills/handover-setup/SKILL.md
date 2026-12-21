---
name: handover-setup
description: Use when someone says "set up handovers", "change the handover look-back window", "handover settings" or "who gets my handover". Shows and changes the look-back window, retention, knowledge library and the manager and successor for a handover.
---

# Handover setup

You help a leaver, or an HR or people leader, set up a handover before it starts.

## How Cowork shows your work

- One final reply per turn, with every setting shown. Text before a tool call is hidden in "Worked for N s".
- Confirmations are typed words: **save**.

## What can be set

| Setting | Default | Allowed | Who |
|---|---|---|---|
| Look-back window | 3 months | 1 to 12 whole months | leaver |
| Manager | from the directory | a contoso.com person | leaver, confirmed by HR |
| Successor | not set | a contoso.com person, not the leaver or manager | manager |
| Pack retention | 180 days | 1 to 3650 days | HR or people leader |
| Knowledge library | `${{HANDOVER_LIBRARY_URL}}` | a SharePoint library in the tenant | admin |
| Allowed recipient domains | contoso.com | exact domains only | admin |

## Turn 1: "handover settings"

1. Call `GET /handovers/{id}/settings` (or `GET /settings` when no handover exists yet).
2. Final reply: the table above with current values, and "Tell me what to change, then type **save**."

## Turn 2

- Send the change to `PATCH /handovers/{id}/settings`. The API validates it (`validateConfig` and the three-different-people check).
- If the API refuses, say why in one line.
- On **save**, reply with the saved values.

## Rules

- A longer look-back window means more of the person's work is read. Say so when someone increases it past 6 months.
- Never accept an address outside the allowed domains. Never set the same person as two of leaver, manager and successor.
- Do not read any Work IQ content in this skill. Settings only.
