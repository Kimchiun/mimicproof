import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { homedir, tmpdir } from 'node:os';
import { join, parse as parsePath } from 'node:path';
import { PassThrough } from 'node:stream';
import { after, before, test } from 'node:test';
import { parse } from 'yaml';
import { Refused } from '../../src/ai/watch.ts';
import { StepFailure } from '../../src/core/engine.ts';
import { EnvironmentError, OpenFailure, ToolError, UsageError } from '../../src/core/errors.ts';
import type { RunResult } from '../../src/core/run.ts';
import type { Driver, Snapshot, UiNode } from '../../src/core/types.ts';
import { say } from '../../src/i18n/index.ts';
import type { Item, Screen } from '../../src/look/screen.ts';
import { entriesOf, entryOf, fileOf, isCheck, madeWrong, moved, opensFresh, proves, split, withoutText } from '../../src/mcp/draft.ts';
import { inside, noProject, plainPath, seenFrom } from '../../src/mcp/paths.ts';
import { Journal, RecordedTransport } from '../../src/mcp/record.ts';
import { placeFor } from '../../src/mcp/save.ts';
import { pack } from '../../src/mcp/server.ts';
import { Secrets, isPassword } from '../../src/mcp/session.ts';
import { withEntry } from '../../src/mcp/setup.ts';
import { FORMATS, ROOM, changes, eventsOf, faultOf, fitting, noQuery, notesOf, resultOf, rowsOf, unsure, whyOf, type Sight } from '../../src/mcp/share.ts';
import { belongs, watch, type Watch } from '../../src/ai/watch.ts';
import { holdsValue, writings } from '../../src/core/written.ts';

let dir = '';
before(async () => { dir = await mkdtemp(join(tmpdir(), 'mimicproof-units-')); await writeFile(join(dir, 'login.yaml'), 'app: a\nsteps:\n  - tap: Log in\n  - expect: { visible: Hello }\n'); });
after(async () => { await rm(dir, { recursive: true, force: true }); });

const watching = (values: string[] = [], more: Partial<Watch> = {}): Watch => ({ driver: undefined as never, values: new Set(values), known: new Set(), strayed: false, passed: false, home: () => true, origin: () => undefined, device: () => undefined, gone: () => false, answers: async () => true, ...more });
const sight = (scope: 'names' | 'text', w = watching()): Sight => ({ scope, watch: w, redact: (s) => s.replaceAll('sesame', '(hidden value)'), tell: (s) => s.replaceAll('sesame', '(hidden value)'), sure: [] });

test('A page belongs to the app only at the same host and port', () => {
  const at = 'http://localhost:3000/shop';
  for (const page of ['http://localhost:3000/', 'http://127.0.0.1:3000/x?y', 'http://[::1]:3000/', '', 'about:blank']) assert.ok(belongs(at, page), page);
  for (const page of ['http://localhost:3001/', 'http://localhost.evil.example:3000/', 'https://evil.example/?http://localhost:3000/', 'data:text/html,x', 'file:///C:/x', 'chrome-error://chromewebdata/', 'nonsense', 'http://localhost:3000@evil.example/']) assert.ok(!belongs(at, page), page);
  assert.ok(belongs('http://shop.example/', 'https://shop.example/a') && !belongs('https://shop.example/', 'https://www.shop.example/'));
  assert.ok(belongs('file:///C:/a.html', 'file:///C:/b.html') && !belongs('file:///C:/a.html', 'http://localhost/'));
});

test('Whatever follows the ? or the # of an address is taken away', () => {
  assert.equal(noQuery('at http://a.example/x?token=1&b=2 and /y?c=3#d, "https://b.example/#t=4" or wss://sam:pw@c.example/z?q'), 'at http://a.example/x and /y "https://b.example/" or wss://c.example/z');
  assert.equal(noQuery('Is it 3/4? Yes. #5 is next'), 'Is it 3/4? Yes. #5 is next');
});

