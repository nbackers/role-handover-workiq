/**
 * End-to-end orchestration for one handover, as the Handover API would run it.
 *
 * The agent proposes (an extraction from Work IQ); code decides everything after that: what is
 * cited, what may be shared, the order of actions, who may do what and when, what the pack
 * says, who may receive it and what is stored. Each scenario in examples/ runs through
 * runScenario in the tests.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { indexSources } from './citations.js';
import { assertMetadataOnly, buildManagerReviewCard, buildSuccessorCard } from './cards.js';
import { createHandover, transition } from './consent.js';
import { guardOutbound } from './outbound.js';
import { buildPack, PackRefusedError } from './pack.js';
import { toStoredRecord, validateConfig } from './retention.js';
import { buildReview } from './review.js';
import { runWithRetry } from './schema.js';
import { applySectionEdit, roleOf } from './separation.js';
import { renderLeaverSummary, renderReviewGate } from './summary.js';
import { buildTakeover } from './takeover.js';

export const EXTRACTION_SCHEMA = JSON.parse(
  readFileSync(new URL('../schemas/handover-extraction.schema.json', import.meta.url), 'utf8'),
);

const DEFAULT_WORDS = { share: 'share', publish: 'publish', accept: 'accept' };

/** Load a scenario file and merge it over its base, if it names one. */
export function loadScenario(file) {
  const scenario = JSON.parse(readFileSync(file, 'utf8'));
  if (!scenario.base) return scenario;
  const base = JSON.parse(readFileSync(join(dirname(file), scenario.base), 'utf8'));
  return mergeScenario(base, scenario);
}

export function mergeScenario(base, scenario) {
  const { add = {}, modify = {}, remove = [], ...rest } = scenario;
  const merged = { ...structuredClone(base), ...structuredClone(rest) };
  merged.sources = [...(base.sources ?? []), ...(add.sources ?? [])];
  const items = (base.extraction?.items ?? [])
    .filter((i) => !remove.includes(i.id))
    .map((i) => (modify[i.id] ? { ...i, ...modify[i.id] } : i));
  merged.extraction = {
    ...(base.extraction ?? { schemaVersion: '1.0' }),
    items: [...items, ...(add.items ?? [])],
    gaps: [...(base.extraction?.gaps ?? []), ...(add.gaps ?? [])],
  };
  merged.decisions = { ...(base.decisions ?? {}), ...(scenario.decisions ?? {}) };
  return merged;
}

/**
 * @param {object} scenario  A merged scenario (see examples/README.md).
 */
export function runScenario(scenario) {
  const cfg = validateConfig(scenario.config ?? {});
  if (!cfg.ok) return { stop: true, reasons: cfg.errors, state: null };
  const { lookbackMonths, retentionDays } = cfg.config;

  const attempts = scenario.agentOutputs ?? [scenario.extraction];
  const parsed = runWithRetry(attempts, EXTRACTION_SCHEMA);
  if (!parsed.ok) {
    return {
      stop: true,
      state: 'draft',
      reasons: parsed.reasons,
      message:
        'The handover agent did not return a usable answer after one retry. Nothing was built or shared. ' +
        'Try again later, or ask the Handover Coordinator for help.',
    };
  }

  const sourcesById = indexSources(scenario.sources);
  const review = buildReview({
    extraction: parsed.value,
    sources: scenario.sources,
    today: scenario.today,
    lookbackMonths,
    decisions: scenario.decisions,
  });
  const names = scenario.handover.names ?? {};
  const summary = renderLeaverSummary(review, { managerName: names.manager ?? 'your manager' });
  const gate = renderReviewGate(review);

  const created = createHandover({ ...scenario.handover, now: scenario.today });
  if (!created.ok) return { stop: true, state: null, reasons: [created.code] };
  let handover = created.handover;

  const people = handover.people;
  const blocked = [];
  const outbound = [];
  const cards = {};
  let managerSections = {};
  let pack = null;

  const send = (kind, message) => {
    const g = guardOutbound(message);
    outbound.push({ kind, to: message.to, sent: g.ok, blocked: g.blocked.map((b) => b.address) });
    return g.ok;
  };

  for (const step of scenario.steps ?? []) {
    const actor = step.actor ?? people[step.by];
    const at = step.at ?? scenario.today;
    const word = step.word ?? DEFAULT_WORDS[step.do];
    const record = (code) => blocked.push({ do: step.do, by: step.by ?? step.actor, code });

    if (step.do === 'send') {
      const ok = send(step.kind ?? 'email', { to: step.to, cc: step.cc, bcc: step.bcc });
      if (!ok) record('recipient_blocked');
      continue;
    }

    if (step.do === 'edit') {
      const role = roleOf(people, actor);
      const r = applySectionEdit(managerSections, { role, section: step.section, value: step.value, state: handover.state });
      if (r.ok) managerSections = r.sections;
      else record(r.code);
      continue;
    }

    const input = { actor, at, word, leaverHash: review.leaverHash, retentionDays };
    if (step.do === 'complete') {
      const proposed = scenario.managerSections?.[step.sections ?? 'default'] ?? {};
      const res = transition(handover, 'complete', { ...input, managerSections: { ...managerSections, ...proposed } });
      if (!res.ok) {
        record(res.code);
        continue;
      }
      let sections = { ...managerSections };
      let refused = null;
      for (const [section, value] of Object.entries(proposed)) {
        const r = applySectionEdit(sections, { role: roleOf(people, actor), section, value, state: handover.state });
        if (!r.ok) refused = r.code;
        else sections = r.sections;
      }
      if (refused) {
        record(refused);
        continue;
      }
      handover = res.handover;
      managerSections = sections;
      continue;
    }

    const res = transition(handover, step.do, input);
    if (!res.ok) {
      record(res.code);
      continue;
    }

    if (step.do === 'publish') {
      try {
        pack = buildPack({
          handover: res.handover,
          review,
          managerSections,
          sourcesById,
          publishedAt: res.handover.publishedAt,
          expiresAt: res.handover.expiresAt,
        });
      } catch (e) {
        if (!(e instanceof PackRefusedError)) throw e;
        record(`pack_refused:${e.code}`);
        continue;
      }
      handover = res.handover;
      const takeoverCounts = {
        openActions: review.sharedTopActions.length,
        peopleToMeet: review.items.filter((i) => i.kind === 'relationship' && i.mode !== 'none').length,
      };
      cards.successor = buildSuccessorCard({ handover, counts: takeoverCounts });
      assertMetadataOnly(cards.successor, { review, sourcesById });
      send('teams-card', { to: [people.successor] });
      continue;
    }

    handover = res.handover;
    if (step.do === 'share') {
      cards.manager = buildManagerReviewCard({ handover, counts: review.counts });
      assertMetadataOnly(cards.manager, { review, sourcesById });
      send('teams-card', { to: [people.manager] });
    }
  }

  const published = ['published', 'successor_accepted'].includes(handover.state);
  const stored = toStoredRecord(handover, { packMarkdown: published ? pack : null, counts: review.counts });
  const takeover = published
    ? buildTakeover({ review, managerSections, managerRole: names.managerRole ?? 'your manager' })
    : null;

  return {
    stop: false,
    state: handover.state,
    review,
    summary,
    gate,
    handover,
    managerSections,
    pack: published ? pack : null,
    blocked,
    outbound,
    cards,
    stored,
    takeover,
  };
}
