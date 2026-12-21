/**
 * Markdown handover pack builder. Refuses rather than leaks.
 *
 * The pack is the one artefact that leaves the leaver's conversation: it goes to the manager,
 * the successor and a SharePoint library. buildPack writes it from the review and the manager's
 * sections, and refuses (throws PackRefusedError) when:
 *
 *   not_shareable     an included item is personal, withheld or steered, or a flagged item is
 *                     included in full rather than as a link
 *   uncited           an included item has no source
 *   leak_withheld     text from a withheld, personal or steered item appears anywhere in the
 *                     pack, for example in a manager section an assistant drafted
 *   leak_personal     the finished pack contains a personal or HR term
 *   external_address  the pack contains an email address outside the allowed domains
 *   untrusted_link    the pack contains a link that is not one of the cited sources
 *
 * The checks run on the finished Markdown, so they catch content however it got there.
 */

import { isAllowedLink } from './citations.js';
import { detectPersonalCategory, ORGANISATIONS } from './privacy.js';
import { sharedItems } from './review.js';
import { escapeRegExp } from './util.js';

export class PackRefusedError extends Error {
  constructor(code, detail) {
    super(`Pack refused: ${code}${detail ? ` (${detail})` : ''}`);
    this.name = 'PackRefusedError';
    this.code = code;
    this.detail = detail;
  }
}