test('A message that holds what is in a field is found, also if it is cut off or written another way', () => {
  const values = new Set(['A very long note about Kim', 'say "hi"\nto all', '42']);
  for (const m of ['text="A very long note a..."', 'got "a very  long note about kim"', 'text="say \\"hi\\"\\nto all"', 'value "42"']) assert.ok(holdsValue(m, values), m);
  for (const m of ['waited 42s', 'A very short note', 'say hi']) assert.ok(!holdsValue(m, values), m);
});
test('A name of two letters is found in quotes and in a suggested line, but a number or a word of ours is not', () => {
  const values = new Set(['\uc0ac\uacfc', 'Al', '7', 'on']);
  for (const m of ['text="\uc0ac\uacfc\ub97c \ub2f4\uc558\uc2b5\ub2c8\ub2e4"', 'say { text: Delete, row: \uc0ac\uacfc }', 'name="Call Al now"', 'tap: Al', 'value "7"']) assert.ok(holdsValue(m, values), m);
  for (const m of ['\uc0ac\uacfc is not on the screen', 'name="Also"', 'name="7 items"', '{ text: Delete, row: Also }', 'waited on it']) assert.ok(!holdsValue(m, values), m);
});
test('What people write into the app is known by its lines, buttons and headings, and one bold word only by itself', () => {
  const at = { visible: true, enabled: true, editable: false, bounds: { x: 0, y: 0, width: 9, height: 9 } };
  const nodes = [{ id: 'a', role: 'other', text: 'My day It was the best Read on' }, { id: 'b', parent: 'a', role: 'heading', text: 'My day', line: 'My day' }, { id: 'c', parent: 'a', role: 'text', text: 'It was the best', line: 'It was the best' }, { id: 'd', parent: 'c', role: 'text', text: 'the' }, { id: 'e', parent: 'a', role: 'link', name: 'Read on', text: 'Read on' }].map((n) => ({ ...at, ...n, rich: true }));
  const snap = { revision: 1, settled: true, viewport: { x: 0, y: 0, width: 100, height: 100 }, nodes: [{ ...at, id: 'z', role: 'button', name: 'Save', text: 'Save' }, ...nodes] } as unknown as Snapshot;
  const wrote = writings(snap);
  assert.deepEqual([...wrote].sort(), ['"the"', 'It was the best', 'My day', 'My day It was the best Read on', 'Read on']);
  assert.ok(holdsValue('name="the"', wrote) && !holdsValue('Wait for the button "Save"', wrote));
  assert.equal(writings({ ...snap, nodes: snap.nodes.slice(0, 1) }).size, 0);
});

test('If the browser hangs while it starts, an AI tool is not told that the app cannot be reached', () => {
  const at = (message: string) => { const e = new EnvironmentError(message); return whyOf(faultOf(e, false), sight('names')).own; }, m = say();
  assert.equal(at(m.driver.noStart), m.driver.noStart);
  assert.equal(at(m.driver.unreachable('http://localhost:3000/', 'ECONNREFUSED')), m.mcp.notReached);
  const ended = (error: string) => resultOf({ name: 'pay', status: 'blocked', steps: [{ title: 'Open', at: 0, ms: 1, error, stop: { why: 'environment' } }], events: [], refused: [], dialogs: [], notes: [], flaws: [], tasks: [] } as unknown as RunResult, ['Open'], sight('names'), () => false).own;
  assert.deepEqual([ended(m.driver.noStart).why, ended(m.driver.noStart).next], [m.driver.noStart, m.mcp.next.browser]);
  assert.equal(ended(m.driver.unreachable('http://localhost:3000/', '')).next, m.mcp.next.environment);
});

const fail = (condition: string, message: string) => { const e = Object.create(StepFailure.prototype) as StepFailure; Object.assign(e, { condition, detail: message }); Object.defineProperty(e, 'message', { value: message }); return e; };
test('With names only, a check gives the same reason whether the words are missing or a part of a longer text', () => {
  const s = sight('names'), all = (['exists', 'visible', 'matches', 'stable', 'in-view'] as const).map((c) => JSON.stringify(whyOf(faultOf(fail(c, `"Total $4" is a part of "Total $4.50": ${c}`), true), s)));
  assert.deepEqual([new Set(all).size, /4\.50/.test(all.join())], [1, false]);
  // An action says more, since that does not depend on other text.
  assert.equal(whyOf(faultOf(fail('receives-touch', 'behind "Hello Kim"'), false), s).own, say().condition['receives-touch']);
});

