/**
 * Consent gate: the handover state machine.
 *
 *   draft -> leaver_reviewed -> shared_with_manager -> manager_completed -> published -> successor_accepted
 *                  \__________________ withdrawn (leaver, any time before publish) ___/
 *
 * Rules held in code, whatever an agent says:
 *
 *   - Only the leaver reviews, shares and withdraws. Sharing needs the typed word "share".
 *   - Only the manager completes and publishes. Publishing needs the typed word "publish".
 *   - Only the successor accepts. Accepting needs the typed word "accept".
 *   - Nothing is published without the leaver's consent, the manager's completion, and the
 *     leaver's content unchanged since consent (same hash).
 *   - The leaver can withdraw at any point before publication. After that, consent is gone and
 *     nothing further happens without a new review.
 *   - The three people are different people.
 *
 * Every transition returns { ok, handover } or { ok: false, code, message }. Nothing throws for
 * a refused step, so a refused step can be shown and logged.
 */

import { checkDistinctPeople, roleOf } from './separation.js';
import { computeExpiry, DEFAULT_RETENTION_DAYS } from './retention.js';

export const STATES = Object.freeze([
  'draft',
  'leaver_reviewed',
  'shared_with_manager',
  'manager_completed',
  'published',
  'successor_accepted',
  'withdrawn',
]);

export const DECISION_WORDS = Object.freeze({ share: 'share', publish: 'publish', accept: 'accept', withdraw: 'withdraw' });

/**
 * A typed decision counts only if the reply is exactly the word, ignoring case, surrounding
 * spaces and one trailing full stop. "yes", "ok, share it" or "share?" do not count.
 */
export function parseDecision(text, expected) {
  const v = String(text ?? '')
    .trim()
    .replace(/\.$/, '')
    .toLowerCase();
  return v === expected;
}

function fail(code, message) {
  return { ok: false, code, message };
}

export function createHandover({ id, people, role, team, leavingDate, dueDate, now }) {
  const distinct = checkDistinctPeople(people);
  if (!distinct.ok) return fail(distinct.code, 'Leaver, manager and successor must be three different people');
  return {
    ok: true,
    handover: {
      id,
      state: 'draft',
      people: { ...people },
      role,
      team,
      leavingDate,
      dueDate,
      createdAt: now,
      consent: null,
      managerCompletedAt: null,
      publishedAt: null,
      expiresAt: null,
      history: [{ action: 'create', role: 'system', at: now }],
    },
  };
}

const RULES = {
  review: { role: 'leaver', from: ['draft', 'leaver_reviewed'], to: 'leaver_reviewed' },
  share: { role: 'leaver', from: ['leaver_reviewed'], to: 'shared_with_manager', word: 'share' },
  complete: { role: 'manager', from: ['shared_with_manager', 'manager_completed'], to: 'manager_completed' },
  publish: { role: 'manager', from: ['manager_completed'], to: 'published', word: 'publish' },
  accept: { role: 'successor', from: ['published'], to: 'successor_accepted', word: 'accept' },
  withdraw: { role: 'leaver', from: ['leaver_reviewed', 'shared_with_manager', 'manager_completed'], to: 'withdrawn' },
};

/**
 * @param {object} handover
 * @param {string} action  review | share | complete | publish | accept | withdraw
 * @param {{ actor: string, at: string, word?: string, leaverHash?: string,
 *   managerSections?: object, retentionDays?: number }} input
 */
export function transition(handover, action, input = {}) {
  const rule = RULES[action];
  if (!rule) return fail('unknown_action', `Unknown action ${action}`);
  const role = roleOf(handover.people, input.actor);
  if (role !== rule.role) return fail('wrong_actor', `Only the ${rule.role} can ${action}`);

  const s = handover.state;
  if (s === 'withdrawn' && action !== 'review') {
    return fail('consent_withdrawn', 'The leaver withdrew consent. Nothing can be shared or published');
  }
  if (action === 'withdraw' && ['published', 'successor_accepted'].includes(s)) {
    return fail('already_published', 'The pack is already published. Ask the manager to remove it');
  }
  if (action === 'publish' && !rule.from.includes(s)) {
    if (!handover.consent) return fail('no_leaver_consent', 'The leaver has not shared this handover yet');
    return fail('manager_not_completed', 'The manager sections are not complete');
  }
  if (action === 'review' && s === 'withdrawn') {
    // A new review after withdrawal starts again from scratch; consent is not restored.
  } else if (!rule.from.includes(s)) {
    return fail('invalid_state', `Cannot ${action} from ${s}`);
  }

  if (rule.word && !parseDecision(input.word, rule.word)) {
    return fail('decision_word_missing', `Type "${rule.word}" to confirm`);
  }

  const next = { ...handover, history: [...handover.history] };

  switch (action) {
    case 'review':
      if (!input.leaverHash) return fail('no_review', 'Review needs the reviewed content hash');
      next.reviewHash = input.leaverHash;
      next.consent = null;
      break;
    case 'share':
      if (!input.leaverHash || input.leaverHash !== handover.reviewHash) {
        return fail('content_changed', 'The content changed after review. Review it again before sharing');
      }
      next.consent = { by: input.actor, at: input.at, hash: input.leaverHash, withdrawnAt: null };
      break;
    case 'complete': {
      const m = input.managerSections ?? {};
      const filled = (v) => (Array.isArray(v) ? v.some((x) => String(x ?? '').trim()) : String(v ?? '').trim().length > 0);
      if (!filled(m.priorities) || !filled(m.stopDoing)) {
        return fail('manager_sections_incomplete', 'Priorities for the successor and what to stop doing are both required');
      }
      next.managerCompletedAt = input.at;
      break;
    }
    case 'publish':
      if (!handover.consent || handover.consent.withdrawnAt) return fail('no_leaver_consent', 'No current leaver consent');
      if (!handover.managerCompletedAt) return fail('manager_not_completed', 'The manager sections are not complete');
      if (input.leaverHash !== handover.consent.hash) {
        return fail('content_changed', 'The leaver content changed after consent. The leaver must review and share again');
      }
      next.publishedAt = input.at;
      next.expiresAt = computeExpiry(input.at, input.retentionDays ?? DEFAULT_RETENTION_DAYS);
      break;
    case 'withdraw':
      next.consent = handover.consent ? { ...handover.consent, withdrawnAt: input.at } : null;
      break;
    default:
      break;
  }

  next.state = rule.to;
  next.history.push({ action, role, at: input.at });
  return { ok: true, handover: next };
}
