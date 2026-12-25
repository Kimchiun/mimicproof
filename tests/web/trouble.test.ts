import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { lab } from './pages.ts';

// An error that comes up and goes away again by itself, while all checks of the test hold. The test passes, and the result tells about the error.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const E = '저장하지 못했습니다', LIMIT = 1_100;
const page = (does: string, more = '') => `<h1>메모</h1><p id="old">사과</p><button id="go">저장</button><button id="next">다음</button><p id="k"></p><p id="e">${more}</p><script>const up=(t,ms,at=0)=>setTimeout(()=>{e.textContent=t;setTimeout(()=>e.textContent='',ms)},at);go.onclick=()=>{${does}}</script>`;
const saves = async (app: App, gone?: string) => {
  await app.tap({ id: 'go' });
  await app.expect({ visible: { text: '저장했습니다' } });
  if (gone) await app.expect({ notVisible: { text: gone } });
};
const ok = "k.textContent='저장했습니다';";
const TOLD = (text: string) => new RegExp(`뒤에 앱이 "${text}"라고 알림\\. \\d+\\.\\d초 동안 떴다가 사라짐`);

const runs = (name: string, html: string, gone: string | undefined, told: string | undefined, then?: (app: App) => Promise<void>) => test(`${told ? 'told' : 'silent'}: ${name}`, async () => {
  const app = await web.show(html, LIMIT);
  await saves(app, gone);
  await then?.(app);
  app.finish();
  if (told) { assert.equal(app.notes.length, 1, app.notes.join('\n')); assert.match(app.notes[0]!, TOLD(told)); } else assert.deepEqual(app.notes, []);
  assert.deepEqual(app.flaws, []);
});

runs('an error that must not be there, for 0.3s', page(`${ok}up('${E}',300)`), E, E);
runs('an error that must not be there, for 0.8s, a little later', page(`${ok}up('${E}',800,150)`), E, E);
runs('the app says that it could not save, and the test looks for another text', page(`${ok}up('${E}',400)`), '사과나무', E);
runs('an error with a close button', page(`${ok}e.innerHTML='${E} <button>×</button>';setTimeout(()=>e.innerHTML='',400)`), E, `${E} ×`);
runs('an error that has nothing to do with saving, if the test names it', page(`${ok}up('연결 오류',400)`), '연결 오류', '연결 오류');
runs('the connection failed, and the test looks for another text', page(`${ok}up('연결 오류',400)`), '사과나무', '연결 오류');
runs('English, "Could not save"', page(`${ok}up('Could not save',400)`), 'Could not save', 'Could not save');
runs('the earlier error is cleared and comes up again', page(`${ok}e.textContent='';up('${E}',400,200)`, E), E, E);
runs('the next tap comes after the error has gone', page(`${ok}up('${E}',300)`), E, E, (app) => app.tap({ id: 'next' }));

runs('no error', page(ok), E, undefined);
runs('the earlier error goes away', page(`${ok}e.textContent=''`, E), E, undefined);
runs('"Loading", although the test says that it must not be there', page(`${ok}up('불러오는 중',400)`), '불러오는 중', undefined);
runs('"No results" before the data comes', page(`${ok}up('검색 결과가 없습니다',400)`), '검색 결과가 없습니다', undefined);
runs('a message that something was deleted', page(`${ok}old.remove();up('사과를 삭제했습니다',400)`), '사과', undefined);
runs('another error that the test does not name, and that is not about the work itself', page(`${ok}up('잘못된 형식입니다',400)`), '사과나무', undefined);
runs('text only for screen readers', page(`${ok}up('${E}',400)`).replace('<p id="e"', '<p id="e" style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"'), E, undefined);

test('silent: the test has checked the message itself', async () => {
  const app = await web.show(page(`up('${E}',500)`), LIMIT);
  await app.tap({ id: 'go' });
  await app.expect({ visible: { text: E } });
  await app.expect({ notVisible: { text: E } });
  app.finish();
  assert.deepEqual(app.notes.filter((n) => TOLD(E).test(n)), []);
});

