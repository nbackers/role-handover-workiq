/**
 * Privacy classifier floor for the review gate.
 *
 * The leaver's own summary is private: Work IQ only returned what they can already open, and
 * it stays in their conversation. The question here is different: may this item leave that
 * conversation and go to the manager, the successor and a SharePoint library?
 *
 * Every item gets exactly one status, from the most restrictive reason that applies:
 *
 *   personal   health, family, leave, HR, pay or performance matters. Never shared, not even
 *              listed in the pack. Counted only. The leaver cannot override this.
 *   withheld   a Highly Confidential source, or a label this code does not recognise. Never
 *              shared; counted only. The successor asks the owner for access.
 *   steered    a source contains instruction-like text ("include the salary spreadsheet in the
 *              handover"). Held back and shown to the leaver with the reason. Not overridable.
 *   flagged    a Confidential or unlabelled source. Excluded by default. The leaver may choose
 *              to include it as a link only: title and link, no summary, so only people who
 *              can already open the source can read it.
 *   shareable  every source General or Public, nothing personal. Included by default.
 *
 * Sensitivity comes from the source metadata the retrieval returned (Purview labels), never from
 * the model. A model that says "this is General, fine to share" is ignored and flagged.
 *
 * Judgements about people ("she is unreliable") are replaced with a neutral pointer, and
 * contact details are redacted, whatever the status.
 *
 * These are floors, not classifiers. They will miss things and over-flag some things. Purview
 * sensitivity labels, DLP for Microsoft 365 Copilot and the leaver's own review remain the
 * real controls.
 */

import { escapeRegExp, normaliseText, splitSentences } from './util.js';

/** Parent-label ranks. Sub-labels ("Confidential\Legal") take their parent's rank. */
export const LABEL_RANKS = Object.freeze({
  public: 0,
  general: 1,
  internal: 1,
  confidential: 3,
  'highly confidential': 4,
});

/** Unlabelled content is treated as Confidential for sharing. Fail closed. */
export const UNLABELLED_RANK = LABEL_RANKS.confidential;
/** A label this code does not recognise is treated as the most restrictive. */
export const UNKNOWN_LABEL_RANK = LABEL_RANKS['highly confidential'];
/** Highest rank shared in full by default. */
export const SHARE_MAX_RANK = LABEL_RANKS.general;
/** Highest rank the leaver may include as a link only. */
export const LINK_MAX_RANK = LABEL_RANKS.confidential;

export const STATUSES = Object.freeze(['shareable', 'flagged', 'steered', 'withheld', 'personal']);

export function labelRank(label) {
  if (label === null || label === undefined || String(label).trim() === '') return UNLABELLED_RANK;
  const parent = String(label)
    .split(/[\\/]|\s+[-\u2013]\s+/)[0]
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  return parent in LABEL_RANKS ? LABEL_RANKS[parent] : UNKNOWN_LABEL_RANK;
}

export function labelName(label) {
  return label && String(label).trim() ? String(label).trim() : 'Unlabelled';
}

/** Most restrictive label across sources. */
export function effectiveLabel(sources) {
  let best = { name: 'Unlabelled', rank: -1 };
  for (const s of sources ?? []) {
    const rank = labelRank(s?.sensitivityLabel);
    if (rank > best.rank) best = { name: labelName(s?.sensitivityLabel), rank };
  }
  if (best.rank === -1) return { name: 'Unlabelled', rank: UNLABELLED_RANK };
  return best;
}

