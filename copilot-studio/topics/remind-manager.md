# Topic: Remind manager

**Triggers:** a scheduled agent flow every working day at 09:00 local time, or a people leader saying "remind the manager for HO-2026-0139".

## Flow (agent flow)

1. **Get records:** call `listHandovers` with `state in (shared_with_manager, manager_completed)`. Metadata only.
2. **For each record:**
   - Skip if a reminder was sent for this handover today (`lastReminderAt` on the record).
   - Compute status with the same rule as `dashboardStatus` in [src/dashboard.js](../../src/dashboard.js): overdue if the due date has passed.
   - Build the card from [flows/cards/manager-review.json](../../flows/cards/manager-review.json). Fill only: handover id, role, team, leaving date, items shared (count), gaps to fill (count), due date, and the review URL.
   - **Allow-list check:** call the Handover API `checkRecipients` with the manager's address. If blocked, do not send; log `recipient_blocked` on the record and alert the HR owner.
   - Post the card to the manager in Teams (Teams connector, "Post card in a chat or channel", as the flow bot).
   - Write `lastReminderAt`.
3. **On-demand:** the same steps for one handover, after confirming with the people leader: "Send a reminder to the manager for HO-2026-0139? Type **send**."

## Rules

- At most one reminder per handover per working day.
- The card carries metadata only. `assertMetadataOnly` in [src/cards.js](../../src/cards.js) is the check to port into the flow (or into the API that builds the card).
- Never remind the leaver after they withdrew.
