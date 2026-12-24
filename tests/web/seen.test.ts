import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Checks that what people cannot see is never called visible, and that what they can see is not missed.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const BLIND = 'position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap';
const T = '주문 내역', seen = { visible: { text: T } }, unseen = { notVisible: { text: T } };

for (const [what, html] of [
  ['hidden for screen readers', `<h1 style="${BLIND}">${T}</h1>`],
  ['hidden for screen readers, text inside', `<h1 style="${BLIND}"><span>${T}</span></h1>`],
  ['clipped with clip-path', `<h1 style="position:absolute;width:1px;height:1px;clip-path:inset(50%)">${T}</h1>`],
  ['in a 1-pixel box', `<h1 style="width:1px;height:1px;overflow:hidden">${T}</h1>`],
  ['off to the left', `<h1 style="position:absolute;left:-9999px">${T}</h1>`],
  ['off the top', `<a href="#m" style="position:absolute;top:-100px">${T}</a>`],
  ['transparent', `<h1 style="opacity:0">${T}</h1>`],
  ['a transparent outer box', `<div style="opacity:0"><h1>${T}</h1></div>`],
  ['a transparent text color', `<h1 style="color:transparent">${T}</h1>`],
  ['font size 0', `<h1 style="font-size:0;height:20px">${T}</h1>`],
  ['text pushed out of its box', `<h1 style="text-indent:-9999px;height:20px">${T}</h1>`],
  ['a collapsed box', `<div style="height:0;overflow:hidden"><p>${T}</p></div>`],
  ['text directly in a collapsed box', `<div style="height:0;overflow:hidden">${T}</div>`],
  ['text in a collapsed box, in an element that makes no box', `<div style="height:0;overflow:hidden"><span style="display:contents">${T}</span></div>`],
  ['a closed details', `<details><summary>더 보기</summary><p>${T}</p></details>`],
  ['a closed drawer menu', `<nav style="position:fixed;left:0;width:200px;transform:translateX(-100%)"><p>${T}</p></nav>`],
  ['a slide that is not shown yet', `<div style="width:200px;overflow:hidden"><div style="display:flex;width:400px"><p style="width:200px">첫째</p><p style="width:200px">${T}</p></div></div>`],
  // The box runs 53 pixels past the bottom of the screen, so the last line stays off the screen even when scrolled to the end.
  ['the last row of a scroll box that runs off the bottom of the screen', `<p style="margin:0;height:53px">머리글</p><style>body{overflow:hidden;margin:0}</style><main style="height:100vh;overflow-y:auto"><div style="height:3000px"></div><p>${T}</p></main>`],
  ['off to the left of a box that does not scroll right', `<div style="height:200px;overflow:auto;position:relative;left:-100px"><p style="width:80px">${T}</p></div>`],
  ['text in two lines that are both clipped', `<div style="width:120px;height:22px;line-height:22px;overflow:hidden;clip-path:inset(0 60px 0 0)"><i style="display:inline-block;width:80px"></i><span>${T}</span></div>`],
  ['the lower part of a screen that does not scroll', `<style>body{overflow:hidden}</style><div style="height:3000px"></div><p>${T}</p>`],
] as const) test(`Does not pass text that cannot be seen: ${what}`, async () => {
  const app = await web.show(`<p>본문</p>${html}`, 200);
  await assert.rejects(app.expect(seen), /주문 내역/);
  await app.expect(unseen);
});

