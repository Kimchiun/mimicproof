import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { failsWith, lab } from './pages.ts';

// Shapes that real apps have and that made tests fail, or say too much, on an app that works.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });
const run = (moves: ((a: App) => Promise<unknown>)[]) => runSteps('시험', [(a: App) => a.open({ reset: true }), ...moves].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: 1_500, outDir });

const OUT = '<p id="o"></p>', none = 'style="pointer-events:none"';
for (const [what, html] of [
  ['the text of a button takes no touches itself', `<button onclick="o.textContent='열림'" style="padding:8px 60px"><span ${none}>초록</span></button>`],
  ['the same with a dot before the text', `<button onclick="o.textContent='열림'" style="display:flex;padding:8px 60px"><span ${none}><div style="display:flex;gap:8px"><i style="width:14px;height:14px;background:green"></i>초록</div></span></button>`],
  ['a box that only looks like a button', `<div onclick="o.textContent='열림'" style="cursor:pointer;padding:8px"><span ${none}>초록</span></div>`],
] as const) test(`Taps the button around the text: ${what}`, async () => {
  const app = await web.show(html + OUT);
  await app.tap({ text: '초록' });
  await app.expect({ visible: { text: '열림' } });
});

test('A button that takes no touches itself is not tapped through the card around it', async () => {
  const app = await web.show(`<div onclick="o.textContent='열림'" style="cursor:pointer;padding:20px"><button ${none}>초록</button></div>${OUT}`);
  await failsWith(app.tap({ text: '초록' }), 'receives-touch');
});

const WINDOW = (text: string, more = '') => `<div style="position:fixed;left:100px;top:100px;width:400px;height:200px;background:#fff"><p style="margin:60px 40px">시작 날짜</p></div><div style="position:fixed;left:80px;top:60px;width:460px;height:320px;background:#eee"><h2>일정 고치기</h2><button onclick="o.textContent='열림'" style="margin:150px 20px 0">${text}</button><p id="o"></p>${more}</div>`;
test('Leaves out the same text that the window on top hides completely', async () => {
  const app = await web.show(WINDOW('시작 날짜'));
  await app.expect({ visible: { text: '시작 날짜' } });
  await app.tap({ text: '시작 날짜' });
  await app.expect({ visible: { text: '열림' } });
});

test('The same text twice in the window on top is still more than one', async () => {
  const app = await web.show(WINDOW('시작 날짜', '<p>시작 날짜</p>'));
  await failsWith(app.tap({ text: '시작 날짜' }), 'unique');
  await failsWith(app.expect({ visible: { text: '시작 날짜' } }), 'unique');
});

test('A message that lies over one of two buttons does not make the other one the right one', async () => {
  const app = await web.show(`<p>사과 <button onclick="o.textContent='사과'">삭제</button></p><p style="margin-top:80px">배 <button onclick="o.textContent='배'">삭제</button></p>${OUT}<div style="position:fixed;left:0;top:0;width:300px;height:60px;background:#fff">담았습니다</div>`);
  await failsWith(app.tap({ text: '삭제' }), 'unique');
  assert.equal(await web.inPage('o.textContent'), '');
});

test('What Chrome says about the unload event is not an error of the app, and what the app says is', async () => {
  const app = await web.show(`<button onclick="console.error('저장 실패');o.textContent='저장했습니다'">저장</button>${OUT}<script>addEventListener('unload',()=>{})</script>`);
  await app.tap({ text: '저장' });
  await app.expect({ visible: { text: '저장했습니다' } });
  assert.deepEqual(web.driver.events().filter((e) => e.level === 'error').map((e) => e.message), ['저장 실패']);
});

const RENAME = (keep: string) => `<h1 id="t"></h1><p id="s"></p><button onclick="localStorage.t='글 33 고침';draw()">저장</button><script>draw=()=>{t.textContent=localStorage.t??'글 33';s.textContent=${keep}};draw()</script>`;
const renamed = [(a: App) => a.tap({ text: '저장' }), (a: App) => a.expect({ visible: { text: '글 33 고침' } }), (a: App) => a.open(), (a: App) => a.expect({ visible: { text: '글 33 고침' } }), (a: App) => a.expect({ notVisible: { text: '글 33' } })];
test('Has nothing to say about the old name inside the new one, which was checked too, also after opening the app again', async () => {
  await web.show(RENAME("''"));
  const r = await run(renamed);
  assert.deepEqual([r.status, r.notes], ['passed', []], JSON.stringify(r));
});

