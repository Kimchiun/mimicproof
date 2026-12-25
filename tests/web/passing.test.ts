import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { lab } from './pages.ts';

// Messages that go away by themselves on screens with little text. The same message is still showing when it comes up a second time, so the count does not go up.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

type Move = (a: App) => Promise<unknown>;
const tap = (text: string): Move => (a) => a.tap({ text }), press: Move = (a) => a.tap({ id: 'b' }), see = (text: string): Move => (a) => a.expect({ visible: { text } }), gone = (text: string): Move => (a) => a.expect({ notVisible: { text } });
/** How long a message shows. The second tap has to come while the first message is still there, and the message has to be gone before the time limit. */
const SHOWN = 1_200, LIMIT = 2_200;
/** Ends a message. The first one stays until the second tap takes it over, however slow the computer is. The tool itself waits about a second before it taps the same button again. */
const ends = (timer: string, then: string) => `clearTimeout(${timer});${timer}=setTimeout(()=>{${then}},${timer}?${SHOWN}:60000)`;
const check = (name: string, html: string, moves: Move[], ok: boolean) => test(`${ok ? 'Passes' : 'Bug, fails'}: ${name}`, async () => {
  await web.show(html, 100).catch(() => undefined);
  const steps = [(a: App) => a.open({ reset: true }), ...moves].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } }));
  const r = await runSteps('시험', steps, { web: { url: web.url } }, web.driver, { timeoutMs: LIMIT, outDir });
  assert.equal(r.status, ok ? 'passed' : 'failed', JSON.stringify(r));
  // It says that the second tap could not be confirmed. Without this, the message was gone before the second tap and the test shows nothing.
  if (ok) assert.match(r.notes.join(), /그 전부터 맞아 있어서/);
});

const copies = [press, see('복사됨'), press, see('복사됨'), gone('복사하지 못했습니다')];
const copy = (then = "this.textContent='복사'", change = "this.textContent='복사됨'", first = '복사') => `<button data-testid="b" onclick="${change};${ends('window.t', then)}">${first}</button>`;
const icon = (mark: string, words: string) => `<i>${mark}</i> <span>${words}</span>`, LINK = '<p>내 링크</p>', BLANK = "document.body.innerHTML=''";
check('"Copied" turns back into "Copy", with only a button on the screen', copy(), copies, true);
check('"Copied" turns back into "Copy", with one more line', LINK + copy(), copies, true);
check('"Copied" turns back into "Copy", with two more lines', `${LINK}<p>주소</p>${copy()}`, copies, true);
check('the icon and the text of the button change together', LINK + copy(`this.innerHTML='${icon('⧉', '복사')}'`, `this.innerHTML='${icon('✓', '복사됨')}'`, icon('⧉', '복사')), copies, true);
check('"Copied" turns into an error', LINK + copy("this.textContent='복사하지 못했어요'"), copies, false);
check('the page goes blank after "Copied"', LINK + copy(BLANK), copies, false);
check('the page with only a button goes blank after "Copied"', copy(BLANK), copies, false);
check('the page with only a button becomes the sign-in screen', copy("document.body.innerHTML='<h1>로그인</h1>'"), copies, false);

// "Save" says "Saved" for a moment, and the time of saving next to it changes twice: when it is saved, and when the button says "Save" again.
const saved = [press, see('저장했습니다'), press, see('저장했습니다'), gone('저장하지 못했습니다')], NOTE = '<p id="n">제목: 산책</p>', WHEN = '<p>마지막 저장: <span id="w">없음</span></p>';
const save = (then = "w.textContent='조금 전'") => copy(`this.textContent='저장';${then}`, "this.textContent='저장했습니다';w.textContent='방금'", '저장');
check('the time of saving changes together with "Saved" and again after it', WHEN + save(), saved, true);
check('the same with a line that stays', NOTE + WHEN + save(), saved, true);
for (const later of ['14:05', '2분 전', '2 minutes ago', '2026. 12. 25.']) check(`the time of saving is written as ${later}`, WHEN + save(`w.textContent='${later}'`), saved, true);
check('the time of saving is gone after "Saved"', WHEN + save('w.parentNode.remove()'), saved, false);
for (const [what, then] of [['the time', "w.textContent='오류가 났습니다'"], ['the whole line', "w.parentNode.textContent='오류가 났습니다'"], ['the time, with a number', "w.textContent='오류 500'"]]) check(`an error takes the place of ${what} after "Saved"`, WHEN + save(then), saved, false);
check('an error comes up below the time after "Saved"', WHEN + save("w.textContent='조금 전';w.parentNode.insertAdjacentHTML('afterend','<p>오류가 났습니다</p>')"), saved, false);
const alone = (then: string) => NOTE + copy(`this.textContent='저장';${then}`, "this.textContent='저장했습니다'", '저장');
check('the only line that was there before is gone after "Saved"', alone('n.remove()'), saved, false);
check('the only line that was there before says something else after "Saved"', alone("n.textContent='제목 없음'"), saved, false);

