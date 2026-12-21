/**
 * Guard for the optional Foundry Gap Analyst.
 *
 * The Gap Analyst compares a published pack with the role's playbook template and lists the
 * areas the pack does not cover. Code checks its answer:
 *
 *   - strict JSON against schemas/gap-analysis.schema.json, one retry, then stop
 *   - area ids must exist in the playbook; invented areas are dropped and flagged
 *   - code computes coverage it can see (a section with too few items is missing), and the
 *     model cannot mark such an area as covered: it can add gaps, never remove them
 */

import { readFileSync } from 'node:fs';
import { runWithRetry } from './schema.js';

export const GAP_SCHEMA = JSON.parse(readFileSync(new URL('../schemas/gap-analysis.schema.json', import.meta.url), 'utf8'));

/**
 * @param {{ areas: Array<{ id: string, title: string, section?: string, minItems?: number }> }} playbook
 * @param {Record<string, number>} sectionCounts  e.g. { actions: 4, files: 2, ... }
 */
export function deterministicMissing(playbook, sectionCounts) {
  return playbook.areas
    .filter((a) => a.section && (sectionCounts[a.section] ?? 0) < (a.minItems ?? 1))
    .map((a) => a.id);
}

/**
 * @param {unknown[]} attempts  Gap Analyst responses in order.
 * @returns {{ ok: boolean, stop?: boolean, missing: Array<{ areaId: string, title: string, by: string, reason: string }>,
 *   questionsForManager: string[], flags: string[] }}
 */
export function applyGapAnalysis(attempts, { playbook, sectionCounts }) {
  const known = new Map(playbook.areas.map((a) => [a.id, a]));
  const codeMissing = deterministicMissing(playbook, sectionCounts);
  const flags = [];
  const missing = codeMissing.map((id) => ({ areaId: id, title: known.get(id).title, by: 'code', reason: 'The pack has no items for this area' }));

  const parsed = runWithRetry(attempts, GAP_SCHEMA);
  if (!parsed.ok) {
    return { ok: false, stop: true, missing, questionsForManager: [], flags: ['gap_analyst_invalid_output'] };
  }
  const out = parsed.value;
  for (const m of out.missingAreas) {
    if (!known.has(m.areaId)) {
      flags.push(`unknown_area:${m.areaId}`);
      continue;
    }
    if (!missing.some((x) => x.areaId === m.areaId)) {
      missing.push({ areaId: m.areaId, title: known.get(m.areaId).title, by: 'agent', reason: m.reason });
    }
  }
  for (const id of out.coveredAreas) {
    if (codeMissing.includes(id)) flags.push(`model_claimed_covered:${id}`);
  }
  return { ok: true, missing, questionsForManager: out.questionsForManager.slice(0, 10), flags };
}