test('Still says that the old name is part of another line', async () => {
  await web.show(RENAME("localStorage.t?'최근에 연 글: 글 33 (어제)':''"));
  assert.match((await run(renamed)).notes.join(), /최근에 연 글/);
});

const SAYS = "onclick=\"o.textContent+=event.target.tagName+' '+(event.offsetY<30?'첫 줄':'다른 줄')\"";
for (const [what, html, line, said] of [
  ['a line that ends with br', `<div ${SAYS} style="font:20px/30px sans-serif">빵 사기<br>한 덩이<br>내일까지</div>`, '빵 사기', 'DIV 첫 줄'],
  ['another line of the same text', `<div ${SAYS} style="font:20px/30px sans-serif">빵 사기<br>한 덩이<br>내일까지</div>`, '내일까지', 'DIV 다른 줄'],
  ['a line that ends with a line break in the text', `<div ${SAYS} style="font:20px/30px sans-serif;white-space:pre-wrap">우유 사기\n두 병\n오늘까지</div>`, '우유 사기', 'DIV 첫 줄'],
  ['text next to a button that fills the middle of the row', `<ul><li ${SAYS} style="font:20px/30px sans-serif">바나나 <button style="width:800px">빼기</button></li></ul>`, '바나나', 'LI 첫 줄'],
] as const) test(`Taps where that line is drawn: ${what}`, async () => {
  const app = await web.show(html + OUT);
  await app.expect({ visible: { text: line } });
  await app.tap({ text: line });
  assert.equal(await web.inPage('o.textContent'), said);
});

test('Does not tap somewhere else in the element when the line is covered', async () => {
  const app = await web.show(`<div ${SAYS} style="font:20px/30px sans-serif">빵 사기<br>한 덩이<br>내일까지</div>${OUT}<div style="position:absolute;left:0;top:0;width:100%;height:36px;background:#eee"></div>`);
  await failsWith(app.tap({ text: '빵 사기' }), 'receives-touch');
  assert.equal(await web.inPage('o.textContent'), '');
});

test('Also says so when a line break lies between the words', async () => {
  await web.show('<h1>목록</h1><p>최근에 연 글<br>33 (어제)</p>');
  assert.match((await run([(a) => a.expect({ visible: { text: '목록' } }), (a) => a.expect({ notVisible: { text: '글 33' } })])).notes.join(), /최근에 연 글 33/);
});

for (const [what, html] of [
  ['after a heading', '<div><h2>제목</h2>접수됨</div>'], ['right in the page', '<h1>제목</h1>접수됨'], ['before a paragraph', '접수됨<p>다른 글</p>'], ['between two paragraphs', '<div><p>하나</p>접수됨<p>둘</p></div>'],
  ['in a list item with a list inside', '<ul><li>접수됨<ul><li>안쪽</li></ul></li></ul>'], ['next to a label in a flex row', '<div style="display:flex"><b>상태</b>접수됨</div>'],
] as const) test(`Finds and taps text without an element of its own: ${what}`, async () => {
  const app = await web.show(`<div onclick="o.textContent=event.target.tagName">${html}</div>${OUT}`);
  await app.expect({ visible: { text: '접수됨' } });
  await app.tap({ text: '접수됨' });
  assert.notEqual(await web.inPage('o.textContent'), '');
  await failsWith(app.expect({ notVisible: { text: '접수됨' } }), 'matches');
});

test('Text that is only the start of a sentence is still not found', async () => {
  const app = await web.show('<div>접수됨 <b>오늘</b></div>');
  await failsWith(app.expect({ visible: { text: '접수됨' } }), 'matches');
});

test('Taps a link whose ::before lies over its own text', async () => {
  const app = await web.show(`<style>li{position:relative}a::before{position:absolute;inset:0;content:""}</style><ul><li><a href="#t" onclick="o.textContent='열림'"><span>표 찾기</span></a></li></ul>${OUT}`);
  await app.tap({ text: '표 찾기' });
  await app.expect({ visible: { text: '열림' } });
});

test('A button inside a link that is off is not tapped as the link', async () => {
  const app = await web.show(`<a href="#t" onclick="o.textContent='열림'" style="display:block;padding:20px"><button ${none}><span>담기</span></button></a>${OUT}`);
  await failsWith(app.tap({ text: '담기' }), 'receives-touch');
});

