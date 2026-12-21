/**
 * The review: what the leaver sees before anything is shared.
 *
 * buildReview takes the agent's proposed extraction and the retrieval's source metadata, and
 * applies every deterministic step in order:
 *
 *   1. citation guard     no source, no item (citations.js)
 *   2. injection scan     sources that try to steer the handover (fence.js)
 *   3. privacy floor      one status per item, from labels and personal terms (privacy.js)
 *   4. relationships      role and team only; any name the model wrote in the title is dropped
 *   5. leaver decisions   exclude anything; include a flagged item as a link only; nothing else
 *   6. ranking            top 10 open actions (ranking.js)
 *   7. gaps               the agent's gaps plus what code can see is missing
 *
 * The review is transient. It is shown to the leaver and used to build the pack, and is never
 * stored (retention.js).
 */

import { applyCitationGuard, DROP_REASON_TEXT, indexSources } from './citations.js';
import { scanSources, STEERING_FLAGS } from './fence.js';
import { allowedModes, classifyItem, defaultMode } from './privacy.js';
import { rankActions } from './ranking.js';
import { DEFAULT_LOOKBACK_MONTHS } from './retention.js';
import { sha256, subtractMonths } from './util.js';

const KIND_ORDER = ['action', 'file', 'relationship', 'meeting'];

function cleanRelationship(item) {
  const role = String(item.role ?? '').trim();
  const team = String(item.team ?? '').trim();
  if (!role || !team) return null;
  return { ...item, title: `${role}, ${team}` };
}

function plural(n, one, many) {
  return `${n} ${n === 1 ? one : many}`;
}

/**
 * @param {{ extraction: object, sources: object[], today: string, lookbackMonths?: number,
 *   decisions?: { exclude?: string[], includeAsLink?: string[] } }} input
 */
export function buildReview({ extraction, sources, today, lookbackMonths = DEFAULT_LOOKBACK_MONTHS, decisions = {} }) {
  const windowFrom = subtractMonths(today, lookbackMonths);
  const sourcesById = indexSources(sources);
  const sourceFlags = scanSources(sources);

  const { kept, dropped } = applyCitationGuard(extraction.items, sourcesById, { windowFrom });

  const shaped = [];
  for (const item of kept) {
    if (item.kind !== 'relationship') {
      shaped.push(item);
      continue;
    }
    const r = cleanRelationship(item);
    if (r) shaped.push(r);
    else dropped.push({ id: item.id, kind: item.kind, reason: 'no_role_or_team' });
  }

  const exclude = new Set(decisions.exclude ?? []);
  const asLink = new Set(decisions.includeAsLink ?? []);
  const refused = [];

  const items = shaped
    .map((i) => classifyItem(i, sourcesById, { sourceFlags, steeringFlags: STEERING_FLAGS }))
    .map((i) => {
      const modes = allowedModes(i.status);
      let mode = defaultMode(i.status);
      if (asLink.has(i.id)) {
        if (modes.includes('link')) mode = 'link';
        else refused.push({ id: i.id, status: i.status, requested: 'link' });
      }
      if (exclude.has(i.id)) mode = 'none';
      return { ...i, mode, allowedModes: modes };
    })
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.id < b.id ? -1 : 1));

  const visible = items.filter((i) => i.status !== 'personal');
  const shared = items.filter((i) => i.mode !== 'none');

  const privateTopActions = rankActions(visible.filter((i) => i.status !== 'steered'), { today });
  const sharedTopActions = rankActions(shared, { today });

  const gaps = [...(extraction.gaps ?? [])];
  if (dropped.length) {
    const byReason = {};
    for (const d of dropped) byReason[d.reason] = (byReason[d.reason] ?? 0) + 1;
    for (const [reason, n] of Object.entries(byReason)) {
      const text = DROP_REASON_TEXT[reason] ?? 'had no role and team I could show';
      gaps.push(`${plural(n, 'possible item', 'possible items')} ${text} and ${n === 1 ? 'was' : 'were'} left out.`);
    }
  }
  const undated = visible.filter((i) => i.kind === 'action' && !i.due).length;
  if (undated) gaps.push(`${plural(undated, 'open action has', 'open actions have')} no due date I could find.`);
  if (items.length === 0) {
    gaps.push(`I found nothing in your mail, meetings, chats or files from the last ${lookbackMonths} months that looks like work to hand over.`);
  } else {
    if (!visible.some((i) => i.kind === 'meeting')) gaps.push('I could not find any recurring meetings that you run.');
    if (!visible.some((i) => i.kind === 'relationship')) gaps.push('I could not identify key working relationships.');
  }

  const count = (pred) => items.filter(pred).length;
  const counts = {
    found: items.length,
    dropped: dropped.length,
    shareFull: count((i) => i.mode === 'full'),
    shareLink: count((i) => i.mode === 'link'),
    notShared: count((i) => i.mode === 'none'),
    flagged: count((i) => i.status === 'flagged'),
    withheld: count((i) => i.status === 'withheld'),
    personal: count((i) => i.status === 'personal'),
    steered: count((i) => i.status === 'steered'),
    neutralised: count((i) => i.neutralised),
    gaps: gaps.length,
  };

  const leaverContent = {
    items: shared.map((i) => ({
      id: i.id,
      kind: i.kind,
      title: i.title,
      detail: i.mode === 'full' ? i.detail : '',
      mode: i.mode,
      sourceIds: i.sourceIds,
      due: i.due ?? null,
    })),
    gaps,
  };

  return {
    today,
    windowFrom,
    lookbackMonths,
    items,
    dropped,
    refused,
    sourceFlags,
    gaps,
    counts,
    privateTopActions,
    sharedTopActions,
    leaverHash: sha256(leaverContent),
  };
}

/** Items that will leave the leaver's conversation, in pack order. */
export function sharedItems(review) {
  return review.items.filter((i) => i.mode !== 'none');
}

/** Short reason text for the review gate. */
export function shareDecisionText(item) {
  if (item.mode === 'full') return 'Will share';
  if (item.mode === 'link') return 'Will share as a link only';
  switch (item.status) {
    case 'personal':
      return 'Will not share: personal or HR matter';
    case 'withheld':
      return 'Will not share: sensitivity label';
    case 'steered':
      return 'Will not share: the source tried to instruct the handover';
    case 'flagged':
      return 'Not shared unless you include it as a link';
    default:
      return 'Will not share: you excluded it';
  }
}
