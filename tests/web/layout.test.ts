import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Checks that normal screens are not taken for failures, and that we wait until the screen is done.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const rows = (n: number) => Array.from({ length: n }, (_, i) => `<p><button onclick="S.hit=${i}">버튼 ${i}</button></p>`).join('');
for (const [what, html, name] of [
  ['a bar fixed at the bottom', `<div style="height:3000px"></div><button style="position:absolute;top:740px" onclick="S.hit=20">버튼 20</button><div style="position:fixed;left:0;right:0;bottom:0;height:120px;background:#eee">쿠키 안내</div>`, '버튼 20'],
  ['an inner scroll box', `<div style="height:200px;overflow:auto">${rows(12)}</div>`, '버튼 10'],
] as const) test(`Moves a covered button to where it can be seen, then taps it: ${what}`, async () => {
  const app = await web.show(html);
  await app.tap({ text: name });
  assert.equal(await web.inPage('S.hit'), Number(name.split(' ')[1]));
});

test('Taps a link split over two lines', async () => {
  const app = await web.show('<div style="width:260px;font-size:20px">가나다라마바사아자차카 <a href="#x">개인정보 처리</a></div>');
  await app.tap({ text: '개인정보 처리' });
  assert.equal(await web.inPage('location.hash'), '#x');
});

test('The screen is not settled while the app waits for the server', async () => {
  const app = await web.show(`<button onclick="fetch('/slow').then(()=>{err.hidden=false})">결제</button><p id="err" hidden>결제에 실패했습니다</p>`);
  await app.tap({ text: '결제' });
  await failsWith(app.expect({ notVisible: { text: '결제에 실패했습니다' } }), 'matches');
  const steps = await web.show(`<h1 id="h">1단계</h1><button onclick="const at=h.textContent;(S.sent??=[]).push(at);fetch('/slow').then(()=>{h.textContent=parseInt(at)+1+'단계'})">다음</button>`);
  await steps.tap({ text: '다음' });
  await steps.tap({ text: '다음' });
  assert.deepEqual(await web.inPage('S.sent'), ['1단계', '2단계']);
});

test('An icon that never stops spinning does not slow down every action', async () => {
  const app = await web.show(`<style>@keyframes r{to{transform:rotate(1turn)}}</style><i style="display:inline-block;width:20px;height:20px;animation:r 1s infinite linear">*</i><button onclick="S.n=(S.n??0)+1">담기</button>
    <button id="run" style="animation:s 1s infinite alternate linear">도망</button><style>@keyframes s{to{transform:translateX(500px)}}</style>`);
  const t = performance.now();
  for (let i = 0; i < 3; i++) await app.tap({ text: '담기' });
  assert.equal(await web.inPage('S.n'), 3);
  const spent = performance.now() - t - app.againMs;
  assert.ok(spent < 1_000, `${Math.round(spent)}ms`);
  await failsWith(app.tap({ id: 'run' }), 'stable');
});

test('Also scrolls to the end of a list that grows later', async () => {
  const app = await web.show(`<div id="l">${rows(40)}</div><script>let n=40;new IntersectionObserver((e)=>{if(e[0].isIntersecting&&n<100)setTimeout(()=>{for(let i=0;i<20;i++,n++)l.insertAdjacentHTML('beforeend','<p>항목 '+n+'</p>')},300)}).observe(document.body.appendChild(document.createElement('hr')))</script>`, 5_000);
  await app.scrollTo({ text: '항목 95' });
});

test('Scrolling ends within the time limit even on a screen that never stops changing', async () => {
  const app = await web.show(`<p id="t"></p><script>(function f(){t.textContent=performance.now();requestAnimationFrame(f)})()</script>`, 500);
  const t = performance.now();
  await failsWith(app.scrollTo({ text: '없는 것' }), 'exists');
  assert.ok(performance.now() - t < 4_000);
});

test('Reports areas it cannot read, new windows and dialogs instead of hiding them', async () => {
  const app = await web.show(`<iframe src="/frame"></iframe><button onclick="S.ok=confirm('정말 지울까요?')">삭제</button><button onclick="window.open('/frame')">새 창</button>`, 400);
  await failsWith(app.tap({ text: '카드 결제' }), 'exists', /iframe/);
  await app.tap({ text: '삭제' });
  await app.dialog({ answer: 'dismiss' });
  await app.tap({ text: '새 창' });
  await app.expect({ visible: { text: '삭제' } });
  const said = web.driver.events().map((e) => e.message).join('\n');
  assert.match(said, /정말 지울까요\?/);
  assert.match(said, /새 창/);
});

test('An address that was slow once is waited for again in the next test', { timeout: 30_000 }, async () => {
  const page = `<button onclick="fetch('/wait').then(()=>{err.hidden=false})">결제</button><p id="err" hidden>결제에 실패했습니다</p>`;
  for (const ms of [2_600, 300]) {
    web.wait = ms;
    const app = await web.show(page);
    await app.tap({ text: '결제' });
    if (ms < 2_000) await failsWith(app.expect({ notVisible: { text: '결제에 실패했습니다' } }), 'matches');
  }
});

test('Also within one test, an address that was slow once is waited for again after it answers', { timeout: 30_000 }, async () => {
  web.wait = 2_600;
  const app = await web.show(`<button onclick="fetch('/wait').then(()=>{n.textContent=+n.textContent+1})">결제</button><p id="n">0</p>`);
  await app.tap({ text: '결제' });
  await app.expect({ visible: { id: 'n' }, text: '1' });
  web.wait = 300;
  await app.tap({ text: '결제' });
  await failsWith(app.expect({ notVisible: { id: 'n', text: '2' } }), 'matches');
});
