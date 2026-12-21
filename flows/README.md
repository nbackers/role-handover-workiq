# Flows and cards

The Teams cards and the outbound path. Both cards are generated from [src/cards.js](../src/cards.js) by `npm run demo:data`, so the templates here are exactly what the tested code builds.

| File | Sent to | When | Carries |
|---|---|---|---|
| [cards/manager-review.json](cards/manager-review.json) | the manager, in Teams | the leaver types **share** | handover id, role, team, leaving date, number of items shared, number of gaps, due date, link to the review |
| [cards/successor-ready.json](cards/successor-ready.json) | the successor, in Teams | the manager types **publish** | handover id, role, team, number of open actions, number of people to meet, pack expiry, link to the pack |

Values in `${...}` are Adaptive Card template fields, filled by the flow. `${{HANDOVER_REVIEW_URL}}` and `${{HANDOVER_PACK_URL}}` are deployment placeholders.

## Metadata only

Neither card carries an item, a title, a detail or a source. A Teams chat is easy to forward and screenshot, and the card does not need content to do its job. `assertMetadataOnly` checks every card against every title, detail and source title in the review and throws if any appears. The scenario tests run that check on every card in every scenario.

## Outbound allow-list

Every card and email goes through `guardOutbound` in [src/outbound.js](../src/outbound.js) first:

- exact domain match on `contoso.com` (configurable, never suffix matching, so `contoso.com.example` and `mail.contoso.com` are blocked);
- To, Cc and Bcc are checked together, and one blocked address blocks the whole message;
- a malformed address is blocked, and a message with no To recipient is blocked.

## Email

Cowork sends email through its own approval card: a rich preview with a Send button (observed in December 2026, see [docs/cowork-findings.md](../docs/cowork-findings.md)). The skill drafts; the person presses Send. The allow-list runs before the draft is offered, so a blocked recipient never reaches the approval card.

In the declarative agent and Copilot Studio routes there is no email from the agent itself. The publish agent flow ([copilot-studio/topics/publish-pack.md](../copilot-studio/topics/publish-pack.md)) posts the Teams card after the same check.

## Platform controls to add

- A Microsoft Purview DLP policy on Teams and Exchange for the sensitive information types your organisation uses, as a second line behind the card check.
- Power Platform data policies in the Managed Environment so the flows can use only the SharePoint, Teams and HTTP with Microsoft Entra ID connectors.