for (const [what, html] of [
  ['the lower part that scrolling shows', `<div style="height:3000px"></div><h1>${T}</h1>`],
  ['lower in a scroll box', `<div style="height:100px;overflow:auto"><div style="height:900px"></div><p>${T}</p></div>`],
  ['to the right in a scroll box', `<div style="width:200px;overflow-x:auto"><p style="margin-left:900px;width:100px">${T}</p></div>`],
  ['the lower part of a screen that does not scroll sideways', `<style>body{overflow-x:hidden}</style><div style="height:3000px"></div><p>${T}</p>`],
  ['the inner scroll of an app fixed to the height of the screen', `<style>body{overflow:hidden;margin:0}</style><div style="height:100vh;overflow:hidden"><main style="height:100%;overflow-y:auto"><div style="height:3000px"></div><p>${T}</p><div style="height:100px"></div></main></div>`],
  ['a right-to-left screen', `<style>html{direction:rtl}</style><div style="width:3000px"><p style="width:100px;margin-right:2500px">${T}</p></div>`],
  ['half transparent', `<h1 style="opacity:.4">${T}</h1>`],
  ['text filled with a background color', `<h1 style="background:linear-gradient(red,blue);-webkit-background-clip:text;-webkit-text-fill-color:transparent">${T}</h1>`],
  ['text inside a box filled with a background color', `<h1 style="background:linear-gradient(red,blue);background-clip:text;color:transparent"><span>${T}</span></h1>`],
  ['a strip of items scrolled sideways', `<div style="width:200px;overflow:hidden"><div style="display:flex;width:200px;transform:translateX(-400px)"><p style="flex:0 0 200px">첫째</p><p style="flex:0 0 200px">둘째</p><p style="flex:0 0 200px">${T}</p></div></div>`],
  ['an ellipsis', `<p style="width:40px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis">${T}</p>`],
  ['a menu shown outside a collapsed box', `<div style="position:relative"><div style="height:0;overflow:hidden"><p style="position:absolute;top:50px">${T}</p></div></div>`],
  ['text that comes out of a box with height 0', `<div style="height:0"><p>${T}</p></div>`],
  ['a dialog opened from a transparent box', `<div style="opacity:0;overflow:hidden;height:0;transform:scale(1)"><dialog id="d"><p>${T}</p></dialog></div><script>d.showModal()</script>`],
  ['a bar fixed inside a moved box', `<div style="transform:translateY(900px);height:50px"><p style="position:fixed;top:0">${T}</p></div>`],
  ['an open details', `<details open><summary>더 보기</summary><p>${T}</p></details>`],
  ['display:contents', `<div style="display:contents"><p>${T}</p></div>`],
  ['a shrunk scroll box', `<div style="transform:scale(.5);height:200px;overflow:auto"><div style="height:900px"></div><p>${T}</p></div>`],
] as const) test(`Calls text visible when it can be seen: ${what}`, async () => {
  const app = await web.show(`<p>본문</p>${html}`, 300);
  await app.expect(seen);
  await failsWith(app.expect(unseen), 'matches');
});

test('Hidden text is not mixed into the text of outer elements either', async () => {
  const app = await web.show(`<li id="price"><span style="${BLIND}">판매가</span>3,000원<i style="opacity:0">품절</i></li>`, 200);
  await app.expect({ visible: { id: 'price' }, text: '3,000원' });
});

test('Taps an icon button by the hidden text that names it', async () => {
  const app = await web.show(`<button style="width:40px;height:40px" onclick="S.hit=1"><span style="${BLIND}">검색</span></button>
    <a href="#go" style="display:block;width:40px;height:40px;text-indent:-9999px;overflow:hidden">장바구니</a>`);
  await app.tap({ text: '검색' });
  assert.equal(await web.inPage('S.hit'), 1);
  await app.tap({ role: 'link', name: '장바구니' });
  assert.equal(await web.inPage('location.hash'), '#go');
});

test('Works with checkboxes and fields that are drawn in their own style', async () => {
  const app = await web.show(`<label><input type="checkbox" id="a" style="${BLIND}"><b>약관 동의</b></label>
    <p style="position:relative"><input type="checkbox" id="b" style="position:absolute;opacity:0;width:20px;height:20px"><label for="b" style="padding-left:30px">광고 동의</label></p>
    <div style="position:relative"><input id="code" aria-label="인증번호" style="position:absolute;inset:0;opacity:0"><span>□□□□</span></div>`);
  await app.tap({ role: 'checkbox', name: '약관 동의' });
  await app.expect({ visible: { id: 'a' }, checked: true });
  await app.tap({ role: 'checkbox', name: '광고 동의' });
  await app.expect({ visible: { id: 'b' }, checked: true });
  await app.type({ id: 'code' }, '1234');
  await app.expect({ visible: { id: 'code' }, value: '1234' });
});

test('A button that appears on hover is tapped after it is seen to appear', async () => {
  const app = await web.show(`<style>.row button{opacity:0;transition:opacity .1s}.row:hover button{opacity:1}</style>
    <div class="row">바나나 <button onclick="S.hit=1">삭제</button></div><p><button style="opacity:0" onclick="S.bad=1">몰래 결제</button></p>`, 1_000);
  await app.expect({ notVisible: { text: '삭제' } });
  await app.tap({ text: '삭제' });
  assert.equal(await web.inPage('S.hit'), 1);
  await assert.rejects(app.tap({ text: '몰래 결제' }), /투명/);
  assert.equal(await web.inPage('S.bad'), undefined);
});
