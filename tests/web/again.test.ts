import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Tapping the same button again waits until the earlier work has finished, so that nothing is submitted twice.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

/** A screen that records the current step in S.sent at every tap and moves on to the next step when how is done. */
const wizard = (how: string, onStart = '', onEnd = '') => `<h1 id="h">1단계</h1><p id="m"></p><button id="b" data-testid="next">다음</button><script>
  const wait=(ms)=>new Promise((r)=>setTimeout(r,ms));
  b.onclick=async()=>{const at=parseInt(h.textContent);(S.sent??=[]).push(at);${onStart};${how};${onEnd};h.textContent=(at+1)+'단계'}</script>`;
const POLLS = "await fetch('/quick',{method:'POST'});for(let i=0;i<4;i++){await wait(500);await fetch('/slow')}";

for (const [what, html] of [
  ['the answer takes 2.6 seconds', wizard("await fetch('/wait')")],
  ['a "processing" message appears right after the tap', wizard("await fetch('/wait')", "m.textContent='처리 중입니다'", "m.textContent=''")],
  ['the name changes to "processing" when tapped', wizard("await fetch('/wait')", "b.textContent='처리 중'", "b.textContent='다음'")],
  ['the request is accepted at once, then the app asks every 0.5 seconds whether it is done', wizard(POLLS)],
  ['a "processing" message shows while the app keeps asking', wizard(POLLS, "m.textContent='처리 중입니다'", "m.textContent=''")],
] as const) test(`Repeated taps on the same button submit each step only once: ${what}`, { timeout: 40_000 }, async () => {
  web.wait = 2_600;
  const app = await web.show(html, 4_000);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
  assert.ok(app.againMs > 1_000);
});

test('Does not tap again when the answer never comes, and tells what it is waiting for', async () => {
  const app = await web.show(wizard("await fetch('/never')"), 2_500);
  await app.tap({ text: '다음' });
  await failsWith(app.tap({ text: '다음' }), 'finished', /앞서 "탭: 다음" 단계에서 보낸 요청에 아직 답이 없음: GET http:\/\/127\.0\.0\.1:\d+\/never/);
  assert.deepEqual(await web.inPage('S.sent'), [1]);
});

test('Watches a button that sends nothing for only 1 second in case it sends late, and does not wait for other buttons', async () => {
  const app = await web.show(`<b data-testid="n" id="n">0</b><button onclick="n.textContent=+n.textContent+1">더하기</button><button onclick="fetch('/quick')">저장</button><button onclick="fetch('/quick')">취소</button>
    <script>setInterval(()=>fetch('/quick?state'),150)</script>`, 5_000);
  await new Promise((r) => setTimeout(r, 800));
  const start = performance.now();
  for (let i = 0; i < 4; i++) await app.tap({ text: '더하기' });
  await app.expect({ visible: { id: 'n' }, text: '4' });
  assert.ok(performance.now() - start < 5_000 && app.againMs > 2_000 && app.againMs < 3_300, `${Math.round(performance.now() - start)}ms, ${app.againMs}`);
  const { againMs } = app, next = performance.now();
  await app.tap({ text: '저장' });
  await app.tap({ text: '취소' });
  assert.ok(performance.now() - next < 1_500, `${Math.round(performance.now() - next)}ms`);
  assert.equal(app.againMs, againMs);
});

test('Does not submit twice even when the request goes out 0.6 seconds after the tap', async () => {
  const app = await web.show(wizard("await wait(600);await fetch('/slow')"), 2_500);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});

for (const [what, html, notes] of [
  ['the new page opens a connection that waits for news', wizard("await wait(50)", '', "fetch('/never').catch(()=>0)"), 1],
  ['every request opens a connection that waits for an answer', wizard("await fetch('/quick',{method:'POST'});fetch('/never').catch(()=>0)"), 1],
  ['the answer arrives line by line', wizard("await fetch('/lines',{method:'POST'})"), 0],
] as const) test(`The same button can be tapped again while a connection never ends: ${what}`, async () => {
  const app = await web.show(html, 1_500);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
  const told = app.notes.filter((n) => !/2초 안에 끝나지 않은 요청이 있어/.test(n));
  assert.equal(told.length, notes, app.notes.join());
  if (notes) assert.match(told[0]!, /연 요청이 아직 열려 있는 채로 다시 눌렀음: GET .*\/never/);
});