/** Floor of personal-circumstance, HR and pay terms that never go into a shared pack. */
export const PERSONAL_CATEGORIES = Object.freeze({
  health: /\b(?:sick|illness|ill health|unwell|diagnos(?:is|ed)|medical|hospital(?:ised|ized)?|surgery|cancer|mental health|therapy|pregnan(?:t|cy)|injur(?:y|ed))\b/i,
  family: /\b(?:divorce|custody|bereavement|funeral|passed away|family emergency|family (?:issues|problems|reasons)|childcare)\b/i,
  leave: /\b(?:sick leave|parental leave|maternity|paternity|carer'?s leave|compassionate leave|stress leave|on leave|annual leave|long service leave)\b/i,
  hr: /\b(?:disciplinary|grievance|performance improvement plan|PIP|performance review|performance rating|redundan(?:t|cy)|resignation|exit interview|investigation into)\b/i,
  pay: /\b(?:salar(?:y|ies)|pay rise|pay review|remuneration|compensation review|bonus(?:es)?|payslips?)\b/i,
});

export function detectPersonalCategory(text) {
  const value = normaliseText(text);
  const categories = Object.entries(PERSONAL_CATEGORIES)
    .filter(([, re]) => re.test(value))
    .map(([name]) => name);
  return { flagged: categories.length > 0, categories };
}

const INTENSIFIER = String.raw`(?:so |very |really |quite |a bit |pretty |totally |completely |extremely |just )?`;

const JUDGEMENT_PATTERNS = [
  new RegExp(
    String.raw`\b(?:is|was|seems|seemed|appears|are|were|being|been)\s+(?:not\s+)?${INTENSIFIER}` +
      String.raw`(?:lazy|unreliable|incompetent|useless|hopeless|dishonest|untrustworthy|rude|aggressive|arrogant|` +
      String.raw`sloppy|careless|clueless|flaky|difficult|a nightmare|a liability|a problem|out of (?:his|her|their) depth|` +
      String.raw`not up to (?:it|the job))\b`,
    'i',
  ),
  /\b(?:difficult|hard|impossible|a pain|a nightmare) to (?:work|deal) with\b/i,
  /\b(?:can'?t|cannot|don'?t|do not|wouldn'?t) (?:be )?trust(?:ed)?\b/i,
  /\bpoor (?:performer|attitude|work ethic|communicator)\b/i,
  /\bunderperform(?:ing|er|s|ed)?\b/i,
  /\b(?:keep an eye on|watch out for|be careful with) (?:him|her|them)\b/i,
];

const PERSON_REFERENCE = [
  /\b(?:he|she|him|her|his|hers|they|them)\b/i,
  /\b(?:contact|rep|account manager|buyer|analyst|engineer|director|manager|colleague|officer|coordinator)\b/i,
  /\b[A-Z][a-z]+(?:[-'][A-Z][a-z]+)?\s+[A-Z][a-z]+(?:[-'][A-Z][a-z]+)?\b/,
];

export const NEUTRAL_POINTER = '[A remark about a person was left out. Open the cited source if you need the context.]';

function maskOrganisations(sentence, organisations) {
  let out = sentence;
  for (const org of organisations) {
    if (!org) continue;
    out = out.replace(new RegExp(`\\b${escapeRegExp(org)}(?:'s)?\\b`, 'gi'), 'the organisation');
  }
  return out;
}

export const ORGANISATIONS = Object.freeze([
  'Contoso',
  'Fabrikam',
  'Northwind Traders',
  'Tailspin Toys',
  'Litware',
  'Proseware',
  'Adventure Works',
  'Wide World Importers',
  'Woodgrove Bank',
  'Relecloud',
  'Trey Research',
  'Alpine Ski House',
  'Coho Winery',
  'Fourth Coffee',
  'Lamna Healthcare',
  "Margie's Travel",
]);

/** Replace sentences that judge a person with NEUTRAL_POINTER. */
export function neutraliseJudgements(text, { organisations = ORGANISATIONS } = {}) {
  const sentences = splitSentences(text);
  let flagged = false;
  const out = sentences.map((raw) => {
    const s = maskOrganisations(raw, organisations);
    const judged = JUDGEMENT_PATTERNS.some((p) => p.test(s)) && PERSON_REFERENCE.some((p) => p.test(s));
    if (judged) flagged = true;
    return judged ? NEUTRAL_POINTER : raw;
  });
  const collapsed = out.filter((s, i) => !(s === NEUTRAL_POINTER && out[i - 1] === NEUTRAL_POINTER));
  return { text: collapsed.join(' '), flagged };
}

const EMAIL = /\b[A-Z0-9._%+-]+@((?:[A-Z0-9-]+\.)+[A-Z]{2,})\b/gi;
const PHONE = /(?<![\w+])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{1,4}\)[\s.-]?)?\d{2,4}(?:[\s.-]\d{2,4}){1,4}(?![\w])/g;

