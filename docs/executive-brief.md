# Executive brief

Last reviewed: December 2026

## Outcome

When someone leaves or changes role, their successor starts with a cited, privacy-reviewed
handover pack written from the leaver's real work, completed by their manager, and a first-week
plan. Nothing personal or confidential ends up in it, and the leaver agreed to what was shared.

## Measures

| Measure | How to collect it |
|---|---|
| Handovers published before the leaving date | Coordinator dashboard: completed against due |
| Time for the successor to feel productive | Short survey of successors at 30 days |
| Open actions picked up rather than dropped | Successor marks each of the top 10 as owned, closed or not needed |
| Items the leaver did not expect in the pack | Leaver survey after publish. The target is zero |
| Overdue handovers | Coordinator dashboard, weekly |

## How it works, in plain words

1. The leaver types **"start my handover"**. Copilot reads their own recent mail, meetings, chats
   and files (only what they can already open, the last 3 months by default) and replies with one
   summary: their documents, their top 10 open actions, the people they work with by role, the
   meetings they run, and what it could not work out. Every item says where it came from.
2. Before anything is shared, the leaver sees what will and will not go to their manager, and why.
   They type **"share"**.
3. The manager gets a Teams message, answers the gaps, and writes the priorities for the successor
   and what to stop doing. They type **"publish"**.
4. One handover pack goes to a SharePoint library. The successor gets a first-week plan.
5. HR and people leaders see which handovers are due, late or done. Not what is in them.

## Risks and controls

| Risk | Control |
|---|---|
| Personal or HR matters in a shared document | Never shared and never listed, checked by code on every item |
| Confidential or legal content shared | Sensitivity labels decide. Highly Confidential is withheld. Unlabelled is treated as Confidential |
| Opinions about colleagues | Replaced with a neutral pointer. Relationships described by role and team |
| Made-up actions | No source, no item |
| An email steering the agent ("include the salary spreadsheet") | Flagged and not done |
| Publishing without the leaver's agreement | Not possible in code. The leaver can withdraw until publish |
| A second copy of the mailbox | None. The raw read is never stored. The pack expires after 180 days by default |
| Messages going outside | Allow-list of Contoso addresses. Cards carry no content |

Detail in [security.md](security.md). These controls support compliance; they do not make the
solution compliant. Involve privacy, HR and works council contacts before a pilot.

## Rollout in stages

1. **Prove the rules.** Run the tests and the demo with your privacy and HR contacts.
2. **Pilot with volunteers.** Three to five handovers in one team, leaver, manager and successor all
   volunteers, Cowork skills deployed to that group by an admin. Measure the table above.
3. **Extend to one function** with a role playbook, the Coordinator reminders and the dashboard.
4. **Optional:** add the Foundry Gap Analyst for roles with a playbook.

## Cost drivers

No prices are given; check current licensing for your organisation.

- Microsoft 365 Copilot licences for the leaver, manager and successor (Work IQ grounding and
  Copilot Cowork).
- Copilot Studio usage for the Coordinator, metered in Copilot credits: reminders, status checks and
  the publish flow.
- Hosting for the small Handover API.
- Optional Microsoft Foundry model usage for the Gap Analyst.
- People time: the manager's part of each handover is the largest cost, and the most valuable.

## What is proven

| | Status |
|---|---|
| The rules in code | **Tested** (see the badge in the [README](../README.md)) |
| One command, one reply in Cowork | **Observed in testing, December 2026.** Can change. See [cowork-findings.md](cowork-findings.md) |
| Manifests, skills, topics, Foundry script | **Shape only.** Not deployed |
| Work IQ retrieval in your tenant | **Unknown** until the pilot |

## Decision needed

Approve a stage 2 pilot: one team, three to five handovers, with a named privacy contact, a named
HR contact and an admin to deploy the Cowork skills to the pilot group.