const adds = [tap('우산 담기'), see('담았습니다'), tap('장화 담기'), see('담았습니다'), gone('담지 못했습니다')];
const shop = (more = '') => `<h1>상점</h1><ul id="l"><li>우산 <button onclick="say('우산')">우산 담기</button></li><li>장화 <button onclick="say('장화')">장화 담기</button></li>${more}</ul>`;
const BOX = '<p>담았습니다</p><p>N</p><p>검은색</p><p>3,000원</p><button>장바구니 보기</button><button>닫기</button>';
/** A message that shows for a while. also runs together with it, and end runs as it goes. */
const toast = (inner: string, { also = '', end = '', look = 'style="position:fixed;right:10px;bottom:10px;background:#fff"' } = {}) => `<div id="t" ${look}></div><script>let k;say=(n)=>{${also};t.innerHTML=${JSON.stringify(inner)}.replaceAll('N',n);${ends('k', `t.innerHTML='';${end}`)}}</script>`;
check('a message with the product, its price and buttons', shop() + toast(BOX), adds, true);
check('the same in the page, marked as a message', shop() + toast(BOX, { look: 'role="status"' }), adds, true);
check('one line in the page', shop() + toast('<p>담았습니다</p>', { look: '' }), adds, true);
// Nothing tells such a box apart from a cart, so it is noted when it goes away.
check('a message of several lines in the page that is not marked as one', shop() + toast(BOX, { look: '' }), adds, true);
check('the same on a longer list', shop('<li>모자</li><li>장갑</li><li>양말</li><li>컵</li>') + toast(BOX), adds, true);
check('the same when the list is drawn anew with every tap', shop() + toast(BOX, { also: 'l.innerHTML=l.innerHTML' }), adds, true);
check('the list goes away together with such a message', shop() + toast(BOX, { end: 'l.remove()' }), adds, false);
check('the page goes blank after such a message', shop() + toast(BOX, { end: BLANK }), adds, false);
check('the sign-in screen comes up after such a message', shop() + toast(BOX, { end: "document.body.innerHTML='<h1>로그인</h1><p>아이디</p>'" }), adds, false);
check('an error takes the place of such a message', shop() + toast(BOX, { end: "t.innerHTML='<p>담지 못했어요</p>'" }), adds, false);
check('the cart is emptied as the message goes', `${shop()}<h2>장바구니</h2><ul id="c"></ul>${toast('<p>담았습니다</p>', { also: "c.innerHTML='<li>우산</li><li>3,000원</li><li>검은색</li><li>한 개</li>'", end: "c.innerHTML=''" })}`, adds, false);

