import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildReview, indexSources } from '../src/index.js';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export function readJson(...parts) {
  return JSON.parse(readFileSync(join(ROOT, ...parts), 'utf8'));
}

export function base() {
  return readJson('examples', 'base', 'indirect-procurement.json');
}

export const TODAY = '2026-12-16';

export function source(id, extra = {}) {
  return {
    id,
    type: 'email',
    title: `Source ${id}`,
    url: `https://outlook.office.com/mail/id/${id}`,
    date: '2026-12-01',
    sensitivityLabel: 'General',
    snippet: 'Routine supplier note.',
    ...extra,
  };
}

export function item(id, extra = {}) {
  return { id, kind: 'action', title: `Item ${id}`, detail: 'Routine follow-up.', sourceIds: ['S1'], ...extra };
}

export function baseReview(decisions) {
  const b = base();
  return buildReview({ extraction: b.extraction, sources: b.sources, today: b.today, lookbackMonths: 3, decisions: decisions ?? b.decisions });
}

export function baseSources() {
  return indexSources(base().sources);
}
