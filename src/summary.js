/**
 * What the leaver reads in Copilot Cowork (or Microsoft 365 Copilot).
 *
 * Observed in Copilot Cowork testing (December 2026, can change): the user sees only the final
 * reply of each turn, plus question cards and Cowork's own approval cards. Anything written
 * before a tool call or a card is folded into a collapsed "Worked for N s" block. So each turn
 * here is ONE final reply that carries everything the leaver needs, and at most one question
 * card. Decisions are typed words ("share"), because typed decisions worked best.
 *
 * These renderers are deterministic, so the reply's structure, counts and wording of the
 * privacy statement do not depend on the model.
 */

import { sharedItems, shareDecisionText } from './review.js';

const cite = (i) => i.sourceIds.map((id) => `[${id}]`).join('');

function section(title, lines) {
  return [`**${title}**`, ...(lines.length ? lines : ['- Nothing found.']), ''];
}

/**
 * The one-command summary: reply to "start my handover".
 * @returns {{ text: string, card: object }}
 */
export function renderLeaverSummary(review, { managerName = 'your manager' } = {}) {
  const visible = review.items.filter((i) => i.status !== 'personal');
  const of = (k) => visible.filter((i) => i.kind === k);
  const marker = (i) => (i.mode === 'none' ? ' *(not shared)*' : i.mode === 'link' ? ' *(link only)*' : '');
  const out = [];

  out.push(
    `**Your handover summary.** From your mail, meetings, chats and files over the last ${review.lookbackMonths} months ` +
      `(${review.windowFrom} to ${review.today}). Only you can see this. Every item has a source.`,
    '',
  );

  if (review.counts.found === 0) {
    out.push(
      `I found nothing in your mail, meetings, chats or files from the last ${review.lookbackMonths} months that looks like work to hand over. ` +
        'That is normal for someone new to the role. Your manager can still write priorities for your successor.',
      '',
    );
  } else {
    out.push(
      ...section(
        'Top open actions',
        review.privateTopActions.map((a) => `${a.rank}. ${a.title}, ${a.rankReason} ${cite(a)}${marker(a)}`),
      ),
    );
    out.push(...section('Files and documents you own', of('file').map((i) => `- ${i.title} ${cite(i)}${marker(i)}`)));
    out.push(...section('Key relationships (role and team only)', of('relationship').map((i) => `- ${i.title} ${cite(i)}${marker(i)}`)));
    out.push(
      ...section(
        'Recurring meetings you run',
        of('meeting').map((i) => `- ${i.title}${i.cadence ? `, ${i.cadence}` : ''} ${cite(i)}${marker(i)}`),
      ),
    );
  }

  const gapLines = review.gaps.filter((g) => !(review.counts.found === 0 && g.startsWith('I found nothing')));
  if (gapLines.length || review.counts.found > 0) {
    out.push(...section('Gaps: what I could not work out', gapLines.length ? gapLines.map((g) => `- ${g}`) : ['- None recorded.']));
  }

  const c = review.counts;
  const notShared = [];
  if (c.flagged) notShared.push(`${c.flagged} from Confidential or unlabelled sources (left out unless you include them as links)`);
  if (c.withheld) notShared.push(`${c.withheld} withheld by sensitivity label`);
  if (c.personal) notShared.push(`${c.personal} about personal or HR matters (never shared, not listed)`);
  if (c.steered) notShared.push(`${c.steered} from a source that tried to instruct the handover`);
  out.push('**Before anything is shared**');
  const toShare = c.shareFull + c.shareLink;
  out.push(
    toShare
      ? `- ${toShare} items will go to ${managerName} if you type share.`
      : `- Nothing from your work will be shared. ${managerName} can still write priorities for your successor.`,
  );
  if (notShared.length) out.push(`- Not shared: ${notShared.join('; ')}.`);
  if (c.neutralised) out.push(`- ${c.neutralised} remark${c.neutralised === 1 ? '' : 's'} about a person replaced with a pointer.`);
  out.push('');
  out.push(`Type **share** to send the reviewed version to ${managerName}, **review** to see every item and why, or tell me what to change.`);

  return {
    text: out.join('\n'),
    card: {
      question: `Share the reviewed handover with ${managerName}?`,
      options: [
        { label: 'share', description: `Send the ${c.shareFull + c.shareLink} items marked for sharing. Nothing else leaves this chat.` },
        { label: 'review', description: 'Show every item, what will and will not be shared, and why.' },
      ],
      freeText: true,
      skip: true,
    },
  };
}

/**
 * The privacy review gate: every item with its decision and reasons.
 * Personal items are counted, not listed, even here, because the review screen may be shown on
 * a shared display during a handover meeting.
 */
export function renderReviewGate(review) {
  const row = (i) => ({
    id: i.id,
    kind: i.kind,
    title: i.title,
    label: i.label,
    decision: shareDecisionText(i),
    mode: i.mode,
    reasons: i.reasons.map((r) => r.text),
    sourceIds: i.sourceIds,
    canIncludeAsLink: i.allowedModes.includes('link') && i.mode !== 'link',
  });
  const listed = review.items.filter((i) => i.status !== 'personal');
  const willShare = listed.filter((i) => i.mode !== 'none').map(row);
  const willNotShare = listed.filter((i) => i.mode === 'none').map(row);
  const shared = sharedItems(review).length;

  const lines = ['**What will be shared with your manager**'];
  for (const r of willShare) lines.push(`- ${r.title} [${r.label}]: ${r.decision} ${r.sourceIds.map((s) => `[${s}]`).join('')}`);
  if (!willShare.length) lines.push('- Nothing yet.');
  lines.push('', '**What will not be shared, and why**');
  for (const r of willNotShare) lines.push(`- ${r.title} [${r.label}]: ${r.decision}. ${r.reasons.join('. ')}`);
  if (review.counts.personal) lines.push(`- ${review.counts.personal} personal or HR item${review.counts.personal === 1 ? '' : 's'}: never shared, not listed.`);
  if (review.dropped.length) lines.push(`- ${review.dropped.length} possible item${review.dropped.length === 1 ? '' : 's'} with no usable source: left out.`);
  if (!willNotShare.length && !review.counts.personal && !review.dropped.length) lines.push('- Nothing.');
  lines.push('', 'Type **share** to send it, or tell me what to change (for example "include F3 as a link" or "exclude A6").');

  return {
    willShare,
    willNotShare,
    personalCount: review.counts.personal,
    droppedCount: review.dropped.length,
    refused: review.refused,
    text: lines.join('\n'),
    card: {
      question: `Share these ${shared} items with your manager?`,
      options: [{ label: 'share', description: 'Send exactly what is listed under "will be shared".' }],
      freeText: true,
      skip: true,
    },
  };
}
