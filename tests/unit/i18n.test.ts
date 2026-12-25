import assert from 'node:assert/strict';
import { globSync, readFileSync } from 'node:fs';
import { afterEach, test } from 'node:test';
import { en } from '../../src/i18n/en.ts';
import { ko } from '../../src/i18n/ko.ts';
import { say, setLanguage } from '../../src/i18n/index.ts';

const HANGUL = /[가-힣]/;
type Entry = string | ((...a: unknown[]) => string) | { [k: string]: Entry };
const entries = (book: Entry, path = ''): [string, string | ((...a: unknown[]) => string)][] =>
  typeof book === 'object' ? Object.entries(book).flatMap(([k, v]) => entries(v, path ? `${path}.${k}` : k)) : [[path, book]];
const korean = new Map(entries(ko as unknown as Entry));
/** Values that show what went where. */
const marks = ['@one@', '@two@', '@three@', '@four@'];
const used = (s: string) => marks.filter((m) => s.includes(m)).join();

test('English messages contain no Korean, and both languages fill in the same values', () => {
  for (const [name, message] of entries(en as unknown as Entry)) {
    const other = korean.get(name);
    assert.ok(other !== undefined, `${name}: no Korean message`);
    if (name === 'cli.summary') continue;
    if (typeof message === 'string') { assert.ok(message && !HANGUL.test(message), name); continue; }
    const a = message(...marks), b = (other as typeof message)(...marks);
    assert.ok(!HANGUL.test(a), `${name}: ${a}`);
    if (name !== 'driver.dialog') assert.equal(used(a), used(b), `${name}\n${a}\n${b}`);
  }
});

test('Uses the right form for one and for many', () => {
  const none = { noted: 0, todo: { app: 0, test: 0 }, blocked: 0, skipped: [] };
  assert.equal(en.cli.summary({ ...none, total: 1, passed: 1, failed: 0 }), '1 test: 1 passed, 0 failed');
  assert.equal(en.cli.summary({ total: 5, passed: 2, noted: 1, todo: { app: 0, test: 0 }, failed: 1, blocked: 1, skipped: ['a.yaml'] }), '5 tests: 2 passed (1 with notes), 1 failed, 1 could not be checked, 1 not run: a.yaml');
  assert.equal(en.cli.summary({ ...none, total: 9, passed: 9, noted: 3, todo: { app: 1, test: 2 }, failed: 0 }), '9 tests: 9 passed (1 to look at in the app, 2 where the test needs a change, 3 with notes), 0 failed');
  assert.equal(en.engine.count(1, 2), 'Expected 1 element, got 2');
  assert.equal(en.engine.characters(1), '1 character');
});

test('There are no Korean messages outside the message files', () => {
  for (const file of globSync('src/**/*.ts')) {
    if (/i18n.ko\.ts$/.test(file)) continue;
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/(^|\s)\/\/.*$/gm, '');
    code.split('\n').forEach((line, i) => assert.ok(!HANGUL.test(line), `${file}:${i + 1}: ${line.trim()}`));
  }
  for (const file of globSync('android/*/src/**/*.kt')) for (const line of readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '').split('\n')) assert.ok(!HANGUL.test(line), `${file}: ${line.trim()}`);
});

const { MIMICPROOF_LANG } = process.env;
afterEach(() => { setLanguage('option', undefined); setLanguage('config', undefined); if (MIMICPROOF_LANG === undefined) delete process.env.MIMICPROOF_LANG; else process.env.MIMICPROOF_LANG = MIMICPROOF_LANG; });
test('English is the default, and the option, the environment variable and the config file are followed in that order', () => {
  delete process.env.MIMICPROOF_LANG;
  assert.equal(say(), en);
  setLanguage('config', 'ko');
  assert.equal(say(), ko);
  process.env.MIMICPROOF_LANG = 'en';
  assert.equal(say(), en);
  setLanguage('option', 'ko');
  assert.equal(say(), ko);
  assert.throws(() => setLanguage('option', 'kr'), /"kr".*en, ko/);
});
