import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { failsWith, lab } from './pages.ts';

// scrollTo finds text that people can reach by scrolling up and down.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const CSS = '<style>body{margin:0;font:16px Arial}p{margin:0;height:40px}</style>';
/** A list that only draws the rows in view. Rows outside the box are not drawn at all. */
const virtual = (id: string, style: string, start = 0, name = '회원') => `<div id="${id}" style="overflow:auto;${style}"><div style="height:20000px;position:relative"></div></div><script>{const b=${id},i=b.firstChild,d=()=>{const f=Math.floor(b.scrollTop/40);i.innerHTML=Array.from({length:Math.ceil(b.clientHeight/40)+1},(_,k)=>'<p style="position:absolute;top:'+(f+k)*40+'px">${name} '+(f+k+1)+'</p>').join('')};b.addEventListener('scroll',d);b.scrollTop=${start * 40};d()}</script>`;
/** A list that loads the next page when the end is reached. */
const more = (style: string, root: string, wait = 200, last = 200) => `<div id="v" style="${style}"><div id="u"></div><div id="end" style="height:20px"></div></div><script>{let n=0;const add=()=>{for(let i=0;i<30;i++)u.insertAdjacentHTML('beforeend','<p>회원 '+(++n)+'</p>')};add();new IntersectionObserver((e)=>{if(e.at(-1).isIntersecting&&n<${last})setTimeout(add,${wait})},{root:${root}}).observe(end)}</script>`;
const endless = '<div id="l"></div><script>{let c=0;const add=()=>{for(let i=0;i<30;i++)l.insertAdjacentHTML("beforeend","<p>상품 "+(++c)+"</p>")};add();addEventListener("scroll",()=>{if(innerHeight+scrollY>document.documentElement.scrollHeight-400)add()})}</script>';
/** A bar that hides when scrolling down and appears when scrolling up. */
const bar = (side: string, off: string) => `<style>#h{position:fixed;${side}:0;left:0;right:0;height:60px;background:#fff}</style><div id="h">메뉴</div><script>{let last=0;addEventListener('scroll',()=>{if(scrollY>last&&scrollY>60)h.style.transform='translateY(${off})';if(scrollY<last)h.style.transform='';last=scrollY})}</script>`;
const from = (y: number) => `<script>addEventListener('load',()=>scrollTo(0,${y}))</script>`;

for (const [what, html, text] of [
  ['a 400-pixel box at the top that draws only the visible rows', virtual('v', 'height:400px'), '회원 120'],
  ['a 400-pixel box at the top that loads more when scrolled down', more('height:400px;overflow:auto', 'v'), '회원 120'],
  ['a box that fills the screen and draws only the visible rows', virtual('v', 'height:100vh'), '회원 120'],
  ['a list next to a wide menu on the left', `<style>body{display:flex}</style><nav style="width:700px;height:100vh">메뉴</nav><div style="flex:1">${virtual('v', 'height:100vh')}</div>`, '회원 120'],
  ['a narrow menu box next to the content', `<style>body{display:flex}</style>${virtual('m', 'width:200px;height:100vh;flex:none;position:sticky;top:0', 0, '메뉴')}<main style="flex:1;height:3000px">본문</main>`, '메뉴 60'],
  ['a box on the left that starts off the screen', `<div style="height:1500px">위</div>${virtual('v', 'width:300px;height:300px')}<div style="height:1500px">아래</div>`, '회원 60'],
  ['the whole page loads more when scrolled down', more('', 'null'), '회원 120'],
  ['a little above where it starts', virtual('v', 'height:100vh', 300), '회원 280'],
  ['far above where it starts', virtual('v', 'height:500px', 300), '회원 150'],
  ['far below where it starts', virtual('v', 'height:500px', 200), '회원 400'],
  ['a list made by flipping it', virtual('v', 'height:400px;transform:scaleY(-1)'), '회원 120'],
  ['a list stacked in reverse', `<div id="v" style="height:400px;overflow:auto;display:flex;flex-direction:column-reverse"></div><script>{let n=0;const add=()=>{for(let i=0;i<20;i++)v.insertAdjacentHTML('beforeend','<p style="flex:none">회원 '+(++n)+'</p>')};add();v.addEventListener('scroll',()=>{if(v.scrollHeight-v.clientHeight+v.scrollTop<50&&n<200)add()})}</script>`, '회원 120'],
  ['older messages load when scrolled up', `<div id="b" style="height:500px;overflow:auto"></div><script>{let f=200;const add=()=>{const h=b.scrollHeight,t=b.scrollTop;let s='';for(let i=f-29;i<=f;i++)s+='<p>회원 '+i+'</p>';f-=30;b.insertAdjacentHTML('afterbegin',s);b.scrollTop=t+b.scrollHeight-h};add();b.scrollTop=1e6;b.addEventListener('scroll',()=>{if(b.scrollTop<50&&f>30)setTimeout(add,300)})}</script>`, '회원 100'],
  ['a header that hides when scrolling down an endless list', endless + bar('top', '-100%') + from(300), '메뉴'],
  ['a bottom bar that hides when scrolling down an endless list', endless + bar('bottom', '100%') + from(300), '메뉴'],
  ['a header that hides when scrolling down a long document', `<div style="height:30000px">글</div>${bar('top', '-100%')}${from(9000)}`, '메뉴'],
  ['a screen that the wheel turns one page at a time', '<style>body{overflow:hidden}#w{transition:transform .3s}section{height:100vh}</style><div id="w"><section>첫째</section><section>둘째</section><section>셋째</section></div><script>{let i=0,busy=0;addEventListener("wheel",(e)=>{if(busy)return;busy=1;setTimeout(()=>busy=0,700);i=Math.max(0,Math.min(2,i+Math.sign(e.deltaY)));w.style.transform="translateY(-"+i*100+"vh)"})}</script>', '셋째'],
] as const) test(`Finds it by scrolling: ${what}`, async () => {
  const app = await web.show(CSS + html, 10_000), perform = web.driver.perform;
  let pushes = 0;
  web.driver.perform = function (i) { pushes++; return perform.call(this, i); };
  try { await app.scrollTo({ text }); } finally { web.driver.perform = perform; }
  // Text that was found has to be really on the screen.
  assert.equal(await web.inPage(`(()=>{const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);for(let n;n=w.nextNode();)if(n.data===${JSON.stringify(text)}){const g=document.createRange();g.selectNode(n);const r=g.getBoundingClientRect(),h=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return h===n.parentElement}return'없음'})()`), true);
  await app.expect({ visible: { text } });
  assert.deepEqual(app.notes, []);
  // The time differs on a busy PC. Count the scrolls to see that none are wasted.
  assert.ok(pushes <= 60, `pushed ${pushes} times`);
});

