# Demo script

Last reviewed: December 2026

A 7 to 10 minute walkthrough using the static demo in [demo/](../demo/) and the scenario tests.
Everything shown is rendered from synthetic fixtures by the tested code. **The demo views are
illustrative mocks, not product screenshots**, and each view says so.

## Before you start

```powershell
npm test                 # all tests pass, no dependencies
npm run demo:data        # regenerates demo/data.js and flows/cards/*.json from examples/14
start demo/index.html    # opens from file://, no server needed
```

The story: Adele Vance, Category Manager in Indirect Procurement at Contoso, leaves on
23 December 2026. Her manager is Megan Bowen. Lee Gu takes over. All names are fictional.

## 1. The problem (1 minute)

"When someone leaves, their knowledge leaves with them. The handover document is written in the
last week from memory. It is generic, misses open commitments, and either nobody reads it or it
overshares. The successor spends weeks finding out who to talk to."

## 2. One command (2 minutes): #cowork

![Cowork view](screenshots/cowork.png)

- Adele types **start my handover**. That is the only command.
- Point at the collapsed **Worked for 41 s** block: the reading happened there and is hidden, which
  is how Cowork behaved in testing. Everything Adele needs is in the final reply.
- Walk the reply: top open actions with sources and why they rank where they do, files, key
  relationships by **role and team only**, recurring meetings, and **gaps**: what it could not work
  out.
- The last section says what will and will not be shared before anything is.
- The question card: **share** or **review**, free text, Skip.

## 3. The privacy review gate (2 minutes): #review

![Review view](screenshots/review.png)

- 21 items found, 14 can be shared, 1 as a link only.
- The Highly Confidential legal thread is withheld. It cannot be included even if Adele asks.
- Two items from an unlabelled file are left out unless she includes them as links. Unlabelled
  counts as Confidential.
- Three personal or HR items are **counted, not listed**, even here.
- One email tried to instruct the handover. It was flagged, and what it asked for is not done.
- One remark about a colleague was replaced with a pointer.
- "These rules are code. The model proposed; the API decided." Adele types **share**.

## 4. The manager (1.5 minutes): #manager

![Manager view](screenshots/manager.png)

- Megan gets a Teams card with **metadata only**: id, role, dates, counts. No content.
- She answers two of the three gaps and writes the two sections only a manager can: priorities for
  the successor, and what to stop doing.
- Publish is blocked unless Adele shared, Megan completed, and the content is the version Adele
  saw. Show `examples/06-publish-before-consent.json` if asked.
- Megan types **publish**.

## 5. The pack and the successor (1.5 minutes): #pack and #successor

![Pack view](screenshots/pack.png)

- One Markdown file in a SharePoint library, with an expiry date and a consent trail. Every item
  cites a source; links open only for people who already have access.
- "Not included" says how many were left out, without listing them.

![Successor view](screenshots/successor.png)

- Lee gets a card, types **take over**, and sees a first-week plan, the people to meet by role, and
  the open actions he now owns. He cannot edit Megan's sections.

## 6. People leaders (1 minute): #dashboard

![Dashboard view](screenshots/dashboard.png)

- Due, overdue, completed and withdrawn handovers. No names and no content.
- The Copilot Studio Handover Coordinator keeps these records and reminds whoever a handover is
  waiting on.

## 7. Close (30 seconds)

- Show `npm test` passing, and name two scenarios: the external email blocked
  (`08-external-recipient-blocked`) and the agent returning prose (`10-prose-output-stops`).
- "Nothing here has been run against a live tenant. The tests prove the rules, not the product."

## Questions you may get

| Question | Answer |
|---|---|
| Does this read other people's mail? | No. Work IQ reads as the leaver and returns only what they can already open |
| Is the mailbox copied anywhere? | No. Raw extraction is never stored. The stored record is counts and hashes |
| Can the leaver change their mind? | Yes, by typing **withdraw**, until the pack is published |
| What if the leaver is a new starter? | It says plainly that it found nothing, and the manager still writes priorities |
| Can it email the pack outside Contoso? | No. The allow-list blocks it before Cowork's approval card is shown |
| What does it cost? | Depends on your licences and Copilot credit use. Check current licensing |