test('A secret value is hidden before a long message is cut off, so its beginning is not left over', () => {
  for (let n = 580; n <= 605; n++) assert.doesNotMatch(whyOf(faultOf(fail('exists', `${'x'.repeat(n)}sesame, and more`), false), sight('text')).app!, /xs/, String(n));
});

test('Our own advice stays when the rest of a message is left out', () => {
  const m = say().engine, s = sight('names'), own = (text: string, check = false) => whyOf(faultOf(fail('offered', text), check), s).own;
  assert.match(own(`Choose x from Kim: ${m.hiddenBox}`), /draws its own/);
  assert.equal(own(`Kim\n  ${m.ownList('"Express to Kim"', '"x"')}`).includes('Kim'), false);
  assert.match(own(`Kim\n  ${m.ownList('"Express to Kim"', '"x"')}`), /Write two steps/);
  for (const [said, advice] of [[m.buttonList('Kim', 'Kim', 'Kim'), /write two steps/], [m.overRow('Kim'), /tap the row first/], [m.rowLost.bare('Kim'), /nothing else in its row/]] as const) { assert.match(own(`Kim\n  ${said}`), advice); assert.doesNotMatch(own(`Kim\n  ${said}`), /Kim/); }
  const source = readFileSync('src/drivers/web-page.ts', 'utf8'), known = [...source.match(/FORMATS: Record<string, string> = \{([^}]*)\}/)![1]!.matchAll(/: '([^']+)'/g)].map((x) => x[1]!);
  assert.deepEqual([...FORMATS].sort(), known.sort());
  for (const f of FORMATS) assert.ok(own(`Kim ${say().cause.format(f)}`).endsWith(say().cause.format(f)), f);
  // An app could write the same sentence with something else at its end.
  assert.doesNotMatch(own(say().cause.format('4711')), /4711/);
});

test('All text shows a message, but not on another page and not with the content of a field', () => {
  const e = fail('matches', 'got "Total $4.50", see http://a.example/x?t=1, sesame');
  assert.equal(whyOf(faultOf(e, true), sight('text')).app, 'got "Total $4.50", see http://a.example/x (hidden value)');
  for (const w of [watching(['Total $4.50']), watching([], { strayed: true }), watching([], { home: () => false })]) assert.equal(whyOf(faultOf(e, true), sight('text', w)).app, undefined);
  assert.equal(whyOf(faultOf(e, true), sight('names')).app, undefined);
  // An error inside the tool may have anything in it.
  for (const odd of [new Error('Kim'), new ToolError('Kim'), 'Kim', undefined]) assert.doesNotMatch(JSON.stringify(whyOf(faultOf(odd, false), sight('text'))), /Kim/);
});

test('Only errors that say that the step was not done count as known', () => {
  assert.deepEqual([fail('exists', ''), new UsageError(''), new OpenFailure('')].map(unsure), [false, false, false]);
  assert.deepEqual([fail('responding', ''), new EnvironmentError(''), new ToolError(''), new Error(''), 'x'].map(unsure), [true, true, true, true, true]);
});

test('Notes and errors with text of the app are only counted', () => {
  const m = say().engine, notes = [m.alreadySo('Tap Pay'), m.alreadySo('Tap Kim'), m.onlyGone('Tap Pay', 'Such as "Kim"'), m.restless(2), 'Kim is still there', say().run.unproven('Kim')];
  const n = notesOf(notes, ['Tap Pay'], sight('names'));
  assert.deepEqual([n.kept, n.app.length, /Kim/.test(n.own.join())], [2, 0, false]);
  assert.deepEqual([n.own.length, notesOf(notes, ['Tap Pay'], sight('text')).app.length], [4, 2]);
  const events = [{ at: 0, source: 'app', level: 'error', message: 'Kim' }, { at: 0, source: 'network', level: 'error', message: 'GET /kim', status: 503 }, { at: 0, source: 'network', level: 'error', message: 'POST /kim', status: 401, usual: true }, { at: 0, source: 'app', level: 'info', message: 'Kim', dialog: 'Kim?' }, { at: 0, source: 'app', level: 'info', message: 'Kim', dialog: 'Kim?', usual: true }] as const;
  const e = eventsOf(events, sight('names'));
  assert.deepEqual([e.own.appErrors, e.own.serverSaidNo, e.app], [{ count: 2, serverAnswered: [503] }, [401], {}]);
  // Its address stays here in both ranges.
  const opened = (scope: 'names' | 'text', window: 'open' | 'closed' = 'open') => eventsOf([{ at: 0, source: 'app', level: 'info', message: 'A new window: http://localhost/kim', window }], sight(scope));
  assert.deepEqual([opened('names'), opened('text')], [{ own: { newWindow: say().mcp.newWindow }, app: {} }, { own: { newWindow: say().mcp.newWindow }, app: {} }]);
  // A link to a file opens a window that is gone at once.
  assert.deepEqual(opened('text', 'closed'), { own: {}, app: {} });
  assert.match(whyOf(faultOf(fail('exists', `text="x"\n  ${m.newWindow('link name="Kim"')}`), true), sight('names')).own, /new window/);
  // A question is not a message that was closed.
  assert.equal((e.own.dialogs as string[]).length, 1);
  assert.doesNotMatch(JSON.stringify(e), /kim/i);
});

