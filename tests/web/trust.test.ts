import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Checks that a pass is really a pass and that secret values do not get out.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

for (const [what, html] of [
  ['the text inside', '<button disabled onclick="S.hit=1"><span>결제</span></button>'],
  ['aria-disabled', '<div role="button" aria-disabled="true"><i><b>결제</b></i></div>'],
  ['the name of a checkbox', '<label><input type="checkbox" disabled><span>결제</span></label>'],
  ['shadow DOM', '<x-b><span>결제</span></x-b><script>customElements.define("x-b",class extends HTMLElement{constructor(){super();this.attachShadow({mode:"open"}).innerHTML="<button disabled><slot></slot></button>"}})</script>'],
] as const) test(`Does not tap a disabled element: ${what}`, async () => {
  const app = await web.show(html, 400);
  await failsWith(app.tap({ text: '결제' }), 'enabled');
  await failsWith(app.expect({ visible: { text: '결제' }, enabled: true }), 'matches');
  assert.equal(await web.inPage('S.hit'), undefined);
});

test('Taps what can be tapped inside a disabled group', async () => {
  const app = await web.show('<fieldset disabled><legend><button onclick="S.hit=1"><span>펼치기</span></button></legend></fieldset><label><input type="checkbox" disabled><a href="#terms">약관</a></label>');
  await app.tap({ text: '펼치기' });
  assert.equal(await web.inPage('S.hit'), 1);
  await app.tap({ text: '약관' });
  assert.equal(await web.inPage('location.hash'), '#terms');
});

test('When another button covers it as the mouse arrives, fails without tapping that button', async () => {
  const app = await web.show(`<button id="save" onclick="S.saved=1">저장</button><button id="m" style="display:none;position:fixed;inset:0" onclick="S.deleted=1" onmousedown="S.down=1">전체 삭제</button>
    <script>save.onmouseenter=()=>{m.style.display='block'}</script>`);
  await failsWith(app.tap({ id: 'save' }), 'receives-touch', /전체 삭제/);
  assert.deepEqual(await web.inPage('S'), {});
});

test('A link to another screen also counts as a confirmed tap', async () => {
  const app = await web.show('<a href="/next">다음</a>');
  await app.tap({ text: '다음' });
  assert.match(await web.inPage('location.href'), /next$/);
  assert.deepEqual(app.notes, []);
});

test('When the focus moves to another field while typing, the password does not go into that field', async () => {
  for (let ms = 0; ms < 100; ms += 9) {
    const app = await web.show(`<input id="email"><input id="pw" type="password"><script>pw.addEventListener('focus',()=>setTimeout(()=>email.focus(),${ms}),{once:true})</script>`);
    await app.type({ id: 'pw' }, 'shop-비밀-1', { secret: true });
    assert.deepEqual(await web.inPage('[email.value, pw.value]'), ['', 'shop-비밀-1'], `${ms}ms`);
  }
  const thief = await web.show(`<input id="email"><input id="pw" type="password"><script>pw.addEventListener('focus',()=>email.focus())</script>`);
  await failsWith(thief.type({ id: 'pw' }, 'shop-pass-1', { secret: true }), 'focused');
  assert.equal(await web.inPage('email.value'), '');
});

test('Typing changes the content, and the app notices', async () => {
  const app = await web.show(`<input id="a" value="예전" oninput="S.a=this.value" onchange="S.changed=1"><textarea id="b">예전</textarea><div id="c" contenteditable role="textbox">예전</div>
    <input id="d" type="date" oninput="S.d=this.value"><input id="n" type="number"><input id="m" maxlength="3">`);
  await app.type({ id: 'a' }, '새 값');
  await app.type({ id: 'b' }, '첫 줄\n둘째 줄');
  await app.type({ id: 'c' }, '새 글');
  await app.type({ id: 'd' }, '2026-12-23');
  await app.type({ id: 'n' }, '-1.5');
  await app.press('tab');
  await app.type({ id: 'm' }, '12345');
  await failsWith(app.press('tab'), 'typed');
  assert.deepEqual(await web.inPage('[S.a, S.changed, b.value, c.textContent, S.d, n.value, m.value]'), ['새 값', 1, '첫 줄\n둘째 줄', '새 글', '2026-12-23', '-1.5', '123']);
  await app.clear({ id: 'a' });
  assert.equal(await web.inPage('a.value'), '');
  await assert.rejects(app.type({ id: 'd' }, '12월 23일'), /2026-12-23/);
});

// Makes the secret text red and counts the red points in the picture.
const red = async (png: Uint8Array) => web.inPage<number>(`(async()=>{const b=await createImageBitmap(await (await fetch('data:image/png;base64,${Buffer.from(png).toString('base64')}')).blob());const c=new OffscreenCanvas(b.width,b.height).getContext('2d');c.drawImage(b,0,0);const d=c.getImageData(0,0,b.width,b.height).data;let n=0;for(let i=0;i<d.length;i+=4)if(d[i]>150&&d[i+1]<90&&d[i+2]<90)n++;return n})()`);
const RED = 'color:#f00;font:30px monospace';
for (const [where, html] of [
  ['a normal screen', `<input id="card" style="${RED}">`],
  ['a dialog', `<dialog id="d"><input id="card" style="${RED}"></dialog><script>d.showModal()</script>`],
  ['a moving screen', `<style>@keyframes s{to{transform:translate(600px,500px)}}</style><div style="width:400px;animation:s .3s infinite alternate linear paused" id="w"><input id="card" style="${RED};transition:color 5s"></div><script>card.oninput=()=>{w.style.animationPlayState='running'}</script>`],
  ['a screen shown again', `<input id="card" style="${RED}" oninput="o.textContent=this.value;p.textContent=this.value.replace(/(.{4})/g,'$1 ')"><p>카드: <b id="o" style="${RED}"></b></p><p id="p" style="${RED}"></p>`],
] as const) test(`No secret is left in the screenshot: ${where}`, async () => {
  const app = await web.show(html);
  await app.type({ id: 'card' }, '5111222233339999'); // A number typed as a secret once is hidden in later tests too, so use another number.
  assert.ok(await red(await app.screenshot()) > 100, 'It must show without the mask, or this test means nothing');
  const hidden = await web.show(html);
  await hidden.type({ id: 'card' }, '4111222233334444', { secret: true });
  assert.equal(await red(await hidden.screenshot()), 0);
  // After the picture is taken, the screen is back to normal.
  assert.equal(await web.inPage(`getComputedStyle(card).color`), 'rgb(255, 0, 0)');
});

