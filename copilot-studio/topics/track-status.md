# Topic: Track status

**Trigger phrases:** "where is the handover for HO-2026-0142", "status of handover", "is the Category Manager handover done", "what is waiting on me".

## Flow

1. **Question:** if no handover id was given, ask "Which handover? Give me the id, for example HO-2026-0142, or say 'mine'." Store as `Topic.HandoverId`.
2. **Action:** call the Handover API `getHandover` (custom connector) with `Topic.HandoverId`, as the signed-in user. The API returns only handovers the user is a party to, or all handovers for HR and people leaders.
3. **Condition:** if the API returns 403 or 404, reply "I can't see that handover. It may not exist, or you may not be part of it." and end.
4. **Message:** reply with:
   - "**{role}, {team}** ({id})"
   - "State: {plain words for state}" (see [agent-instructions.md](../agent-instructions.md))
   - "Due: {dueDate}. {daysOverdue > 0 ? daysOverdue + ' days overdue.' : ''}"
   - "Waiting on: {waitingOn}"
5. **"Mine":** call `listMyHandovers` and show up to five, each on one line, with what the user needs to do next ("type share", "complete your sections", "type accept").

## Never

- Never show item titles, sources or pack text.
- Never say why a handover was withdrawn.
