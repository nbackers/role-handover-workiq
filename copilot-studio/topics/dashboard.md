# Topic: Dashboard (people leaders)

**Trigger phrases:** "handover dashboard", "which handovers are overdue", "how many handovers are due this month".

**Who:** HR and people leaders only. The topic checks the signed-in user is in the `${{PEOPLE_LEADERS_GROUP}}` security group before it runs. Others get "The dashboard is for HR and people leaders."

## Flow

1. **Action:** call `listHandovers` (metadata only) for the user's scope: their organisation unit, or all for HR.
2. **Compute:** totals and rows with the same rules as `buildDashboard` in [src/dashboard.js](../../src/dashboard.js):
   - **overdue**: still open (draft, leaver reviewed, shared with manager, manager completed) and the due date has passed;
   - **due**: still open and not yet past the due date;
   - **completed**: published or accepted by the successor;
   - **withdrawn**: the leaver withdrew.
3. **Message:** an Adaptive Card with four totals, then up to 20 rows sorted overdue first: id, role, team, due date, status, days overdue, waiting on.
4. **Follow-up:** "Remind the manager for HO-2026-0139" hands over to the [Remind manager](remind-manager.md) topic.

## What the dashboard never shows

- Names of leavers, managers or successors.
- Item titles, sources, pack text, or counts of personal or withheld items.
- Why a handover was withdrawn.

For a bigger view, the same metadata can feed a Power BI report over the handover records. Keep the same columns.

See the mock at [demo/index.html#dashboard](../../demo/index.html#dashboard).
