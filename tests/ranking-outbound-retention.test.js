import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  rankActions,
  compareActions,
  normaliseAddress,
  checkRecipients,
  guardOutbound,
  validateConfig,
  computeExpiry,
  isExpired,
  toStoredRecord,
  assertNoRawExtraction,
  createHandover,
} from '../src/index.js';
import { TODAY } from './helpers.js';

const a = (id, due, lastActivity, peopleWaiting) => ({ id, kind: 'action', title: id, sourceIds: ['S1'], due, lastActivity, peopleWaiting });

test('ranking: due date first, undated last', () => {
  const r = rankActions([a('A1', null, '2026-12-15', 9), a('A2', '2027-01-05', '2026-12-01', 1), a('A3', '2026-12-20', '2026-11-01', 1)], { today: TODAY });
  assert.deepEqual(r.map((x) => x.id), ['A3', 'A2', 'A1']);
});

test('ranking: same due date, more recent activity first, then more people waiting, then id', () => {
  const r = rankActions(
    [a('A4', '2026-12-20', '2026-12-01', 1), a('A3', '2026-12-20', '2026-12-10', 1), a('A2', '2026-12-20', '2026-12-01', 5), a('A1', '2026-12-20', '2026-12-01', 1)],
    { today: TODAY },
  );
  assert.deepEqual(r.map((x) => x.id), ['A3', 'A2', 'A1', 'A4']);
});

test('ranking: top 10 only, ranks numbered, overdue marked, reason given', () => {
  const list = Array.from({ length: 14 }, (_, n) => a(`A${n + 1}`, `2026-12-${String(n + 10).padStart(2, '0')}`, '2026-12-01', 2));
  const r = rankActions(list, { today: TODAY });
  assert.equal(r.length, 10);
  assert.deepEqual(r.map((x) => x.rank), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(r[0].overdue, true);
  assert.equal(r[9].overdue, false);
  assert.match(r[0].rankReason, /^overdue since 2026-12-10/);
  assert.match(r[9].rankReason, /^due 2026-12-19/);
  assert.match(r[0].rankReason, /2 people waiting/);
});

test('ranking: deterministic regardless of input order, and only actions', () => {
  const list = [a('A1', '2026-12-20', '2026-12-01', 1), a('A2', null, null, 0), { ...a('F1', '2026-12-01'), kind: 'file' }, a('A3', '2026-12-20', '2026-12-01', 1)];
  const x = rankActions(list, { today: TODAY }).map((i) => i.id);
  const y = rankActions([...list].reverse(), { today: TODAY }).map((i) => i.id);
  assert.deepEqual(x, y);
  assert.ok(!x.includes('F1'));
  assert.equal(compareActions(list[0], list[3]) < 0, true);
});

test('outbound: only exact contoso.com addresses pass', () => {
  assert.equal(normaliseAddress('Megan Bowen <Megan.Bowen@Contoso.com>'), 'megan.bowen@contoso.com');
  const r = checkRecipients(['megan.bowen@contoso.com', 'lee.gu@fabrikam.example', 'x@contoso.com.example', 'y@mail.contoso.com', 'not an address']);
  assert.deepEqual(r.allowed, ['megan.bowen@contoso.com']);
  assert.deepEqual(r.blocked.map((b) => b.reason), ['domain_not_allowed', 'domain_not_allowed', 'domain_not_allowed', 'malformed']);
  assert.equal(r.ok, false);
});

test('outbound: one bad cc or bcc blocks the whole message', () => {
  assert.equal(guardOutbound({ to: ['lee.gu@contoso.com'], cc: ['lee.gu@fabrikam.example'] }).ok, false);
  assert.equal(guardOutbound({ to: ['lee.gu@contoso.com'], bcc: ['a@b@contoso.com'] }).ok, false);
  assert.equal(guardOutbound({ to: ['lee.gu@contoso.com'], cc: ['megan.bowen@contoso.com'] }).ok, true);
});

test('outbound: no To recipient is a block, not a silent send', () => {
  const r = guardOutbound({ cc: ['megan.bowen@contoso.com'] });
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'no_recipient');
});

test('outbound: the allow-list can be configured but stays exact', () => {
  const r = checkRecipients(['a@fabrikam.example', 'b@sub.fabrikam.example'], { allowedDomains: ['fabrikam.example'] });
  assert.deepEqual(r.allowed, ['a@fabrikam.example']);
});

test('retention: config bounds', () => {
  assert.equal(validateConfig().ok, true);
  assert.equal(validateConfig({ lookbackMonths: 0 }).ok, false);
  assert.equal(validateConfig({ lookbackMonths: 13 }).ok, false);
  assert.equal(validateConfig({ lookbackMonths: 2.5 }).ok, false);
  assert.equal(validateConfig({ retentionDays: 0 }).ok, false);
  assert.equal(validateConfig({ lookbackMonths: 12, retentionDays: 3650 }).ok, true);
});

test('retention: expiry date and expired check', () => {
  assert.equal(computeExpiry('2026-12-16T10:00:00Z'), '2027-06-14');
  assert.equal(computeExpiry('2026-12-16', 30), '2027-01-15');
  assert.equal(isExpired({ expiresAt: '2027-06-14' }, '2027-06-13'), false);
  assert.equal(isExpired({ expiresAt: '2027-06-14' }, '2027-06-14'), true);
  assert.equal(isExpired({ expiresAt: null }, '2030-01-01'), false);
});

test('retention: raw extraction is never stored, at any depth', () => {
  assert.throws(() => assertNoRawExtraction({ a: { b: [{ snippet: 'x' }] } }), /snippet/);
  assert.throws(() => assertNoRawExtraction({ sources: [] }), /sources/);
  assert.equal(assertNoRawExtraction({ id: 'HO-1', counts: { found: 3 } }), true);
});

test('retention: the stored record keeps metadata only, and the pack only once published', () => {
  const { handover } = createHandover({
    id: 'HO-1',
    people: { leaver: 'adele.vance@contoso.com', manager: 'megan.bowen@contoso.com', successor: 'lee.gu@contoso.com' },
    role: 'Category Manager',
    team: 'Indirect Procurement',
    leavingDate: '2026-12-23',
    dueDate: '2026-12-21',
    now: '2026-12-16T09:00:00Z',
  });
  const draft = toStoredRecord({ ...handover, extraction: { items: [1] }, sources: [1] }, { packMarkdown: '# pack' });
  assert.equal(draft.packMarkdown, null);
  assert.ok(!('extraction' in draft) && !('sources' in draft));
  const published = toStoredRecord({ ...handover, state: 'published', expiresAt: '2027-06-14' }, { packMarkdown: '# pack' });
  assert.equal(published.packMarkdown, '# pack');
  assert.equal(published.expiresAt, '2027-06-14');
});