// A dialog says "Saved" and closes, and everything in it goes away. The screen below it has to stay.
const saving = (then: string, end = 'd.remove()') => `<h1>설정</h1><p>이름: 김하늘</p><p>알림: 켜짐</p><p id="k"></p><div id="d" role="dialog" style="position:fixed;inset:80px 200px;background:#eee"><h2>이름 바꾸기</h2><p>새 이름</p><input value="이바다"><p id="r"></p><button onclick="go()">저장</button><button>취소</button></div><button onclick="k.textContent='좋아함'">좋아요</button><script>go=()=>{${then};setTimeout(()=>{${end}},${SHOWN})}</script>`;
const saves = [tap('저장'), see('저장했습니다'), tap('좋아요'), see('저장했습니다'), gone('오류')];
check('a dialog says it below its fields and closes', saving("r.textContent='저장했습니다'"), saves, true);
check('a dialog shows only the result and closes', saving("d.innerHTML='<h2>저장했습니다</h2><p>이바다</p><button>닫기</button>'"), saves, true);
check('a dialog keeps its title, says it and closes', saving("d.innerHTML='<h2>이름 바꾸기</h2><h3>저장했습니다</h3><p>곧 닫힙니다</p>'"), saves, true);
check('the page goes blank together with such a dialog', saving("r.textContent='저장했습니다'", BLANK), saves, false);
check('the sign-in screen comes up as such a dialog closes', saving("r.textContent='저장했습니다'", "document.body.innerHTML='<h1>로그인</h1><p>아이디</p>'"), saves, false);
check('a message of three lines in the place of a row goes away', `<h1>장바구니</h1><ul><li id="x">사과 <button onclick="go()">빼기</button></li><li>배</li><li>감</li></ul><p id="k"></p><button onclick="k.textContent='좋아함'">좋아요</button><script>go=()=>{x.innerHTML='<p>삭제했습니다</p><p>곧 사라집니다</p><button>되돌리기</button>';setTimeout(()=>x.remove(),${SHOWN})}</script>`, [tap('빼기'), see('삭제했습니다'), tap('좋아요'), see('삭제했습니다'), gone('사과')], true);

const RECS = `<h2>추천</h2><ul id="r"></ul><script>let c=0;const P=['모자','장갑','목도리','양말','수건','컵','접시','가위','풀','자','펜','공책'];draw=()=>{r.innerHTML=[0,1,2,3].map((i)=>'<li>'+P[(c*4+i)%12]+'</li>').join('');c++};draw()</script>`;
const recs = (end = '') => shop() + RECS + toast('<p>담았습니다</p>', { also: 'draw()', end });
check('the recommended products change with every message', recs(), adds, true);
check('the page goes blank while they change', recs(BLANK), adds, false);
// A known limit: if other parts change at the very moment the message goes, it fails. It looks the same as a sign-in screen that comes up under the same header.
check('the content under the header becomes the sign-in screen', `<nav><p>홈</p><p>주문</p><p>내 정보</p><p>고객 센터</p></nav><div id="v">${shop()}</div>${toast('<p>담았습니다</p>', { end: "v.innerHTML='<h1>로그인</h1><p>아이디</p><p>비밀번호</p><p>가입하기</p>'" })}`, adds, false);
check('an error takes the place of the message while they change', recs("t.innerHTML='<p>담지 못했어요</p>'"), adds, false);

/** A row of a list that another screen shows. It is not a message, so it has to stay. */
const row = (keep: string, items: string[]) => `${keep}<div id="v"><h1>상점</h1><button onclick="go()">열기</button></div><script>go=()=>{v.innerHTML='<h1>목록</h1><ul id="l">${items.map((t) => `<li>${t}</li>`).join('')}</ul><button onclick="setTimeout(()=>l.children[0].remove(),400)">고르기</button>'}</script>`;
const picks = [tap('열기'), see('우산'), tap('고르기'), see('우산'), gone('오류')];
check('a row of a list on another screen goes away', row('', ['우산', '장화', '모자', '컵']), picks, false);
check('the same when half of the page is shared by both screens', row('<nav><p>홈</p><p>주문</p><p>내 정보</p><p>고객 센터</p></nav>', ['우산', '장화']), picks, false);

