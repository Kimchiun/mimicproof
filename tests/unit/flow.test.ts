import '../ko.ts';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { FlowError, parseFlow } from '../../src/core/flow.ts';
import { locate } from '../../src/core/locate.ts';
import { CrashLog } from '../../src/drivers/crash-log.ts';
import { pickDevice, quote } from '../../src/drivers/adb.ts';
import { node } from './fake.ts';

const files: Record<string, string> = { 'login.yaml': 'steps:\n  - tap: { id: login }\n', 'loop.yaml': 'steps:\n  - use: loop.yaml\n' };
const parse = (steps: string, env = {}) => parseFlow(`name: 예\napp: shop\nsteps:\n${steps}`, { file: 't.yaml', env, include: (p) => ({ file: p, source: files[p]! }) });
const titles = (steps: string, env = {}) => parse(steps, env).steps.map((s) => s.title);

test('Reads the commands in order and inserts other files', () => {
  assert.deepEqual(titles('  - open\n  - use: login.yaml\n  - expect: { visible: 완료 }\n'), ['앱 열기', '탭: login', '검증: 완료 보임']);
});

test('Uses text that looks like a number exactly as it is written in the file', async () => {
  const typed: string[] = [], app = { type: async (_: unknown, t: string) => { typed.push(t); } } as unknown as App;
  for (const s of parse('  - type: { into: a, text: 01012345678 }\n  - type: { into: a, text: 1.10 }\n  - type: { into: a, text: "03187" }\n').steps) await s.run(app);
  assert.deepEqual(typed, ['01012345678', '1.10', '03187']);
  assert.deepEqual(titles('  - expect: { visible: 1.10 }\n'), ['검증: 1.10 보임']);
});

test('Reads a choice from a list, also under a heading', async () => {
  const chosen: unknown[] = [], app = { choose: async (...all: unknown[]) => { chosen.push(all); } } as unknown as App, { steps } = parse('  - choose: { from: 배송, option: 2 }\n  - choose: { from: { id: menu }, under: 음료, option: 기타 }\n');
  for (const s of steps) await s.run(app);
  assert.deepEqual(chosen, [[{ field: '배송' }, '2', { under: undefined }], [{ id: 'menu' }, '기타', { under: '음료' }]]);
  assert.deepEqual(steps.map((s) => s.title), ['고르기: 배송에서 2', '고르기: menu에서 음료 > 기타']);
  assert.throws(() => parse('  - choose: { from: 배송 }\n'), /t\.yaml:4.*from과 option/);
  assert.throws(() => parse('  - select: 퀵\n'), /choose/);
});

test('A value read from an environment variable does not appear in the title', () => {
  const [t] = titles('  - type: { into: { id: pw }, env: PW }\n', { PW: 'top-secret' });
  assert.ok(!t!.includes('top-secret'));
});

for (const [why, steps, message] of [
  ['Unknown command', '  - click: { id: a }\n', /t\.yaml:4.*click/], ['Unknown key', '  - tap: { ids: a }\n', /t\.yaml:4.*ids/],
  ['Unknown role', '  - tap: { role: knob }\n', /knob/], ['Empty condition', '  - tap: {}\n', /조건이 없습니다/], ['still with another condition', '  - expect: { still: 1개 남음, count: 1 }\n', /still은 다른 조건과 함께 쓸 수 없습니다/], ['Empty text', '  - expect: { notVisible: "" }\n', /t\.yaml:4.*비어 있습니다/], ['Empty text next to an id', '  - expect: { notVisible: { id: full, text: "" } }\n', /t\.yaml:4.*비어 있습니다/], ['Empty value', '  - tap:\n', /t\.yaml:4.*tap/],
  ['Value cut off at a comma', '  - expect: { visible: a, text: 4,500원 }\n', /t\.yaml:4.*text: "4,500원"/], ['Value with several commas', '  - expect: { visible: Fast, free delivery, today, count: 1 }\n', /visible: "Fast, free delivery, today"$/],
  ['Missing environment variable', '  - type: { into: a, env: NOPE }\n', /NOPE/], ['Files that use each other', '  - use: loop.yaml\n', /서로를 불러오는/], ['params written as text', '  - open: { params: "bug=x" }\n', /t\.yaml:4.*params/], ['Waiting', '  - wait: 3\n', /알아서/], ['Command without a space', '  - tap:{ id: a }\n', /띄어쓰기/], ['Tab character', '\t- open\n', /탭/], ['Typo', '  - tab: a\n', /tap을\(를\) 쓰려던/], ['Wrong count', '  - expect: { visible: a, count: -1 }\n', /정수/],
  ['Unknown command without a value', '  - bakc\n', /"bakc" 명령은 없습니다/], ['Key name used as a command', '  - back\n', /press: back/], ['Command without a value', '  - tap\n', /"tap" 뒤에/], ['Command without a space or a value', '  - tap:로그인\n', /띄어쓰기/],
  ['Two commands', '  - tap: a\n    press: enter\n', /명령 하나만/],
] as const) test(`Reports a wrong file with its line number: ${why}`, () => assert.throws(() => parse(steps), (e) => e instanceof FlowError && message.test(e.message)));

