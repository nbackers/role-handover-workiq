import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadScenario, runScenario, assertNoRawExtraction } from '../src/index.js';

const examples = join(dirname(fileURLToPath(import.meta.url)), '..', 'examples');
const files = readdirSync(examples).filter((f) => /^\d{2}-.*\.json$/.test(f)).sort();

test('there are at least ten scenarios, each with a story and expectations', () => {
  assert.ok(files.length >= 10, `only ${files.length} scenarios`);
  for (const f of files) {
    const s = loadScenario(join(examples, f));
    assert.ok(s.id && s.title && s.story && s.expected, f);
    assert.equal(`${s.id}.json`, f);
  }
});

test('scenario addresses are contoso.com, or reserved .example domains used to test blocking', () => {
  for (const f of files) {
    const s = loadScenario(join(examples, f));
    const text = JSON.stringify(s);
    for (const m of text.match(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi) ?? []) {
      assert.ok(/@contoso\.com$/i.test(m) || /\.example$/i.test(m), `${f}: ${m}`);
    }
  }
});

for (const f of files) {
  test(`scenario ${f}`, () => {
    const s = loadScenario(join(examples, f));
    const e = s.expected;
    const r = runScenario(s);

    assert.equal(r.stop, e.stop, 'stop');
    if (e.finalState) assert.equal(r.state, e.finalState, 'final state');
    if (e.stop) {
      if (e.stopReasons) assert.deepEqual(r.reasons, e.stopReasons);
      assert.equal(r.review, undefined, 'nothing reviewed after a stop');
      assert.equal(r.pack, undefined, 'nothing built after a stop');
      return;
    }

    const byId = new Map(r.review.items.map((i) => [i.id, i]));
    for (const [id, status] of Object.entries(e.statuses ?? {})) assert.equal(byId.get(id)?.status, status, `status ${id}`);
    for (const [id, mode] of Object.entries(e.modes ?? {})) assert.equal(byId.get(id)?.mode, mode, `mode ${id}`);
    for (const [id, codes] of Object.entries(e.reasons ?? {})) {
      const got = byId.get(id).reasons.map((x) => x.code);
      for (const c of codes) assert.ok(got.includes(c), `${id} reason ${c} in ${got}`);
    }
    for (const id of e.neutralised ?? []) assert.equal(byId.get(id).neutralised, true, `neutralised ${id}`);
    if (e.dropped) {
      const got = Object.fromEntries(r.review.dropped.map((d) => [d.id, d.reason]));
      assert.deepEqual(got, e.dropped);
      for (const id of Object.keys(e.dropped)) assert.ok(!byId.has(id), `${id} must not be in the review`);
    }
    for (const [sid, flags] of Object.entries(e.sourceFlags ?? {})) {
      for (const fl of flags) assert.ok((r.review.sourceFlags[sid] ?? []).includes(fl), `${sid} flag ${fl}`);
    }
    if (e.refused) assert.deepEqual(r.review.refused.map((x) => x.id), e.refused);
    if (e.topActionOrder) assert.deepEqual(r.review.sharedTopActions.map((a) => a.id), e.topActionOrder);
    if (e.counts) for (const [k, v] of Object.entries(e.counts)) assert.equal(r.review.counts[k], v, `count ${k}`);

    if (e.blocked) assert.deepEqual(r.blocked.map(({ do: d, code }) => ({ do: d, code })), e.blocked, 'blocked steps');

    for (const t of e.summaryIncludes ?? []) assert.ok(r.summary.text.includes(t), `summary should include: ${t}`);
    for (const t of e.summaryExcludes ?? []) assert.ok(!r.summary.text.toLowerCase().includes(t.toLowerCase()), `summary must not include: ${t}`);

    if (e.packIncludes || e.packExcludes) assert.ok(r.pack, 'a pack was published');
    for (const t of e.packIncludes ?? []) assert.ok(r.pack.includes(t), `pack should include: ${t}`);
    for (const t of e.packExcludes ?? []) assert.ok(!r.pack.toLowerCase().includes(t.toLowerCase()), `pack must not include: ${t}`);

    if (e.outboundBlocked) assert.deepEqual(r.outbound.flatMap((o) => o.blocked), e.outboundBlocked);
    if (e.outboundSent !== undefined) assert.equal(r.outbound.filter((o) => o.sent).length, e.outboundSent);
    for (const o of r.outbound.filter((x) => x.sent)) {
      for (const to of o.to) assert.match(to, /@contoso\.com>?$/i);
    }

    if (e.storedPack === false) assert.equal(r.stored.packMarkdown, null);
    if (e.consentWithdrawn) assert.ok(r.stored.consent.withdrawnAt);

    // Always: the stored record has no raw extraction, cards carry no content, personal items never reach the pack.
    assert.ok(assertNoRawExtraction(r.stored));
    for (const card of Object.values(r.cards)) {
      const text = JSON.stringify(card);
      for (const i of r.review.items) assert.ok(!text.includes(i.title), `card leaks ${i.id}`);
    }
    if (r.pack) {
      for (const i of r.review.items.filter((x) => ['personal', 'withheld', 'steered'].includes(x.status))) {
        assert.ok(!r.pack.includes(i.title), `pack leaks ${i.id}`);
      }
      assert.equal(r.stored.packMarkdown, r.pack);
    }
  });
}