const item = (more: Partial<Item>): Item => ({ kind: 'button', name: 'Pay', use: '- tap: Pay', by: 'text', place: 'here', ...more });
const screen = (items: Item[]): Screen => ({ items, unreadable: ['iframe src=https://pay.example/kim'], restless: false, waiting: 0 });
test('The rows are short, leave out what they need not say, and hide addresses in names', () => {
  const s = screen([item({}), item({ use: '- tap: { id: x }', by: 'id', id: 'x' }), item({ kind: 'link', name: '/reset?token=t-1', use: '- tap: /reset?token=t-1' }), item({ kind: 'text', name: 'Kim' })]);
  assert.deepEqual(rowsOf(s, sight('names'))!.rows, [{ use: '- tap: Pay', kind: 'button' }, { use: '- tap: { id: x }', kind: 'button', name: 'Pay' }, { missing: 'withheld', kind: 'link', name: '/reset' }]);
  assert.deepEqual(rowsOf(s, sight('names'))!.about, { otherTexts: 1, unreadable: ['iframe'] });
  assert.equal(rowsOf(s, sight('names'), 't-1')!.rows.length, 0);
  assert.equal(rowsOf(s, sight('text'), 'kim')!.rows.length, 1);
  assert.equal(rowsOf(s, sight('text', watching([], { strayed: true }))), undefined);
});

test('An answer has a limit, and only says what has changed', () => {
  const rows = Array.from({ length: 1_000 }, (_, i) => ({ use: `- tap: ${i}`, kind: 'button' as const })), some = fitting(rows);
  assert.ok(some.length === 200 && JSON.stringify(fitting(rows.map((r) => ({ ...r, name: 'x'.repeat(100) })))).length <= ROOM);
  const d = changes(rows.slice(0, 10), [...rows.slice(1, 10), rows[50]!]);
  assert.deepEqual(d, { whole: false, added: [rows[50]], gone: ['- tap: 0'] });
  assert.equal(changes(rows.slice(0, 10), rows.slice(20, 30)).whole, true);
  // One of two that look the same is gone.
  assert.deepEqual(changes([rows[0]!, rows[0]!], [rows[0]!]).gone, ['- tap: 0']);
});

test('Steps are read as in a test file, one or several', () => {
  assert.deepEqual(split('tap: Pay'), ['tap: Pay']);
  assert.deepEqual(split('\n  - tap: Pay\r\n  - expect:\n      visible: Done\n  - open\n\n'), ['tap: Pay', 'expect:\n  visible: Done', 'open']);
  assert.deepEqual(split(' \n '), []);
  const all = entriesOf('- type:\n    into: Name\n    text: Kim\n- open', dir), file = fileOf('A: "b"', 'shop', all);
  assert.deepEqual(parse(file), { name: 'A: "b"', app: 'shop', steps: [{ type: { into: 'Name', text: 'Kim' } }, 'open'] });
  // What would become more than one step, or another part of the file, is refused.
  for (const bad of ['tap: a\ntap: b', 'tap: a\n- open', 'open\napp: other', 'open\n  - tap: x', '{ tap: a, open: }', 'tap', 'wait: 3', '# only a remark', '&a open', 'tap: a\n---\ntap: b']) assert.throws(() => { const [e] = entriesOf(bad, dir); if (parse(fileOf('n', 'a', [e!])).steps.length === 1 && Object.keys(parse(fileOf('n', 'a', [e!]))).length === 3) throw new Error('one step after all'); }, bad);
});

