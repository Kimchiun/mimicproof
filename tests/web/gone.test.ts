import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { StepFailure } from '../../src/core/engine.ts';
import { SCREENS, SHOWN } from './gone-screens.ts';
import { failsWith, lab } from './pages.ts';

// Errors on the screen and lines that were not removed make the test fail, while things that were always there and new messages do not make a working app fail.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const LIMIT = 400;
const page = (s: string[]) => `<h1>연습</h1><button id="go" style="position:relative;z-index:99">누르기</button><p id="k" style="position:relative;z-index:99"></p><div id="z">${s[0]}</div>${s.slice(1).map((h, i) => `<template id="n${i + 1}">${h}</template>`).join('')}
  <script>let i=0;go.onclick=()=>setTimeout(()=>{i++;z.innerHTML=document.getElementById('n'+i).innerHTML;k.textContent='끝 '+'가나다라마'[i-1]},30)</script>`;

for (const m of SCREENS.filter((m) => m.flash === undefined)) test(`${m.want}: ${m.n}`, async () => {
  const app = await web.show(page(m.s), LIMIT);
  for (let i = 1; i < m.s.length; i++) { await app.tap({ id: 'go' }); await app.expect({ visible: { id: 'k' }, text: `끝 ${'가나다라마'[i - 1]}` }); }
  let got = 'pass';
  const before = app.notes.length;
  try {
    for (const v of m.v ?? []) await app.expect({ visible: { text: v } });
    await app.expect({ notVisible: { text: m.x } });
  } catch (e) { if (!(e instanceof StepFailure)) throw e; assert.equal(e.condition, 'matches', e.message); got = 'fail'; }
  app.finish();
  if (got === 'pass' && app.notes.length > before) got = 'note';
  assert.equal(got, m.want, app.notes.join('\n'));
});

for (const [what, html, words, shown] of SHOWN.filter(([what]) => what !== 'placeholder')) test(`${shown ? 'visible' : 'not visible'}: ${what}`, async () => {
  const app = await web.show(html, 250), check = app.expect({ visible: { text: words } });
  if (shown) await check; else await assert.rejects(check, /더 긴 글의 일부임|요소가 화면에 없음/);
});

// The screen in the middle goes away by itself. The first one is cleared before it comes up.
for (const m of SCREENS.filter((m) => m.flash !== undefined)) test(`${m.want}: ${m.n}`, async () => {
  const app = await web.show(`<h1>연습</h1><button id="go">누르기</button><p id="k"></p><div id="z">${m.s[0]}</div><template id="n1">${m.s[1]}</template><template id="n2">${m.s[2]}</template>
    <script>const to=(t)=>{z.innerHTML=t?t.innerHTML:''};go.onclick=()=>{to();setTimeout(()=>{to(n1);k.textContent='끝'},150);setTimeout(()=>to(n2),500)}</script>`, 900);
  await app.tap({ id: 'go' });
  await app.expect({ visible: { id: 'k' }, text: '끝' });
  await app.expect({ notVisible: { text: m.x } });
  app.finish();
  assert.equal(app.notes.length ? 'note' : 'pass', m.want, app.notes.join('\n'));
});

test('A placeholder in an empty field does not count as text on the screen, and the reason is given', async () => {
  const app = await web.show('<input aria-label="q" placeholder="검색어를 입력하세요">', 250);
  await failsWith(app.expect({ visible: { text: '검색어를 입력하세요' } }), 'matches', /빈 칸의 안내 글자라 화면의 글자로 세지 않음: textbox/);
});

test('Tells why the text on the screen looks different', async () => {
  const app = await web.show('<p>Payment Failed</p><button aria-label="Save"><svg width="20" height="20"><rect width="20" height="20"/></svg></button><a href="#">View</a><a href="#">View</a>', 250);
  await failsWith(app.expect({ visible: { text: 'payment failed' } }), 'matches', /대문자와 소문자가 다름: "Payment Failed"/);
  await failsWith(app.expect({ visible: { text: 'Save' } }), 'visible', /button의 이름이고 화면에 보이는 글자가 아님/);
  await failsWith(app.expect({ visible: { role: 'button', name: 'View' }, count: 2 }), 'matches', /개수 기대 2, 실제 0\n.*종류가 다른 요소: link 2/);
});

test('No note is added when the message is checked later', async () => {
  const app = await web.show(page(['<ul><li>사과 <button>삭제</button></li><li>배 <button>삭제</button></li></ul>', '<ul><li>배 <button>삭제</button></li></ul><div>사과<br>장바구니에서 뺐습니다</div>']), LIMIT);
  await app.tap({ id: 'go' });
  await app.expect({ notVisible: { text: '사과' } });
  await app.expect({ visible: { text: '장바구니에서 뺐습니다' } });
  app.finish();
  assert.deepEqual(app.notes, []);
});