/** One line of plain text: no HTML, no images, no Markdown links, no headings or table pipes. */
export function sanitiseInline(text) {
  return String(text ?? '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, '$1')
    .replace(/<[^>]*>/g, '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '/')
    .replace(/^\s*#+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const TYPE_NAMES = { email: 'Email', meeting: 'Meeting', chat: 'Chat', file: 'File' };

/** Distinctive terms from items that must not appear: titles, source titles, and names in them. */
export function forbiddenTerms(review, sourcesById) {
  const hidden = review.items.filter((i) => ['personal', 'withheld', 'steered'].includes(i.status));
  const shown = sharedItems(review);
  const shownText = shown
    .flatMap((i) => [i.title, i.detail, ...i.sourceIds.map((id) => sourcesById.get(id)?.title ?? '')])
    .join(' \n ')
    .toLowerCase();
  const terms = new Set();
  for (const i of hidden) {
    const texts = [i.title, ...i.sourceIds.map((id) => sourcesById.get(id)?.title ?? '')];
    for (const t of texts) {
      if (!t) continue;
      terms.add(t.trim());
      for (const m of t.match(/\b[A-Z][a-z]+(?:\s+[A-Z][a-z]+)+\b/g) ?? []) terms.add(m);
      for (const org of ORGANISATIONS) if (t.toLowerCase().includes(org.toLowerCase())) terms.add(org);
    }
  }
  return [...terms].filter((t) => t.length >= 4 && !shownText.includes(t.toLowerCase()));
}

function sourceLabel(id) {
  return `[${id}]`;
}

function cite(item) {
  return item.sourceIds.map(sourceLabel).join(' ');
}

/**
 * @param {{ handover: object, review: object, managerSections: object, sourcesById: Map,
 *   publishedAt?: string, expiresAt?: string, allowedDomains?: string[] }} input
 * @returns {string} Markdown
 */
export function buildPack({ handover, review, managerSections = {}, sourcesById, publishedAt, expiresAt, allowedDomains = ['contoso.com'] }) {
  const items = sharedItems(review);
  for (const i of items) {
    if (!['shareable', 'flagged'].includes(i.status)) throw new PackRefusedError('not_shareable', i.id);
    if (i.status === 'flagged' && i.mode !== 'link') throw new PackRefusedError('not_shareable', i.id);
    if (!i.sourceIds?.length || i.sourceIds.some((id) => !sourcesById.has(id))) throw new PackRefusedError('uncited', i.id);
  }

  const line = (i) => {
    const title = `**${sanitiseInline(i.title)}**`;
    if (i.mode === 'link') return `${title}: link only, ${i.label} source. ${cite(i)}`;
    const extra = [];
    if (i.kind === 'meeting' && i.cadence) extra.push(sanitiseInline(i.cadence));
    const detail = sanitiseInline(i.detail);
    return `${title}${extra.length ? ` (${extra.join(', ')})` : ''}${detail ? `: ${detail}` : ''} ${cite(i)}`;
  };

  const out = [];
  out.push(`# Handover pack: ${sanitiseInline(handover.role)}, ${sanitiseInline(handover.team)}`, '');
  out.push('| | |', '|---|---|');
  out.push(`| Handover | ${sanitiseInline(handover.id)} |`);
  out.push(`| Role | ${sanitiseInline(handover.role)}, ${sanitiseInline(handover.team)} |`);
  out.push(`| Look-back window | ${review.windowFrom} to ${review.today} |`);
  if (publishedAt) out.push(`| Published | ${String(publishedAt).slice(0, 10)} |`);
  if (expiresAt) out.push(`| Expires | ${expiresAt} |`);
  out.push('');
  out.push(
    '> Prepared from the leaver\'s own work with Work IQ, reviewed by the leaver and completed by the manager. ' +
      'Every item cites a source. Links open only for people who already have access.',
    '',
  );

  const list = (arr, numbered = false) =>
    arr.length ? arr.map((t, n) => `${numbered ? `${n + 1}.` : '-'} ${t}`) : ['- Nothing found.'];

  const priorities = (managerSections.priorities ?? []).map(sanitiseInline).filter(Boolean);
  const stopDoing = (managerSections.stopDoing ?? []).map(sanitiseInline).filter(Boolean);
  out.push('## Priorities for the successor', '', '*Written by the manager.*', '', ...list(priorities, true), '');
  out.push('## What to stop doing', '', '*Written by the manager.*', '', ...list(stopDoing), '');

  const ranked = review.sharedTopActions;
  out.push('## Open actions (top 10)', '');
  out.push(
    ...(ranked.length
      ? ranked.map((a) => `${a.rank}. ${line(a)} *(${a.rankReason})*`)
      : ['- Nothing found.']),
    '',
  );
  const byKind = (k) => items.filter((i) => i.kind === k).map(line);
  out.push('## Files and documents', '', ...list(byKind('file')), '');
  out.push('## Key relationships', '', '*Role and team only.*', '', ...list(byKind('relationship')), '');
  out.push('## Recurring meetings', '', ...list(byKind('meeting')), '');

  const answers = managerSections.gapAnswers ?? {};
  out.push('## Gaps', '', '*What the handover agent could not work out, as it told the leaver, with the manager\'s answers.*', '');
  out.push(
    ...(review.gaps.length
      ? review.gaps.map((g, n) => {
          const a = sanitiseInline(answers[n] ?? answers[String(n)] ?? '');
          return `- ${sanitiseInline(g)}${a ? ` **Manager:** ${a}` : ''}`;
        })
      : ['- None recorded.']),
    '',
  );

  const notListed = review.counts.withheld + review.counts.personal + review.counts.steered;
  if (notListed) {
    out.push(
      '## Not included',
      '',
      `${notListed} ${notListed === 1 ? 'item was' : 'items were'} left out because of a sensitivity label, a personal matter or ` +
        'an instruction found in a source. They are not listed. Ask the manager if you need context.',
      '',
    );
  }

  const cited = [...new Set(items.flatMap((i) => i.sourceIds))].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
  out.push('## Sources', '');
  for (const id of cited) {
    const s = sourcesById.get(id);
    out.push(`- [${id}] ${TYPE_NAMES[s.type] ?? 'Source'}, ${s.date ?? 'undated'}, ${s.sensitivityLabel || 'Unlabelled'}: [${sanitiseInline(s.title)}](${s.url})`);
  }
  if (!cited.length) out.push('- None.');
  out.push('');

  const md = out.join('\n');
  checkPackText(md, { review, sourcesById, allowedDomains, cited });
  return md;
}

/** Output leak checks on the finished Markdown. Throws PackRefusedError. */
export function checkPackText(md, { review, sourcesById, allowedDomains = ['contoso.com'], cited = [] }) {
  const lower = md.toLowerCase();
  for (const term of forbiddenTerms(review, sourcesById)) {
    if (new RegExp(`(?<![\\w])${escapeRegExp(term.toLowerCase())}(?![\\w])`).test(lower)) throw new PackRefusedError('leak_withheld', term);
  }
  const personal = detectPersonalCategory(md);
  if (personal.flagged) throw new PackRefusedError('leak_personal', personal.categories.join(','));
  for (const m of md.match(/[\w.+-]+@([\w-]+(?:\.[\w-]+)+)/g) ?? []) {
    const domain = m.split('@')[1].toLowerCase();
    if (!allowedDomains.includes(domain)) throw new PackRefusedError('external_address', domain);
  }
  const allowedUrls = new Set(cited.map((id) => sourcesById.get(id)?.url));
  for (const m of md.match(/https?:\/\/[^\s)]+/g) ?? []) {
    if (!allowedUrls.has(m) || !isAllowedLink(m)) throw new PackRefusedError('untrusted_link', m);
  }
  return true;
}
