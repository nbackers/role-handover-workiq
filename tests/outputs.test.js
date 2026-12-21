import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  buildPack,
  checkPackText,
  PackRefusedError,
  sanitiseInline,
  renderLeaverSummary,
  renderReviewGate,
  buildManagerReviewCard,
  buildSuccessorCard,
  assertMetadataOnly,
  CardSafetyError,
  buildDashboard,
  dashboardStatus,
  DASHBOARD_ROW_KEYS,
  buildTakeover,
  deterministicMissing,
  applyGapAnalysis,
  buildReview,
  indexSources,
} from '../src/index.js';
import { base, baseReview, baseSources, readJson, source, item, TODAY } from './helpers.js';

const handover = { ...base().handover, expiresAt: '2027-06-14' };
const sections = base().managerSections.default;

function pack(review = baseReview(), extra = {}) {
  return buildPack({ handover, review, managerSections: sections, sourcesById: baseSources(), publishedAt: '2026-12-16T15:00:00Z', expiresAt: '2027-06-14', ...extra });
}

function refusal(fn) {
  try {
    fn();
  } catch (e) {
    assert.ok(e instanceof PackRefusedError, e.message);
    return e.code;
  }
  assert.fail('expected the pack to be refused');
}

test('pack: has every section in order, with the manager sections marked', () => {
  const md = pack();
  const order = ['## Priorities for the successor', '## What to stop doing', '## Open actions (top 10)', '## Files and documents', '## Key relationships', '## Recurring meetings', '## Gaps', '## Sources'];
  const at = order.map((h) => md.indexOf(h));
  assert.ok(at.every((n) => n > 0), 'all sections present');
  assert.deepEqual([...at].sort((x, y) => x - y), at, 'in order');
  assert.equal(md.match(/\*Written by the manager\.\*/g).length, 2);
  assert.ok(md.includes('| Expires | 2027-06-14 |'));
});

test('pack: every listed item cites a source that appears in the Sources section', () => {
  const md = pack();
  const cited = new Set([...md.matchAll(/\[(S\d+)\]/g)].map((m) => m[1]));
  for (const id of cited) assert.ok(md.includes(`- [${id}] `), id);
});

test('pack: a Confidential item is a link only, unlabelled items are left out by default', () => {
  const md = pack();
  assert.match(md, /\*\*Respond to the Litware contract variation request\*\*: link only, Confidential source\. \[S6\]/);
  assert.ok(!md.includes('Proseware RFP evaluation'));
});

test('pack: refuses an item that is not shareable', () => {
  const r = baseReview();
  const hacked = { ...r, items: r.items.map((i) => (i.id === 'F3' ? { ...i, mode: 'full' } : i)) };
  assert.equal(refusal(() => pack(hacked)), 'not_shareable');
});

test('pack: refuses an item without a source', () => {
  const r = baseReview();
  const hacked = { ...r, items: r.items.map((i) => (i.id === 'F1' ? { ...i, sourceIds: [] } : i)) };
  assert.equal(refusal(() => pack(hacked)), 'uncited');
});

test('pack: refuses manager text that names a withheld item, or a personal matter', () => {
  const sources = [source('S1'), source('S2', { title: 'Fabrikam litigation hold', sensitivityLabel: 'Highly Confidential\\Legal' })];
  const extraction = { schemaVersion: '1.0', items: [item('A1'), item('A2', { title: 'Fabrikam litigation hold response', sourceIds: ['S2'] })], gaps: [] };
  const review = buildReview({ extraction, sources, today: TODAY });
  const sourcesById = indexSources(sources);
  const build = (priorities) => buildPack({ handover, review, managerSections: { priorities, stopDoing: ['x'] }, sourcesById });
  assert.equal(refusal(() => build(['Watch the Fabrikam litigation hold.'])), 'leak_withheld');
  assert.equal(refusal(() => build(['Cover for her while she is on sick leave.'])), 'leak_personal');
  assert.ok(build(['Land the renewal.']).includes('Land the renewal.'));
});

test('pack: refuses external addresses and links that are not cited sources', () => {
  const r = baseReview();
  assert.equal(refusal(() => checkPackText('Mail lee.gu@fabrikam.example', { review: r, sourcesById: baseSources() })), 'external_address');
  assert.equal(refusal(() => checkPackText('See https://contoso.sharepoint.com/sites/hr/pay.xlsx', { review: r, sourcesById: baseSources(), cited: ['S1'] })), 'untrusted_link');
});

test('pack: inline text cannot inject markup, images, links or table cells', () => {
  const s = sanitiseInline('a ![x](https://e.example/p.png) [b](https://e.example) <img src=x> c | d\n# e');
  assert.equal(s, 'a b c / d # e');
  assert.ok(!/[\n|<>!]|\]\(/.test(s));
});

test('summary: one final reply with every section and the typed choice at the end', () => {
  const s = renderLeaverSummary(baseReview(), { managerName: 'Megan Bowen' });
  for (const h of ['Top open actions', 'Files', 'Key relationships', 'Recurring meetings', 'Gaps', 'Before anything is shared']) assert.ok(s.text.includes(h), h);
  assert.match(s.text.trim().split('\n').at(-1), /Type \*\*share\*\*/);
  assert.deepEqual(s.card.options.map((o) => String(o.label ?? o).toLowerCase()), ['share', 'review']);
  assert.ok(s.card.question && s.card.options.length >= 2 && s.card.skip !== undefined);
});

