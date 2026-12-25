import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { failsWith, lab } from './pages.ts';

// What has to be checked before we can say that it worked.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

type Move = (a: App) => Promise<unknown>;
/** Opens a screen and runs the steps one after another. With code, they run as one function, like a test written in TypeScript. */
const run = async (html: string, moves: Move[], { timeoutMs = 600, code = false } = {}) => {
  await web.show(html, 100).catch(() => undefined);
  const all: Move[] = [(a) => a.open({ reset: true }), ...moves];
  const steps = code ? [{ title: '시험', code, run: async (a: App) => { for (const m of all) await m(a); } }] : all.map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } }));
  return runSteps('시험', steps, { web: { url: web.url } }, web.driver, { timeoutMs, outDir });
};
const tap = (text: string): Move => (a) => a.tap({ text }), see = (text: string): Move => (a) => a.expect({ visible: { text } }), gone = (text: string): Move => (a) => a.expect({ notVisible: { text } });
const CART = '<h1>장바구니</h1><ul id="l"><li id="a">사과</li><li>바나나</li><li>포도</li></ul>';
const button = (words: string, js: string) => `<button onclick="${js}">${words}</button>`;

test('Passes when what was deleted is gone and the rest is still there', async () => {
  for (const moves of [[see('바나나'), gone('사과')], [gone('사과'), see('바나나')]]) {
    const r = await run(CART + button('삭제', 'a.remove()'), [tap('삭제'), ...moves]);
    assert.equal(r.status, 'passed', JSON.stringify(r));
    assert.deepEqual([r.flaws, r.notes], [[], []]);
  }
});

for (const [what, js] of [
  ['the screen turns white', "document.body.innerHTML=''"],
  ['it becomes the login screen', "document.body.innerHTML='<h1>로그인</h1>'"],
  ['it turns white a little later', "a.remove();setTimeout(()=>document.body.innerHTML='',250)"],
] as const) test(`Fails when what should stay is missing, even if the item is gone: ${what}`, async () => {
  for (const moves of [[see('바나나'), gone('사과')], [gone('사과'), see('바나나')]]) {
    const r = await run(CART + button('삭제', js), [tap('삭제'), ...moves]);
    assert.equal(r.status, 'failed', JSON.stringify(r));
    assert.match(r.steps.at(-1)!.error!, /바나나/);
  }
});

