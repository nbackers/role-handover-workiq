# Security

## Reporting a vulnerability

Please report security issues privately, using GitHub's **private vulnerability reporting** on this
repository (Security tab, "Report a vulnerability"). Do not open a public issue for a security
problem.

Include what you found, how to reproduce it with synthetic input, and what impact you think it has.
This is a personal sample repository with no support commitment, but reports will be read and
acknowledged as soon as practical.

## In scope

- A rule in [src/](src/) that lets through something it should block: an uncited item, a Highly
  Confidential or personal item reaching the pack or a card, a judgement about a person, an
  instruction in a source being followed, a publish without consent, a section edited by the wrong
  person, a message to an address outside the allow-list, or raw extraction being stored.
- A skill, manifest, topic, card template or design document that would, if followed, widen access
  to work data, use maker credentials for Work IQ, or give an agent excessive agency.
- A secret, real identifier or real content committed to the repo.

## Out of scope

- Vulnerabilities in Microsoft 365 Copilot, Copilot Cowork, Work IQ, Copilot Studio, Microsoft
  Foundry, Teams, SharePoint, Microsoft Entra, Agent 365 or Purview themselves. Report those to the
  Microsoft Security Response Center through its public reporting process.
- Issues in your own tenant's configuration.

## What this repo contains

- **No secrets.** Every id, URL and credential reference is a placeholder of the form
  `${{NAME}}`, or a `contoso.com` / `.example` value. Real `.env` files are ignored by git.
- **No real data.** All companies, people and content are fictional.
- **Checks.** [tests/repo.test.js](tests/repo.test.js) rejects GUIDs, secret-like strings and email
  addresses outside fictional domains. CI also runs gitleaks.

The threat model is in [docs/security.md](docs/security.md). If you deploy anything based on this
repo, keep real values in your deployment tooling's secret store, not in files.