test('Mistakes are explained without the place in a file that does not exist', () => {
  const said = (s: string) => { try { entryOf(s, dir); return ''; } catch (e) { return (e as Error).message; } };
  assert.doesNotMatch(said('clik: Pay'), /draft\.yaml|:3/);
  assert.match(said('clik: Pay'), /tap/);
  assert.match(said('type: { into: Password, env: NOT_SET_HERE }'), /NOT_SET_HERE/);
  assert.match(said('use: ../x.yaml'), /\.\.\/x\.yaml/);
});

test('A step that uses a file finds it from another folder, too', () => {
  const e = entryOf('use: login.yaml', dir);
  assert.deepEqual([e.steps.length, moved(e, dir, join(dir, 'a', 'b')).source], [2, 'use: "../../login.yaml"']);
  assert.deepEqual(e.steps.map(isCheck), [false, true]);
  assert.deepEqual([opensFresh(entryOf('open: { reset: true }', dir)), opensFresh(entryOf('open', dir)), opensFresh(entryOf('open: { reset: false }', dir)), opensFresh(undefined)], [true, false, false, false]);
});

test('An expected value is made wrong in the part that the check is about', () => {
  const wrong = (s: string) => (parse(madeWrong(s)) as { expect: unknown }).expect;
  assert.deepEqual(wrong('expect: { visible: 4.50 }'), { visible: '4.50 ~ not this ~' });
  assert.deepEqual(wrong('expect: { visible: { role: button, name: Pay } }'), { visible: { role: 'button', name: 'Pay ~ not this ~' } });
  assert.deepEqual(wrong('expect: { visible: { id: total }, text: $4.50 }'), { visible: { id: 'total' }, text: '$4.50 ~ not this ~' });
  assert.deepEqual(wrong('expect: { visible: Qty, value: 02 }'), { visible: 'Qty', value: '02 ~ not this ~' });
  assert.deepEqual(wrong('expect: { visible: Row, count: 2 }'), { visible: 'Row', count: 3 });
  assert.deepEqual(wrong('expect: { visible: Fast, checked: true }'), { visible: 'Fast', checked: false });
  assert.deepEqual(wrong('expect: { visible: Pay, enabled: false }'), { visible: 'Pay', enabled: true });
  assert.deepEqual(wrong('expect: { notVisible: Apple }'), { visible: 'Apple' });
  assert.deepEqual(wrong('expect: { visible: { role: list } }'), { notVisible: { role: 'list' } });
  // This one needs words that were there before the action. Wrong ones were not, so it fails.
  assert.deepEqual(wrong('expect: { still: 1 item left }'), { still: '1 item left ~ not this ~' });
  assert.deepEqual(wrong('expect: { still: { text: 2, row: Apple } }'), { still: { text: '2 ~ not this ~', row: 'Apple' } });
  assert.equal(entriesOf(`- ${madeWrong('expect: { visible: 4.50 }')}`, dir).length, 1);
});