test('A step that only checks "not visible" fails even in the middle, and shows which text to add', async () => {
  const r = await run(`${CART}<div id="m"></div>${button('삭제', "a.remove();m.textContent='삭제했습니다'")}${button('주문', "m.textContent='주문 완료'")}`, [tap('삭제'), gone('사과'), tap('주문'), see('주문 완료')]);
  assert.equal(r.status, 'failed');
  assert.ok(r.steps.every((s) => s.error === undefined), 'runs to the end');
  assert.equal(r.flaws.length, 1);
  assert.match(r.flaws[0]!, /삭제" 뒤에 안 보이는 것만 확인함[\s\S]*지금 화면에 있는 것: "바나나", "포도"[\s\S]*그 뒤에 나타난 글자: "삭제했습니다"/);
  assert.doesNotMatch(r.flaws[0]!, /장바구니/); // A title often stays even when the screen is broken.
});

test('The same holds for a check of only "not visible" right after opening the app', async () => {
  assert.match((await run(CART, [gone('오류')])).flaws.join(), /안 보이는 것만 확인함[\s\S]*"사과"/);
  assert.match((await run('', [gone('오류')])).flaws.join(), /화면에 있어야 하는 것도 하나 확인해야 함/);
});

for (const [what, js] of [
  ['an error that appears late', "setTimeout(()=>m.textContent='저장하지 못했습니다',300)"],
  ['removed first, then put back', "m.textContent='';setTimeout(()=>m.textContent='저장하지 못했습니다',300)"],
] as const) test(`Keeps watching instead of stopping at the first match: ${what}`, async () => {
  const r = await run(`<p>설정</p><p id="m">${what === 'an error that appears late' ? '' : '저장하지 못했습니다'}</p>${button('저장', js)}`, [tap('저장'), see('설정'), gone('저장하지 못했습니다')]);
  assert.equal(r.status, 'failed', JSON.stringify(r));
  assert.match(r.steps.at(-1)!.error!, /보이면 안 되는 요소가 보임/);
});

test('Watches only once after the same action', async () => {
  const r = await run(CART + button('삭제', 'a.remove()'), [tap('삭제'), see('바나나'), gone('사과'), gone('배'), gone('감')], { timeoutMs: 1_000 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
  // Watching a second time would make it two seconds.
  assert.ok(r.watchedMs > 700 && r.watchedMs < 1_700, String(r.watchedMs));
  assert.ok(r.steps.slice(-2).every((s) => s.ms < 500), JSON.stringify(r.steps));
});

test('When something confirmed as gone comes back, a later check notices', async () => {
  const r = await run(`${CART}<p id="m"></p>${button('삭제', "a.hidden=true;setTimeout(()=>{a.hidden=false;m.textContent='최근 본 상품'},900)")}`, [tap('삭제'), see('바나나'), gone('사과'), see('최근 본 상품')]);
  assert.equal(r.status, 'failed', JSON.stringify(r));
  assert.match(r.steps.at(-1)!.error!, /사라졌던 text="사과"이\(가\) 다시 보임/);
});

test('A message that goes away by itself still counts as shown', async () => {
  const r = await run(`${CART}<p id="m"></p>${button('삭제', "a.remove();m.textContent='삭제했습니다';setTimeout(()=>m.textContent='',300)")}`, [tap('삭제'), see('삭제했습니다'), gone('사과')]);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.deepEqual(r.notes, []);
});

const TOAST = (ms: number) => `<p id="m" hidden>장바구니에 담았습니다</p><ul id="l"><li>우산 ${button('우산 담기', 'say()')}</li><li>장화 ${button('장화 담기', 'say()')}</li><li>모자</li></ul><script>let t;say=()=>{m.hidden=false;clearTimeout(t);t=setTimeout(()=>{m.hidden=true},${ms})}</script>`;
test('Messages that go away by themselves do not make it fail, even when the same one appears again and again', async () => {
  const added = see('장바구니에 담았습니다'), moves = [tap('우산 담기'), added, tap('장화 담기'), added, gone('담지 못했습니다')];
  const r = await run(TOAST(500), moves, { timeoutMs: 1_200 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
  // We do not know whether the second one worked, and the message has gone away since. Only these two are reported.
  assert.equal(r.notes.length, 2, JSON.stringify(r.notes));
  assert.match(r.notes[0]!, /장화 담기" 뒤에 확인한 것이 모두 그 전부터 맞아 있어서/);
  assert.match(r.notes[1]!, /"장바구니에 담았습니다"은\(는\) 확인할 때는 있었지만/);
  // The same holds if the first message was not checked.
  assert.equal((await run(TOAST(500), moves.toSpliced(1, 1), { timeoutMs: 1_200 })).status, 'passed');
});

// The check that failed may have been the one that would have shown it.
test('A failed check is not followed by a note that everything checked was already true', async () => {
  const page = CART + button('담기', ''), total = see('합계 3,000원');
  const failed = await run(page, [tap('담기'), see('사과'), total]);
  assert.equal(failed.status, 'failed');
  assert.deepEqual([failed.flaws, failed.notes], [[], []]);
  assert.deepEqual((await run(page, [tap('담기'), gone('오류'), total])).flaws, []);
  // It still says so when the step that failed is the next tap.
  assert.match((await run(page, [tap('담기'), see('사과'), tap('없는 버튼')])).notes.join(), /담기" 뒤에 확인한 것이 모두 그 전부터 맞아 있어서/);
  // A check that failed and was caught in the code of a test does not hide it.
  const caught = await run(page, [tap('담기'), (a) => total(a).catch(() => undefined), gone('오류')], { code: true });
  assert.equal(caught.status, 'failed');
  assert.match(caught.flaws.join(), /안 보이는 것만 확인함/);
});

// Text checked right after opening the app has gone away.
const BUSY = '불러오는 중', SIGN = '<h1>로그인</h1><p>아이디</p><p>비밀번호</p>', NAV = '<nav><a href="#">홈</a> <a href="#">주문</a></nav>';
for (const [what, first, then, words, ok] of [
  ['only "Loading", then the content', BUSY, '<h1>상점</h1><p>우산</p>', BUSY, true],
  ['a header and "Loading"', `<h1>상점</h1>${NAV}<p>${BUSY}</p>`, `<h1>상점</h1>${NAV}<p>우산</p><p>장화</p>`, BUSY, true],
  ['the name stays from the logo screen', `<h1>상점</h1><p>${BUSY}</p>`, `<header>상점 ${NAV}</header><p>우산</p>`, BUSY, true],
  ['a greeting goes away', '<h1>상점</h1><p>우산</p><p>환영합니다</p>', '<h1>상점</h1><p>우산</p>', '환영합니다', true],
  ['Bug: the orders become the login screen', '<h1>주문 내역</h1><p>우산 1개</p>', SIGN, '주문 내역', false],
  ['Bug: the orders become an error screen', '<h1>주문 내역</h1><p>우산 1개</p>', '<h1>문제가 생겼습니다</h1><p>다시 시도해 주세요</p>', '주문 내역', false],
  ['Bug: the title and "Loading" become the login screen', `<h1>주문</h1><p>${BUSY}</p>`, SIGN, BUSY, false],
  ['Bug: it turns into a white screen', '<h1>주문 내역</h1><p>우산 1개</p>', '', '주문 내역', false],
] as const) test(`Text checked right after opening goes away: ${what}`, async () => {
  const r = await run(`<div id="z">${first}</div><script>setTimeout(()=>{z.innerHTML=${JSON.stringify(then)}},500)</script>`, [see(words), gone('불러오지 못했습니다')], { timeoutMs: 1_200 });
  assert.equal(r.status, ok ? 'passed' : 'failed', JSON.stringify(r));
  assert.equal(r.notes.some((n) => /지켜보는 동안 사라짐/.test(n)), ok, r.notes.join());
});

test('On a screen that turned white, says that the screen is empty', async () => {
  for (const next of [see('주문 완료'), tap('확인')]) {
    const r = await run(`<h1>장바구니</h1>${button('주문', "document.body.innerHTML=''")}`, [tap('주문'), next]);
    assert.match(r.steps.at(-1)!.error!, /화면이 비어 있음/);
  }
  const r = await run(`<h1>장바구니</h1>${button('주문', "document.body.innerHTML='<p>처리 중</p>'")}`, [tap('주문'), see('주문 완료')]);
  assert.doesNotMatch(r.steps.at(-1)!.error!, /비어 있음/);
});

for (const [what, html, words] of [
  ['a greeting that shows briefly', `<p id="m">환영합니다</p>${CART}<script>setTimeout(()=>m.remove(),300)</script>`, '환영합니다'],
  ['a loading screen', '<div id="m"><p>불러오는 중</p></div><script>setTimeout(()=>{m.innerHTML="<h1>주문 내역</h1><p>바나나</p>"},300)</script>', '불러오는 중'],
] as const) test(`When only text that shows briefly after opening was checked, leaves a note instead of failing: ${what}`, async () => {
  const r = await run(html, [see(words), gone('불러오지 못했습니다')], { timeoutMs: 900 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.notes.join(), new RegExp(`"${words}"은\\(는\\) 확인할 때는 있었지만`));
});

for (const [what, spot] of [['the same element', "m.textContent='담지 못했습니다'"], ['a new element in the same box', "m.parentElement.innerHTML='<p>담지 못했습니다</p>'"]] as const) test(`Other text in place of a message does not count as the message going away by itself: ${what}`, async () => {
  const toast = (again: string) => `m.textContent='담았습니다';${again}`;
  // If one more is added while the first message is still showing, there is no more text than before.
  const r = await run(`<p>상품</p><div><p id="m">&nbsp;</p></div>${button('우산 담기', toast(''))}${button('장화 담기', toast(`setTimeout(()=>{${spot}},300)`).replaceAll('"', '&quot;').replaceAll("'", '&#39;'))}`, [tap('우산 담기'), see('담았습니다'), tap('장화 담기'), see('담았습니다'), gone('오류')], { timeoutMs: 900 });
  assert.equal(r.status, 'failed', JSON.stringify(r));
});

for (const [what, js, opens] of [
  ['it turns white', "document.body.innerHTML=''", true],
  ['it becomes the login screen', "document.body.innerHTML='<h1>로그인해 주세요</h1>'", true],
  ['the row checked with it is deleted too', "l.children[0].remove()", false],
] as const) test(`A bug where checked text goes away still fails: ${what}`, async () => {
  const late = `setTimeout(()=>{${js}},400)`;
  // A list reached from another screen.
  const r = await run(`<div id="r"><h1>처음</h1>${button('목록', 'r.innerHTML=t.innerHTML')}</div><template id="t">${CART}${button('삭제', `a.remove();${late.replaceAll("'", '&quot;')}`)}</template>`, [tap('목록'), see('바나나'), tap('삭제'), see('바나나'), gone('사과')], { timeoutMs: 1_200 });
  assert.equal(r.status, 'failed', JSON.stringify(r));
  assert.match(r.steps.at(-1)!.error!, /바나나"도 이제 화면에 없음/);
  if (!opens) return;
  const o = await run(`${CART}<script>${late}</script>`, [see('바나나'), gone('불러오지 못했습니다')], { timeoutMs: 1_200 });
  assert.equal(o.status, 'failed', JSON.stringify(o));
});

test('After scrolling too, "not visible" has to hold together with "visible"', async () => {
  const swipe: Move = (a) => a.swipe('up'), html = `${CART}<div style="height:2000px"></div><p>끝</p>`, white = `${html}<script>addEventListener('scroll',()=>{document.body.innerHTML=''},{once:true})</script>`;
  const r = await run(white, [see('바나나'), swipe, gone('사과')]);
  assert.equal(r.status, 'failed', JSON.stringify(r));
  assert.match(r.flaws.join(), /밀기|스와이프/);
  assert.equal((await run(html, [see('바나나'), swipe, see('끝'), gone('저장하지 못했습니다')])).status, 'passed');
  // What was not confirmed before scrolling is not made up for by a check after it.
  assert.equal((await run(html, [gone('저장하지 못했습니다'), swipe, see('끝')])).status, 'failed');
});

test('A test can see something appear and then wait for it to go away', async () => {
  const r = await run('<p id="m">불러오는 중</p><script>setTimeout(()=>{m.outerHTML="<h1>주문 내역</h1><p>바나나</p>"},400)</script>', [see('불러오는 중'), gone('불러오는 중'), see('바나나'), gone('오류')], { timeoutMs: 1_000 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
});

test('A test can wait for something to go away and appear again', async () => {
  const r = await run(`<p>설정</p><b id="m">켜짐</b>${button('다시 연결', "m.textContent='끊김';setTimeout(()=>m.textContent='켜짐',900)")}`, [tap('다시 연결'), see('설정'), gone('켜짐'), see('켜짐')], { timeoutMs: 800 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
});

test('Checking for 0 elements is the same as checking "not visible"', async () => {
  const none: Move = (a) => a.expect({ visible: { text: '저장하지 못했습니다' }, count: 0 });
  assert.match((await run(CART, [none])).flaws.join(), /안 보이는 것만 확인함/);
  const r = await run(`<p>설정</p><p id="m"></p>${button('저장', "setTimeout(()=>m.textContent='저장하지 못했습니다',300)")}`, [tap('저장'), see('설정'), none]);
  assert.equal(r.status, 'failed');
});

for (const [what, js, check, told] of [
  ['a button that does nothing', '', see('장바구니'), true],
  ['new text appears', "m.textContent='담았습니다'", see('담았습니다'), false],
  ['one more of the same text appears', "l.append(Object.assign(document.createElement('li'),{textContent:'포도'}))", (a: App) => a.expect({ visible: { text: '포도' }, count: 2 }), false],
  ['the count stays the same', '', (a: App) => a.expect({ visible: { text: '포도' }, count: 1 }), true],
  ['it gets selected', "c.checked=true", (a: App) => a.expect({ visible: { id: 'c' }, checked: true }), false],
  ['it was selected before', 'c.checked=true', (a: App) => a.expect({ visible: { id: 'd' }, checked: true }), true],
  ['the text changes', "n.textContent='1'", (a: App) => a.expect({ visible: { id: 'n' }, text: '1' }), false],
] as const) test(`Leaves a note when every check was already true before the tap: ${what}`, async () => {
  const r = await run(`${CART}<b data-testid="n" id="n">0</b><p id="m"></p><label><input type="checkbox" id="c" data-testid="c">포장</label><label><input type="checkbox" data-testid="d" checked>선물</label>${button('담기', js)}`, [tap('담기'), check]);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.equal(r.notes.length, told ? 1 : 0, JSON.stringify(r.notes));
  if (told) assert.match(r.notes[0]!, /담기" 뒤에 확인한 것이 모두 그 전부터 맞아 있어서/);
});

test('A button text that becomes "Copied" and changes back is a message that goes away by itself', async () => {
  const copy = button('복사', "this.textContent='복사됨';clearTimeout(window.t);window.t=setTimeout(()=>{this.textContent='복사'},700)");
  const r = await run(`<p>내 링크</p><p>주소</p><div data-testid="c">${copy.replace('<button', '<button data-testid="b"')}</div>`, [(a) => a.tap({ id: 'b' }), see('복사됨'), (a) => a.tap({ id: 'b' }), see('복사됨'), gone('복사하지 못했습니다')], { timeoutMs: 1_000 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
});

const FAR = '<div style="height:1800px"></div>', PRICE = '<section id="price"><h2>요금 안내</h2><p>한 달 9,000원</p></section>';
for (const [what, html, words, see2, told] of [
  ['the link goes to the prices', `<a href="#price">요금</a>${FAR}${PRICE}${FAR}`, '요금', '요금 안내', false],
  ['it moves smoothly', `<style>html{scroll-behavior:smooth}</style><a href="#price"><b>요금</b></a>${FAR}${PRICE}${FAR}`, '요금', '요금 안내', false],
  ['a script moves it under a sticky menu', `<nav style="position:sticky;top:0;background:#fff"><a href="#price" onclick="event.preventDefault();price.scrollIntoView({behavior:'smooth'})">요금</a></nav>${FAR}${PRICE}${FAR}`, '요금', '요금 안내', false],
  ['a script moves it a moment later', `<a href="#price" onclick="event.preventDefault();setTimeout(()=>price.scrollIntoView({behavior:'smooth'}),400)">요금</a>${FAR}${PRICE}${FAR}`, '요금', '요금 안내', false],
  ['the browser is busy when it is about to move', `<a href="#price" onclick="event.preventDefault();price.scrollIntoView({behavior:'smooth'});requestAnimationFrame(()=>{const e=Date.now()+300;while(Date.now()<e);})">요금</a>${FAR}${PRICE}${FAR}`, '요금', '요금 안내', false],
  ['from the bottom to the top', `<h1 id="top">처음 화면</h1>${FAR}<a href="#top">맨 위로</a>`, '맨 위로', '처음 화면', false],
  ['Bug: the name of the place is wrong and nothing moves', `<a href="#prices">요금</a>${FAR}${PRICE}${FAR}`, '요금', '요금 안내', true],
  ['Bug: it goes to another place', `<a href="#faq">요금</a>${FAR}${PRICE}${FAR}${FAR}<h2 id="faq">자주 묻는 것</h2>${FAR}`, '요금', '요금 안내', true],
  ['Bug: the address is # and it only goes to the top', `<h1>장바구니</h1>${FAR}<a href="#">주문하기</a>${FAR}`, '주문하기', '장바구니', true],
  ['Bug: the button does not react', `<button>요금</button>${FAR}${PRICE}`, '요금', '요금 안내', true],
  ['it is on the screen from the start', `<a href="#price">요금</a>${PRICE}`, '요금', '요금 안내', true],
] as const) test(`A link to another place on the same screen: ${what}`, async () => {
  const r = await run(html, [tap(words), see(see2)], { timeoutMs: 3_000 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.equal(r.notes.length, told ? 1 : 0, JSON.stringify(r.notes));
});

test('When an earlier message is still there, says that the result of the second tap is unknown', async () => {
  const again = await run(`<p id="m"></p>${button('주문', "m.textContent='주문 완료'")}${button('닫기', "m.textContent=''")}<p>상품</p>`, [tap('주문'), see('주문 완료'), tap('주문'), see('주문 완료')]);
  assert.match(again.notes.join(), /전부터 맞아 있어서/);
  const closed = await run(`<p id="m"></p>${button('주문', "m.textContent='주문 완료'")}${button('닫기', "m.textContent=''")}<p>상품</p>`, [tap('주문'), see('주문 완료'), tap('닫기'), see('상품'), gone('주문 완료'), tap('주문'), see('주문 완료')]);
  assert.deepEqual([closed.status, closed.notes], ['passed', []]);
});

test('Does not say "already true" for checks after typing and scrolling', async () => {
  const r = await run(`<label>이름 <input></label><p>안내</p><div style="height:2000px"></div><p>끝</p>`, [(a) => a.type({ field: '이름' }, '김하늘'), see('안내'), (a) => a.scrollTo({ text: '끝' }), see('끝')]);
  assert.deepEqual([r.status, r.flaws, r.notes], ['passed', [], []]);
});

test('It is not a pass when it could not tell whether everything checked is visible', async () => {
  // Text covered by an image file. It is outside the screen, so a picture cannot show it either.
  const html = `<div style="height:300px;overflow:auto"><div style="height:900px"></div><div style="position:relative;width:300px;height:60px">주문 완료<img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Canimate/%3E%3C/svg%3E" style="position:absolute;inset:0;width:100%;height:100%"></div></div><p>안내</p>`;
  const r = await run(html, [see('주문 완료')]);
  assert.match(r.notes.join(), /확인하지 못함/);
  assert.equal(r.status, 'failed');
  assert.match(r.flaws.join(), /제대로 확인한 것이 없습니다[\s\S]*확인하지 못함/);
  assert.equal((await run(html, [see('주문 완료'), see('안내')])).status, 'passed');
});

for (const [what, moves, words] of [
  ['a step in the middle', [(a: App) => { void a.tap({ text: '삭제' }); return Promise.resolve(); }, see('바나나')], /끝나기를 기다리지 않고 넘어간 단계가 있음: 탭 text="삭제"/],
  ['the last step', [(a: App) => { void a.expect({ visible: { text: '없는 글자' } }); return Promise.resolve(); }], /끝나기를 기다리지 않고 넘어간 단계가 있음: 검증 text="없는 글자"/],
] as const) test(`Does not pass when await is missing: ${what}`, async () => {
  const r = await run(CART + button('삭제', 'a.remove()'), [...moves], { code: true });
  assert.equal(r.status, 'blocked', JSON.stringify(r));
  assert.match(r.steps[0]!.error!, words);
});

test('Keeps errors inside the tool apart from failures of the app, and counts a crashed screen as a failure', async () => {
  const r = await run(CART, [see('사과'), async () => { await web.inPage('(window.__uiTestAgent.read=()=>{throw new RangeError("안쪽 오류")},void 0)'); await new Promise((r) => setTimeout(r, 100)); }, see('바나나')]);
  assert.equal(r.status, 'blocked', JSON.stringify(r));
  assert.match(r.steps.at(-1)!.error!, /MimicProof 안에서 오류가 나서[\s\S]*안쪽 오류/);
  const own = await run(CART, [() => { throw new TypeError('테스트의 잘못'); }], { code: true });
  assert.deepEqual([own.status, own.steps[0]!.error], ['failed', 'TypeError: 테스트의 잘못']);
});

test('A crashed screen is a failure, not an error of the tool', async () => {
  const own = await lab();
  try {
    await own.show(CART);
    const r = await runSteps('시험', [{ title: '열기', run: (a) => a.open({ reset: true }) }, { title: '죽음', run: async () => { await own.driver['page']!.goto('chrome://crash').catch(() => undefined); } }, { title: '확인', run: (a) => a.expect({ visible: { text: '사과' } }) }], { web: { url: own.url } }, own.driver, { timeoutMs: 600, outDir });
    assert.equal(r.status, 'failed', JSON.stringify(r));
  } finally { await own.close(); }
});

test('"Not visible" is decided after watching, also when a step is called directly', async () => {
  const app = await web.show(`<p>설정</p><p id="m"></p>${button('저장', "setTimeout(()=>m.textContent='실패',200)")}`, 600);
  await app.tap({ text: '저장' });
  await failsWith(app.expect({ notVisible: { text: '실패' } }), 'matches');
});

// Text that comes up in the very place of what should be gone. The app may be stuck halfway.
const ROWS = '<h2>장바구니 <span id="n">(2)</span></h2><p id="m"></p><ul><li id="a">사과</li><li>사과 주스</li><li>배</li></ul><p id="s"></p>', STUCK = "a.textContent='사과 (삭제하는 중…)'";
for (const [what, js, checks, told] of [
  ['the row stops at "deleting"', STUCK, [see('배')], true],
  ['the same with a message above the list', `${STUCK};m.insertAdjacentHTML('beforebegin','<p>잠시만요</p>')`, [see('배')], true],
  ['the same, and only the number in the title has changed', `${STUCK};n.textContent='(1)'`, [see('장바구니 (1)')], true],
  ['the same, and an element was checked without its text', `${STUCK};s.textContent='실패'`, [(a: App) => a.expect({ visible: { id: 's' } })], true],
  ['the new text of the row is checked', "a.textContent='사과 (취소됨)'", [see('사과 (취소됨)')], false],
  ['the row is gone and a message names it', "a.remove();m.textContent='사과 삭제됨'", [see('배')], false],
  ['the next row, which moves up, has the word too', 'a.remove()', [see('장바구니 (2)')], false],
] as const) test(`${told ? 'Says what came up in the place of the text that is gone' : 'Has nothing to say about the place of the text that is gone'}: ${what}`, async () => {
  const r = await run(`${ROWS}${button('삭제', js.replaceAll('"', '&quot;'))}`, [tap('삭제'), ...checks, gone('사과')]);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.equal(r.notes.filter((n) => /그 자리에 온 줄에/.test(n)).length, told ? 1 : 0, r.notes.join());
  if (!told) return;
  assert.match(r.notes.join(), /visible: "사과 \(삭제하는 중\.\.\.\)"/);
  // The check that the note suggests holds, and the note is gone with it.
  const again = await run(`${ROWS}${button('삭제', js.replaceAll('"', '&quot;'))}`, [tap('삭제'), ...checks, see('사과 (삭제하는 중...)'), gone('사과')]);
  assert.deepEqual([again.status, again.notes.filter((n) => /그 자리에 온 줄에/.test(n))], ['passed', []], JSON.stringify(again));
});

test('Does not suggest checking a line with a time or a number, which would fail on another day', async () => {
  const r = await run(`${ROWS}${button('삭제', "a.textContent='사과 · 12월 24일 19:41에 삭제됨'")}`, [tap('삭제'), see('배'), gone('사과')]);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.notes.join(), /그 자리에 온 줄에 .*새로 나타나는 다른 글자를 확인/s);
  assert.doesNotMatch(r.notes.join(), /visible: "/);
});

test('Says so when an error in the same place has become longer', async () => {
  const r = await run(`<p id="e">저장하지 못했습니다</p><p>설정</p>${button('저장', "e.textContent='다시 저장하지 못했습니다, 시간 초과'")}`, [tap('저장'), see('설정'), gone('저장하지 못했습니다')]);
  assert.match(r.notes.join(), /그 자리에 온 줄에/);
});

const BOX = (js: string) => `<h1>설정</h1><label><input type="checkbox" id="c" onclick="${js}"> 알림 받기</label>`, FIELD = (js: string) => `<h1>설정</h1><input id="c" aria-label="금액" oninput="${js}">`;
const on: Move = (a) => a.expect({ visible: { id: 'c' }, checked: true }), typed: Move = (a) => a.type({ id: 'c' }, '5000'), holds: Move = (a) => a.expect({ visible: { id: 'c' }, value: '5000' });
test('Bug, fails: the app unchecks a box again, or empties a field, right after it was as expected', async () => {
  for (const [html, moves] of [
    [BOX('setTimeout(()=>c.checked=false,30)'), [tap('알림 받기'), on]], [BOX('setTimeout(()=>c.checked=false,350)'), [tap('알림 받기'), on]], [FIELD("setTimeout(()=>c.value='',200)"), [typed, holds]],
  ] as const) {
    const r = await run(html, [...moves], { timeoutMs: 1_500 });
    // What the message says depends on whether it was seen checked at all. The unit tests look at that.
    assert.equal(r.status, 'failed', JSON.stringify(r));
  }
});
test('Passes when a box stays checked, when it is put away, and when the app writes the same value in its own way', async () => {
  for (const [html, moves] of [
    [BOX(''), [tap('알림 받기'), on]], [BOX('setTimeout(()=>c.parentNode.remove(),200)'), [tap('알림 받기'), on]],
    [FIELD(''), [typed, holds]], [FIELD("setTimeout(()=>c.value='5,000',200)"), [typed, holds]],
  ] as const) { const r = await run(html, [...moves], { timeoutMs: 1_500 }); assert.equal(r.status, 'passed', JSON.stringify(r)); }
});
const QUIZ = (next: string) => `<div id="q"><h2>1번 문제</h2><p>고양이인가요?</p><label><input type="radio" id="c"> 네</label></div><script>q.onchange=()=>setTimeout(()=>{${next}},200)</script>`;
test('Passes when the app goes on to the next question, where nothing is chosen yet', async () => {
  const again = 'q.innerHTML=q.innerHTML.replace("1번","2번")', text = 'c.checked=false;document.querySelector("p").textContent="강아지인가요?"';
  for (const next of [`${again}.replace("고양이","강아지")`, again, text, text.replace(';', ';setTimeout(()=>').concat(',60)'), `${again}.replace("고양이인가요?","여행 계획을 변경하지 못했나요?")`]) {
    const r = await run(QUIZ(next), [tap('네'), on], { timeoutMs: 1_500 });
    assert.equal(r.status, 'passed', next + JSON.stringify(r));
    assert.equal(r.notes.filter((n) => /다음 문제처럼/.test(n)).length, 1, next + r.notes.join('\n'));
  }
  // The note says what to check instead, and then it is gone.
  const r = await run(QUIZ(text), [tap('네'), see('강아지인가요?')], { timeoutMs: 1_500 });
  assert.deepEqual([r.status, r.notes], ['passed', []], JSON.stringify(r));
});
test('Passes when the next question has to come from a slow server and the choice is cleared before that', async () => {
  web.wait = 900;
  const r = await run(QUIZ("c.checked=false;fetch('/wait').then(()=>document.querySelector('p').textContent='강아지인가요?')"), [tap('네'), on], { timeoutMs: 3_000 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.notes.join(), /다음 문제처럼/);
});
test('Never passes without a word when the app has drawn everything anew and the choice is gone', async () => {
  const anew = (from: string, to: string) => `<div id="q"><h1>설정</h1><label><input type="checkbox" id="c"> 알림 받기</label><p>${from}</p></div><script>q.onchange=()=>setTimeout(()=>{q.innerHTML=q.innerHTML.replace('${from}','${to}')},200)</script>`;
  for (const [from, to, status] of [['이메일로 보냅니다', '저장하지 못했습니다. 다시 시도할까요?', 'failed'], ['Saved', 'Could not save your changes', 'failed'], ['저장됨', '저장 실패', 'failed'], ['조회 120', '조회 121', 'passed'], ['불러오는 중', '김하늘님의 설정', 'passed']] as const) {
    const r = await run(anew(from, to), [tap('알림 받기'), on], { timeoutMs: 1_500 });
    assert.equal(r.status, status, to + JSON.stringify(r));
    if (status === 'passed') assert.match(r.notes.join(), /다음 문제처럼/, to);
  }
});
test('Bug, fails: the app takes a choice back while something else on the screen changes', async () => {
  const clock = '<p id="t">12:00:01</p>', back = (more: string) => `${clock}${BOX(`setTimeout(()=>{${more}},200)`)}<p id="e">이메일로 보냅니다</p>`;
  for (const more of ["c.checked=false;t.textContent='12:00:02'", "document.querySelector('label').outerHTML=document.querySelector('label').outerHTML;t.textContent='12:00:02'", "c.checked=false;e.insertAdjacentHTML('afterend','<p>저장하지 못했습니다</p>')", 'c.checked=false;setTimeout(()=>e.remove(),700)']) {
    const r = await run(back(more), [tap('알림 받기'), on], { timeoutMs: 1_500 });
    assert.equal(r.status, 'failed', more + JSON.stringify(r));
  }
});
test('Does not wait for a late answer until a message such as "Saved" is gone', async () => {
  const says = (then: string) => BOX(`t.innerHTML='저장했습니다 <button>되돌리기</button>';setTimeout(()=>t.textContent='',3000);${then}`).concat('<p id="t"></p>');
  for (const then of ["fetch('/never',{method:'POST'})", "fetch('/never2')"]) {
    const r = await run(says(then), [tap('알림 받기'), on, tap('되돌리기')], { timeoutMs: 5_000 });
    assert.equal(r.status, 'passed', then + JSON.stringify(r));
    assert.match(r.notes.join('\n'), /이 요청에 아직 답이 없음/);
  }
  web.wait = 2_400;
  // At the end of the test, nothing can be missed any more, so the answer counts after all.
  for (const more of [[], [see('저장했습니다 되돌리기')]]) {
    const bug = await run(says("fetch('/wait').then(()=>c.checked=false)"), [tap('알림 받기'), on, ...more], { timeoutMs: 3_500 }), fine = await run(says("fetch('/wait')"), [tap('알림 받기'), on, ...more], { timeoutMs: 3_500 });
    assert.equal(bug.status, 'failed', JSON.stringify(bug));
    // It belongs to the step with the check, although the one after it was fine.
    assert.deepEqual(bug.steps.map((x) => x.error !== undefined), [false, false, true, ...more.map(() => false)]);
    assert.match(bug.steps[2]!.error!, /되돌림/);
    assert.equal(fine.status, 'passed', JSON.stringify(fine));
    assert.doesNotMatch(fine.notes.join('\n'), /이 요청에 아직 답이 없음/);
  }
  // "Saving…" says nothing yet, and neither does a number that goes up.
  for (const words of ['저장 중…', '알림 2개']) {
    const r = await run(`${BOX(`t.textContent='${words}';fetch('/wait').then(()=>c.checked=false)`)}<p id="t">알림 1개</p>`, [tap('알림 받기'), on], { timeoutMs: 3_500 });
    assert.equal(r.status, 'failed', words + JSON.stringify(r));
    assert.match(r.steps.at(-1)!.error!, /되돌림/);
  }
});
/** A box that is kept by the server, and what else the app sends when it is switched. */
const kept = (then: string) => BOX(`fetch('/quick',{method:'POST'}).then(()=>t.textContent='저장했습니다');${then}`).concat('<label><input type="checkbox" id="d"> 소식 받기</label><p id="t"></p>');
const waited = (r: { notes: string[] }) => [...r.notes.join('\n').matchAll(/아직 답이 없음: (\S+ \S+?)\. ([\d.]+)초 기다렸고/g)].map(([, to, sec]) => ({ to: to!, sec: Number(sec) }));
test('Does not wait at the end of the test for a connection that only waits for news', async () => {
  // Such a test would take until the time limit every day. The note stays, with the request and for how long it was waited for.
  const r = await run(kept("fetch('/never')"), [tap('알림 받기'), on], { timeoutMs: 6_000 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
  const [note, ...more] = waited(r);
  assert.deepEqual(more, []);
  assert.match(note!.to, /^GET .*\/never$/);
  assert.ok(note!.sec < 3, JSON.stringify(r.notes));
  // If it is the only request, it may be what saves.
  web.wait = 2_600;
  const bug = await run(BOX("t.textContent='연결했습니다';fetch('/wait').then(()=>c.checked=false)").concat('<p id="t"></p>'), [tap('알림 받기'), on], { timeoutMs: 4_000 });
  assert.equal(bug.status, 'failed', JSON.stringify(bug));
});
test('Bug, fails: the answer has only begun to arrive at the end of the test, and it undoes the choice', async () => {
  web.wait = 1_500;
  const r = await run(BOX("t.textContent='저장했습니다';fetch('/begins',{method:'POST'}).then((a)=>a.json()).then(()=>c.checked=false)").concat('<p id="t"></p>'), [tap('알림 받기'), on], { timeoutMs: 5_000 });
  assert.equal(r.status, 'failed', JSON.stringify(r));
});
test('Bug, fails: the answer comes after the app has said something, and it undoes the choice', async () => {
  const SAYS = '<p id="t"></p>', back = "()=>{c.checked=false;t.textContent='저장하지 못했습니다'}";
  // It was refused, or it is missing in what the app fetches after saving it.
  for (const [wait, js] of [[3_000, `t.textContent='저장 중';fetch('/wait',{method:'POST'}).then(${back})`], [1_000, `fetch('/quick',{method:'POST'}).then(()=>{t.textContent='저장했습니다';fetch('/wait').then(${back})})`]] as const) {
    web.wait = wait;
    const r = await run(BOX(js) + SAYS, [tap('알림 받기'), on], { timeoutMs: 5_000 });
    assert.deepEqual([r.status, r.steps.map((x) => x.error !== undefined)], ['failed', [false, false, true]], js + JSON.stringify(r));
  }
});
test('A screen that is empty after a check has held is a bug, whenever the answer came', async () => {
  for (const wait of [200, 2_400]) for (const css of ['', '<style>body{background:url(/white.gif)}</style>']) {
    web.wait = wait;
    const r = await run(`${css}<div id="v">${BOX("t.textContent='저장했습니다';fetch('/wait',{method:'POST'}).then(()=>v.remove())")}<p id="t"></p></div>`, [tap('알림 받기'), on], { timeoutMs: 3_500 });
    assert.deepEqual([r.status, r.steps.map((x) => x.error !== undefined)], ['failed', [false, false, true]], wait + css + JSON.stringify(r));
    // The tap waits for a quick answer, so the check has never held then.
    assert.match(r.steps.at(-1)!.error!, wait > 2_000 ? /화면의 것이 모두 없어짐/ : /화면이 비어 있음/);
  }
  // While the app goes to another page, there is nothing for a moment.
  web.wait = 2_400;
  const fine = await run(`<div id="v">${BOX("t.textContent='저장했습니다';fetch('/wait',{method:'POST'}).then(()=>{v.innerHTML='';setTimeout(()=>{v.innerHTML='<h1>고맙습니다</h1>'},500)})")}<p id="t"></p></div>`, [tap('알림 받기'), on], { timeoutMs: 5_000 });
  assert.equal(fine.status, 'passed', JSON.stringify(fine));
});
test('Says so if the app shows something else after the answer that came last', async () => {
  const late = (then: string) => `<div id="v">${BOX(`t.textContent='저장했습니다';fetch('/wait',{method:'POST'}).then(()=>{${then}})`)}<p id="t"></p></div>`, told = /답을 기다리는 동안 앱이 화면을 바꿈/;
  web.wait = 2_400;
  for (const [then, more, expected] of [
    ["t.textContent='문제가 발생했습니다'", [], true], ["t.textContent='Something went wrong'", [], true], ["v.innerHTML='<h1>로그인</h1><label>비밀번호 <input type=password></label>'", [], true],
    // What comes up when all is well needs no word, and neither does a screen that the test has checked.
    ["t.textContent='모두 저장했습니다'", [], false], ['', [], false], ["v.innerHTML='<h1>고맙습니다</h1>'", [see('고맙습니다')], false],
  ] as const) {
    const r = await run(late(then), [tap('알림 받기'), on, ...more], { timeoutMs: 3_500 });
    assert.equal(r.status, 'passed', then + JSON.stringify(r));
    assert.equal(told.test(r.notes.join('\n')), expected, then + JSON.stringify(r.notes));
  }
});
test('Says so if the field that was checked is gone, locked or covered after the answer that came last, or if "Saved" is', async () => {
  const over = '<div id="d" hidden role="dialog" style="position:fixed;inset:0;background:#fff"><p>세션이 만료되었습니다</p></div>', told = /답을 기다리는 동안 앱이 화면을 바꿈/;
  // The request is sent a moment later, as many apps do while someone types. So the step before does not wait for its answer.
  const late = (then: string) => `<h1>프로필</h1><label id="w">이름 <input id="c" oninput="t.textContent='저장했습니다';setTimeout(()=>fetch('/wait',{method:'POST'}).then(()=>{${then}}),300)"></label><p id="t"></p><p id="e" hidden>주문 목록</p>${over}`;
  web.wait = 1_200;
  for (const [then, more, expected] of [
    ['d.hidden=false', [], true], ['w.remove()', [], true], ['c.disabled=true', [], true], ["t.textContent=''", [], true], ["t.textContent='오프라인입니다'", [], true], ["t.textContent='Not saved'", [], true], ["t.textContent='You are offline. Saved on this device only'", [], true],
    // A check of what the answer has brought is enough. One of what was there all the time is not.
    ['w.remove();e.hidden=false', [see('주문 목록')], false], ['w.remove();e.hidden=false', [see('프로필')], true],
    ["t.textContent='모두 저장했습니다'", [], false], ['', [], false],
  ] as const) {
    const r = await run(late(then), [typed, holds, ...more], { timeoutMs: 3_500 });
    assert.equal(r.status, 'passed', then + JSON.stringify(r));
    assert.equal(told.test(r.notes.join('\n')), expected, then + JSON.stringify(r.notes));
  }
});
test('All checks together wait for late answers as long as one step', async () => {
  const both: Move[] = [tap('알림 받기'), on, (a) => a.expect({ visible: { id: 'd' }, checked: true })], other = "d.checked=true;fetch('/never',{method:'POST'});";
  const r = await run(kept(other), both, { timeoutMs: 3_000 }), sum = r.steps.reduce((n, s) => n + s.ms, 0);
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.deepEqual(waited(r).map((n) => [/^POST .*\/never$/.test(n.to), n.sec >= 3 && n.sec < 4]), [[true, true], [true, true]], JSON.stringify(r.notes));
  // The tap itself takes two seconds, since it waits for the answer, too.
  assert.ok(sum < 7_500, String(sum));
  // The last look comes after the time is up, but it is not left out.
  const bug = await run(kept(`${other}setTimeout(()=>d.checked=false,3500);`), both, { timeoutMs: 3_000 });
  assert.equal(bug.status, 'failed', JSON.stringify(bug));
  assert.deepEqual(bug.steps.map((x) => x.error !== undefined), [false, false, false, true]);
});
test('Tells each step once and in order, also if a check only fails at the end of the test', async () => {
  web.wait = 2_400;
  await web.show(BOX("t.textContent='저장했습니다';fetch('/wait',{method:'POST'}).then(()=>c.checked=false)").concat('<p id="t"></p>'), 100).catch(() => undefined);
  const told: [string, boolean][] = [], steps = ([(a) => a.open({ reset: true }), tap('알림 받기'), on, see('저장했습니다'), see('설정')] as Move[]).map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } }));
  const r = await runSteps('시험', steps, { web: { url: web.url } }, web.driver, { timeoutMs: 3_500, outDir, onStep: (s) => { told.push([s.title, s.error === undefined]); } });
  assert.deepEqual([r.status, told], ['failed', [['단계 0', true], ['단계 1', true], ['단계 2', false], ['단계 3', true], ['단계 4', true]]]);
  assert.ok(r.screenshot);
});
test('Does not wait for a box that was checked before the tap', async () => {
  const app = await web.show('<input type="checkbox" id="c" checked aria-label="알림"><button>저장</button>', 1_500);
  await app.tap({ text: '저장' });
  const start = performance.now();
  await app.expect({ visible: { id: 'c' }, checked: true });
  assert.ok(performance.now() - start < 300);
});
test('Says so when the server has not answered yet, since it may still turn the box off', async () => {
  const r = await run(BOX("fetch('/never')"), [tap('알림 받기'), on], { timeoutMs: 900 });
  assert.equal(r.status, 'passed', JSON.stringify(r));
  assert.match(r.notes.join('\n'), /이 요청에 아직 답이 없음: .*\/never/);
});

