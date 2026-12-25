import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { dropRest, hideIn, hideTorn, isShort, looksSecret, secretsIn, secretsNamedIn, spareFor, traces, withoutPiece, withoutTorn } from '../../src/core/secrets.ts';
import { say } from '../../src/i18n/index.ts';

const hide = (secret: string, text: string) => { const all = traces(secret); return all.length ? hideIn(text, new RegExp(all.join('|'), 'giu')) : text; };
const HIDDEN = say().hidden;

test('Does not hide a part of what the reader has written, but hides the same value everywhere else', () => {
  const pattern = new RegExp(traces('4821').join('|'), 'giu'), said = ['4820 4821 4822', 'say "4821"'];
  assert.equal(hideIn('Looking for: 4820 4821 4822. On the screen: 4821', pattern, said), `Looking for: 4820 4821 4822. On the screen: ${HIDDEN}`);
  assert.equal(hideIn('text: "say \\"4821\\"", and 14821', pattern, said), `text: "say \\"4821\\"", and 1${HIDDEN}`);
  assert.equal(hideIn('4820 4821', pattern, said), `4820 ${HIDDEN}`);
  const all = Array.from({ length: 10_000 }, (_, i) => String(i).padStart(4, '0')).join(' ');
  for (const end of [20_000, all.length]) assert.equal(hideIn(`no "${all.slice(0, end)}…", but 4821…`, new RegExp(traces('0021').join('|'), 'giu'), [all]).includes(HIDDEN), false);
});

test('Finds a secret in every form that a log may have it in', () => {
  const secret = `p&s <w>"'\\9%é😀`, html = secret.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), named = secret.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
  const hex = secret.replace(/[&<>"']/g, (c) => `&#x${c.charCodeAt(0).toString(16)};`), codes = [...JSON.stringify(secret).slice(1, -1)].flatMap((c) => c.split('')).map((c) => (/[\x20-\x7e]/.test(c) && !/[<>&]/.test(c) ? c : `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`)).join('');
  const every = [...secret].map((c) => `&#${c.codePointAt(0)};`).join('');
  const forms = {
    plain: secret, address: encodeURIComponent(secret), twice: encodeURIComponent(encodeURIComponent(secret)), form: new URLSearchParams({ x: secret }).toString().slice(2), json: JSON.stringify(secret).slice(1, -1), 'json in json': JSON.stringify(JSON.stringify(secret)).slice(3, -3), codes,
    html, named, hex, every, 'html twice': named.replaceAll('&', '&amp;'), base64: Buffer.from(secret).toString('base64'),
  };
  for (const [name, form] of Object.entries(forms)) assert.equal(hide(secret, `before=${form}=after`), `before=${HIDDEN}=after`, `${name}: ${form}`);
});

test('Finds a card number with other gaps, and a very short value only where it stands on its own', () => {
  assert.equal(hide('4111111111111111', 'card 4111 1111-1111.1111 ok'), `card ${HIDDEN} ok`);
  assert.equal(hide('7a', 'code 7a, 17a and 7ab'), `code ${HIDDEN}, 17a and 7ab`);
  assert.equal(hide('  ', 'a b  c'), 'a b  c');
});

test('A long run of backslashes in a log does not hold up the search', () => {
  const start = performance.now();
  assert.equal(hide('hunter2 & co', '\\'.repeat(200_000)).length, 200_000);
  assert.ok(performance.now() - start < 1_000);
});

test('Leaves our own messages alone, but not the same word in what the app said', () => {
  const m = say().engine, line = m.within('the value of my test', 'a test of value'), head = `Check text="x": ${say().condition.matches}.`;
  assert.match(head, /the test expects/);
  assert.equal(hide('test', head), head);
  assert.doesNotMatch(hide('test', line), /my test|a test/);
  assert.equal(hide('test', 'latest news'), `la${HIDDEN} news`);
  for (const word of ['value', 'hidden']) assert.equal(hide(word, `title ${HIDDEN}`), `title ${HIDDEN}`);
});

test('Knows the password in an address, and names that say that a value is secret', () => {
  assert.deepEqual(secretsIn('https://kim:p%40ss@example.com/'), ['p@ss']);
  assert.deepEqual(secretsIn('https://token-1234@example.com/'), ['token-1234']);
  for (const none of [undefined, 'https://example.com/', 'com.example.app', 'https://example.com/?key=home&page=settings']) assert.deepEqual(secretsIn(none), []);
  assert.deepEqual(secretsIn('https://kim:p%40ss@example.com/?key=c%20123456&page=settings&accessToken=abcdef'), ['p@ss', 'c 123456', 'abcdef']);
  for (const name of ['SHOP_PASSWORD', 'API_KEY', 'apiKey', 'DB_PW', 'ACCESS_TOKEN', 'client_secret', 'LOGIN_PIN', 'adminPw', 'loginPin', 'shopPwd', 'authKey']) assert.ok(looksSecret(name), name);
  for (const name of ['PWD', 'OLDPWD', 'PATH', 'KEYBOARD', 'SPINNER', 'item', 'monkey', 'spinner', 'keyboardType', 'shopping']) assert.ok(!looksSecret(name), name);
});

test('Knows the secret variables that a test in TypeScript names, also in the files that it imports', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'mimicproof-secrets-'));
  try {
    await writeFile(join(dir, 'a.ts'), "import { login } from './login.ts';\nprocess.env.USER_NAME;\n");
    await writeFile(join(dir, 'login.ts'), "import './a.ts';\nconst { SHOP_PASSWORD } = process.env; process.env['OTHER_TOKEN'];\n");
    const env = { SHOP_PASSWORD: 'one', OTHER_TOKEN: 'two', USER_NAME: 'kim', UNUSED_SECRET: 'three', EMPTY_KEY: '' };
    assert.deepEqual(secretsNamedIn(join(dir, 'a.ts'), env).sort(), ['one', 'two']);
    assert.deepEqual(secretsNamedIn(join(dir, 'missing.ts'), env), []);
  } finally { await rm(dir, { recursive: true, force: true }); }
});

