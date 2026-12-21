/**
 * Adaptive Cards for Teams: metadata only.
 *
 * The manager's card says a handover is ready and links to the review. The successor's card says
 * the pack is published. Neither card carries any item, title, detail or source: a Teams chat
 * is easy to forward and screenshot, and the card does not need content to do its job.
 *
 * assertMetadataOnly checks the finished card against every title, detail and source title in
 * the review and throws CardSafetyError if any appears. Recipients go through the outbound
 * allow-list separately (outbound.js).
 */

export class CardSafetyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CardSafetyError';
  }
}

const SCHEMA = 'http://adaptivecards.io/schemas/adaptive-card.json';

function facts(list) {
  return { type: 'FactSet', facts: list.map(([title, value]) => ({ title, value: String(value) })) };
}

function placeholderUrl(url) {
  return url ?? '${{HANDOVER_REVIEW_URL}}';
}

export function buildManagerReviewCard({ handover, counts, reviewUrl }) {
  return {
    $schema: SCHEMA,
    type: 'AdaptiveCard',
    version: '1.5',
    body: [
      { type: 'TextBlock', text: 'Handover ready for your review', weight: 'Bolder', size: 'Medium', wrap: true },
      {
        type: 'TextBlock',
        text: 'The leaver reviewed and shared this handover. Fill the gaps, add priorities for the successor and what to stop doing, then publish.',
        wrap: true,
        isSubtle: true,
      },
      facts([
        ['Handover', handover.id],
        ['Role', `${handover.role}, ${handover.team}`],
        ['Leaving date', handover.leavingDate],
        ['Items shared', counts.shareFull + counts.shareLink],
        ['Gaps to fill', counts.gaps],
        ['Please complete by', handover.dueDate],
      ]),
      { type: 'TextBlock', text: 'No handover content is shown in this card.', wrap: true, size: 'Small', isSubtle: true },
    ],
    actions: [{ type: 'Action.OpenUrl', title: 'Open review', url: placeholderUrl(reviewUrl) }],
  };
}

export function buildSuccessorCard({ handover, counts, packUrl }) {
  return {
    $schema: SCHEMA,
    type: 'AdaptiveCard',
    version: '1.5',
    body: [
      { type: 'TextBlock', text: 'Your handover pack is ready', weight: 'Bolder', size: 'Medium', wrap: true },
      facts([
        ['Handover', handover.id],
        ['Role', `${handover.role}, ${handover.team}`],
        ['Open actions', counts.openActions],
        ['People to meet', counts.peopleToMeet],
        ['Pack expires', handover.expiresAt],
      ]),
      { type: 'TextBlock', text: 'Type "take over" to Copilot to see your first-week plan.', wrap: true, size: 'Small', isSubtle: true },
    ],
    actions: [{ type: 'Action.OpenUrl', title: 'Open pack', url: packUrl ?? '${{HANDOVER_PACK_URL}}' }],
  };
}

/**
 * @param {object} card
 * @param {{ review: object, sourcesById: Map }} context
 */
export function assertMetadataOnly(card, { review, sourcesById }) {
  const text = JSON.stringify(card).toLowerCase();
  const forbidden = new Set();
  for (const i of review.items) {
    if (i.title) forbidden.add(i.title);
    if (i.detail) forbidden.add(i.detail);
    for (const id of i.sourceIds) {
      const t = sourcesById.get(id)?.title;
      if (t) forbidden.add(t);
    }
  }
  for (const f of forbidden) {
    if (f.length >= 6 && text.includes(f.toLowerCase())) throw new CardSafetyError(`Card contains handover content: "${f.slice(0, 40)}"`);
  }
  return true;
}
