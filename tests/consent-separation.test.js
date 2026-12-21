import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createHandover, transition, parseDecision, canEdit, applySectionEdit, checkDistinctPeople, roleOf, SECTION_OWNERS } from '../src/index.js';

const people = { leaver: 'adele.vance@contoso.com', manager: 'megan.bowen@contoso.com', successor: 'lee.gu@contoso.com' };
const AT = '2026-12-16T10:00:00Z';
const sections = { priorities: ['Land the renewal.'], stopDoing: ['Stop the manual report.'] };

function fresh() {
  return createHandover({ id: 'HO-1', people, role: 'Category Manager', team: 'Indirect Procurement', leavingDate: '2026-12-23', dueDate: '2026-12-21', now: AT }).handover;
}

function step(h, action, extra = {}) {
  const actor = { review: people.leaver, share: people.leaver, withdraw: people.leaver, complete: people.manager, publish: people.manager, accept: people.successor }[action];
  const word = { share: 'share', publish: 'publish', accept: 'accept' }[action];
  return transition(h, action, { actor, at: AT, word, leaverHash: 'h1', managerSections: sections, ...extra });
}

function run(...actions) {
  let h = fresh();
  for (const a of actions) {
    const r = step(h, a);
    assert.equal(r.ok, true, `${a}: ${r.code}`);
    h = r.handover;
  }
  return h;
}

test('consent: the happy path walks every state in order', () => {
  const h = run('review', 'share', 'complete', 'publish', 'accept');
  assert.equal(h.state, 'successor_accepted');
  assert.deepEqual(h.history.map((x) => x.action), ['create', 'review', 'share', 'complete', 'publish', 'accept']);
  assert.equal(h.expiresAt, '2027-06-14');
});

test('consent: leaver, manager and successor must be three different people', () => {
  const r = createHandover({ id: 'HO-2', people: { ...people, successor: people.manager }, now: AT });
  assert.equal(r.code, 'same_person_in_two_roles');
  assert.equal(checkDistinctPeople({ leaver: 'a@contoso.com' }).code, 'missing_person');
});

test('consent: cannot publish without leaver consent', () => {
  const r = step(run('review'), 'publish');
  assert.equal(r.code, 'no_leaver_consent');
});

test('consent: cannot publish before the manager completes', () => {
  const r = step(run('review', 'share'), 'publish');
  assert.equal(r.code, 'manager_not_completed');
});

test('consent: only the right person can act', () => {
  assert.equal(step(run('review'), 'share', { actor: people.manager }).code, 'wrong_actor');
  assert.equal(step(run('review', 'share'), 'complete', { actor: people.successor }).code, 'wrong_actor');
  assert.equal(step(run('review', 'share', 'complete'), 'publish', { actor: people.leaver }).code, 'wrong_actor');
  assert.equal(step(fresh(), 'review', { actor: 'someone@contoso.com' }).code, 'wrong_actor');
});

test('consent: decisions need the exact typed word', () => {
  assert.ok(parseDecision('Share', 'share'));
  assert.ok(parseDecision('  share. ', 'share'));
  for (const v of ['yes', 'ok, share it', 'share?', 'shared', '', null]) assert.equal(parseDecision(v, 'share'), false, String(v));
  assert.equal(step(run('review'), 'share', { word: 'yes' }).code, 'decision_word_missing');
});

test('consent: sharing content that changed since review is refused', () => {
  assert.equal(step(run('review'), 'share', { leaverHash: 'h2' }).code, 'content_changed');
});

test('consent: publishing content that changed since consent is refused', () => {
  assert.equal(step(run('review', 'share', 'complete'), 'publish', { leaverHash: 'h2' }).code, 'content_changed');
});