// Apps check what is typed while it is typed.
const form = (does: string) => `<button id="go">가입</button><div id="f" hidden><label>이메일 <input id="m"></label><p id="e"></p><button id="next">다음</button></div><script>const up=(t,ms,at=0)=>setTimeout(()=>{e.textContent=t;setTimeout(()=>e.textContent='',ms)},at);go.onclick=()=>{f.hidden=false};m.oninput=()=>{${does}}</script>`;
for (const [name, does, gone, told] of [
  ['a hint about the format while the text is typed', "up('이메일 형식이 잘못되었습니다',300)", '이메일 형식이 잘못되었습니다', undefined],
  ['the app saves while the text is typed, and could not', `up('${E}',300,100)`, '이메일 형식이 잘못되었습니다', E],
] as const) test(`${told ? 'told' : 'silent'}: ${name}`, async () => {
  const app = await web.show(form(does), LIMIT);
  await app.tap({ id: 'go' });
  await app.type({ id: 'm' }, 'kim@example.com');
  await app.expect({ visible: { id: 'next' } });
  await app.expect({ notVisible: { text: gone } });
  app.finish();
  assert.equal(app.notes.length, told ? 1 : 0, app.notes.join('\n'));
  if (told) assert.match(app.notes[0]!, /^"입력[^"]*m" 뒤에 앱이 "저장하지 못했습니다"라고 알림/);
});

test('told: Enter sends the form, and the message is put down to Enter and told once', async () => {
  const app = await web.show(form('').replace('</script>', `;m.onkeydown=(x)=>{if(x.key==='Enter')up('${E}',300,100)}</script>`), LIMIT);
  await app.tap({ id: 'go' });
  await app.type({ id: 'm' }, 'kim@example.com');
  await app.press('enter');
  await app.expect({ visible: { id: 'next' } });
  await app.expect({ notVisible: { text: E } });
  await app.tap({ id: 'next' });
  app.finish();
  // Nothing that the test checks after Enter shows that it worked. That is told first: if a test could confirm nothing, the first note says why.
  const told = app.notes.filter((n) => TOLD(E).test(n));
  assert.equal(told.length, 1, app.notes.join('\n'));
  assert.deepEqual([app.notes.length, app.notes.at(-1)], [2, told[0]], app.notes.join('\n'));
  assert.match(told[0]!, /^"[^"]*enter[^"]*" 뒤에 앱이 "저장하지 못했습니다"라고 알림/i);
});

// Most messages stay for three seconds or more, and a test goes on long before that. A message that is still there must not be told less than one that has gone.
const UP = new RegExp(`뒤에 앱이 "${E}"라고 알림\\. 떠 있는 채로`);
const toast = (inner: string) => `const d=document.createElement('div');d.style='position:fixed;bottom:9px;left:9px;background:#fff';d.innerHTML=\`${inner}\`;document.body.append(d);`;
for (const [name, html, then, told] of [
  ['an error above the page, and the test ends', page(ok + toast(E)), undefined, true],
  ['an error above the page, and the test goes on', page(ok + toast(E)), (app: App) => app.tap({ id: 'next' }), true],
  ['an error with a button in a small window without a role', page(ok + toast(`<p>${E}</p><button>확인</button>`)), undefined, true],
  ['an error that the app marks as an alert', page(`${ok}e.setAttribute('role','alert');e.textContent='${E}'`), undefined, true],
  ['a hint in the page about what cannot be changed', page(`${ok}e.textContent='아이디는 변경할 수 없습니다'`), undefined, false],
  ['the same hint in a form that floats', page(ok + toast('<h2>내 정보</h2><p>아이디는 변경할 수 없습니다</p><label>이름 <input></label>')), undefined, false],
] as const) test(`${told ? 'told' : 'silent'}: still there: ${name}`, async () => {
  const app = await web.show(html, LIMIT);
  await app.tap({ id: 'go' });
  await app.expect({ visible: { text: '저장했습니다' } });
  await then?.(app);
  app.finish();
  assert.equal(app.notes.filter((n) => UP.test(n)).length, told ? 1 : 0, app.notes.join('\n'));
  if (!told) assert.deepEqual(app.notes, []);
});

