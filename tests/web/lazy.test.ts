import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Groups with content-visibility: auto are drawn when they come into view. Before that their size is 0 and the document is shorter by that much.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const T = '주문 완료', seen = { visible: { text: T } }, unseen = { notVisible: { text: T } };
const FAR = '<div style="height:2500px"></div>', IN = `<h1>${T}</h1><button onclick="S.hit=1">영수증</button>`;
const lazy = (inside = IN, css = '') => `<section style="content-visibility:auto;${css}">${inside}</section>`;
const over = (paint: string) => `<div style="position:fixed;inset:0;pointer-events:none;background:${paint}"></div>`;

for (const [what, html] of [
  ['a group without a set height', `${FAR}${lazy()}`],
  ['a group with an estimated height', `${FAR}${lazy(IN, 'contain-intrinsic-size:auto 500px')}`],
  ['a group whose estimated height is too small', `${FAR}${lazy(IN, 'contain-intrinsic-size:auto 10px')}`],
  ['groups one after another', `${FAR}${lazy('<h2>첫째</h2><p>가</p>')}${lazy('<h2>둘째</h2>')}${lazy()}`],
  ['a group inside a group', `${FAR}${lazy(`<h2>첫째</h2>${lazy()}`)}`],
  ['groups side by side', `${FAR}<div style="display:flex">${lazy()}</div>`],
  ['inside a clipping box without a set height', `${FAR}<div style="overflow:hidden;border-radius:8px">${lazy()}</div>`],
  ['inside a scroll box', `<div style="height:200px;overflow:auto">${FAR}${lazy()}</div>`],
  ['inside a scroll box on a screen that does not scroll', `<style>html,body{margin:0;height:100%;overflow:hidden}</style><div style="height:100%;overflow:auto">${FAR}${lazy()}</div>`],
  ['under a see-through picture', `${FAR}${lazy()}${over('linear-gradient(rgba(0,0,0,.2),transparent)')}`],
] as const) test(`Text drawn on coming into view is also visible: ${what}`, async () => {
  const app = await web.show(html, 1_500);
  await app.expect(seen);
  assert.deepEqual(app.notes, []);
  await failsWith((await web.show(html, 300)).expect(unseen), 'matches', /보이면 안 되는/);
  await (await web.show(html, 2_000)).tap({ text: '영수증' });
  assert.equal(await web.inPage('S.hit'), 1);
});

for (const [what, html] of [
  ['a clipped group with a set height', `${FAR}${lazy(IN, 'height:5px')}<div style="height:900px"></div>`],
  ['inside a clipping box with a set height', `${FAR}<div style="height:5px;overflow:hidden">${lazy()}</div><div style="height:900px"></div>`],
  ['a screen that does not scroll', `<style>body{overflow:hidden}</style>${FAR}${lazy()}`],
  ['a group that is always hidden', `${FAR}<section style="content-visibility:hidden">${IN}</section>`],
  ['transparent text inside a group', `${FAR}${lazy(`<h1 style="opacity:0">${T}</h1><p>본문</p>`)}`],
  ['a clipped box with a set height', `<div style="contain:paint;height:20px"><p style="margin:0;height:40px">본문</p><h1>${T}</h1></div>`],
] as const) test(`Text that cannot be seen even in view is not visible: ${what}`, async () => {
  await assert.rejects((await web.show(html, 300)).expect(seen), /주문 완료/);
  await (await web.show(html, 300)).expect(unseen);
});

test('Finds out when text drawn on coming into view is covered', async () => {
  for (const paint of ['#fff', 'linear-gradient(#fff,#eee)']) for (const css of ['', 'contain-intrinsic-size:auto 500px']) {
    const html = `<script>S.seen=[];addEventListener('scroll',()=>S.seen.push(scrollY),true)</script>${FAR}${lazy(IN, css)}${over(paint)}`;
    await failsWith((await web.show(html, 600)).expect(seen), 'visible', /덮/);
    await web.inPage('new Promise((r) => setTimeout(r, 100))');
    assert.deepEqual(JSON.parse(await web.inPage('JSON.stringify([S.seen, scrollY])') as string), [[], 0]);
  }
});

test('The app does not notice that groups are shown as drawn while the screen is read', async () => {
  const watch = `S.got=[];const got=(k)=>S.got.push(k);
    new MutationObserver(()=>got('바뀜')).observe(document,{subtree:true,childList:true,attributes:true,characterData:true});
    let first=true;const size=new ResizeObserver(()=>{if(!first)got('크기');first=false});for(const e of document.querySelectorAll('section,h1'))size.observe(e);
    for(const k of ['contentvisibilityautostatechange','scroll','transitionrun','transitionstart','transitionend','transitioncancel','animationstart','animationend','animationcancel'])document.addEventListener(k,()=>got(k),true);`;
  await web.show(`<style>*{transition:all .2s allow-discrete}</style>${FAR}${lazy()}${lazy('글자만 있는 묶음')}`, 500);
  await web.driver.snapshot(500);
  await web.inPage(`void(new Function(${JSON.stringify(watch)})())`);
  await web.inPage('new Promise((r) => setTimeout(r, 200))');
  for (let i = 0; i < 3; i++) {
    const { nodes } = await web.driver.snapshot(500);
    assert.equal(nodes.filter((n) => n.visible && (n.text === T || n.text === '글자만 있는 묶음') && n.role !== 'button').length >= 2, true);
    await web.inPage('new Promise((r) => setTimeout(r, 100))');
  }
  assert.equal(await web.inPage('JSON.stringify(S.got)'), '[]');
});
