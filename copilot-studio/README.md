# Copilot Studio: Handover Coordinator

The Cowork skills and the declarative agent help one person with one handover. The **Handover Coordinator** runs the process across many handovers: it tracks status, reminds managers, publishes finished packs to the SharePoint library with an agent flow, and gives HR and people leaders a dashboard of handovers due, overdue and completed.

> **Not built or exported here.** This is a design you build in Copilot Studio. Tool names, settings labels and preview status are as at December 2026 and change often. **Verify the current names in your tenant.** Nothing here has been run against a live tenant.

| File | Purpose |
|---|---|
| [agent-instructions.md](agent-instructions.md) | The agent's instructions, to paste into the Instructions field |
| [topics/track-status.md](topics/track-status.md) | "Where is the handover for HO-2026-0142?" |
| [topics/remind-manager.md](topics/remind-manager.md) | Scheduled and on-demand reminders to managers |
| [topics/publish-pack.md](topics/publish-pack.md) | Agent flow that publishes the pack to SharePoint after the checks pass |
| [topics/dashboard.md](topics/dashboard.md) | People-leader dashboard: metadata only |

## What it can see

The Coordinator works on **metadata only**: the stored handover records produced by `toStoredRecord` in [src/retention.js](../src/retention.js). It never reads the leaver's mail, chats or files, and it does not need Work IQ tools. The published pack text is in the SharePoint library, where people with access read it; the Coordinator does not summarise it for anyone.

| Field | Shown on the dashboard | Notes |
|---|---|---|
| Handover id, role, team | yes | |
| Leaving date, due date | yes | |
| State, status, days overdue, waiting on | yes | Status is computed by `buildDashboard` |
| Leaver, manager, successor | no | Kept for reminders only, never shown to people leaders in bulk |
| Item titles, details, sources | never stored | `assertNoRawExtraction` refuses them |
| Pack Markdown | stored after publish only | In the library, not on the dashboard |

## Tools and connections

| Tool | Connector / type | Credentials |
|---|---|---|
| Handover API (records, transitions) | Custom connector over [openapi.yaml](../appPackage/openapi.yaml), Entra OAuth | End user for people, a managed identity for the scheduled reminder |
| Publish pack | Agent flow ([topics/publish-pack.md](topics/publish-pack.md)) with the SharePoint connector | Flow connection reference scoped to the handover library |
| Teams card | Agent flow with the Teams connector, "post card in chat" | Flow connection reference |

Do not add mail send or Teams post tools to the agent itself. Flows send, after the allow-list check.

## Authentication

- People talk to the agent with Microsoft Entra ID sign-in. Calls to the Handover API carry their identity, and the API decides what each role may see.
- The scheduled reminder runs as the flow's connection. Give it read access to handover metadata and nothing else.
- Use an Entra Agent ID for the agent where your tenant supports it (preview at the time of writing) so its actions are attributable.

## Environment

- Build in a Managed Environment with data policies that block connectors the agent does not need.
- Keep the agent in the same geography as the handover library.
- Publish to Teams and Microsoft 365 Copilot for HR and people leaders only. Leavers, managers and successors use the Cowork plugin or the declarative agent.