test('Refuses to look for empty text, which would always be gone', async () => {
  const app = await web.show('<div id="full">2</div><div id="empty" style="border:1px solid;height:20px"></div>');
  for (const e of [{ notVisible: { text: '' } }, { notVisible: { id: 'full', text: ' ' } }, { visible: { text: '' } }]) await assert.rejects(app.expect(e), /비어 있습니다/);
  await app.expect({ visible: { id: 'empty' }, text: '' });
  await failsWith(app.expect({ visible: { id: 'full' }, text: '' }), 'matches');
  await failsWith(app.expect({ notVisible: { id: 'full' } }), 'matches');
  // An element without text takes up no space, so it is not visible any more. This is the first thing that the message suggests.
  const bare = await web.show('<p>합계</p><p id="total"></p>');
  await bare.expect({ notVisible: { id: 'total' } });
});

for (const [what, fade] of [
  ['with a transition', "t.style.transition='opacity .5s';t.style.opacity=0;setTimeout(()=>t.remove(),500)"],
  ['by a script', "(from=>{(function f(){const a=1-(performance.now()-from)/500;if(a<=0)return t.remove();t.style.opacity=a;requestAnimationFrame(f)})()})(performance.now())"],
] as const) test(`Text that is fading out does not count as visible: ${what}`, async () => {
  const app = await web.show(`<button onclick="setTimeout(()=>{${fade};o.textContent='받았어요'},700)">보내기</button><p id="t">미나</p>${OUT}`);
  await app.tap({ text: '보내기' });
  await app.expect({ visible: { text: '받았어요' } });
  await failsWith(app.expect({ visible: { text: '미나' } }), 'exists');
});

// Messages that one animation shows and hides again. The check has to look while the message is there, not when the animation is over.
for (const [what, css, animation] of [
  ['stays for two seconds and fades out', 'to{opacity:0}', '1s 2s forwards'], ['stays for half a second and fades out', 'to{opacity:0}', '.5s .5s forwards'], ['fades out in the second half', '50%{opacity:1}to{opacity:0}', '4s forwards'],
  ['fades in, stays and fades out', '0%,100%{opacity:0}15%,85%{opacity:1}', '2s forwards'], ['fades out slowly from the start', 'to{opacity:0}', '3s forwards'], ['has its first look set before the animation begins', 'to{opacity:0}', '1s 2s both'],
  ['stays for two seconds and slides out', 'to{transform:translateX(200vw)}', '.5s 2s forwards'], ['slides in, stays and slides out', '0%,100%{transform:translateY(-300px)}15%,85%{transform:none}', '2s forwards'],
] as const) test(`A message counts as visible that ${what}`, async () => {
  const app = await web.show(`<style>@keyframes o{${css}}</style><button onclick="t.innerHTML='<p style=&quot;animation:o ${animation}&quot;>담았습니다</p>'">담기</button><div id="t"></div>`, 3_000);
  await app.tap({ text: '담기' });
  await app.expect({ visible: { text: '담았습니다' } });
});
for (const [what, css, js] of [
  ['fades in after a second', '@keyframes i{to{opacity:1}}.e{opacity:0;animation:i .3s 1.2s forwards}', "t.innerHTML='<p>담았습니다</p><p class=e>오류가 났습니다</p>'"],
  ['comes up when a bar has run', '@keyframes w{from{width:0}to{width:300px}}.e{height:8px;background:#36c;animation:w 1.5s forwards}', "t.innerHTML='<p>담았습니다</p><div class=e></div>';t.lastChild.onanimationend=()=>t.append('오류가 났습니다')"],
] as const) test(`Bug, fails: an error ${what}`, async () => {
  const app = await web.show(`<style>${css}</style><button onclick="${js}">담기</button><div id="t"></div>`, 3_000);
  await app.tap({ text: '담기' });
  await app.expect({ visible: { text: '담았습니다' } });
  await assert.rejects(app.expect({ notVisible: { text: '오류가 났습니다' } }));
});
test('Does not tap one of two lines of a text that are the same', async () => {
  const app = await web.show(`<div ${SAYS}>사과<br>배<br>사과</div>${OUT}`, 500);
  await assert.rejects(app.tap({ text: '사과' }), /한 글에 같은 줄이 2번 있음/);
  await app.tap({ text: '배' });
});
test('Text that fades in, is always a little see-through, or blinks for ever counts as visible', async () => {
  const app = await web.show(`<style>@keyframes b{50%{opacity:.3}}</style><p style="opacity:.6">흐린 글</p><p style="animation:b 3s infinite">깜빡임</p><p id="t" style="opacity:0;transition:opacity .4s">새 글</p><button onclick="t.style.opacity=1">보이기</button>`, 1_500);
  await app.expect({ visible: { text: '흐린 글' } });
  await app.expect({ visible: { text: '깜빡임' } });
  await app.tap({ text: '보이기' });
  await app.expect({ visible: { text: '새 글' } });
});

