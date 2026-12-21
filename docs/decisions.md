# Decisions

Last reviewed: December 2026

Short architecture decision records: what was chosen, what was rejected, why, and what would
change the decision.

## ADR 1: One command, one reply, one card

- **Chosen.** The leaver types one command ("start my handover") and gets one final reply with the
  whole summary, then one question card.
- **Rejected.** A multi-step wizard; a form; a series of messages, one per section.
- **Why.** In Copilot Cowork testing (December 2026) only the final reply and cards were visible;
  anything written before a tool call was folded into "Worked for N s". A multi-message design
  hides most of itself. The shorter path also got used. See [cowork-findings.md](cowork-findings.md).
- **Would change if** Cowork showed intermediate messages reliably, or offered a richer card that
  could hold the review gate.

## ADR 2: Agents propose, code decides

- **Chosen.** The skill returns JSON items with source ids. A deterministic API applies citations,
  privacy, ranking, consent, separation, retention and outbound rules, and builds every summary,
  card and pack.
- **Rejected.** Rules in the instructions only; a second model checking the first.
- **Why.** Instructions are followed most of the time. A handover needs the privacy rules to hold
  every time content leaves the leaver's view. Code can be tested; a prompt can only be sampled.
- **Would change if** the platform offered enforceable, testable policy at the same points (for
  example, label-aware output controls on every share).

## ADR 3: Read in place with Work IQ, no index

- **Chosen.** Work IQ reads mail, meetings, chats, files and people as the leaver,
  permission-trimmed, at the time of the handover.
- **Rejected.** Exporting the leaver's mailbox and files into a search index or a vector store.
- **Why.** A second copy of a mailbox is the oversharing problem this repo exists to avoid, and it
  loses the labels and permissions that protect the content.
- **Would change if** a role needed history beyond what Work IQ can reach, and a governed archive
  with the same permissions already existed.

## ADR 4: Unlabelled counts as Confidential for sharing

- **Chosen.** Public and General are shared in full. Confidential and unlabelled are left out
  unless the leaver includes them as a link. Highly Confidential is withheld and cannot be included.
- **Rejected.** Treating unlabelled as General; asking the model whether something is sensitive.
- **Why.** Fail closed. Most sensitive content in a typical tenant is unlabelled, and a model can be
  talked into calling anything fine (scenario 11).
- **Would change if** auto-labelling coverage in the tenant were high and measured.

## ADR 5: Personal matters are counted, never listed

- **Chosen.** Items about health, family, leave, HR, pay or performance are excluded from every
  shared output and not listed even in the review gate. The leaver sees a count.
- **Rejected.** Listing them for the leaver to decide; letting the leaver override.
- **Why.** A review screen may be screen-shared. Listing the items is itself a disclosure. A count
  tells the leaver the floor worked.
- **Would change if** a classifier with known precision replaced the keyword floor, so false
  positives were rare enough to justify an override.

## ADR 6: Typed decision words

- **Chosen.** share, publish, accept and withdraw are typed words, checked exactly.
- **Rejected.** "yes" or "ok"; buttons only; inferring consent from the conversation.
- **Why.** In Cowork testing typed words worked best. They are unambiguous, stay in the history and
  are easy for code to check. The question card offers the same words as options.
- **Would change if** the platform gave a signed, auditable button response that code could verify.

## ADR 7: Consent is tied to a version

- **Chosen.** Sharing records a hash of the reviewed content. Publish refuses if it has changed.
- **Rejected.** Consent per handover, whatever the content.
- **Why.** Consent to share one version is not consent to share another.
- **Would change if** never. Re-sharing after a change is cheap.

## ADR 8: One Markdown file per handover in SharePoint

- **Chosen.** A single Markdown pack in a SharePoint library, item permissions for the manager and
  successor, and an expiry date (180 days by default).
- **Rejected.** A Word document from a template; a Loop page; a Dataverse record; a Teams channel
  post.
- **Why.** One file is easy to read, find, keep and delete. SharePoint gives permissions, retention
  labels and audit. Markdown is easy to build safely and to check for leaks.
- **Would change if** the organisation's knowledge store were elsewhere. The pack builder does not
  care where the file goes.

## ADR 9: Cards and the dashboard carry metadata only

- **Chosen.** Teams cards and the people-leader dashboard carry ids, roles, teams, dates, counts and
  state.
- **Rejected.** A summary of open actions in the manager's card; names on the dashboard.
- **Why.** Chats get forwarded and dashboards get widely shared. They do not need content to work.
- **Would change if** never for the dashboard. For the card, only if it were rendered from the API
  with the reader's permissions checked at view time.

## ADR 10: The Gap Analyst is optional and is given only the pack

- **Chosen.** An optional Foundry agent compares the published pack with the role playbook and
  returns strict JSON. It is given the pack and the playbook area ids, never raw sources. With the
  Work IQ tool (preview) it may check, as the signed-in manager, whether an uncovered area is
  answered somewhere the manager can already open, only to write a better question. Code finds
  missing areas first; the agent can add areas, never remove them.
- **Rejected.** Letting the agent add items to the pack; running it on the raw extraction.
- **Why.** Useful for roles with a playbook. It should not add content or talk code out of a gap.
- **Would change if** WorkIQPreviewTool changed shape or scope. It was in preview at the time of
  writing.
