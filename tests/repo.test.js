import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative, extname } from 'node:path';

import { ROOT } from './helpers.js';
import { demoDataJs, buildCardTemplates } from '../scripts/build-demo-data.mjs';

const SKIP = new Set(['node_modules', '.git', '__pycache__', '.venv']);
const TEXT = new Set(['.js', '.mjs', '.json', '.md', '.yaml', '.yml', '.py', '.ps1', '.html', '.css', '.txt', '']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out;
}

const files = walk(ROOT);
const textFiles = files.filter((f) => TEXT.has(extname(f)) && !/\.png$/i.test(f));
const read = (f) => readFileSync(f, 'utf8');
const rel = (f) => relative(ROOT, f).replace(/\\/g, '/');
const lf = (s) => s.replace(/\r\n/g, '\n');

test('every JSON file parses', () => {
  for (const f of files.filter((x) => extname(x) === '.json')) {
    assert.doesNotThrow(() => JSON.parse(read(f)), rel(f));
  }
});

test('no GUIDs anywhere: ids are placeholders', () => {
  const guid = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
  for (const f of textFiles) assert.ok(!guid.test(read(f)), `${rel(f)} contains a GUID`);
});

test('email addresses are fictional: contoso.com or .example only', () => {
  const email = /[A-Za-z0-9._%+-]+@((?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,})/g;
  for (const f of textFiles) {
    for (const m of read(f).matchAll(email)) {
      const s = read(f);
      if (s[m.index - 1] === ':' || /:\/\/[^\s/]*$/.test(s.slice(Math.max(0, m.index - 40), m.index))) continue; // URL userinfo in link-safety tests
      const domain = m[1].toLowerCase();
      const ok = domain === 'contoso.com' || domain.endsWith('.contoso.com') || domain.endsWith('.example') || domain === 'example.com';
      assert.ok(ok, `${rel(f)}: ${m[0]}`);
    }
  }
});

test('no secrets: credentials are ${{...}} placeholders', () => {
  const patterns = [
    /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
    /AccountKey=[A-Za-z0-9+/=]{20,}/,
    /\bsk-[A-Za-z0-9]{20,}/,
    /\bghp_[A-Za-z0-9]{20,}/,
    /(?:client_secret|api[_-]?key|password)\s*[:=]\s*["'](?!\$\{\{)[^"'\s]{8,}["']/i,
  ];
  for (const f of textFiles) {
    const s = read(f);
    for (const p of patterns) assert.ok(!p.test(s), `${rel(f)} matches ${p}`);
  }
});

test('no em dashes in any text file', () => {
  for (const f of textFiles) assert.ok(!read(f).includes('\u2014'), `${rel(f)} contains an em dash`);
});

test('every skill has name and description front matter', () => {
  const skills = readdirSync(join(ROOT, 'cowork-plugin', 'skills'));
  assert.deepEqual(skills.sort(), ['handover-leaver', 'handover-manager', 'handover-setup', 'handover-successor']);
  for (const s of skills) {
    const md = lf(read(join(ROOT, 'cowork-plugin', 'skills', s, 'SKILL.md')));
    const fm = /^---\n([\s\S]*?)\n---\n/.exec(md);
    assert.ok(fm, `${s} has front matter`);
    assert.match(fm[1], new RegExp(`^name: ${s}$`, 'm'));
    assert.match(fm[1], /^description: .{20,}$/m);
  }
});

test('README stays short and docs carry a review date', () => {
  const readme = lf(read(join(ROOT, 'README.md')));
  assert.ok(readme.split('\n').length <= 260, 'README is 260 lines or fewer');
  for (const d of ['architecture', 'security', 'decisions', 'demo', 'executive-brief', 'cowork-findings']) {
    assert.match(read(join(ROOT, 'docs', `${d}.md`)), /Last reviewed: December 2026/, d);
  }
});

test('README test badge matches the number of tests', () => {
  const readme = read(join(ROOT, 'README.md'));
  const badge = /tests-(\d+)_passing/.exec(readme);
  assert.ok(badge, 'README has a tests badge');
  let count = 0;
  for (const f of files.filter((x) => x.endsWith('.test.js'))) count += (read(f).match(/^\s*test\(/gm) ?? []).length;
  const scenarioCount = readdirSync(join(ROOT, 'examples')).filter((n) => /^\d{2}-.*\.json$/.test(n)).length;
  assert.equal(Number(badge[1]), count - 1 + scenarioCount, 'badge = test() calls, with the scenario loop counted once per scenario');
});

test('mermaid sequence messages contain no semicolons', () => {
  for (const f of textFiles.filter((x) => extname(x) === '.md')) {
    const blocks = lf(read(f)).match(/```mermaid\n[\s\S]*?```/g) ?? [];
    for (const b of blocks) {
      if (!/sequenceDiagram/.test(b)) continue;
      for (const line of b.split('\n')) {
        if (/(->>|-->>|->|-->|-x|--x)/.test(line)) assert.ok(!line.includes(';'), `${rel(f)}: ${line.trim()}`);
      }
    }
  }
});

test('demo is labelled as a mock and every view has a screenshot', () => {
  const html = read(join(ROOT, 'demo', 'index.html'));
  assert.match(html, /Illustrative mock rendered from synthetic fixtures - not a product screenshot/);
  for (const v of ['cowork', 'review', 'manager', 'pack', 'successor', 'dashboard']) {
    assert.match(html, new RegExp(`href="#${v}"`));
    assert.ok(existsSync(join(ROOT, 'docs', 'screenshots', `${v}.png`)), `${v}.png`);
  }
});

test('generated demo data and card templates are in sync with the code', () => {
  assert.equal(lf(read(join(ROOT, 'demo', 'data.js'))), demoDataJs(), 'run npm run demo:data');
  for (const [name, card] of Object.entries(buildCardTemplates())) {
    assert.deepEqual(JSON.parse(read(join(ROOT, 'flows', 'cards', name))), card, name);
  }
});

test('agent packages use the expected schema versions', () => {
  const da = JSON.parse(read(join(ROOT, 'appPackage', 'declarativeAgent.json')));
  assert.equal(da.version, 'v1.5');
  const mf = JSON.parse(read(join(ROOT, 'appPackage', 'manifest.json')));
  assert.equal(mf.manifestVersion, '1.19');
  const py = read(join(ROOT, 'foundry', 'gap_analyst.py'));
  for (const s of ['PromptAgentDefinition', 'WorkIQPreviewTool', 'TextResponseFormatJsonSchema', 'strict=True', 'allow_preview=True', 'agent_reference']) {
    assert.ok(py.includes(s), `gap_analyst.py uses ${s}`);
  }
});

test('Cowork findings are dated and marked as observed behaviour', () => {
  const md = read(join(ROOT, 'docs', 'cowork-findings.md'));
  assert.match(md, /December 2026/);
  assert.match(md, /observed/i);
  assert.match(md, /can\s+change/i);
  assert.match(md, /Worked for/);
  assert.match(md, /Shared with me/);
});