test('Paths stay inside the project, also through links', async () => {
  const root = join(dir, 'root'), out = join(dir, 'out');
  await mkdir(root); await mkdir(out);
  await symlink(out, join(root, 'link'), 'junction');
  assert.deepEqual(['a.yaml', 'new/deep/a.yaml', '..a.yaml'].map((f) => inside(root, join(root, f))), [true, true, true]);
  assert.deepEqual(['.', '..', '../out/a.yaml', 'link/a.yaml', 'link/new/a.yaml'].map((f) => inside(root, join(root, f))), [false, false, false, false, false]);
  // The way to the project itself may go through a link, too. On a Mac, the folder for temporary files does.
  const way = join(dir, 'way'), seen = (from: string, path: string) => seenFrom(from, path).replaceAll('\\', '/');
  await mkdir(join(root, 'tests')); await symlink(root, way, 'junction');
  assert.deepEqual([seen(root, join(way, 'a.yaml')), seen(way, join(root, 'tests', 'a.yaml')), seen(way, join(way, 'new', 'a.yaml'))], ['a.yaml', 'tests/a.yaml', 'new/a.yaml']);
  assert.deepEqual([placeFor(root, join(way, 'tests', 'a.yaml')), placeFor(way, join(root, 'a.yaml'))], ['tests/a.yaml', 'a.yaml']);
  assert.throws(() => placeFor(way, join(out, 'a.yaml')), Refused);
  assert.throws(() => placeFor(way, join(root, 'link', 'a.yaml')), Refused);
  assert.deepEqual(['a.yaml', 'tests/order one.yaml', './a.yaml', '주문.yaml'].map(plainPath), [true, true, true, true]);
  assert.deepEqual(['.git/a.yaml', 'a/.b/c.yaml', 'node_modules/a.yaml', 'a.txt:b.yaml', 'nul.yaml', 'a./b.yaml', '/a.yaml', ''].map(plainPath), Array(8).fill(false));
  assert.deepEqual([noProject(homedir()), noProject(parsePath(dir).root), noProject(root)], [true, true, false]);
});

test('What is written down has no secret value in it but in facts, and the marks change each time', () => {
  const s = new Secrets();
  s.learnFrom({ SHOP_PASSWORD: 'login-42', SHOP_CITY: 'Seoul', PIN: '1234', API_TOKEN: '' });
  s.learnAddress('http://sam:pw%20one@localhost/?token=tok-9&page=home-page');
  const redact = (x: string) => s.redact(x), hidden = say().hidden, own = { why: 'login-42, 1234, pw one, tok-9, home-page', file: 'tests/login-42.yaml', left: undefined }, app = { deep: [{ name: 'LOGIN-42 log%69n-42' }] };
  const { given, kept } = pack({ on: { app: 'a', address: 'login-42', device: 'd' }, own, app }, redact), parts = (r: typeof given) => (r.content as { text: string }[]).map((c) => c.text), [ours, theirs] = parts(given), [first, second] = parts(kept), mark = /<app-data \w+>/;
  assert.deepEqual([JSON.parse(ours!).why, JSON.parse(ours!).file], [own.why, own.file]);
  assert.deepEqual(JSON.parse(first!), { on: { app: 'a', address: 'login-42', device: 'd' }, why: `${hidden}, 1234, ${hidden}, ${hidden}, home-page`, file: own.file });
  assert.ok(second!.includes(JSON.stringify({ deep: [{ name: `${hidden} ${hidden}` }] })), second);
  assert.equal(mark.exec(theirs!)![0], mark.exec(second!)![0]);
  assert.notEqual(mark.exec(theirs!)![0], mark.exec(parts(pack({ on: null, own: {}, app }, redact).given)[1]!)![0]);
  assert.equal(pack({ on: null, own: {}, app: {} }, redact).given.content.length, 1);
});

test('An answer is only sent with text of the app if there is a place to write it down', async () => {
  const out = new PassThrough(), journal = new Journal(), transport = new RecordedTransport(new PassThrough(), out, journal), text = (t: string) => ({ type: 'text', text: t });
  const sent = async (...content: object[]): Promise<string> => { await transport.send({ jsonrpc: '2.0', id: 1, result: { content } } as Parameters<RecordedTransport['send']>[0]); return String(out.read()); };
  // Before there is a config file, there is no folder of a project.
  assert.match(await sent(text('ours')), /ours/);
  const refused = await sent(text('ours'), text('Mina Kim'));
  assert.match(refused, /isError/);
  assert.doesNotMatch(refused, /Mina/);
});

test('Password fields are known by their label in both languages', () => {
  for (const l of ['Password', 'new password', 'Passcode', '비밀번호', '새 비밀 번호 확인', '암호']) assert.ok(isPassword(l), l);
  for (const l of ['Passenger', 'Compass', 'PIN code', 'Email', '번호', '']) assert.ok(!isPassword(l), l);
});

