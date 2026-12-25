import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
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
  assert.ok(app.againMs > 500, `${app.againMs}`);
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

test('A screen that changes once while a connection never ends is not called one that keeps changing', async () => {
  const page = (js: string) => `<p id="p">시작</p><button onclick="fetch('/never').catch(()=>0);${js}">누르기</button>`, restless = (app: App) => app.notes.some((n) => /화면이 계속 바뀜/.test(n));
  const once = await web.show(page("setTimeout(()=>p.textContent='완료',300)"), 1_500);
  await once.tap({ text: '누르기' });
  assert.ok(!restless(once), once.notes.join());
  const always = await web.show(page('setInterval(()=>p.textContent=performance.now(),5)'), 1_500);
  await always.tap({ text: '누르기' });
  assert.ok(restless(always), always.notes.join());
});

const CART = (js: string, more = '') => `<p>수량 <span id="q">1</span></p>${more}<button data-testid="more" onclick="q.textContent=+q.textContent+1;${js}">+</button>`, SAVE = "fetch('/quick',{method:'POST'});";
for (const [what, html] of [
  ['each tap is saved', CART(SAVE)], ['it saves once after half a second of quiet', CART(`clearTimeout(window.t);window.t=setTimeout(()=>${SAVE.slice(0, -1)},500)`)],
  ['nothing is sent', CART('')], ['each tap is saved and a clock runs', CART(SAVE, '<p id="c"></p><script>setInterval(()=>c.textContent=Date.now()%1000,1000)</script>')],
] as const) test(`Does not wait for the time limit between taps when nothing is left that can wake the app: ${what}`, { timeout: 40_000 }, async () => {
  const app = await web.show(html, 8_000), start = performance.now();
  for (let i = 0; i < 4; i++) await app.tap({ id: 'more' });
  await app.expect({ visible: { text: '5' } });
  // Before, each tap after the first one waited for 8 seconds.
  assert.ok(performance.now() - start < 8_000, `${Math.round(performance.now() - start)}ms`);
});

const JOB = (setup: string, js: string) => `<h1 id="h">1단계</h1><p id="m"></p><button data-testid="next" onclick="send()">다음</button><script>
  let step=1,busy=0,end=0;const next=()=>{busy=0;step++;h.textContent=step+'단계';m.textContent=''},wait=(ms)=>new Promise((r)=>setTimeout(r,ms)),ask=()=>fetch('/slow').then(()=>{if(busy&&Date.now()>end)next()});
  ${setup};window.send=async()=>{(S.sent??=[]).push(step);m.textContent='처리 중입니다';await fetch('/quick',{method:'POST'});end=Date.now()+2500;busy=1;${js}}</script>`;
for (const [what, html] of [
  ['a loop that ran before the tap asks only when there is work', JOB('setInterval(()=>{if(busy)ask()},1000)', '')],
  ['a timer that sets itself again asks only when there is work', JOB('const f=()=>{if(busy)ask();setTimeout(f,1000)};setTimeout(f,1000)', '')],
  ['it asks every 2 seconds', JOB('', 'while(busy){await wait(2000);await ask()}')],
  ['an animation runs first', `<style>@keyframes a{to{opacity:.5}}.r{animation:a 1.2s}</style>${JOB("m.onanimationend=()=>{m.className='';next()}", "busy=0;m.className='r'")}`],
  ['a drawing loop runs first', JOB('', 'busy=0;const t=performance.now(),f=()=>performance.now()-t<1200?requestAnimationFrame(f):next();f()')],
] as const) test(`Does not submit a step twice while something is left that can wake the app: ${what}`, { timeout: 40_000 }, async () => {
  const app = await web.show(html, 8_000);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});