test('Waits until the time limit for the next page, even when it loads late, and finds the text', async () => {
  const app = await web.show(CSS + more('', 'null', 3_000), 10_000);
  await app.scrollTo({ text: '회원 45' });
});

test('Also finds text very far down within the time limit', async () => {
  const app = await web.show(CSS + endless, 10_000);
  await app.scrollTo({ text: '상품 1500' });
});

test('When it finds nothing, tells how far it looked', async () => {
  const list = `<p>줄</p>`.repeat(60);
  await failsWith((await web.show(CSS + list, 2_500)).scrollTo({ text: '없는 것' }), 'exists', /위아래로 끝까지 스크롤해도 없음[\s\S]*다음 장으로 넘기는 버튼을 누르는 단계/);
  await failsWith((await web.show(CSS + endless, 1_500)).scrollTo({ text: '없는 것' }), 'exists', /제한 시간 안에 끝까지 스크롤하지 못함/);
  await failsWith((await web.show(`${CSS}<p>줄</p>`, 1_500)).scrollTo({ text: '없는 것' }), 'exists', /위아래로 스크롤되는 곳이 없음/);
});

test('Does not claim to have found text by forcing a box that people cannot scroll', async () => {
  const app = await web.show(`${CSS}<div style="height:200px;overflow:hidden">${'<p>줄</p>'.repeat(20)}<p>숨은 글자</p></div>${'<p>아래</p>'.repeat(40)}`, 1_500);
  await failsWith(app.scrollTo({ text: '숨은 글자' }), 'visible');
});

test('Does not claim to have found text that is always covered', async () => {
  const app = await web.show(`${CSS}<p>줄</p><p>덮인 글자</p><div style="position:fixed;inset:0;background:#fff">불러오는 중</div>`, 700);
  await failsWith(app.scrollTo({ text: '덮인 글자' }), 'visible', /덮/);
});

test('Finds things lower on the page even when there are many small scroll boxes', async () => {
  const box = (i: number) => `<div style="height:80px;overflow:auto"><div style="height:400px">코드 ${i}</div></div>`;
  const app = await web.show(`${CSS}<div id="l"></div><script>{let n=0;const add=()=>{for(let i=0;i<10;i++)l.insertAdjacentHTML('beforeend',${JSON.stringify(box(0))}+'<p>글 '+(++n)+'</p>')};add();addEventListener('scroll',()=>{if(innerHeight+scrollY>document.documentElement.scrollHeight-200)add()})}</script>`, 10_000);
  await app.scrollTo({ text: '글 150' });
});

test('A button that is really called this comes before one that only shows the word', async () => {
  const list = '<ul><li>Milk <button aria-label="Remove Milk" onclick="d.showModal()">Delete</button></li><li>Bread <button aria-label="Remove Bread" onclick="S.other=1">Delete</button></li></ul>', ask = '<dialog id="d"><p>Delete Milk?</p><button onclick="S.done=1;d.close()">Delete</button></dialog>';
  const app = await web.show(list + ask, 1_500);
  await app.tap({ role: 'button', name: 'Remove Milk' });
  await app.expect({ visible: { text: 'Delete Milk?' } });
  await app.tap({ role: 'button', name: 'Delete' });
  assert.deepEqual(await web.inPage('S'), { done: 1 });
});