runs('it will not be possible later on, but nothing went wrong', page(`${ok}up('접수한 뒤에는 변경할 수 없습니다',400)`), '사과나무', undefined);
runs('the same in English', page(`${ok}up('It cannot be changed after you order',400)`), '사과나무', undefined);
for (const [name, states, told] of [
  ['not saved yet, and then it is saved', ['저장 안 됨', '저장 중', '모두 저장됨'], false],
  ['it could not save, tries again and saves', [E, '저장 중', '모두 저장됨'], false],
  ['it could not save, and then says nothing about it', [E, '메모'], true],
] as const) runs(name, page(`${ok}e.textContent='${states[0]}';${states.slice(1).map((t, i) => `setTimeout(()=>e.textContent='${t}',${(i + 1) * 300})`).join(';')}`), '사과나무', told ? states[0] : undefined);

// Apps ask before they do something that cannot be undone, and the test taps the answer while the question is up.
const asks = (html: string, yes: string) => page(`${toast(`${html}<button id="yes">${yes}</button><button>취소</button>`)}d.setAttribute('role','dialog');yes.onclick=()=>{d.remove();${ok}}`);
for (const [html, yes, told] of [
  ['<p>제출 후 수정할 수 없습니다. 제출하시겠습니까?</p>', '제출', undefined],
  ['<h2>제출하시겠습니까?</h2><p>제출하면 수정할 수 없습니다.</p>', '제출', undefined],
  ['<p>이 이름은 나중에 변경할 수 없습니다</p>', '만들기', undefined],
  ['<p>The name cannot be changed.</p>', 'Create', undefined],
  ['<p>변경 사항이 저장되지 않았습니다. 나가시겠습니까?</p>', '나가기', undefined],
  ['<p>변경 사항이 저장되지 않았습니다.</p><p>나가시겠습니까?</p>', '나가기', undefined],
  ['<p>Your changes were not saved. Leave anyway?</p>', 'Leave', undefined],
  [`<h2>오류</h2><p>${E}</p>`, '다시 시도', E],
  [`<p>${E}. 그래도 나가시겠습니까?</p>`, '나가기', `${E}. 그래도 나가시겠습니까\\?`],
  ['<p>비밀번호를 변경할 수 없습니다</p>', '확인', '비밀번호를 변경할 수 없습니다'],
  ['<p>오프라인 동안에는 저장할 수 없습니다</p>', '확인', '오프라인 동안에는 저장할 수 없습니다'],
  ['<p>You cannot save while you are offline</p>', 'OK', 'You cannot save while you are offline'],
] as const) test(`${told ? 'told' : 'silent'}: the test taps a button in a window: ${html}`, async () => {
  const app = await web.show(asks(html, yes), LIMIT);
  await app.tap({ id: 'go' });
  await app.tap({ id: 'yes' });
  await app.expect({ visible: { text: '저장했습니다' } });
  app.finish();
  if (told) { assert.equal(app.notes.length, 1, app.notes.join('\n')); assert.match(app.notes[0]!, new RegExp(`뒤에 앱이 "${told}"라고 알림\\. 떠 있는 채로`)); } else assert.deepEqual(app.notes, []);
});

test('told: it could not save, tried again, and could not save again', async () => {
  const states = ['저장 중', E].map((t, i) => `setTimeout(()=>d.textContent='${t}',${(i + 1) * 250})`).join(';');
  const app = await web.show(page(`${ok}${toast(E)}${states};setTimeout(()=>old.textContent='배',800)`), 3_000);
  await app.tap({ id: 'go' });
  await app.expect({ visible: { text: '배' } });
  app.finish();
  assert.equal(app.notes.filter((n) => UP.test(n)).length, 1, app.notes.join('\n'));
});
