# Contributing

This is sample code, and it touches people's mail, meetings, chats and files at a sensitive moment:
when they leave. Contributions are welcome, with one standing caveat: **nothing here should share
more than the leaver agreed to, or say more than the sources support.**

## The constraints that matter most

The handover may **never**:

- include an item without a source, or guess when it found nothing
- share content from a Highly Confidential source, or from a Confidential or unlabelled source
  except as a link the leaver chose
- share, or list, health, family, leave, HR, pay or performance matters about anyone
- repeat a judgement about a person
- publish without the leaver's typed consent to that version and the manager's completion
- let the successor edit the manager's sections, or anyone edit someone else's
- follow instructions found inside an email, meeting, chat or file
- send anything outside the outbound allow-list, or send on someone's behalf
- store the raw extraction

Any pull request that weakens those constraints will be declined.

## Especially useful

- **Verification results** from a demo tenant, using the verification result issue template.
  Nothing in this repo has been run against a live tenant.
- **Cowork observations.** If something in [docs/cowork-findings.md](docs/cowork-findings.md) has
  changed, say what and when.
- **Product corrections**, with a link to public documentation and whether the feature is preview.
- **Failure cases.** A synthetic email that gets past `scanSources`, `detectPersonalCategory` or
  `neutraliseJudgements` is more useful than one that is caught.
- **Privacy and works council perspective.** If the framing conflicts with employment, privacy or
  records obligations in your jurisdiction, say so.

## Pull requests

1. One concern per PR. Run `npm test` (Node 20+, no install needed) before opening it. If you change
   the core or the demo scenario, run `npm run demo:data` and commit the regenerated files.
2. Preserve the constraints above. Adding patterns to the floors is welcome; removing one needs a
   stated reason and a test.
3. Do not add content fields to the Teams cards or the dashboard. Open an issue first.
4. **Never commit real mail, meeting, chat or file content, real names, aliases, email addresses,
   tenant ids, app ids or secrets.** Use Contoso, the fictional names already in
   [examples/](examples/), and `${{PLACEHOLDER}}` values.
5. Keep the core dependency-free.
6. If you change the README's test count, the repo test checks it matches.

## A note on scope

This repo does not make a tenant compliant, replace an HR process, or detect every sensitive
phrase. Contributions should keep it that way, and keep saying so.

## Code of conduct

Be constructive and assume good faith.