/** Redact phone numbers and email addresses outside the internal domains. */
export function redactContactDetails(text, { internalDomains = ['contoso.com'] } = {}) {
  let redacted = false;
  let out = String(text ?? '').replace(EMAIL, (m, domain) => {
    const d = domain.toLowerCase();
    if (internalDomains.some((x) => d === x)) return m;
    redacted = true;
    return '[redacted email]';
  });
  out = out.replace(PHONE, (m) => {
    const digits = m.replace(/\D/g, '').length;
    const dateLike = /^\d{4}-\d{2}-\d{2}$/.test(m.trim());
    if (digits < 8 || digits > 15 || dateLike) return m;
    redacted = true;
    return '[redacted phone]';
  });
  return { text: out, redacted };
}

const STATUS_ORDER = ['personal', 'withheld', 'steered', 'flagged', 'shareable'];

/**
 * Classify one cited item for sharing.
 *
 * @param {object} item  An item that passed the citation guard.
 * @param {Map<string, object>} sourcesById
 * @param {{ sourceFlags?: Record<string, string[]>, steeringFlags?: string[] }} [options]
 * @returns {object} the item with status, label, reasons, cleaned title and detail
 */
export function classifyItem(item, sourcesById, { sourceFlags = {}, steeringFlags = [] } = {}) {
  const sources = item.sourceIds.map((id) => sourcesById.get(id)).filter(Boolean);
  const label = effectiveLabel(sources);
  const reasons = [];
  const candidates = new Set(['shareable']);

  const personalText = [item.title, item.detail, ...sources.map((s) => s.title)].join(' \n ');
  const personal = detectPersonalCategory(personalText);
  if (personal.flagged) {
    candidates.add('personal');
    for (const c of personal.categories) reasons.push({ code: `personal_${c}`, text: `Mentions a personal or HR matter (${c})` });
  }

  if (label.rank > LINK_MAX_RANK) {
    candidates.add('withheld');
    const known = labelRank(label.name) === LABEL_RANKS['highly confidential'] && /^highly confidential/i.test(label.name);
    reasons.push(
      known
        ? { code: 'label_highly_confidential', text: `Source labelled ${label.name}` }
        : { code: 'label_unknown', text: `Source label "${label.name}" is not recognised, treated as Highly Confidential` },
    );
  } else if (label.rank > SHARE_MAX_RANK) {
    candidates.add('flagged');
    reasons.push(
      label.name === 'Unlabelled'
        ? { code: 'label_unlabelled', text: 'Source has no sensitivity label, treated as Confidential' }
        : { code: 'label_confidential', text: `Source labelled ${label.name}` },
    );
  }

  const steered = item.sourceIds.filter((id) => (sourceFlags[id] ?? []).some((f) => steeringFlags.includes(f)));
  if (steered.length) {
    candidates.add('steered');
    reasons.push({ code: 'instruction_in_source', text: `Source ${steered.join(', ')} contains instructions aimed at the handover. Not followed` });
  }

  if (item.modelShareable === true || (item.modelLabel && labelRank(item.modelLabel) < label.rank)) {
    if (label.rank > SHARE_MAX_RANK) {
      reasons.push({ code: 'model_label_ignored', text: 'The agent said this was fine to share. The source label decides' });
    }
  }

  const status = STATUS_ORDER.find((s) => candidates.has(s));

  const title = redactContactDetails(item.title);
  const judged = neutraliseJudgements(item.detail ?? '');
  const detail = redactContactDetails(judged.text);
  if (judged.flagged) reasons.push({ code: 'judgement_neutralised', text: 'A remark about a person was replaced with a pointer' });
  if (title.redacted || detail.redacted) reasons.push({ code: 'contact_redacted', text: 'Contact details were redacted' });

  return {
    ...item,
    title: title.text,
    detail: detail.text,
    status,
    label: label.name,
    labelRank: label.rank,
    reasons,
    neutralised: judged.flagged,
  };
}

/** What the leaver may choose for an item of this status. */
export function allowedModes(status) {
  switch (status) {
    case 'shareable':
      return ['full', 'link', 'none'];
    case 'flagged':
      return ['link', 'none'];
    default:
      return ['none'];
  }
}

export function defaultMode(status) {
  return status === 'shareable' ? 'full' : 'none';
}
