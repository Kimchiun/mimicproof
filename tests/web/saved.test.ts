import '../ko.ts';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { App, StepFailure } from '../../src/core/engine.ts';
import { parseFlow } from '../../src/core/flow.ts';
import { runSteps } from '../../src/core/run.ts';
import { WebDriver, onlyAsks, valuesIn } from '../../src/drivers/web.ts';

// The app keeps what earlier runs have saved. A test that saves the same value every day passes on the second day even if saving is broken, so the result has to say that.
type Db = Record<string, string | string[]>;
let db: Db = {}, broken = false;
const NAMES = ['강산', '나무', '최고봉'], field = (id: string, label: string, value: unknown = '') => `<p><label for=${id}>${label}</label> <input id=${id} name=${id} value="${value ?? ''}"></p>`, form = (inner: string) => `<form method=post action=/save><input type=hidden name=to value="TO">${inner}<button>저장</button></form><a href="TO">다시 보기</a>`;
/** The app does not load the page again after saving. */
const LIVE = (key: string, then = '') => `<label>새 이름 <input id=n></label><button onclick="fetch('/save',{method:'POST',body:new URLSearchParams({${key}:n.value})}).then(()=>{s.textContent='이름: '+n.value;n.value='';${then}})">저장</button>`;
const PAGES: Record<string, (q: URLSearchParams) => string> = {
  '/me': () => `<h1>내 정보</h1><p>이름: ${db.name ?? '없음'}</p>${form(field('name', '새 이름'))}`,
  '/head': () => `<header>${db.old ? `${db.old}님 안녕하세요` : '어서 오세요'}</header><h1>내 정보</h1><p>이름: ${db.head ?? '없음'}</p>${form(field('head', '새 이름'))}`,
  '/box': () => `<h1>내 정보</h1>${form(field('box', '별명', db.box))}`,
  '/memo': () => `<h1>메모</h1><ul>${((db.memo ?? []) as string[]).map((t) => `<li>${t}</li>`).join('')}</ul>${form(field('memo', '새 메모'))}<form method=post action=/clear><button>모두 지우기</button></form>`,
  '/sorted': () => `<h1>회원</h1><div>${[...NAMES, (db.sorted ?? '하마') as string].sort((a, b) => a.localeCompare(b, 'ko')).map((t) => `<div>${t}</div>`).join('')}</div>${form(field('sorted', '새 이름'))}`,
  '/price': () => `<h1>상품</h1><p>${Number(db.price ?? 0).toLocaleString('en')}원</p>${form(field('price', '새 가격'))}`,
  '/push': () => `<h1>설정</h1>${form(`<p><label><input type=checkbox name=push ${db.push ? 'checked' : ''}>알림 받기</label></p><input type=hidden name=set value=push>`)}`,
  '/theme': () => `<h1>화면</h1>${form(['밝게', '어둡게'].map((t) => `<label><input type=radio name=theme value=${t} ${(db.theme ?? '밝게') === t ? 'checked' : ''}>${t}</label>`).join(''))}`,
  '/find': (q) => `<h1>상품</h1><form action=/find>${field('q', '검색어', q.get('q'))}<button>찾기</button></form><ul><li>우산</li></ul>`,
  '/count': () => `<h1>상품</h1>${field('q', '검색어')}<button onclick="fetch('/beat',{method:'POST',body:'n=1'})">찾기</button><ul><li>우산</li></ul>`,
  '/ask': () => `<h1>상품</h1>${field('q', '검색어')}<button onclick="fetch('/graphql',{method:'POST',body:JSON.stringify({query:'query Find($t:String!){products(text:$t){name}}',variables:{t:q.value}})})">찾기</button><ul><li>우산</li></ul>`,
  '/seek': () => `<h1>상품</h1><label>검색어 <input type=search id=q></label><button onclick="fetch('/find',{method:'POST',body:q.value})">찾기</button><ul><li>우산</li></ul>`,
  '/town': () => `<h1>배송지</h1><p>지금: ${db.town ?? '없음'}</p><label>동네 <input type=search id=q></label><button onclick="fetch('/find',{method:'POST',body:q.value}).then(()=>b.hidden=false)">찾기</button><form id=b hidden method=post action=/save><input type=hidden name=to value=TO><input type=hidden name=town value='바닷가 1길'><button>저장</button></form>`,
  '/live': () => `<h1>내 정보</h1><p id=s>이름: ${db.live ?? '없음'}</p>${LIVE('live')}`,
  '/window': () => `<h1>내 정보</h1><p id=s>이름: ${db.live ?? '없음'}</p><button onclick="w.hidden=false">고치기</button><div id=w hidden role=dialog style="position:fixed;inset:0;background:#fff">${LIVE('live', 'w.hidden=true')}</div>`,
  '/menu': () => `<div id=a><h1>처음</h1><button onclick="a.hidden=true;b.hidden=false">내 정보</button></div><div id=b hidden><p id=s>이름: ${db.live ?? '없음'}</p>${LIVE('live')}</div>`,
  '/auto': () => `<h1>내 정보</h1><label>별명 <input id=n value="${db.auto ?? ''}" oninput="t.textContent='';fetch('/save',{method:'POST',body:new URLSearchParams({auto:n.value})}).then(()=>t.textContent='저장됨')"></label><p id=t></p>`,
  '/card': () => `<h1>카드</h1><p>메모: ${db.note ?? '없음'}</p>${form(`${field('card', '카드 번호')}${field('note', '새 메모')}`)}`,
  '/other': () => '<h1>다른 화면</h1><a href=/me>내 정보로</a>',
};
const server = createServer(async (q, r) => {
  const u = new URL(q.url!, 'http://x');
  r.setHeader('content-type', 'text/html; charset=utf-8');
  if (q.method !== 'POST') { r.end(`<!doctype html><meta charset=utf-8><title>t</title>${(PAGES[u.pathname]?.(u.searchParams) ?? '').replaceAll('TO', u.pathname)}`); return; }
  let body = '';
  for await (const part of q) body += part;
  const p = new URLSearchParams(body), to = p.get('to') ?? '/memo';
  if (u.pathname === '/clear') db.memo = [];
  if (u.pathname === '/save' && !broken) for (const k of p.get('set') ? [p.get('set')!] : [...p.keys()].filter((k) => k !== 'to')) db[k] = k === 'memo' ? [...((db.memo ?? []) as string[]), p.get(k)!] : p.get(k) ?? '';
  // The header is another part of the app. It has stopped following the name.
  if (u.pathname === '/save' && p.has('head')) { if (!broken) db.old = p.get('head')!; db.head = p.get('head')!; }
  r.writeHead(303, { location: to }).end();
});
let driver: WebDriver, base = '';
before(async () => { await new Promise<void>((done) => server.listen(0, '127.0.0.1', done)); base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`; driver = new WebDriver({ channel: 'chrome' }); });
after(async () => { await driver.close(); server.closeAllConnections(); await new Promise((done) => server.close(done)); });

type Do = (app: App) => Promise<void>;
const open: Do = (a) => a.open(), tap = (text: string): Do => (a) => a.tap({ text }), type = (name: string, text: string): Do => (a) => a.type({ role: 'textbox', name }, text), see = (text: string): Do => (a) => a.expect({ visible: { text } });
const box = (name: string, value: string): Do => (a) => a.expect({ visible: { role: 'textbox', name }, value }), on = (role: 'checkbox' | 'radio', name: string, checked = true): Do => (a) => a.expect({ visible: { role, name }, checked }), gone = (text: string, still: string): Do => async (a) => { await a.expect({ visible: { text: still } }); await a.expect({ notVisible: { text } }); };
const save = (name: string, text: string): Do[] => [type(name, text), tap('저장')];
type End = 'passes' | 'told' | 'fails';
async function run(path: string, steps: Do[]): Promise<End> {
  const app = new App(driver, { web: { url: base + path } }, 900);
  await app.open({ reset: true });
  try { for (const s of steps) await s(app); } catch (e) { if (e instanceof StepFailure) return 'fails'; throw e; }
  app.finish();
  assert.deepEqual(app.flaws, []);
  return app.stale.some((s) => s.sure) ? 'told' : 'passes';
}
/** first: on an empty app. next: on the second day. bug: on the second day, and saving is broken. */
const days = (name: string, path: string, steps: Do[], want: { first: End; next: End; bug: End }) => test(name, async () => {
  db = {}; broken = false;
  const first = await run(path, steps), left = structuredClone(db), next = await run(path, steps);
  db = left; broken = true;
  assert.deepEqual({ first, next, bug: await run(path, steps) }, want);
});

// With one value, nobody can tell on the second day whether it was saved again. With two, or if it is removed at the end, the test can.
days('one value, checked after opening the app again', '/me', [...save('새 이름', '김하늘'), open, see('이름: 김하늘')], { first: 'passes', next: 'told', bug: 'told' });
days('one value, checked on the page that comes after saving', '/me', [...save('새 이름', '김하늘'), see('이름: 김하늘')], { first: 'passes', next: 'told', bug: 'told' });
days('two values, each one checked after opening the app again', '/me', [...save('새 이름', '김하늘'), open, see('이름: 김하늘'), ...save('새 이름', '이바다'), open, see('이름: 이바다')], { first: 'passes', next: 'passes', bug: 'fails' });
days('two values, each one checked on the next page', '/me', [...save('새 이름', '김하늘'), see('이름: 김하늘'), ...save('새 이름', '이바다'), see('이름: 이바다')], { first: 'passes', next: 'passes', bug: 'fails' });
days('two values, and the second one is looked for in a place that does not follow', '/head', [...save('새 이름', '김하늘'), open, see('이름: 김하늘'), ...save('새 이름', '이바다'), open, see('이바다님 안녕하세요')], { first: 'passes', next: 'passes', bug: 'told' });
days('the value of a field', '/box', [...save('별명', '하늘'), open, box('별명', '하늘')], { first: 'passes', next: 'told', bug: 'told' });
days('two values of a field', '/box', [...save('별명', '하늘'), open, box('별명', '하늘'), ...save('별명', '바다'), open, box('별명', '바다')], { first: 'passes', next: 'passes', bug: 'fails' });
// On the second day there are two of them, so the check does not know which one is meant.
days('something added to a list', '/memo', [...save('새 메모', '우유 사기'), open, see('우유 사기')], { first: 'passes', next: 'fails', bug: 'told' });
days('something added to a list, and removed at the end', '/memo', [...save('새 메모', '우유 사기'), open, see('우유 사기'), tap('모두 지우기'), gone('우유 사기', '메모')], { first: 'passes', next: 'passes', bug: 'fails' });
days('two values in a list in alphabetical order, with rows made of <div>', '/sorted', [...save('새 이름', '가방'), open, see('가방'), ...save('새 이름', '하늘소'), open, see('하늘소')], { first: 'passes', next: 'passes', bug: 'fails' });
days('a number that comes back with a comma', '/price', [...save('새 가격', '12000'), open, see('12,000원')], { first: 'passes', next: 'told', bug: 'told' });
days('a setting that is switched on', '/theme', [tap('어둡게'), tap('저장'), open, on('radio', '어둡게')], { first: 'passes', next: 'told', bug: 'told' });
days('a setting that is switched there and back', '/theme', [tap('어둡게'), tap('저장'), open, on('radio', '어둡게'), tap('밝게'), tap('저장'), open, on('radio', '밝게')], { first: 'passes', next: 'passes', bug: 'fails' });
days('a box that is switched on and off again', '/push', [tap('알림 받기'), tap('저장'), open, on('checkbox', '알림 받기'), tap('알림 받기'), tap('저장'), open, on('checkbox', '알림 받기', false)], { first: 'passes', next: 'passes', bug: 'fails' });
// Nothing is saved here, so there is nothing to tell.
days('looking for something', '/find', [type('검색어', '우산'), tap('찾기'), see('우산')], { first: 'passes', next: 'passes', bug: 'passes' });
days('looking for something, and the app only counts how often', '/count', [type('검색어', '우산'), tap('찾기'), see('우산')], { first: 'passes', next: 'passes', bug: 'passes' });
days('looking for something with GraphQL', '/ask', [type('검색어', '우산'), tap('찾기'), see('우산')], { first: 'passes', next: 'passes', bug: 'passes' });
days('looking for something in a search field that is sent with POST', '/seek', [type('검색어', '우산'), tap('찾기'), see('우산')], { first: 'passes', next: 'passes', bug: 'passes' });
days('an address that was found with a search field, and then saved', '/town', [type('동네', '바닷가'), tap('찾기'), tap('저장'), see('지금: 바닷가 1길')], { first: 'passes', next: 'told', bug: 'told' });
days('a title that has nothing to do with what was typed', '/me', [...save('새 이름', '김하늘'), see('내 정보')], { first: 'passes', next: 'passes', bug: 'passes' });

/** Runs a test file on the second day, does what the note says, and runs it again on that day, on the next one, and when saving is broken. */
const notesOf = async (path: string, source: string) => { const r = await runSteps('시험', parseFlow(source, { file: 'a.yaml', env: {}, include: () => { throw new Error(); } }).steps, { web: { url: base + path } }, driver, { timeoutMs: 1_500, outDir: join(tmpdir(), 'mimicproof-saved'), source }); return { status: r.status, notes: r.notes, seen: JSON.stringify([r.status, r.notes, r.flaws, r.steps.map((s) => s.error)]) }; };
const file = (...steps: string[]) => `app: a\nsteps:\n${['- open: { reset: true }', ...steps].map((s) => `  ${s}\n`).join('')}`;
const NAME = (name: string) => [`- type: { into: 새 이름, text: ${name} }`, '- tap: 저장'], SHOWS = (name: string) => `- expect: { visible: "이름: ${name}" }`, FIELD = (value: string) => `- expect: { visible: { role: textbox, name: 별명 }, value: ${value} }`;
const follow = (name: string, path: string, was: Db, source: string, byHand?: string) => test(`Doing what the note says is enough: ${name}`, async () => {
  db = { ...was }; broken = false;
  const first = await notesOf(path, source), put = /(\d+)번째 줄 앞에 넣을 줄[^\n]*\n((?: {6}.*\n)+)/.exec(first.notes[0] ?? '');
  assert.deepEqual([first.status, first.notes.length, put === null], ['passed', 1, byHand !== undefined], first.seen);
  if (byHand) assert.match(first.notes[0]!, /앱을 다시 열고 이 화면으로 온 다음에 값을 하나씩 확인해야 함/);
  const lines = source.split('\n');
  if (put) lines.splice(Number(put[1]) - 1, 0, ...put[2]!.trimEnd().split('\n').map((l) => l.slice(4)));
  const fixed = byHand ?? lines.join('\n');
  for (const day of ['the same day', 'the next day']) { const r = await notesOf(path, fixed); assert.deepEqual([r.status, r.notes], ['passed', []], `${day}\n${fixed}`); }
  broken = true;
  assert.equal((await notesOf(path, fixed)).status, 'failed', fixed);
});
follow('the app changes the page where it is', '/live', { live: '김하늘' }, file(...NAME('김하늘'), SHOWS('김하늘')));
follow('the field is in a window above the page', '/window', { live: '김하늘' }, file('- tap: 고치기', ...NAME('김하늘'), SHOWS('김하늘')));
follow('a field that saves while it is typed into', '/auto', { auto: '하늘' }, file('- type: { into: 별명, text: 하늘 }', '- expect: { visible: 저장됨 }', FIELD('하늘')));
// Opening the app does not lead to the value, two values are there already, or the field keeps what was typed.
follow('the value is behind a menu', '/menu', { live: '김하늘' }, file('- tap: 내 정보', ...NAME('김하늘'), SHOWS('김하늘')), file('- tap: 내 정보', ...NAME('이바다'), '- open', '- tap: 내 정보', SHOWS('이바다'), ...NAME('김하늘'), SHOWS('김하늘')));
follow('two values that were both checked where they were typed', '/live', { live: '김하늘' }, file(...NAME('이바다'), SHOWS('이바다'), ...NAME('김하늘'), SHOWS('김하늘')), file(...NAME('이바다'), '- open', SHOWS('이바다'), ...NAME('김하늘'), SHOWS('김하늘')));
follow('only the field is checked after saving', '/box', { box: '하늘' }, file('- type: { into: 별명, text: 하늘 }', '- tap: 저장', FIELD('하늘')), file(...['바다', '하늘'].flatMap((v) => [`- type: { into: 별명, text: ${v} }`, '- tap: 저장', '- open', FIELD(v)])));
test('No note if two values of a field that saves by itself are checked after opening the app again', async () => {
  db = { auto: '하늘' }; broken = false;
  const r = await notesOf('/auto', file(...['바다', '하늘'].flatMap((v) => [`- type: { into: 별명, text: ${v} }`, '- expect: { visible: 저장됨 }', '- open', FIELD(v)])));
  assert.deepEqual([r.status, r.notes], ['passed', []]);
});
test('A value that is close to a secret is not shown', async () => {
  db = { note: '4821773091562048' }; broken = false;
  const typed = (into: string, more = '') => `- type: { into: ${into}, text: "4821773091562048"${more} }`;
  const { notes, seen } = await notesOf('/card', file(typed('새 메모'), typed('카드 번호', ', secret: true'), '- tap: 저장', '- open', '- expect: { visible: "메모: 4821773091562048" }'));
  assert.equal(notes.length, 1, seen);
  assert.match(notes[0]!, /넣을 줄의 예/);
  assert.doesNotMatch(seen, /482177/);
});

test('What a request has sent is read field by field', () => {
  const read = (type: string, text: string) => valuesIn(type, Buffer.from(text));
  assert.deepEqual(read('application/x-www-form-urlencoded', 'a=%EC%9A%B0%EC%82%B0+1&b=2'), ['우산 1', '2']);
  assert.deepEqual(read('application/json', '{"n":2,"in":{"price":["12000",true]}}'), ['2', '12000']);
  assert.deepEqual(read('multipart/form-data; boundary=xx', '--xx\r\nContent-Disposition: form-data; name="a"\r\n\r\n우산\r\n--xx\r\nContent-Disposition: form-data; name="b"\r\n\r\n2\r\n--xx--\r\n'), ['우산', '2']);
  assert.deepEqual(read('application/json', JSON.stringify({ data: JSON.stringify({ name: '우산', all: [1] }), note: '[메모' })), ['우산', '1', '[메모']);
  assert.deepEqual(read('text/plain', '우산'), ['우산']);
  assert.equal(valuesIn('application/octet-stream', Buffer.from([0x1f, 0x8b, 0, 0xff])), undefined);
});

test('A GraphQL query saves nothing, and a mutation may', () => {
  const asks = (...queries: unknown[]) => onlyAsks(JSON.stringify(queries.length === 1 ? { query: queries[0] } : queries.map((query) => ({ query }))));
  for (const q of ['query Find($t:String!){products(text:$t){name}}', '{products(text:"mutation {"){name}}', '# mutation {\nfragment P on Product{name} query A{products{...P}}']) assert.equal(asks(q), true, q);
  for (const q of ['mutation Add{add{id}}', 'fragment P on Product{name} mutation Add{add{...P}}', '우산', 'query', undefined]) assert.equal(asks(q), false, String(q));
  assert.equal(asks('{me{name}}', 'query B{me{name}}'), true);
  assert.equal(asks('{me{name}}', 'mutation Add{add{id}}'), false);
  for (const body of [null, '', '[]', 'a="query"', '{"a":"query"}', '[null,"query"]']) assert.equal(onlyAsks(body), false, String(body));
});
