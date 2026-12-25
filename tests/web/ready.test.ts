import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Many pages show their buttons first and start listening for taps a little later. A tap before that is lost.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const BUTTON = '<div id="app"><button id="b" type="button"><span>주문</span></button></div><p id="o"></p>', DONE = "S.hits=(S.hits??0)+1;o.textContent='완료'";
/** Starts listening 0.4s after the page has loaded. */
const late = (listen: string, html = BUTTON) => `${html}<script>addEventListener('load',()=>setTimeout(()=>{${listen}},400))</script>`;
const timed = async (work: () => Promise<unknown>) => { const t = performance.now(); await work(); return performance.now() - t; };

for (const [what, html] of [
  ['on the button', late(`b.onclick=()=>{${DONE}}`)],
  ['on a box around it', late(`document.getElementById('app').addEventListener('click',(e)=>{if(e.target.closest('#b')){${DONE}}})`)],
  ['on the whole page', late(`document.addEventListener('click',(e)=>{if(e.target.closest('#b')){${DONE}}})`)],
  ['on the picture inside the button', late(`i.addEventListener('pointerdown',()=>{${DONE}})`, '<button type="button" aria-label="주문"><svg id="i" width="40" height="40"><rect width="40" height="40"/></svg></button><p id="o"></p>')],
  ['on a form without an address', late(`f.onsubmit=(e)=>{e.preventDefault();${DONE}}`, '<form id="f"><input name="q"><button>주문</button></form><p id="o"></p>')],
  ...['action="#"', 'action=""', 'action="javascript:void(0)"'].map((to) => [`on a form with ${to}`, late(`f.onsubmit=(e)=>{e.preventDefault();${DONE}}`, `<form id="f" ${to}><input name="q"><button>주문</button></form><p id="o"></p>`)] as const),
  ['on a button inside a card that is a link', late(`b.onclick=(e)=>{e.preventDefault();${DONE}}`, '<a href="/quick" style="display:block"><p>우산</p><button type="button" id="b">주문</button></a><p id="o"></p>')],
  ['on a link that leads nowhere by itself', late(`b.onclick=(e)=>{e.preventDefault();${DONE}}`, '<a id="b" href="#">주문</a><p id="o"></p>')],
  ['inside a shadow root', late(`h.shadowRoot.addEventListener('click',()=>{${DONE}})`, '<div id="h"><template shadowrootmode="open"><button type="button">주문</button></template></div><p id="o"></p>')],
  ['after long calculations', `${BUTTON}<script>addEventListener('load',()=>{let n=0;(function f(){const t=performance.now();while(performance.now()-t<60);if(++n<8)setTimeout(f);else b.onclick=()=>{${DONE}}})()})</script>`],
] as const) test(`Taps once, after the app has started listening: ${what}`, async () => {
  const app = await web.show(html, 4_000);
  await app.tap({ name: '주문' });
  await app.expect({ visible: { text: '완료' } });
  assert.equal(await web.inPage('S.hits'), 1);
  assert.deepEqual(app.notes, []);
});

test('Taps once, after the button itself listens, even if another script has started to listen for the whole page before that', async () => {
  const app = await web.show(BUTTON, 6_000), { driver } = web, own = driver.hears.bind(driver), heard: string[] = [];
  // Each script starts right after the tool has looked, so the order does not depend on how fast the computer is.
  driver.hears = async (...a) => {
    const r = await own(...a);
    heard.push(r.by);
    if (heard.length === 1) await web.inPage("document.addEventListener('click',()=>{})");
    if (heard.length === 3) await web.inPage(`b.onclick=()=>{${DONE}}`);
    return r;
  };
  try { await app.tap({ name: '주문' }); } finally { driver.hears = own; }
  await app.expect({ visible: { text: '완료' } });
  assert.deepEqual([heard, await web.inPage('S.hits')], [['no', 'maybe', 'maybe', 'yes'], 1]);
});

for (const [what, html, name] of [
  ['a button that already listens', `<button onclick="${DONE}">주문</button><p id="o"></p>`, '주문'],
  ['a button that sends a form by itself', '<form action="/quick"><button>주문</button></form>', '주문'],
  ['a link to another page', '<a href="/quick">주문</a>', '주문'],
  ['a checkbox', '<label><input type="checkbox">동의</label>', '동의'],
  ['a line that opens by itself', '<details><summary>자세히</summary>내용</details>', '자세히'],
  ['a title, tapped only to leave a field', '<h1>회원 가입</h1><input>', '회원 가입'],
  ['a page that listens as a whole', '<button type="button">주문</button><script>document.addEventListener("click",()=>{})</script>', '주문'],
] as const) test(`Does not wait for the app to listen: ${what}`, async () => {
  const app = await web.show(html, 6_000);
  assert.ok(await timed(() => app.tap(name === '회원 가입' ? { text: name } : { name })) < 900);
});