test('Hides a secret within a longer text that was written in base64', () => {
  for (const secret of ['hunter2-Blue', 'p@ss', '비밀번호1234', 'a?>~b?>~c']) for (const before of ['', 'k', 'ki', 'kim', 'kim:', 'user:name:']) for (const after of ['', 'z', 'zz', ':end']) {
    const pattern = new RegExp(traces(secret).join('|'), 'giu');
    for (const form of ['base64', 'base64url'] as const) {
      const text = Buffer.from(before + secret + after).toString(form), left = hideIn(`Authorization: Basic ${text}, and then`, pattern);
      assert.match(left, /^Authorization: Basic .*, and then$/);
      // What is left may give away the text around the secret, but not a part of the secret itself.
      for (const piece of left.slice(21).split(/[^A-Za-z0-9+/_-]+/).filter((p) => p.length >= 4)) assert.ok(![0, 1, 2, 3].some((n) => [...secret].some((_, i) => i + 4 <= secret.length && Buffer.from('A'.repeat(n) + piece, 'base64').includes(secret.slice(i, i + 4)))), `${secret} | ${left}`);
    }
  }
  assert.equal(hideIn('Nothing in here: aHVudGVy', new RegExp(traces('hunter2-Blue').join('|'), 'giu')), 'Nothing in here: aHVudGVy');
});

test('Hides a secret that goes across the place where a driver has cut a text, however the app has written it', () => {
  const cut = (s: string, secret: string) => `${s.slice(0, 40)}\uFDD4${s.slice(40, 40 + spareFor([secret]))}\uFDD5…`, across = (s: string, secret: string) => dropRest(cut(s, secret), new RegExp(traces(secret).join('|'), 'giu'));
  const korean = '비밀번호입니다';
  for (const [secret, shown] of [['tok9Z81kQwLmXy72', 'tok9 Z81k QwLm Xy72'], [korean, encodeURIComponent(encodeURIComponent(korean))], [korean, [...korean].map((c) => `&#${c.charCodeAt(0)};`).join('')]] as const)
    for (let left = 1; left < Math.min(shown.length, 40); left++) assert.equal(across(`${'가'.repeat(40 - left)}${shown} 끝`, secret), `${'가'.repeat(40 - left)}${HIDDEN}…`);
  assert.equal(across(`${'가'.repeat(24)}tok9Z81kQwLmXy72 끝`, 'tok9Z81kQwLmXy72'), `${'가'.repeat(24)}tok9Z81kQwLmXy72…`); // Hidden later, like everything else.
  assert.equal(across(`${'가'.repeat(40)}tok9Z81kQwLmXy72`, 'tok9Z81kQwLmXy72'), `${'가'.repeat(40)}…`);
  assert.equal(dropRest('자르지 않은 글', undefined), '자르지 않은 글');
});

