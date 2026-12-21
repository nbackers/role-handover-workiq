# appPackage

The Microsoft 365 Copilot declarative agent package for **Role Handover**. It is the alternative to the Copilot Cowork plugin for organisations that prefer a Microsoft 365 Copilot agent.

| File | Purpose |
|---|---|
| `manifest.json` | Microsoft 365 app manifest (schema 1.19). Declares the declarative agent. |
| `declarativeAgent.json` | Declarative agent manifest (schema v1.5): instructions, capabilities, conversation starters, the Handover API action. |
| `instructions.md` | The agent's instructions, loaded with `$[file('instructions.md')]`. Under 8,000 characters. |
| `ai-plugin.json` | API plugin manifest (schema v2.2) for the Handover API, with confirmation cards on share and publish. |
| `openapi.yaml` | OpenAPI 3.0 design of the Handover API. The rules behind it are in `src/`; no hosted service is included. |

## Add icons before packaging

This repo contains no binary files apart from the demo screenshots. Before you package the app, add two icons here:

- `color.png`: 192 x 192, full colour
- `outline.png`: 32 x 32, white on transparent

Check the current icon requirements in the Microsoft 365 app manifest documentation.

## Placeholders

Every identifier is a `${{NAME}}` placeholder resolved by the Microsoft 365 Agents Toolkit from `env/.env.<environment>`. Never replace them with real values in source control.

| Placeholder | Where | What |
|---|---|---|
| `TEAMS_APP_ID` | `manifest.json` | Written by the toolkit at provision time |
| `OAUTH_REFERENCE_ID` | `ai-plugin.json` | The OAuth / Entra SSO registration for the Handover API |
| `OPENAPI_SERVER_URL` | `openapi.yaml` | Base URL of the Handover API you host |
| `HANDOVER_API_SCOPE` | `openapi.yaml` | Delegated scope exposed by the Handover API's Entra app registration |
| `AAD_APP_TENANT_ID` | `openapi.yaml` | Your tenant, set in your local env file only |

## Capabilities

`Email`, `TeamsMessages`, `Meetings`, `OneDriveAndSharePoint` and `People` are how the declarative agent reaches Work IQ grounding, as the signed-in user and permission-trimmed. They are unscoped here because a handover is about the person's own work wherever it lives. Check which scoping options your schema version supports if you want to narrow them.

Capability names, schema versions and fields change. **Verify against the current declarative agent schema and your Agents Toolkit version before packaging.**

## Differences from the Cowork plugin

- Copilot Chat shows intermediate text that Cowork collapses, but the instructions still ask for one reply per step so both surfaces behave the same.
- Confirmation cards come from the API plugin (`ai-plugin.json`) instead of Cowork's approval cards. The typed word is still required by the API.

## Licensing

Declarative agents grounded in a user's Microsoft 365 work data require a Microsoft 365 Copilot licence for that user. Check current licensing for your organisation.