// React listens on the box it draws in, or on the whole document as in Next.js and React Router. A part whose code comes later stands between two comments and is not marked yet. The marks are set here the way React 19 does it.
const REACT = (box: 'root' | 'document', more = '') => `<div id="root"><button id="m" type="button">메뉴</button><!--$--><section id="s"><button id="b" type="button"><span>주문</span></button></section><!--/$--><article id="w"></article></div><p id="o"></p><script>const mark=(...all)=>{for(const e of all)e.__reactFiber$x={}};${box}.__reactContainer$x={};mark(document.documentElement,document.body,m,w,...(${box}===document?[root]:[]));let on;${box}.addEventListener('click',(e)=>{if(e.target===m)o.textContent='열림';if(on&&e.target.closest('#b')){${DONE}}});${more}</script>`;
const ARRIVES = 'setTimeout(()=>{mark(s,b,b.firstChild);on=1},2200)';
for (const box of ['root', 'document'] as const) {
  test(`Waits for a part of a React page whose code comes later, and does not wait for the parts that are ready: ${box}`, async () => {
    const app = await web.show(REACT(box, ARRIVES), 6_000);
    assert.ok(await timed(() => app.tap({ name: '메뉴' })) < 900);
    await app.expect({ visible: { text: '열림' } });
    await app.tap({ name: '주문' });
    await app.expect({ visible: { text: '완료' } });
    assert.equal(await web.inPage('S.hits'), 1);
  });

  test(`Does not wait for a button on a React page that React did not draw: ${box}`, async () => {
    // Written as HTML, or put there by a widget that listens on the whole page.
    const app = await web.show(REACT(box, "w.innerHTML='<div><button type=button>위젯</button></div>';document.addEventListener('click',()=>{})"), 6_000);
    assert.ok(await timed(() => app.tap({ name: '위젯' })) < 900);
  });

  test(`Waits for a React page that has not been taken over at all yet: ${box}`, async () => {
    const app = await web.show(`<div id="root"><button id="b" type="button">주문</button></div><p id="o"></p><script>${box}.__reactContainer$x={};let on;${box}.addEventListener('click',(e)=>{if(on&&e.target===b){${DONE}}});setTimeout(()=>{for(const e of [document.documentElement,document.body,root,b])e.__reactFiber$x={};on=1},900)</script>`, 6_000);
    await app.tap({ name: '주문' });
    await app.expect({ visible: { text: '완료' } });
  });
}

for (const [what, html, waits] of [
  ['the link is only there for the button', '<a href="/quick"><button type="button">자세히</button></a>', false], ['with a picture', '<a href="/quick"> <button type="button"><svg width="9" height="9"></svg> 자세히</button> </a>', false],
  ['the link is a whole card', '<a href="/quick" style="display:block"><p>우산</p><button type="button">자세히</button></a>', true], ['the link has a picture next to the button', '<a href="/quick"><img alt="" src="/white.gif" width="20" height="20"><button type="button">자세히</button></a>', true],
] as const) test(`${waits ? 'Waits briefly' : 'Does not wait'} for a button inside a link: ${what}`, async () => {
  const app = await web.show(html, 6_000), spent = await timed(() => app.tap({ name: '자세히' }));
  assert.equal(spent > 900, waits, `${Math.round(spent)}ms`);
});

const FIND = '<form><input name="q"><button>주문</button></form>', KEEPS_LOADING = "<script>setInterval(()=>{const s=document.createElement('script');s.src='/quick?'+Math.random();s.onload=s.onerror=()=>s.remove();document.head.append(s)},500)</script>";
test('A form that the browser sends to the same page is waited for only briefly, and only the first time', async () => {
  const app = await web.show(FIND + KEEPS_LOADING, 10_000);
  assert.ok(await timed(() => app.tap({ name: '주문' })) < 2_300);
  await app.open();
  assert.ok(await timed(() => app.tap({ name: '주문' })) < 900);
});

test('Waits again for a button of the same name on the next step, whose address differs only after the "?"', async () => {
  const app = await web.show(`<div id="v"><form><input type="hidden" name="step" value="2"><button>다음</button></form></div><p id="o"></p><script>if(location.search){v.innerHTML='<h1>2단계</h1><button id="b" type="button">다음</button>';addEventListener('load',()=>setTimeout(()=>{b.onclick=()=>{${DONE}}},1200))}</script>`, 5_000);
  await app.tap({ name: '다음' });
  await app.expect({ visible: { text: '2단계' } });
  await app.tap({ name: '다음' });
  await app.expect({ visible: { text: '완료' } });
});

test('All the buttons on one page share the time for waiting', async () => {
  const app = await web.show(['하나', '둘', '셋'].map((n) => `<button type="button">${n}</button>`).join('') + KEEPS_LOADING, 4_000);
  assert.ok(await timed(async () => { for (const name of ['하나', '둘', '셋']) await app.tap({ name }); }) < 3_500);
});

test('Does not blame the button when the browser sent the form by itself', async () => {
  const app = await web.show(FIND, 1_000);
  await app.tap({ name: '주문' });
  await assert.rejects(app.expect({ visible: { text: '완료' } }), (e: Error) => !/듣는 코드가 없었음/.test(e.message));
});

test('When only the box around a button listens and the page has just opened, the failure says that it may have been too early', async () => {
  const app = await web.show(late(`b.onclick=()=>{${DONE}}`, `<div onclick="">${BUTTON}</div>`), 600);
  await app.tap({ name: '주문' });
  await failsWith(app.expect({ visible: { text: '없는 글자' } }), 'exists', /주문/);
});

test('A button that never listens is tapped once in the end, and the failure says that nothing was listening', async () => {
  const app = await web.show(BUTTON, 1_000);
  await app.tap({ name: '주문' });
  await failsWith(app.expect({ visible: { text: '완료' } }), 'exists', /마지막으로 누른 것: .*"주문"[\s\S]*눌렀을 때 앱에 이 요소의 누름을 듣는 코드가 없었음/);
});

test('A short time limit is not used up by waiting for the app to listen', async () => {
  const app = await web.show(late(`b.onclick=()=>{${DONE}}`), 300);
  await app.tap({ name: '주문' });
});

test('When only the whole page listens and the page has just opened, the failure says that it may have been too early', async () => {
  const app = await web.show(`${BUTTON}<script>let ready;document.addEventListener('click',()=>ready&&(o.textContent='완료'));setTimeout(()=>{ready=1},900)</script>`, 600);
  await app.tap({ name: '주문' });
  await failsWith(app.expect({ visible: { text: '완료' } }), 'exists', /화면이 열린 직후에 눌러서/);
});
