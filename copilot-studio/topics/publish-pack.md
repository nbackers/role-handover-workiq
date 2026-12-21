# Topic: Publish pack (agent flow)

**Trigger:** the manager types **publish** in the Handover Coordinator, the Cowork manager skill, or the declarative agent. All three call the same agent flow.

## Agent flow: Publish handover pack

| Step | Action | Notes |
|---|---|---|
| 1 | **When an agent calls the flow** with inputs `handoverId`, `word`, `actor` | `actor` is the signed-in user's UPN from the agent, not typed by anyone |
| 2 | **HTTP with Microsoft Entra ID** to the Handover API `publishHandover` | The API runs `transition(handover, 'publish', ...)` then `buildPack(...)` |
| 3 | **Condition:** API returned 409 | Return the `code` to the agent (for example `no_leaver_consent`, `manager_not_completed`, `consent_withdrawn`, `pack_refused`). Stop |
| 4 | **SharePoint: Create file** in `${{HANDOVER_LIBRARY_URL}}`, folder `/{team}/{handoverId}`, name `{handoverId}-handover-pack.md`, content = `packMarkdown` from the API | One Markdown file. No attachments |
| 5 | **SharePoint: Update file properties**: `HandoverId`, `Role`, `Team`, `PublishedAt`, `ExpiresAt` | The library's retention label or a scheduled flow deletes the file at `ExpiresAt` |
| 6 | **SharePoint: Grant access** to the successor and the manager only (read for the successor, edit for the manager) | Break inheritance on the folder; do not share with "People in Contoso" |
| 7 | **Allow-list check** for the successor's address (Handover API `checkRecipients`) | Fail closed |
| 8 | **Teams: Post card** from [flows/cards/successor-ready.json](../../flows/cards/successor-ready.json) to the successor | Metadata only |
| 9 | **Respond to the agent** with `state`, `libraryUrl`, `expiresAt` | The agent replies in one line |

## Why the API builds the pack, not the flow

The pack builder refuses anything that is not shareable, uncited, names a withheld item, mentions a personal matter, contains an external address or links somewhere that is not a cited source. Keeping that in code means the same tests cover every surface. The flow only stores what the API returns.

## Retention

- `ExpiresAt` defaults to 180 days after publication (`retentionDays` in the handover settings).
- Apply a Microsoft Purview retention label to the library, or run a scheduled flow that deletes packs past `ExpiresAt`. Check which your organisation's records policy requires.
- The raw extraction (sources, snippets, model output) is never stored. Only the record and the published pack are.
