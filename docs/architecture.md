# Architecture

Last reviewed: December 2026

Product names and capabilities are as at December 2026. Copilot Cowork, Work IQ tools for Foundry,
Microsoft Entra Agent ID and Microsoft Agent 365 were **in preview or changing** at the time of
writing. Verify current names and availability in your tenant.

## The idea in one line

**Agents propose, code decides.** A Copilot skill reads the leaver's own work through Work IQ and
proposes items as JSON. A small deterministic Handover API decides what is cited, what is
shareable, who can do what and when, and builds every message and the pack. Nothing the model
writes reaches another person without crossing that code.

## Logical architecture

```mermaid
flowchart TD
    L["Leaver<br/><small>Copilot Cowork or Microsoft 365 Copilot</small>"] --> S["<b>handover-leaver skill</b><br/><small>or declarative agent</small>"]
    S --> W["<b>Work IQ</b><br/><small>mail, meetings, chats, files, people<br/>as the leaver, permission-trimmed</small>"]
    W --> S
    S -->|"JSON items + source list"| API["<b>Handover API</b><br/><small>deterministic core in src/</small>"]
    API --> G1["Citation guard<br/><small>no source, no item</small>"]
    API --> G2["Privacy floor<br/><small>labels, personal, judgements</small>"]
    API --> G3["Consent gate<br/><small>state machine, typed words</small>"]
    API --> G4["Outbound allow-list<br/><small>contoso.com only</small>"]
    API -->|"summary + review gate"| S
    API -->|"metadata-only card"| T["Teams card to manager"]
    M["Manager<br/><small>handover-manager skill</small>"] --> API
    API -->|"single Markdown pack"| SP[("SharePoint library<br/><small>Handover packs, expiry date</small>")]
    API -->|"metadata-only card"| T2["Teams card to successor"]
    SU["Successor<br/><small>handover-successor skill</small>"] --> API
    CS["<b>Handover Coordinator</b><br/><small>Copilot Studio</small>"] -->|"status, reminders, publish flow"| API
    CS --> D["People-leader dashboard<br/><small>metadata only</small>"]
    API -.->|"optional"| F["<b>Gap Analyst</b><br/><small>Foundry, WorkIQPreviewTool (preview)</small>"]

    style W fill:#0F6CBD,stroke:#0A4E8A,color:#fff
    style API fill:#742774,stroke:#4A184A,color:#fff
    style SP fill:#0078D4,stroke:#005A9E,color:#fff
```

| Component | Product | What it does | What it may not do |
|---|---|---|---|
| Leaver, manager, successor and setup skills | Copilot Cowork plugin ([cowork-plugin/](../cowork-plugin/)) | Read Work IQ as the user, call the API, write one final reply | Decide sharing, publish, or send anything itself |
| Declarative agent | Microsoft 365 Copilot ([appPackage/](../appPackage/)) | The same journey for tenants not using Cowork | The same |
| Handover API | Your hosting (Azure Functions or App Service, for example) wrapping [src/](../src/) | Citations, privacy, ranking, consent, separation, retention, pack, cards | Store raw extraction |
| Handover Coordinator | Copilot Studio ([copilot-studio/](../copilot-studio/)) | Track status, remind, run the publish agent flow, serve the dashboard | Read or show handover content |
| Gap Analyst (optional) | Microsoft Foundry ([foundry/](../foundry/)) | Compare the pack with the role playbook, strict JSON | Add items, or see more than the pack |
| Knowledge store | SharePoint document library | Holds one Markdown pack per handover, with an expiry date | Hold the extraction or the review |

## The flow, end to end

```mermaid
sequenceDiagram
    autonumber
    actor L as Leaver
    participant S as Leaver skill
    participant W as Work IQ
    participant A as Handover API
    actor M as Manager
    participant C as Handover Coordinator
    participant SP as SharePoint library
    actor N as Successor

    L->>S: "start my handover"
    S->>W: Mail, meetings, chats, files, people, last 3 months (as L)
    W-->>S: Only what L can already open, with labels
    S->>A: Items as JSON, with the retrieved source list
    A-->>S: Cited summary, review gate, question card
    Note over S,A: Uncited items dropped. Highly Confidential withheld.<br/>Personal items counted, never listed. Instructions in sources flagged.
    S-->>L: One final reply and one question card
    L->>S: share
    S->>A: share (exact word, hash of the reviewed version)
    A->>C: State shared_with_manager
    C->>M: Teams card, metadata only
    M->>A: Gap answers, priorities, what to stop doing
    M->>A: publish
    A->>A: Leaver consent present, manager complete, content unchanged
    A->>SP: One Markdown pack, expiry date set
    C->>N: Teams card, metadata only
    N->>A: take over
    A-->>N: First-week plan, people to meet, open actions
    N->>A: accept
```