// Content that was checked and then goes away. Nothing comes up in its place, so nothing else tells about it. On the screen, a comment that was lost looks the same as a job that is done and leaves the list, so that is only noted.
const GOES = 900, HEAD = '<nav><p>홈</p><p>주문 내역</p></nav>', LIKE = `<button onclick="k.textContent='좋아함'">좋아요</button><p id="k"></p>`;
const lost = (name: string, html: string, press: string, text: string, once: 'failed' | 'noted' = 'noted', again = once, more = true) => { for (const twice of more ? [false, true] : [false]) test(`Goes away, ${twice ? again : once}: ${name}${twice ? ', checked again after another tap' : ''}`, async () => {
  await web.show(html, 100).catch(() => undefined);
  const moves = [tap(press), see(text), ...(twice ? [tap('좋아요'), see(text)] : []), gone('오류')], steps = [(a: App) => a.open({ reset: true }), ...moves].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } }));
  const r = await runSteps('시험', steps, { web: { url: web.url } }, web.driver, { timeoutMs: LIMIT, outDir });
  assert.equal(r.status, (twice ? again : once) === 'failed' ? 'failed' : 'passed', JSON.stringify(r));
  if (r.status === 'passed') assert.match(r.notes.join(), /지켜보는 동안 사라짐/);
}); };
const soon = (code: string) => `setTimeout(()=>{${code}},${GOES})`;
const posts = (item: string) => `<h1>글</h1><ul id="c"><li><b>이바다</b><p>첫 댓글</p></li></ul><button onclick="go()">올리기</button>${LIKE}<script>go=()=>{const e=document.createElement('li');e.innerHTML='${item}';c.append(e);${soon('e.remove()')}}</script>`;
lost('a posted comment', posts('<b>김하늘</b><p>고마워요</p><small>방금</small>'), '올리기', '고마워요');
lost('a posted comment of one line', posts('고마워요'), '올리기', '고마워요');
lost('the order, and only the header is left', `${HEAD}<main id="m"><h1>주문하기</h1><p>장화</p><button onclick="go()">주문</button></main>${LIKE}<script>go=()=>{m.innerHTML='<h1>주문했습니다</h1><p>주문 번호 A-1</p><p>장화</p><p>3,000원</p>';${soon("m.innerHTML=''")}}</script>`, '주문', '주문했습니다', 'noted', 'failed');
lost('the order, and nothing at all is left', `<div id="m" style="background:#eee;min-height:100vh"><h1>주문하기</h1><p>장화</p><button onclick="go()">주문</button></div>${LIKE}<script>go=()=>{m.innerHTML='<h1>주문했습니다</h1><p>주문 번호 A-1</p><p>장화</p>';${soon("m.innerHTML='<div></div>';document.querySelectorAll('body>:not(#m)').forEach((e)=>e.remove())")}}</script>`, '주문', '주문했습니다', 'failed');
lost('a row in the list on a new screen', `<div id="m"><h1>주소록</h1><button onclick="go()">추가</button></div>${LIKE}<script>go=()=>{m.innerHTML='<h1>모두 네 명</h1><ul><li id="x">김하늘</li><li>이바다</li><li>박구름</li><li>최나무</li></ul>';${soon('x.remove()')}}</script>`, '추가', '김하늘', 'noted', 'failed');
const cart = (left: string) => `${HEAD}<h1>상점</h1><p>모자</p><button onclick="go()">담기</button>${LIKE}<div id="t"></div><script>go=()=>{t.innerHTML='<h2>장바구니</h2><p>담은 상품: 장화</p><p>합계 3,000원</p>';${soon(`t.innerHTML='${left}'`)}}</script>`;
lost('the cart in the page', cart(''), '담기', '담은 상품: 장화');
lost('what is in the cart, and its title is left', cart('<h2>장바구니</h2>'), '담기', '담은 상품: 장화');
for (const [what, html, row] of [['a table', '<table><tbody id="c"><tr><td>모자</td><td>1,000원</td></tr></tbody></table>', 'tr'], ['a table made of boxes', '<div id="c"><div><p>모자</p><p>1,000원</p></div></div>', 'div']] as const) {
  const cell = row === 'tr' ? 'td' : 'p';
  lost(`a row in ${what}`, `<h1>주문</h1>${html}<button onclick="go()">담기</button>${LIKE}<script>go=()=>{const e=document.createElement('${row}');e.innerHTML='<${cell}>장화</${cell}><${cell}>3,000원</${cell}>';c.append(e);${soon('e.remove()')}}</script>`, '담기', '장화');
}
lost('a job that is done leaves the list', `<h1>작업</h1><ul id="c"><li>사진 옮기는 중</li></ul><button onclick="go()">내보내기</button>${LIKE}<script>go=()=>{const e=document.createElement('li');e.textContent='보고서 만드는 중';c.append(e);${soon('e.remove()')}}</script>`, '내보내기', '보고서 만드는 중');

