/**
 * Retention: the pack expires, the raw extraction is never stored.
 *
 * What Work IQ returned (sources, snippets, the agent's proposed items) lives only for the
 * leaver's conversation and the review. What is stored is the handover record: metadata, the
 * consent trail and, once published, the reviewed pack. toStoredRecord builds that record from
 * an allow-list of fields, and assertNoRawExtraction fails if anything that looks like raw
 * extraction gets in.
 *
 * The pack itself carries an expiry date. Set retentionDays to match your records policy and
 * apply a matching Purview retention label to the SharePoint library; this code only computes
 * and checks the date.
 */

import { addDays, isoDate } from './util.js';

export const DEFAULT_RETENTION_DAYS = 180;
export const DEFAULT_LOOKBACK_MONTHS = 3;
export const MAX_LOOKBACK_MONTHS = 12;

export function validateConfig({ lookbackMonths = DEFAULT_LOOKBACK_MONTHS, retentionDays = DEFAULT_RETENTION_DAYS } = {}) {
  const errors = [];
  if (!Number.isInteger(lookbackMonths) || lookbackMonths < 1 || lookbackMonths > MAX_LOOKBACK_MONTHS) {
    errors.push(`lookbackMonths must be a whole number from 1 to ${MAX_LOOKBACK_MONTHS}`);
  }
  if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
    errors.push('retentionDays must be a whole number from 1 to 3650');
  }
  return { ok: errors.length === 0, errors, config: { lookbackMonths, retentionDays } };
}

export function computeExpiry(publishedAt, retentionDays = DEFAULT_RETENTION_DAYS) {
  return addDays(isoDate(publishedAt), retentionDays);
}

export function isExpired(record, now) {
  return Boolean(record?.expiresAt) && isoDate(now) >= record.expiresAt;
}

/** Keys that mean raw Work IQ content, at any depth. */
export const RAW_KEYS = Object.freeze(['extraction', 'sources', 'snippet', 'snippets', 'items', 'agentOutputs', 'retrieved', 'detail']);

export function assertNoRawExtraction(record) {
  const walk = (value, path) => {
    if (value === null || typeof value !== 'object') return;
    for (const [k, v] of Object.entries(value)) {
      if (RAW_KEYS.includes(k)) throw new Error(`Raw extraction field "${k}" at ${path} must not be stored`);
      walk(v, `${path}.${k}`);
    }
  };
  walk(record, '$');
  return true;
}

/**
 * Build the only record that is persisted.
 * @param {object} handover  State machine record (see consent.js).
 * @param {{ packMarkdown?: string, counts?: object }} [extra]
 */
export function toStoredRecord(handover, { packMarkdown, counts } = {}) {
  const published = ['published', 'successor_accepted'].includes(handover.state);
  const record = {
    id: handover.id,
    state: handover.state,
    role: handover.role,
    team: handover.team,
    leavingDate: handover.leavingDate,
    dueDate: handover.dueDate,
    people: { leaver: handover.people.leaver, manager: handover.people.manager, successor: handover.people.successor },
    consent: handover.consent ? { by: handover.consent.by, at: handover.consent.at, hash: handover.consent.hash, withdrawnAt: handover.consent.withdrawnAt ?? null } : null,
    publishedAt: handover.publishedAt ?? null,
    expiresAt: handover.expiresAt ?? null,
    history: handover.history.map((h) => ({ action: h.action, role: h.role, at: h.at })),
    counts: counts ?? null,
    packMarkdown: published ? packMarkdown ?? null : null,
  };
  assertNoRawExtraction(record);
  return record;
}