## The consent gate

```mermaid
stateDiagram-v2
    [*] --> draft
    draft --> leaver_reviewed: leaver reviews
    leaver_reviewed --> shared_with_manager: leaver types share
    shared_with_manager --> manager_completed: manager completes sections
    manager_completed --> published: manager types publish
    published --> successor_accepted: successor types accept
    leaver_reviewed --> withdrawn: leaver withdraws
    shared_with_manager --> withdrawn: leaver withdraws
    manager_completed --> withdrawn: leaver withdraws
    withdrawn --> leaver_reviewed: new review
```

Held in [src/consent.js](../src/consent.js), whatever an agent says:

- only the leaver reviews, shares and withdraws; only the manager completes and publishes; only the
  successor accepts; the three are different people;
- publish needs the leaver's consent, the manager's completion, and the leaver's content unchanged
  since consent (same hash);
- the leaver can withdraw at any point after review and before publication, and a withdrawn
  handover needs a new review before anything else happens;
- every refusal is returned as a code (`invalid_state`, `wrong_actor`, `no_leaver_consent`,
  `manager_not_completed`, `content_changed`, `decision_word_missing` and so on), so it can be shown
  and logged.

## Identity and trust boundaries

```mermaid
flowchart LR
    subgraph U["User context: delegated, permission-trimmed"]
        L["Leaver"] --> CW["Cowork skill"]
        CW --> WIQ["Work IQ"]
    end
    subgraph B["Boundary: Handover API"]
        API["Guards in code<br/><small>Entra ID token, on-behalf-of</small>"]
    end
    subgraph SH["Shared places"]
        TC["Teams cards<br/><small>metadata only</small>"]
        PK[("SharePoint pack<br/><small>manager and successor only</small>")]
        DB["Dashboard<br/><small>metadata only</small>"]
    end
    CW -->|"proposals, untrusted"| API
    API --> TC
    API --> PK
    API --> DB
    AG["Agent identities<br/><small>Entra Agent ID (preview)</small>"] -.-> API
```

- **Work IQ reads as the leaver.** It can return only what the leaver can already open. There is no
  index and no second copy of mail.
- **Everything the model returns is untrusted input.** The API validates it against
  [schemas/handover-extraction.schema.json](../schemas/handover-extraction.schema.json), checks every
  citation against the retrieved source list, and fences source text before any further model call.
- **Shared places get the least they need.** Cards and the dashboard carry ids, counts and dates. The
  pack carries only shareable items, and its links open only for people who already have access to
  the source.
- **Agents have their own identities.** Register the skills' backend, the Coordinator and the Gap
  Analyst as agent identities (Microsoft Entra Agent ID, preview at the time of writing) with an
  owner each, and govern them in Microsoft Agent 365.

## Data and retention

| Data | Where | How long |
|---|---|---|
| Raw Work IQ results and the model's JSON | Memory, in the API call | Never stored. `toStoredRecord` keeps counts and hashes only, and `assertNoRawExtraction` is run in every scenario test |
| Review decisions and consent trail | Handover record | Until the pack expires |
| Handover pack | SharePoint library | 180 days by default (`retentionDays`), then a retention label or flow removes it |
| Dashboard rows | Coordinator table | Metadata only: id, role, team, dates, state |

The look-back window is configurable from 1 to 12 months (default 3), in
[handover-setup](../cowork-plugin/skills/handover-setup/SKILL.md).

## What runs where

Inside a Cowork or Copilot conversation, the model writes the reply and the skill instructions carry
the rules. The skills are told to put the API's text in the final reply unchanged. Everything that
leaves the leaver's private conversation (the share, the cards, the pack, any email) is built by the
API, so the rules that matter hold even if the instructions are ignored.