// Text that goes away by itself in an app that works, although it is a row, stands next to other new lines or has a title. Nothing should be said about it.
const fine = (name: string, html: string, press: string, text: string) => test(`OK, passes without a note: ${name}`, async () => {
  await web.show(html, 100).catch(() => undefined);
  const r = await runSteps('시험', [(a: App) => a.open({ reset: true }), tap(press), see(text), gone('오류')].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: LIMIT, outDir });
  assert.deepEqual([r.status, r.notes], ['passed', []], JSON.stringify(r));
});
const undo = (row: string, rest = '<li>배</li><li>감</li>') => `<h1>장바구니</h1><ul><li id="x">사과 <button onclick="go()">빼기</button></li>${rest}</ul>${LIKE}<script>go=()=>{x.innerHTML='${row}';${soon('x.remove()')}}</script>`;
fine('a row that says "deleted" with an undo button in its place', undo('사과 삭제됨 <button>되돌리기</button>'), '빼기', '사과 삭제됨');
fine('the same with several lines', undo('<p>삭제했습니다</p><p>5초 뒤에 사라집니다</p><button>되돌리기</button>'), '빼기', '삭제했습니다');
fine('the same with the only row of the list', undo('삭제했습니다 <button>되돌리기</button>', ''), '빼기', '삭제했습니다');
/** A box with a message next to other boxes. */
const among = (html: string, rest = '') => `<h1>상점</h1><div id="c">${rest}</div><button onclick="go()">담기</button>${LIKE}<script>go=()=>{const e=document.createElement('div');e.innerHTML='${html}';c.append(e);${soon('e.remove()')}}</script>`;
const TRUCK = '<svg width="20" height="20"><rect width="20" height="20"/></svg>';
fine('a message with a cross to close it', among('담았습니다 <button>×</button>'), '담기', '담았습니다');
fine('a picture and a message next to boxes that look the same', among(`${TRUCK}<span>담았습니다</span>`, `<div>${TRUCK}<span>무료 배송</span></div><div>${TRUCK}<span>바로 도착</span></div>`), '담기', '담았습니다');
lost('a task in a list made of boxes', among('<span>우유 사기</span><button>삭제</button>', '<div><span>빵 사기</span><button>삭제</button></div>'), '담기', '우유 사기');
const dialog = (then: string, wrap = (h: string) => h) => wrap(`<h1>설정</h1><p>이름: 김하늘</p><p>알림: 켜짐</p>${LIKE}<div id="d" role="dialog" style="position:fixed;inset:80px 200px;background:#eee"><h2>이름 바꾸기</h2><p>새 이름</p><input value="이바다"><p id="r"></p><button onclick="go()">저장</button><button>취소</button></div><script>go=()=>{${then};${soon('d.remove()')}}</script>`);
const boxed = (h: string) => `<div style="position:fixed;inset:0;overflow:auto;background:#fff">${h}</div>`;
fine('a dialog says it below the fields and closes', dialog("r.textContent='저장했습니다'"), '저장', '저장했습니다');
fine('a dialog shows only the result and closes', dialog("d.innerHTML='<h2>저장했습니다</h2><p>이바다</p>'"), '저장', '저장했습니다');
fine('a dialog keeps its title, shows the result and closes', dialog("d.innerHTML='<h2>이름 바꾸기</h2><h3>저장했습니다</h3><p>곧 닫힙니다</p>'"), '저장', '저장했습니다');
fine('the same in an app that is drawn in one box as large as the screen', dialog("d.innerHTML='<h2>이름 바꾸기</h2><h3>저장했습니다</h3><p>곧 닫힙니다</p>'", boxed), '저장', '저장했습니다');
lost('a posted comment in an app that is drawn in one box as large as the screen', boxed(posts('<b>김하늘</b><p>고마워요</p>')), '올리기', '고마워요');