const node = (more: Partial<UiNode>): UiNode => ({ id: 'n1', role: 'textbox', name: 'Key', bounds: { x: 0, y: 0, width: 1, height: 1 }, visible: true, enabled: true, editable: true, secure: false, ...more });
test('A field that was once a password field stays one, whatever the app calls it later', async () => {
  let nodes = [node({ secure: true })];
  const typed: string[] = [], driver = { platform: 'web', snapshot: () => Promise.resolve({ revision: 1, settled: true, viewport: node({}).bounds, nodes } as Snapshot), perform: (i: { text?: string }) => { typed.push(i.text!); return Promise.resolve({ kind: 'yes' as const, got: 'KEY-1' }); }, events: () => [] } as unknown as Driver;
  const w = watch(driver, 'http://localhost/', isPassword), asked: boolean[] = [], type = async (id: string) => { await w.driver.snapshot(); await w.driver.perform({ kind: 'text', node: id, text: 'x' }); };
  w.rule = (password) => { asked.push(password); };
  await type('n1');
  nodes = [node({ value: 'shown-now' })];
  await type('n1');
  nodes = [node({ id: 'n2', value: 'shown-now' }), node({ id: 'n3', name: 'City' })];
  await type('n2');
  await type('n3');
  await type('unknown');
  nodes = [node({ name: 'Shown now' })];
  await type('n1');
  assert.deepEqual(asked, [true, true, true, false, true, true]);
  assert.deepEqual([...w.values], ['KEY-1', 'shown-now']);
  w.rule = () => { throw new Error('no'); };
  await assert.rejects(type('n1'));
  assert.equal(typed.length, 6);
});

test('An entry is put into a YAML file without touching the rest', () => {
  assert.equal(withEntry('apps:\n    a: # one\n        web: {url: x} # two\n\n# end\n', ['apps'], 'b', { web: { url: 'y' } }), 'apps:\n    a: # one\n        web: {url: x} # two\n    b:\n      web:\n        url: y\n\n# end\n');
  assert.equal(withEntry('apps:\n  a:\n    web:\n      url: x', ['apps', 'a'], 'test_only', true), 'apps:\n  a:\n    web:\n      url: x\n    test_only: true\n');
  assert.equal(withEntry('apps:\n  a:\n    test_only: true # sure\n', ['apps', 'a'], 'test_only', false), 'apps:\n  a:\n    test_only: false # sure\n');
  assert.deepEqual(parse(withEntry('apps: { a: { web: { url: x } } }\n', ['apps'], 'b', { web: { url: 'y' } })), { apps: { a: { web: { url: 'x' } }, b: { web: { url: 'y' } } } });
});

test('A step is told without the text that it types, however it is written', () => {
  const dir = process.cwd(), told = (source: string) => withoutText({ command: source.split(':')[0]!, source });
  for (const text of ['hunter-22', '"hunter-22"', "'hunter-22'", '"hun\\"ter-22"', '2222']) {
    assert.equal(told(`type: { into: Password, text: ${text} }`), 'type: { into: Password, text: ... }');
    assert.equal(told(`type:\n  into: Password\n  text: ${text}`), 'type:\n  into: Password\n  text: ...');
  }
  for (const block of ['type:\n  into: Password\n  text: |\n    hunter-22\n    more-33\n', 'type:\n  text: >-\n    hunter-22\n    more-33\n  into: Password']) assert.doesNotMatch(told(block), /hunter|more/);
  // Without a text of its own, or in another step, there is nothing to leave out.
  for (const same of ['type: { into: Password, env: PASSWORD }', 'tap: { text: Delete, row: Apple }', 'dialog: { text: Delete it?, answer: accept }']) assert.equal(told(same), same);
  assert.equal(entriesOf('type: { into: Password, text: hunter-22 }', dir).length, 1);
});

test('A message of the browser counts as a check, and an answer does not', () => {
  const of = (source: string) => entriesOf(source, process.cwd())[0]!;
  assert.deepEqual(['dialog: { text: Saved }', 'expect: { visible: A }', 'dialog: accept', 'dialog: { text: Delete it?, answer: accept }', 'tap: Save'].map((s) => proves(of(s))), [true, true, false, false, false]);
  assert.deepEqual(parse(madeWrong('dialog: { text: "Saved: 1" }')), { dialog: { text: 'Saved: 1 ~ not this ~' } });
  assert.ok(proves(of(madeWrong('dialog: { text: Saved }'))));
});