test('The command it suggests for setting a secret does not change a password that contains $', () => {
  for (const env of [{}, { PW: '' }]) assert.throws(() => parse('  - type: { into: a, env: PW }\n', env as Record<string, string>), (e) => e instanceof FlowError && e.message.includes("$env:PW = '값'") && e.message.includes("export PW='값'"));
});

test('Keeps what a step types for the report: the text, or only the name of the environment variable', () => {
  const { steps } = parse('  - type: { into: 이름, text: 민들레 }\n  - type: { into: 비밀번호, env: PW }\n  - tap: 저장\n', { PW: 'top-secret' });
  assert.deepEqual(steps.map((s) => [s.typed, s.secret]), [[{ text: '민들레' }, undefined], [{ env: 'PW' }, 'top-secret'], [undefined, undefined]]);
});

test('Reports an empty secret before running anything', () => {
  for (const PW of ['', ' ']) assert.throws(() => parse('  - type: { into: a, env: PW }\n', { PW }), (e) => e instanceof FlowError && /PW.*비어 있습니다/.test(e.message));
});

test('Of a parent and a child with the same text, picks only the inner one, and prefers visible elements to hidden ones', () => {
  const view = { x: 0, y: 0, width: 1, height: 1 };
  const nodes = [node({ id: 'p', text: '결제' }), node({ id: 'c', parent: 'p', text: '결제' }), node({ id: 'h', text: '결제', visible: false })];
  assert.deepEqual(locate({ revision: 1, settled: true, viewport: view, nodes }, { text: '결제' }).map((n) => n.id), ['c']);
});

test('Picks only the crash records of the app under test', () => {
  const seen: string[] = [], log = new CrashLog('dev.shop', (m) => seen.push(m));
  log.write('FATAL EXCEPTION: main\nProcess: other.app, PID: 1\njava.lang.Error: 남의 앱\nFATAL EXCEPTION: main\nProcess: dev.sh');
  log.write('op, PID: 2\njava.lang.IllegalStateException: 결제 실패\n\tat x.y\nProcess: dev.shopping, PID: 3\nError: 이름만 비슷함\n');
  assert.deepEqual(seen, ['앱이 비정상 종료됨: java.lang.IllegalStateException: 결제 실패']);
});

test('Does not pick a device when there are several, and values passed to the shell are not interpreted', () => {
  const on = (serial: string, state = 'device') => ({ serial, state });
  assert.equal(pickDevice([on('a'), on('b', 'offline')]), 'a');
  assert.throws(() => pickDevice([on('a'), on('b')]), /여러 대/);
  assert.throws(() => pickDevice([on('a', 'offline')]), /offline/);
  assert.equal(quote(`a'; rm -rf $HOME`), `'a'\\''; rm -rf $HOME'`);
});

test('A row says where to look, but not what for', async () => {
  const did: unknown[] = [], note = async (s: unknown) => { did.push(s); }, app = { tap: note, expect: note } as unknown as App, { steps } = parse('  - tap: { text: 삭제, row: 사과 }\n  - expect: { notVisible: { role: button, name: 삭제, row: 7 } }\n');
  for (const s of steps) await s.run(app);
  assert.deepEqual(did[0], { text: '삭제', row: '사과' });
  assert.deepEqual((did[1] as { notVisible: unknown }).notVisible, { role: 'button', name: '삭제', row: '7' });
  assert.deepEqual(steps.map((s) => s.title), ['탭: 삭제 (사과)', '검증: button 삭제 (7) 안 보임']);
  assert.throws(() => parse('  - tap: { row: 사과 }\n'), /t\.yaml:4.*row는 어느 줄/);
});

test('A variable written the way of other tools is not typed as it is', () => {
  const load = (step: string) => parseFlow(`app: a\nsteps:\n  ${step}\n`, { file: 'a.yaml', env: { SHOP_PASSWORD: 'x' }, include: () => { throw new Error(); } });
  for (const step of ['- type: { into: Password, text: "${SHOP_PASSWORD}" }', '- type: { into: Password, text: ${SHOP_PASSWORD} }', '- type: { into: Password, env: "${SHOP_PASSWORD}" }', '- type: { into: Password, text: "${process.env.SHOP_PASSWORD}" }'])
    assert.throws(() => load(step), /^FlowError: a\.yaml:3: [^]*- type: \{ into: Password, env: SHOP_PASSWORD \}/, step);
  // A part of the text shows in the step, and a check may look for a template that was not filled in.
  for (const step of ['- type: { into: Email, text: "test+${ID}@example.com" }', '- expect: { notVisible: "${NAME}" }', '- type: { into: Price, text: "$5" }']) assert.equal(load(step).steps.length, 1, step);
  assert.throws(() => load('- type: { into: Name, text: a }\n  - tap: { text: Save'), (e: Error) => !e.message.includes('env:'));
});