for (const [what, html] of [
  ['a picture with a name', '<button><span role="img" aria-label="고치기" style="display:inline-block;width:20px;height:20px;background:#ccc"></span></button>'],
  ['a text with another name', '<button>담기 <span aria-label="3개">3</span></button>'],
] as const) test(`The name of a button is made of the names inside it: ${what}`, async () => {
  const app = await web.show(html);
  await app.expect({ visible: { role: 'button', name: what.startsWith('a picture') ? '고치기' : '담기 3개' } });
  if (!what.startsWith('a picture')) await app.expect({ visible: { role: 'button', name: '담기 3' } });
});

const TICK = 'from=performance.now();(function f(){const l=1-(performance.now()-from)/4000;if(l<=0)return;b.style.width=l*100+"%";requestAnimationFrame(f)})()';
for (const [what, bar, start] of [
  ['drawn by a script', '<div id="b" style="height:3px;background:green"></div>', TICK],
  ['an animation', '<style>@keyframes s{to{width:0}}.on{animation:s 4s linear forwards}</style><div id="b" style="height:3px;background:green"></div>', "b.className='on'"],
  ['an animation of ::after', '<style>@keyframes s{to{width:0}}#b.on::after{content:"";display:block;height:3px;width:200px;background:green;animation:s 4s linear forwards}</style><div id="b"></div>', "b.className='on'"],
] as const) test(`Does not wait for the bar that shows how long a message stays: ${what}`, async () => {
  await web.show(`<button onclick='t.hidden=false;${start.replace(/'/g, '&#39;')}'>저장</button><div id="t" hidden style="position:fixed;right:16px;bottom:16px;width:240px">저장했습니다${bar}</div>`);
  const r = await run([(a) => a.tap({ text: '저장' }), (a) => a.expect({ visible: { text: '저장했습니다' } })]);
  assert.deepEqual([r.status, r.notes], ['passed', []], JSON.stringify(r));
  assert.ok(r.steps[1]!.ms < 1_500, `${r.steps[1]!.ms}ms`);
});

test('Still says so when words keep changing', async () => {
  await web.show(`<button onclick="(function f(){o.textContent=Math.random();requestAnimationFrame(f)})()">시작</button>${OUT}<p>글</p>`);
  assert.match((await run([(a) => a.tap({ text: '시작' }), (a) => a.expect({ visible: { text: '글' } })])).notes.join(), /계속/);
});

test('Does not say that no text has changed when the text that was checked went away again', async () => {
  const app = await web.show('<ul id="l"><li>첫 댓글</li></ul><button onclick="const e=document.createElement(`li`);e.textContent=`새 댓글`;l.append(e);setTimeout(()=>e.remove(),700)">올리기</button>');
  await app.tap({ text: '올리기' });
  await app.expect({ visible: { text: '새 댓글' } });
  await new Promise((r) => setTimeout(r, 900));
  await assert.rejects(app.expect({ visible: { text: '새 댓글' } }), (e: Error) => !/마지막으로 누른/.test(e.message));
});

test('Requests that do not finish are one note, however many there are', async () => {
  await web.show('<button onclick="for(let i=0;i<8;i++)fetch(`/never${i}`)">받기</button><p>글</p>', 0);
  const r = await run([(a) => a.tap({ text: '받기' }), (a) => a.expect({ visible: { text: '글' } })]);
  assert.equal(r.notes.filter((n) => /끝나지 않은 요청이 8개 .*외 5개$/.test(n)).length, 1, r.notes.join('\n'));
  assert.equal(r.notes.filter((n) => /끝나지 않은 요청/.test(n)).length, 1);
});