test('A count takes every button that shows the word, whatever a screen reader calls it', async () => {
  const app = await web.show('<ul><li>Milk <button>Delete</button></li><li>Bread <button aria-label="Delete Bread">Delete</button></li><li>Eggs <button aria-label="Delete Eggs">Delete</button></li></ul>', 500), button = { role: 'button', name: 'Delete' } as const;
  await app.expect({ visible: button, count: 3 });
  await failsWith(app.expect({ visible: button, count: 1 }), 'matches', /개수 기대 1, 실제 3/);
  await app.expect({ visible: { ...button, row: 'Bread' }, count: 1 });
});
test('A button in a window is found by its word when the one with exactly this name is behind it', async () => {
  const button = { role: 'button', name: 'Save' } as const, page = (behind: string) => `${behind}<div role="dialog" style="position:fixed;inset:0;background:#fff"><h2>Address</h2><button aria-label="Save address" onclick="S.address=1">Save</button></div>`;
  for (const behind of ['<button onclick="S.page=1">Save</button>', '<button onclick="S.page=1">Save</button><p>Card <button onclick="S.page=1">Save</button></p>']) {
    const app = await web.show(page(behind), 1_000);
    await app.expect({ visible: button });
    await app.tap(button);
    assert.deepEqual(await web.inPage('S'), { address: 1 }, behind);
  }
  // Next to the window, both can be seen. Then the exact name counts, as without a window.
  await (await web.show('<button onclick="S.page=1">Save</button><div role="dialog" style="position:fixed;left:0;right:0;bottom:0;background:#fff"><button aria-label="Save address" onclick="S.address=1">Save</button></div>', 1_000)).tap(button);
  assert.deepEqual(await web.inPage('S'), { page: 1 });
});
test('Says so if the one that it took from the window only shows the word', async () => {
  const button = { role: 'button', name: 'Save' } as const, page = '<button>Save</button><div role="dialog" style="position:fixed;inset:0;background:#fff"><button aria-label="Save 20% now">Save</button></div>', told = /이름이 "Save"인 것은 창에 가려져 있어서[^\n]*Save 20% now[^\n]*맞게 골랐으면 그 이름으로 적어야 함: "?Save 20% now/;
  for (const use of [(a: App) => a.tap(button), (a: App) => a.expect({ visible: button })]) {
    const app = await web.show(page, 1_000);
    await use(app);
    await use(app);
    assert.equal(app.notes.filter((n) => told.test(n)).length, 1, JSON.stringify(app.notes));
  }
  // Written with its own name, or with nothing behind the window, there is nothing to say.
  for (const [html, name] of [[page, 'Save 20% now'], [page.replace('<button>Save</button>', ''), 'Save']] as const) {
    const app = await web.show(html, 1_000);
    await app.tap({ role: 'button', name });
    assert.deepEqual(app.notes, []);
  }
});
test('Without a button that is really called this, the word on it is enough', async () => {
  const one = '<button aria-label="Remove Milk" onclick="S.milk=1">Delete</button>';
  await (await web.show(one, 1_000)).tap({ role: 'button', name: 'Delete' });
  assert.deepEqual(await web.inPage('S'), { milk: 1 });
  // One that nobody can see does not count.
  await (await web.show(`${one}<button style="display:none">Delete</button>`, 1_000)).tap({ role: 'button', name: 'Delete' });
  assert.deepEqual(await web.inPage('S'), { milk: 1 });
  await failsWith((await web.show(one + one, 700)).tap({ role: 'button', name: 'Delete' }), 'unique');
});

test('In a row, only the buttons of that row are compared', async () => {
  const app = await web.show('<ul><li>Milk <button aria-label="Remove Milk" onclick="S.milk=1">Delete</button></li><li>Bread <button onclick="S.bread=1">Delete</button></li></ul>', 1_500);
  await app.tap({ role: 'button', name: 'Delete', row: 'Milk' });
  assert.deepEqual(await web.inPage('S'), { milk: 1 });
});

test('A check that a button is gone counts those that only show the word as well', async () => {
  const covered = '<span style="position:relative;display:inline-block;width:90px;height:30px"><button style="position:absolute;left:5px;top:5px">Delete</button><b style="position:absolute;inset:0;background:#fff">x</b></span>';
  const app = await web.show(`<ul><li>Milk <button aria-label="Remove Milk">Delete</button> ${covered}</li><li>Bread <button>Edit</button></li></ul>`, 700);
  for (const row of [undefined, 'Milk']) await failsWith(app.expect({ notVisible: { role: 'button', name: 'Delete', row } }), 'matches', /Remove Milk/);
});