test('consent: the manager must write priorities and what to stop doing', () => {
  const h = run('review', 'share');
  assert.equal(step(h, 'complete', { managerSections: { priorities: ['x'] } }).code, 'manager_sections_incomplete');
  assert.equal(step(h, 'complete', { managerSections: { priorities: ['  '], stopDoing: ['x'] } }).code, 'manager_sections_incomplete');
});

test('consent: the manager can complete again before publishing', () => {
  const h = run('review', 'share', 'complete', 'complete');
  assert.equal(h.state, 'manager_completed');
});

test('consent: the leaver can withdraw before publish, and nothing moves after', () => {
  for (const path of [['review'], ['review', 'share'], ['review', 'share', 'complete']]) {
    const h = run(...path, 'withdraw');
    assert.equal(h.state, 'withdrawn');
    assert.equal(step(h, 'publish').code, 'consent_withdrawn');
    assert.equal(step(h, 'share').code, 'consent_withdrawn');
  }
});

test('consent: withdrawal keeps the record of consent, marked withdrawn', () => {
  const h = run('review', 'share', 'withdraw');
  assert.equal(h.consent.withdrawnAt, AT);
});

test('consent: withdraw after publish is refused (ask the manager to remove it)', () => {
  assert.equal(step(run('review', 'share', 'complete', 'publish'), 'withdraw').code, 'already_published');
});

test('consent: a new review after withdrawal starts again without consent', () => {
  const h = run('review', 'share', 'withdraw', 'review');
  assert.equal(h.state, 'leaver_reviewed');
  assert.equal(h.consent, null);
  assert.equal(step(h, 'publish').code, 'no_leaver_consent');
});

test('consent: unknown actions and out-of-order steps', () => {
  assert.equal(step(fresh(), 'approve').code, 'unknown_action');
  assert.equal(step(fresh(), 'share').code, 'invalid_state');
  assert.equal(step(run('review'), 'accept').code, 'invalid_state');
  assert.equal(transition(fresh(), 'review', { actor: people.leaver, at: AT }).code, 'no_review');
});

test('consent: transitions never mutate the input record', () => {
  const h = fresh();
  const snapshot = JSON.stringify(h);
  step(h, 'review');
  assert.equal(JSON.stringify(h), snapshot);
});

test('separation: each role owns its sections', () => {
  assert.equal(SECTION_OWNERS.priorities, 'manager');
  assert.equal(SECTION_OWNERS.actions, 'leaver');
  assert.equal(SECTION_OWNERS.successorNotes, 'successor');
});

test('separation: the successor cannot edit manager sections, ever', () => {
  for (const state of ['shared_with_manager', 'published', 'successor_accepted']) {
    assert.equal(canEdit('successor', 'priorities', state).code, 'not_section_owner');
    assert.equal(canEdit('successor', 'stopDoing', state).code, 'not_section_owner');
  }
  assert.equal(canEdit('successor', 'successorNotes', 'published').ok, true);
});

test('separation: the manager cannot edit leaver content, and manager sections close at publish', () => {
  assert.equal(canEdit('manager', 'actions', 'shared_with_manager').code, 'not_section_owner');
  assert.equal(canEdit('manager', 'priorities', 'published').code, 'section_closed');
  assert.equal(canEdit('leaver', 'actions', 'shared_with_manager').code, 'section_closed');
  assert.equal(canEdit('manager', 'salaryNotes', 'shared_with_manager').code, 'unknown_section');
});

test('separation: an allowed edit returns a new object, a refused one changes nothing', () => {
  const s = { priorities: ['a'] };
  const ok = applySectionEdit(s, { role: 'manager', section: 'priorities', value: ['b'], state: 'shared_with_manager' });
  assert.deepEqual(ok.sections.priorities, ['b']);
  assert.deepEqual(s.priorities, ['a']);
  assert.equal(applySectionEdit(s, { role: 'successor', section: 'priorities', value: ['c'], state: 'published' }).ok, false);
  assert.equal(roleOf(people, 'LEE.GU@contoso.com'), 'successor');
});