test('Hides what is left of a secret where the browser has cut an error, and leaves that place out for an AI tool', () => {
  const secret = 'Vq7Zx81kGwLm2xYz', json = (before: string, words: string, after: string) => `Unexpected token 'V', ${before}"${words}"${after} is not valid JSON`;
  assert.equal(hideTorn(json('', 'Vq7Zx81kGw', '...'), [secret]), json('', HIDDEN, '...'));
  assert.equal(hideTorn(json('', '"key":Vq7Zx8', '...'), [secret]), json('', `"key":${HIDDEN}`, '...'));
  assert.equal(hideTorn(json('...', 'GwLm2xYz",NaN]', ''), [secret]), json('...', `${HIDDEN}",NaN]`, ''));
  assert.equal(hideTorn('{token: Bearer Vq7Zx\u2026m2xYz, more: 1}', [secret], true), `{token: Bearer ${HIDDEN}\u2026${HIDDEN}, more: 1}`);
  assert.equal(hideTorn('{body: a=1&password=p%40ss%20w\u2026}', ['p@ss word one'], true), `{body: a=1&password=${HIDDEN}\u2026}`);
  // Too little to be a piece of it, or cut by the app itself.
  for (const [said, cut] of [['{token: Vq7\u2026xYz}', true], ['Loading Vq7Zx81k is not done...', false], ['Looking for Vq7Zx\u2026', false], ['The end', true]] as const) assert.equal(hideTorn(said, [secret], cut), said);
  assert.equal(withoutTorn(json('', 'Vq7Zx81kGw', '...')), withoutTorn(json('...', 'nothing at all', '')));
  assert.equal(withoutTorn('{token: Vq7Zx\u2026m2xYz}', true), undefined);
  for (const said of ['{a: 1, b: 2, \u2026}', 'Saving\u2026 failed', 'The end']) assert.equal(withoutTorn(said), said);
});

test('Of a JSON error in a text of the app, an AI tool only gets words that are the same whatever was in it', () => {
  const json = (words: string) => `Not saved. (Unexpected token 'V', ${words} is not valid JSON)`, left = json('\u2026');
  for (const words of ['"Vq7Zx81kGw"...', '..."GwLm2xYz"', '"Internal S"...', '"a <!DOCTYP"...', '"my undefined"']) assert.equal(withoutPiece(json(words)), left);
  assert.equal(withoutPiece(json('"<!DOCTYPE "...')), json('<!DOCTYPE \u2026'));
  assert.equal(withoutPiece(json('"<html><hea"...')), json('<html\u2026'));
  assert.equal(withoutPiece('"undefined" is not valid JSON'), 'undefined is not valid JSON');
  for (const words of ['"Vq7Zx81kGw"...', '"<!DOCTYPE "...']) { const once = withoutPiece(json(words)); assert.equal(withoutPiece(once), once); assert.ok(isShort(once)); }
  for (const said of ['Saving\u2026 is not done', '"Vq7Zx" is not valid', left.replace('\u2026', 'it')]) { assert.equal(withoutPiece(said), said); assert.ok(!isShort(said)); }
});

test('A long error of the app does not keep the tool busy', () => {
  // With a time that grows with the square of the length, each of these takes more than ten seconds.
  for (const part of ['{"id":1,"name":"Apple"},', '..."', '"..."', '"x"... is not valid JSO', 'a\u2026']) for (const cut of [false, true]) {
    const said = part.repeat(440_000 / part.length), start = performance.now();
    hideTorn(said, ['Vq7Zx81kGwLm2xYz', 'practice-Secret-18', 'k'.repeat(1_700)], cut);
    withoutTorn(said, cut);
    assert.ok(performance.now() - start < 2_000, `${JSON.stringify(part)}: ${Math.round(performance.now() - start)} ms`);
  }
});