test('summary: personal items are counted, never described', () => {
  const sources = [source('S1', { title: 'Sick leave cover plan' })];
  const extraction = { schemaVersion: '1.0', items: [item('A1', { title: 'Cover during sick leave' })], gaps: [] };
  const s = renderLeaverSummary(buildReview({ extraction, sources, today: TODAY }));
  assert.ok(!s.text.toLowerCase().includes('sick'));
});

test('review gate: each row says what happens and why', () => {
  const gate = renderReviewGate(baseReview());
  const a4 = gate.willShare.find((r) => r.id === 'A4');
  assert.equal(a4.mode, 'link');
  assert.ok(a4.reasons.length > 0);
  const f3 = gate.willNotShare.find((r) => r.id === 'F3');
  assert.equal(f3.mode, 'none');
  assert.equal(f3.canIncludeAsLink, true);
  assert.ok(f3.reasons.some((r) => /no sensitivity label/.test(r)));
  assert.match(gate.text, /Type \*\*share\*\*/);
});

test('cards: manager and successor cards carry metadata only', () => {
  const review = baseReview();
  const m = buildManagerReviewCard({ handover, counts: review.counts });
  const s = buildSuccessorCard({ handover, counts: { openActions: 6, peopleToMeet: 3 } });
  assert.equal(m.body[0].text, 'Handover ready for your review');
  assert.equal(m.version, '1.5');
  assert.ok(assertMetadataOnly(m, { review, sourcesById: baseSources() }));
  assert.ok(assertMetadataOnly(s, { review, sourcesById: baseSources() }));
  assert.ok(JSON.stringify(m).includes('${{HANDOVER_REVIEW_URL}}'));
  assert.ok(JSON.stringify(s).includes('${{HANDOVER_PACK_URL}}'));
});

test('cards: a card that carries an item title is refused', () => {
  const review = baseReview();
  const m = buildManagerReviewCard({ handover, counts: review.counts });
  m.body.push({ type: 'TextBlock', text: 'Top item: Send Fabrikam the signed pricing schedule' });
  assert.throws(() => assertMetadataOnly(m, { review, sourcesById: baseSources() }), CardSafetyError);
});

test('dashboard: totals and statuses from metadata only', () => {
  const { today, records } = readJson('fixtures', 'dashboard-records.json');
  const d = buildDashboard(records, today);
  assert.deepEqual(d.totals, { overdue: 2, due: 3, completed: 4, withdrawn: 1 });
  assert.deepEqual(d.rows.slice(0, 2).map((r) => r.id), ['HO-2026-0139', 'HO-2026-0144']);
  assert.equal(d.rows[0].daysOverdue, 6);
  assert.equal(d.rows[0].waitingOn, 'manager');
  for (const r of d.rows) assert.deepEqual(Object.keys(r).sort(), [...DASHBOARD_ROW_KEYS].sort());
});

test('dashboard: extra fields on a record never reach a row', () => {
  const d = buildDashboard([{ id: 'HO-1', role: 'r', team: 't', dueDate: '2026-12-20', state: 'draft', packMarkdown: '# secret', people: { leaver: 'x' } }], TODAY);
  assert.ok(!JSON.stringify(d).includes('secret'));
  assert.equal(dashboardStatus({ state: 'published', dueDate: '2020-01-01' }, TODAY), 'completed');
});

test('takeover: five-day plan, people to meet and open actions from the shared pack only', () => {
  const review = baseReview();
  const t = buildTakeover({ review, managerSections: sections, managerRole: 'the Head of Procurement' });
  assert.equal(t.firstWeek.length, 5);
  assert.match(t.firstWeek[0].tasks[1], /Land the Fabrikam renewal before the end of December\.$/);
  assert.deepEqual(t.openActions.map((a) => a.id), review.sharedTopActions.map((a) => a.id));
  assert.ok(t.peopleToMeet.every((p) => !/@/.test(p.who)));
  const shown = JSON.stringify(t);
  for (const i of review.items.filter((x) => x.mode === 'none')) assert.ok(!shown.includes(i.title), i.id);
});

test('gaps: code finds playbook areas with too few items', () => {
  const playbook = readJson('playbooks', 'category-manager.json');
  assert.deepEqual(deterministicMissing(playbook, { actions: 3, files: 1, relationships: 1, meetings: 0 }), ['relationships', 'recurring-meetings']);
});

test('gaps: the agent can add areas, never remove them, and unknown areas are flagged', () => {
  const playbook = readJson('playbooks', 'category-manager.json');
  const out = {
    missingAreas: [
      { areaId: 'delegations', reason: 'No approval limits are mentioned.' },
      { areaId: 'payroll-secrets', reason: 'x' },
    ],
    coveredAreas: ['recurring-meetings'],
    questionsForManager: ['Who approves variations above the delegated limit?'],
  };
  const r = applyGapAnalysis([JSON.stringify(out)], { playbook, sectionCounts: { actions: 3, files: 1, relationships: 2, meetings: 0 } });
  assert.deepEqual(r.missing.map((m) => [m.areaId, m.by]), [['recurring-meetings', 'code'], ['delegations', 'agent']]);
  assert.deepEqual(r.flags, ['unknown_area:payroll-secrets', 'model_claimed_covered:recurring-meetings']);
});

test('gaps: prose from the Gap Analyst stops, but the code findings remain', () => {
  const playbook = readJson('playbooks', 'category-manager.json');
  const r = applyGapAnalysis(['The pack looks great!', 'Really, it is fine.'], { playbook, sectionCounts: { actions: 0, files: 1, relationships: 2, meetings: 1 } });
  assert.equal(r.stop, true);
  assert.deepEqual(r.flags, ['gap_analyst_invalid_output']);
  assert.deepEqual(r.missing.map((m) => m.areaId), ['open-actions']);
});