// "Save" leads back to the list, and "Saved" goes away there. Most of the lines are new, but the screen did not go away.
const NAMES = `<h1>주소록</h1><ul>${['김하늘', '이바다', '박구름', '최나무', '정하루', '강새벽', '조은별', '윤가람'].map((n) => `<li>${n}</li>`).join('')}</ul>`, CORNER = 'style="position:fixed;right:10px;bottom:10px;background:#fff"';
const next = (html: string, end = 't.remove()', rest = LIKE) => `<div id="v"><h1>새 사람</h1><p>이름을 적으세요</p><button onclick="go()">저장</button></div>${rest}<script>go=()=>{v.innerHTML=${JSON.stringify(html)};setTimeout(()=>{${end}},${SHOWN})}</script>`;
for (const [what, html, text] of [
  ['a floating message', `${NAMES}<div id="t" ${CORNER}>저장했습니다</div>`, '저장했습니다'],
  ['a floating message that is marked as one', `${NAMES}<div id="t" role="status" ${CORNER}>저장했습니다</div>`, '저장했습니다'],
  ['a message above the list', `<p id="t">저장했습니다</p>${NAMES}`, '저장했습니다'],
  ['a message with a button to close it', `<div id="t" role="alert">저장했습니다 <button>닫기</button></div>${NAMES}`, '저장했습니다'],
  ['a line that says welcome', `<p id="t">김하늘님, 환영합니다</p><h1>오늘</h1><p>할 일 3개</p><p>새 소식</p><p>날씨 맑음</p>`, '김하늘님, 환영합니다'],
  ['a hint how to use the new screen', `<h1>사진</h1><p>바다</p><p>산</p><p>하늘</p><p id="t">밀어서 넘겨 보세요</p>`, '밀어서 넘겨 보세요'],
] as const) {
  fine(`${what} on the next screen goes away`, next(html), '저장', text);
  check(`${what} on the next screen goes away after another tap`, next(html), [tap('저장'), see(text), tap('좋아요'), see(text), gone('오류')], true);
}
/** Screens that show no text at all in the end. */
const wordless = (name: string, html: string, text: string, end?: string) => test(`OK, passes: ${name}`, async () => {
  await web.show(next(html, end, ''), 100).catch(() => undefined);
  const r = await runSteps('시험', [(a: App) => a.open({ reset: true }), tap('저장'), see(text), gone('오류')].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: LIMIT, outDir });
  assert.equal(r.status, 'passed', JSON.stringify(r));
});
const FILM = '<div style="position:relative;width:300px;height:200px"><video width="300" height="200"></video><div id="t" style="position:absolute;inset:0"><h1>바다 이야기</h1><button>멈춤</button></div></div>';
wordless('a film hides its title and buttons', FILM, '바다 이야기');
wordless('a film lets its title and buttons fade', FILM, '바다 이야기', 't.style.opacity=0');
wordless('a picture hides its caption', `<img src="/white.gif" width="300" height="200"><p id="t">제주 바다</p>`, '제주 바다');
wordless('a map is drawn after "Loading"', `<p id="t">불러오는 중</p><canvas id="c" width="300" height="200"></canvas>`, '불러오는 중');
// The picture is behind the whole page. An app that has crashed leaves the color of the page, but the picture may be all that there should be.
const BEHIND = [['the page', 'body{background:url(/white.gif)}'], ['the page, set on the root', 'html{background:#eee url(/white.gif)}'], ['the page, drawn with ::before', 'body::before{content:"";position:fixed;inset:0;z-index:-1;background:url(/white.gif)}']] as const;
for (const [what, css] of BEHIND)
  lost(`the message, and only the picture behind ${what} is left`, `<style>${css}</style>${next('<h1>고맙습니다</h1><p>주문 번호 A-1</p>', "v.innerHTML=''", '')}`, '저장', '고맙습니다', 'noted', undefined, false);
// A line has come up on a screen that was there already, and then all of it is gone.
for (const [what, css] of BEHIND)
  lost(`a line under a form, and only the picture behind ${what} is left`, `<style>${css}</style><div id="v"><h1>새 사람</h1><label>이름 <input></label><button onclick="go()">저장</button><p id="o"></p></div><script>go=()=>{o.textContent='저장했습니다';${soon('v.remove()')}}</script>`, '저장', '저장했습니다', 'failed', undefined, false);
for (const css of ['body{background:#def}', 'body{background:linear-gradient(#fdd,#ddf)}', 'body{visibility:hidden;background:url(/white.gif)}#v{visibility:visible}'])
  lost(`the message, and only the color behind the page is left: ${css}`, `<style>${css}</style>${next('<h1>고맙습니다</h1><p>주문 번호 A-1</p>', "v.innerHTML=''", '')}`, '저장', '고맙습니다', 'failed', undefined, false);
wordless('only something that turns is left while the app loads', `<p id="t">저장했습니다</p><div style="width:30px;height:30px;border:3px solid #ccc;border-radius:50%"></div>`, '저장했습니다');