test('Text is compared with all the visible text inside the element', async () => {
  const app = await web.show(`<h1 id="done">주문이 완료되었습니다<b>만 결제는 실패했습니다</b></h1><p id="bal"><span>-</span>5,000원</p><p id="total">합계 <b>4,500원</b></p>
    <p id="old">3,000원<span style="display:none">4,000원</span></p><div id="box"><div>첫째</div><div>둘째</div></div><p id="up" style="text-transform:uppercase">new</p>`, 300);
  await failsWith(app.expect({ visible: { id: 'done' }, text: '주문이 완료되었습니다' }), 'matches', /결제는 실패/);
  await failsWith(app.expect({ visible: { text: '주문이 완료되었습니다' } }), 'exists', /결제는 실패/);
  await failsWith(app.expect({ visible: { id: 'bal' }, text: '5,000원' }), 'matches', /-5,000원/);
  await app.expect({ visible: { id: 'total' }, text: '합계 4,500원' });
  await app.expect({ visible: { text: '합계 4,500원' } });
  await app.expect({ visible: { id: 'old' }, text: '3,000원' });
  await app.expect({ visible: { id: 'box' }, text: '첫째 둘째' });
  await app.expect({ visible: { id: 'up' }, text: 'NEW' });
});

// The page cuts three kinds of text before the tool can look for secrets in them.
for (const [where, html, cut] of [
  ['of what covers a button, 40 characters', (key: string) => `<button>저장</button><div style="position:fixed;inset:0;top:60px"></div><div style="position:fixed;inset:0;background:#fff">${'새 키 '.repeat(8)}${key}</div>`, 40],
  ['of the name of a link, 300 characters', (key: string) => `<a href="#">${'새 키 '.repeat(73)}${key}</a>`, 300],
  ['of an element around the text, 500 characters', (key: string) => `<ul><li><b>${'새 키 '.repeat(123)}${key}</b><b> </b></li></ul>`, 500],
] as const) for (const [form, key, shown] of [
  ['as it is', 'tok9-Z81kQwLmXy72', 'tok9-Z81kQwLmXy72'], ['longer than the text that is left', `eyJh${'Zk3Qv8'.repeat(150)}`, `eyJh${'Zk3Qv8'.repeat(150)}`], ['with spaces', '4821773091562048', '4821 7730 9156 2048'],
] as const) test(`No part of a secret is left at the end ${where}: ${form}`, async () => {
  const app = await web.show(`<input id="pw" type="password"><script>pw.oninput=()=>setTimeout(()=>{document.body.innerHTML=${JSON.stringify(html(shown)).replaceAll('</', '<\\/')}},0)</script>`, 300);
  await app.type({ id: 'pw' }, key, { secret: true });
  const told = await app.tap(cut === 40 ? { text: '저장' } : cut === 300 ? { role: 'link', name: '없는 이름' } : { role: 'listitem', name: '없는 이름' }).then(() => assert.fail(), (e: Error) => e.message);
  const seen = `${told}\n${app.screen!.nodes.map((n) => [n.name, n.text].map((s) => s && app.redact(s)).join('\n')).join('\n')}`;
  assert.match(seen, /새 키 \(가려진 값\)/);
  for (let i = 0; i + 4 <= shown.length; i++) assert.ok(!seen.includes(shown.slice(i, i + 4)), `${shown.slice(i, i + 4)} is left in: ${seen.slice(0, 900)}`);
});

test('No part of a secret is left in an error that the browser has cut, and other errors stay as they are', async () => {
  const key = `eyJh${'Zk3Qv8'.repeat(40)}`, app = await web.show(`<input id="pw" type="password"><button onclick="console.error('저장 실패',{Authorization:'Bearer '+pw.value});console.error([pw.value]);console.error({e:new Error(pw.value)});console.error(['x'.repeat(40)+pw.value+' '+'y'.repeat(48)]);JSON.parse(pw.value+' is no JSON')">저장</button><button onclick="console.error('저장 중… 실패',{a:1});console.error({a:1,b:'중…',c:'x'.repeat(40),d:3,e:4,f:5,g:6});console.error('x'.repeat(120)+'…'+'y'.repeat(60))">취소</button>`, 300);
  const errors = () => app.driver.events().filter((e) => e.level === 'error');
  await app.type({ id: 'pw' }, key, { secret: true });
  await app.tap({ text: '저장' });
  const cut = errors();
  assert.ok(cut.length === 5 && cut.every((e) => e.message.includes('Zk3Q')), JSON.stringify(cut)); // The browser has cut all of them, and the tool gets them like that.
  for (const e of cut) assert.doesNotMatch(app.redactEvent(e), /eyJh|Zk3Q/);
  await app.tap({ text: '취소' });
  const other = errors().slice(cut.length);
  assert.deepEqual([other.length, other.some((e) => e.cut), other.map((e) => app.redactEvent(e))], [3, false, other.map((e) => e.message)]);
});