// The app hears from each of these by itself. No request of the app is open and no timer runs in the meantime.
for (const [what, js, more, setup] of [
  ['a picture', "const i=new Image();i.onload=i.onerror=next;i.src='/wait?'+Math.random()", '', ''],
  ['a style sheet', "const l=document.createElement('link');l.rel='stylesheet';l.onload=l.onerror=next;l.href='/wait?'+Math.random();document.head.append(l)", '', ''],
  ['the rest of an answer that comes bit by bit', "const d=(await fetch('/drip',{method:'POST'})).body.getReader();while(!(await d.read()).done);next()", '', ''],
  ['an animation that begins later', "x.className='go';x.onanimationend=()=>{x.className='';next()}", '<style>@keyframes o{to{opacity:.5}}.go{animation:o .3s 1.2s}</style><p id="x">잠시만요</p>', ''],
  ['a transition inside a shadow root', "bar.style.width='300px'", '<div id="x"></div>', "const s=x.attachShadow({mode:'closed'});s.innerHTML='<style>i{display:block;width:10px;height:9px;background:teal;transition:width 1.2s}</style><i></i>';const bar=s.querySelector('i');bar.ontransitionend=()=>{bar.style.transition='none';bar.style.width='10px';bar.offsetWidth;bar.style.transition='';next()}"],
  ['a drawing loop, while another one always runs', "const t=performance.now(),f=()=>performance.now()-t<1200?requestAnimationFrame(f):next();f()", '', 'const ever=()=>requestAnimationFrame(ever);ever()'],
  ['a task for later', 'scheduler.postTask(next,{delay:1200})', '', ''],
  ['the database of the browser', "const o=indexedDB.open('a'+Math.random());o.onupgradeneeded=()=>o.result.createObjectStore('s');await new Promise((r)=>o.onsuccess=r);const t=o.result.transaction('s','readwrite'),s=t.objectStore('s'),at=performance.now();let n=0;const put=()=>{if(performance.now()-at<1200)s.put(1,n++).onsuccess=put};put();t.oncomplete=next", '', ''],
  ['a large file', "const f=new Blob([new Uint8Array(3e8)]),r=new FileReader();r.onload=next;r.readAsDataURL(f)", '', ''],
] as const) test(`Does not submit a step twice while the app waits for ${what}`, { timeout: 40_000 }, async () => {
  web.wait = 1_200;
  const app = await web.show(`<h1 id="h">1단계</h1>${more}<button data-testid="next" onclick="send()">다음</button><script>let step=1;const next=()=>{step++;h.textContent=step+'단계'};${setup};window.send=async()=>{(S.sent??=[]).push(step);await fetch('/quick',{method:'POST'});${js}}</script>`, 6_000);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});

// Nobody counts this kind of work, so only the screen can tell.
for (const [what, before, done] of [['says nothing', '', ''], ['says "processing"', "m.textContent='처리 중입니다'", "m.textContent=''"], ['says "Sending…"', "m.textContent='Sending…'", "m.textContent=''"], ['says "Saved"', "m.textContent='저장했습니다'", "m.textContent=''"]] as const) test(`Does not submit a step twice while the app waits for something that we do not know, and the screen ${what}`, { timeout: 40_000 }, async () => {
  const app = await web.show(`<h1 id="h">1단계</h1><p id="m"></p><button data-testid="next" onclick="send()">다음</button><script>let step=1;const later=(f)=>{const c=new MessageChannel(),t=performance.now();c.port1.onmessage=()=>performance.now()-t<1200?c.port2.postMessage(0):f();c.port2.postMessage(0)};window.send=async()=>{(S.sent??=[]).push(step);${before};await fetch('/quick',{method:'POST'});later(()=>{step++;h.textContent=step+'단계';${done}})}</script>`, 4_000);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});

test('Taps again soon when every request was answered and the screen has changed, but not when nothing on the screen has changed', { timeout: 40_000 }, async () => {
  const plus = (js: string) => `<b data-testid="n" id="n">0</b><button onclick="${js}">더하기</button>`;
  for (const js of ["n.textContent=+n.textContent+1;fetch('/quick',{method:'POST'})", "fetch('/quick',{method:'POST'}).then(()=>n.textContent=+n.textContent+1)"]) {
    const app = await web.show(plus(js), 6_000);
    for (let i = 0; i < 4; i++) await app.tap({ text: '더하기' });
    await app.expect({ visible: { id: 'n' }, text: '4' });
    assert.ok(app.againMs < 4_000, `${app.againMs}`);
  }
  const app = await web.show(plus("n.style.color='red';fetch('/quick',{method:'POST'})"), 3_000);
  await app.tap({ text: '더하기' });
  await app.tap({ text: '더하기' });
  assert.ok(app.againMs > 2_000, `${app.againMs}`);
});

