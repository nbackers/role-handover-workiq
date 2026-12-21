# Copilot Cowork plugin: Role Handover

Four skills, one per person in the handover plus setup:

| Skill | Who | Starts with | Typed decision |
|---|---|---|---|
| [handover-leaver](skills/handover-leaver/SKILL.md) | the person leaving or changing role | "start my handover" | **share**, **review**, **withdraw** |
| [handover-manager](skills/handover-manager/SKILL.md) | their manager | "review handover" or the Teams card | **publish** |
| [handover-successor](skills/handover-successor/SKILL.md) | the successor | "take over" or the Teams card | **accept** |
| [handover-setup](skills/handover-setup/SKILL.md) | leaver, HR or people leader, admin | "handover settings" | **save** |

The skills read Work IQ as the signed-in person and propose. The deterministic Handover API (the code in `src/`) decides what may be shared, published or sent. The skills never build the shared version themselves.

## Design rules that come from testing

These come from testing Copilot Cowork in December 2026. They describe observed behaviour, which can change. See [docs/cowork-findings.md](../docs/cowork-findings.md).

- Everything the person needs is in the **final reply** of the turn, or in a question card. Text written before a tool call or a card is collapsed into "Worked for N s" and most people never open it.
- One command, one readable summary. No multi-step wizard, no multi-message screens.
- Decisions are typed words (share, publish, accept). They were more reliable than anything else we tried.
- Email goes through Cowork's own approval card (rich preview, Send button) and the outbound allow-list.

## Sharing the plugin

Observed in December 2026; verify against current documentation:

1. The maker opens **Plugins**, selects the plugin, then **Share**, and chooses **Only you** or **Specific users**.
2. Sharing does not install it. Recipients find it under **Shared with me** and enable it themselves.
3. An admin can deploy it to users or groups instead, which is the better route for a whole team of people leaders.

## Packaging

`plugin.json` is illustrative. We could not verify a published package schema for Cowork plugins at the time of writing, so treat the field names as placeholders and check the current documentation. The `skills/<name>/SKILL.md` layout with `name` and `description` front matter is what we tested.

Settings use `${{NAME}}` placeholders. No secrets live in this folder.