test('A button that only loads files for the screen or a new page is not watched until the time limit, but a request sent after a file arrives is waited for', { timeout: 30_000 }, async () => {
  const load = (url: string) => `new Promise((r)=>{const s=document.createElement('script');s.src='${url}?'+performance.now();s.onload=r;document.head.append(s)})`;
  const app = await web.show(`<p id="n">0</p><button onclick="${load('/quick').replaceAll('"', '&quot;')}.then(()=>{n.textContent=+n.textContent+1})">언어</button>`, 5_000);
  for (let i = 0; i < 3; i++) await app.tap({ text: '언어' });
  await app.expect({ visible: { text: '3' } });
  assert.ok(app.againMs < 2_800, `${app.againMs}`);
  const pages = await web.show('<a href="/">새로 고침</a>', 5_000);
  for (let i = 0; i < 3; i++) await pages.tap({ text: '새로 고침' });
  assert.ok(pages.againMs < 2_800, `${pages.againMs}`);
  web.wait = 1_500;
  const late = await web.show(wizard(`await ${load('/wait')};await wait(500);await fetch('/slow')`), 4_000);
  await late.tap({ id: 'next' });
  await late.tap({ id: 'next' });
  await late.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});

test('Does not tap again while an order has no answer, even if another request was answered', async () => {
  const app = await web.show(wizard("fetch('/quick');m.textContent='처리 중입니다';await fetch('/never',{method:'POST'})"), 1_500);
  await app.tap({ id: 'next' });
  await failsWith(app.tap({ id: 'next' }), 'finished', /POST .*\/never/);
  assert.deepEqual(await web.inPage('S.sent'), [1]);
});

test('Also waits for a new request to an address that was slow before', { timeout: 30_000 }, async () => {
  web.wait = 2_600;
  const app = await web.show(`<button onclick="fetch('/wait?log')">둘러보기</button><button onclick="fetch('/wait').then(()=>{m.textContent='결제에 실패했습니다'})">결제</button><p id="m"></p><p>상품</p>`, 3_000);
  await app.tap({ text: '둘러보기' });
  web.wait = 1_500;
  await app.tap({ text: '결제' });
  await app.expect({ visible: { text: '상품' } });
  await failsWith(app.expect({ notVisible: { text: '결제에 실패했습니다' } }), 'matches');
});

test('Does not wait for the end of an answer that arrives bit by bit', async () => {
  const app = await web.show(`<b data-testid="n" id="n">0</b><button onclick="n.textContent=+n.textContent+1;fetch('/stream')">묻기</button>`, 1_500);
  await app.tap({ text: '묻기' });
  await app.tap({ text: '묻기' });
  await app.expect({ visible: { id: 'n' }, text: '2' });
});

// "Tap again to delete". Waiting would let it change back.
for (const [what, back, log] of [['it changes back after 1 second', 1_000, ''], ['the first tap sends a log', 2_000, "fetch('/quick?log',{method:'POST'});"]] as const) test(`Taps without waiting when the test names the text the button changed to: ${what}`, async () => {
  const app = await web.show(`<p id="r">사과</p><button id="b">삭제</button><script>let t=0;b.onclick=()=>{if(b.textContent==='삭제'){b.textContent='한 번 더 누르면 삭제';${log}t=setTimeout(()=>b.textContent='삭제',${back})}else{clearTimeout(t);r.remove();b.textContent='지웠습니다'}}</script>`, 3_000);
  await app.tap({ text: '삭제' });
  await app.tap({ text: '한 번 더 누르면 삭제' });
  await app.expect({ visible: { text: '지웠습니다' } });
});

test('Waits for a button that changes to "processing" when the test names the same text or ID', { timeout: 30_000 }, async () => {
  for (const sel of [{ text: '다음' }, { id: 'b' }]) {
    web.wait = 600;
    const app = await web.show(`<h2 id="h">1단계</h2><button id="b">다음</button><script>let n=1;S.sent=[];b.onclick=()=>{b.textContent='처리 중';S.sent.push(n);fetch('/wait',{method:'POST'}).then(()=>{n++;h.textContent=n+'단계';b.textContent='다음'})}</script>`, 2_000);
    await app.tap(sel);
    await app.tap(sel);
    await app.expect({ visible: { text: '3단계' } });
    assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
  }
});