test('Does not submit a step twice while the app works out a key from a password for 2 seconds before it sends', { timeout: 40_000 }, async () => {
  const key = (ms: number) => `const k=await crypto.subtle.importKey('raw',new Uint8Array(8),'PBKDF2',false,['deriveBits']);for(const t=performance.now();performance.now()-t<${ms};)await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new Uint8Array(8),iterations:4e5},k,256);`;
  const app = await web.show(`<h1 id="h">1단계</h1><p id="m"></p><button data-testid="next" onclick="send()">다음</button><script>let step=1;window.send=async()=>{const n=step;m.textContent='처리 중입니다';${key(2_000)}(S.sent??=[]).push(n);await fetch('/quick',{method:'POST'});step=n+1;h.textContent=step+'단계';m.textContent=''}</script>`, 8_000);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});

test('Does not submit a step twice when a drawing loop that always runs moves the app on', { timeout: 40_000 }, async () => {
  const app = await web.show(`<h1 id="h">1단계</h1><p id="m"></p><button data-testid="next" onclick="send()">다음</button><script>let step=1,due;(function f(){if(Date.now()>due){due=undefined;step++;h.textContent=step+'단계';m.textContent=''}requestAnimationFrame(f)})();window.send=async()=>{(S.sent??=[]).push(step);await fetch('/quick',{method:'POST'});m.textContent='저장했습니다';due=Date.now()+3000}</script>`, 5_000);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});

const MENU = (js: string) => `<a href="#" onclick="go('목록');return false">모든 글</a> <a href="#" onclick="go('설정');return false">내 정보</a><h1 id="h">목록</h1><script>window.go=async(to)=>{(S.sent??=[]).push(to);${js}}</script>`;
test('Taps a link again soon when the test has been on another screen since, although the screen is the same as before the first tap', { timeout: 40_000 }, async () => {
  const app = await web.show(MENU("await fetch('/quick');h.textContent=to"), 8_000);
  for (const text of ['내 정보', '모든 글', '내 정보', '모든 글']) await app.tap({ text });
  await app.expect({ visible: { role: 'heading', name: '목록' } });
  assert.deepEqual(await web.inPage('S.sent'), ['설정', '목록', '설정', '목록']);
  assert.ok(app.againMs < 6_000, `${app.againMs}`);
});
test('Still waits before it taps the link again if the screen in between only said that the app was at it', { timeout: 40_000 }, async () => {
  const app = await web.show(MENU("if(to==='설정'){h.textContent='옮기는 중입니다';await fetch('/quick')}else h.textContent=to"), 3_000);
  for (const text of ['내 정보', '모든 글', '내 정보']) await app.tap({ text });
  assert.ok(app.againMs > 2_000, `${app.againMs}`);
});

test('Does not submit a step twice when a clock that ran before the tap moves the app on', { timeout: 40_000 }, async () => {
  const app = await web.show(`<p id="c"></p><h1 id="h">1단계</h1><p id="m"></p><button data-testid="next" onclick="send()">다음</button><script>let step=1,due;setInterval(()=>{c.textContent=new Date().toLocaleTimeString();if(Date.now()>due){due=undefined;step++;h.textContent=step+'단계';m.textContent=''}},1000);window.send=async()=>{(S.sent??=[]).push(step);await fetch('/quick',{method:'POST'});m.textContent='저장했습니다';due=Date.now()+3000}</script>`, 5_000);
  await app.tap({ id: 'next' });
  await app.tap({ id: 'next' });
  await app.expect({ visible: { text: '3단계' } });
  assert.deepEqual(await web.inPage('S.sent'), [1, 2]);
});

test('An error of the app in such a calculation is still reported', async () => {
  const from = web.driver.events().length, app = await web.show(`<button onclick="crypto.subtle.digest('none',new Uint8Array(1))">Go</button><button onclick="crypto.subtle.digest('none',new Uint8Array(1)).catch(()=>{m.textContent='Handled'})">Catch</button><p id="m"></p>`, 1_000);
  await app.tap({ text: 'Catch' });
  await app.expect({ visible: { text: 'Handled' } });
  assert.equal(web.driver.events().slice(from).filter((e) => e.thrown).length, 0);
  await app.tap({ text: 'Go' });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(web.driver.events().slice(from).filter((e) => e.thrown).length, 1);
});

test('The app still sees its own timers as those of the browser', async () => {
  const app = await web.show(`<p id="p"></p><script>const t=setTimeout(()=>{},9e3);clearTimeout(t);p.textContent=[typeof t,setTimeout.name,/native code/.test(setTimeout),setTimeout.length].join(' ');setTimeout("p.dataset.done=1",10);setTimeout((a,b)=>{p.textContent+=' '+a+b},20,'x','y')</script>`);
  await app.expect({ visible: { text: 'number setTimeout true 1 xy' } });
});
