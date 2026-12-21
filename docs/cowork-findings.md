# Copilot Cowork: observed behaviour

Last reviewed: December 2026

These are **observations from hands-on testing of Copilot Cowork in December 2026**, recorded
because they shaped how the skills in [cowork-plugin/](../cowork-plugin/) are written. They are
observed behaviour, not documented guarantees. **Cowork is changing quickly and any of this can
change.** Check current Microsoft documentation, and retest, before you rely on it.

## What the user actually sees

| Observed (December 2026) | What it means for a skill |
|---|---|
| The user sees only the **final reply** of each turn | Put everything the user needs to read in the final reply |
| **Question cards** are shown: the question, option labels with descriptions, a free-text box and Skip | Use a card for a decision. Put what each option does in its description |
| Cowork's own **approval cards** are shown | Let Cowork's approval card carry the send step, not a homemade one |
| Anything the skill writes before a tool call, or before a card, is folded into a collapsed **"Worked for N s"** block | Do not write the summary and then call a tool. The summary disappears into the block |
| Multi-message "screens" do not survive: only the last message is visible | Do not design a wizard. One command, one reply, one card |

The leaver skill is written to this: it calls the tools first, then writes one final reply with the
whole summary, then offers one question card. See
[skills/handover-leaver/SKILL.md](../cowork-plugin/skills/handover-leaver/SKILL.md) and the
[#cowork demo view](screenshots/cowork.png).

## Decisions

- **Typed words worked best.** "share", "publish", "accept", "send". A typed word is unambiguous,
  appears in the conversation history, and is easy for code to check. The consent gate in
  [src/consent.js](../src/consent.js) accepts a decision only when the reply is exactly the word
  (case and one trailing full stop ignored). "yes", "ok" and "share?" do not count.
- The question card offers the same words as option labels, so a click and a typed word arrive as
  the same text.

## Email

- Before Cowork sends an email it shows a **rich approval preview with a Send button**. The person
  sends; the skill does not.
- The skills still run the outbound allow-list first ([src/outbound.js](../src/outbound.js)), so a
  blocked recipient never reaches the preview.

## Sharing a plugin

Observed in December 2026. **Verify against current documentation**, because this is the area most
likely to change.

1. The plugin maker opens **Plugins**, selects the plugin, and chooses **Share**.
2. The options were **Only you** or **Specific users**.
3. **Sharing does not install the plugin.** Recipients find it under **Shared with me** and enable
   it themselves.
4. Alternatively, an **admin can deploy** the plugin to users or groups, which avoids every person
   enabling it by hand.

For a handover, where the leaver, manager and successor all need the skills, admin deployment to a
group is simpler than asking each person to enable a shared plugin.

## What this repo does not know

- The exact plugin manifest format. [cowork-plugin/plugin.json](../cowork-plugin/plugin.json) is
  illustrative and says so.
- Whether these behaviours differ by tenant, licence or release ring.
- How long a turn can run before Cowork stops it. The handover skill keeps to one Work IQ read and
  one API call per turn.

If you test any of this, the
[verification issue template](../.github/ISSUE_TEMPLATE/verification_result.yml) asks for the date
and what you saw.
