import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { failsWith, lab } from './pages.ts';

// If we say that we tapped or typed, the app must really have received it.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

/** When not all of the text went in, it fails once the test goes on to the next action without checking the value of the field. */
const short = async (app: App, id: string, text: string, detail = /./, options = {}) => { await app.type({ id }, text, options); await failsWith(app.press('tab'), 'typed', detail); };
const BLIND = 'position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0)';

test('Taps a link that has no box where its text is drawn', async () => {
  const app = await web.show('<div style="border:1px solid"><a href="#" style="display:contents" onclick="S.hit=1">상품 보기</a></div>');
  await app.tap({ text: '상품 보기' });
  assert.equal(await web.inPage('S.hit'), 1);
  await app.tap({ role: 'link', name: '상품 보기' });
});

test('Does not tap the outer box instead when the button is not visible', async () => {
  const app = await web.show('<div style="height:60px" onclick="S.box=1"><button style="width:0;height:0;padding:0;border:0;overflow:hidden" onclick="S.hit=1">삭제</button></div>', 300);
  await assert.rejects(app.tap({ text: '삭제' }), /삭제/);
  assert.equal(await web.inPage('S.box'), undefined);
});

test('Taps a button with a number badge or hidden text by the name people see', async () => {
  const app = await web.show(`<button onclick="S.cart=1">장바구니 <span>3</span></button><button onclick="S.pay=(S.pay??0)+1">결제<span style="${BLIND}"> 새 창에서 열림</span></button>
    <p id="price">5,000원<span style="${BLIND}">할인가</span></p>`);
  await app.tap({ text: '장바구니' });
  assert.equal(await web.inPage('S.cart'), 1);
  await app.tap({ text: '결제' });
  await app.tap({ role: 'button', name: '결제' });
  assert.equal(await web.inPage('S.pay'), 2);
  await app.expect({ visible: { id: 'price' }, text: '5,000원' });
});

const CODE = `<div id="o"><input id="code" maxlength="1"><input maxlength="1"><input maxlength="1"><input maxlength="1"></div>
  <script>{const i=[...o.children];i.forEach((e,k)=>e.oninput=()=>FOCUS)}</script>`;
for (const [what, focus] of [['right away', 'i[k+1]?.focus()'], ['after the screen is drawn again', 'requestAnimationFrame(()=>i[k+1]?.focus())']] as const) test(`Types a whole code that moves to the next field after each digit: moves ${what}`, async () => {
  const app = await web.show(CODE.replace('FOCUS', focus));
  await app.type({ id: 'code' }, '1234');
  assert.equal(await web.inPage(`[...o.children].map((e) => e.value).join('')`), '1234');
});

test('The app gets the events of typing', async () => {
  const app = await web.show(`<input id="q" onkeydown="S.down=(S.down??'')+event.key" onkeyup="b.disabled=!this.value"><button id="b" disabled onclick="S.hit=1">검색</button>
    <input id="digits" onkeydown="if(!/\\d/.test(event.key))event.preventDefault()"><input id="ko" oninput="S.n=(S.n??0)+1">`);
  await app.type({ id: 'q' }, 'abc');
  assert.equal(await web.inPage('S.down'), 'abc');
  await app.tap({ text: '검색' });
  assert.equal(await web.inPage('S.hit'), 1);
  await short(app, 'digits', '1a2');
  assert.equal(await web.inPage('digits.value'), '12');
  await app.type({ id: 'ko' }, '김하늘');
  assert.equal(await web.inPage('ko.value'), '김하늘');
});

test('Reports when something other than what was written went in', async () => {
  const app = await web.show(`<input id="n" type="number"><input id="three" maxlength="3"><input id="card" oninput="this.value=this.value.replace(/\\D/g,'').replace(/(.{4})(?=.)/g,'$1-')">`);
  await app.type({ id: 'card' }, '1234567812345678');
  await app.type({ id: 'card' }, '1234 5678');
  assert.deepEqual(app.notes, []);
  await short(app, 'n', '세 개', /지금 칸에 있는 것: ""/);
  await short(app, 'three', '12345', /지금 칸에 있는 것: "123"/);
  await short(app, 'three', '비밀번호1234', /지금 칸에 있는 것: 3글자/, { secret: true });
});

test('A count does not skip the other checks', async () => {
  const app = await web.show('<button id="buy" disabled>품절</button>', 200);
  await failsWith(app.expect({ visible: { id: 'buy' }, count: 1, enabled: true }), 'matches');
  await failsWith(app.expect({ visible: { id: 'buy' }, count: 1, text: '구매하기' }), 'matches');
  await app.expect({ visible: { id: 'buy' }, count: 1, enabled: false, text: '품절' });
});

test('Does not pass when another document covers the button at the moment of the tap', async () => {
  const app = await web.show(`<button id="save" onclick="S.hit=1">저장</button><iframe id="f" src="/frame" style="display:none;position:fixed;inset:0;width:100%;height:100%"></iframe><script>save.onmouseenter=()=>{f.style.display='block'}</script>`, 500);
  await failsWith(app.tap({ text: '저장' }), 'receives-touch', /iframe/);
});

test('A box with nothing drawn in it is not visible, but it can be tapped', async () => {
  const app = await web.show(`<div id="empty" style="padding:20px" onclick="S.hit=1"></div><div id="bar" style="width:50px;height:8px;background:red"></div><div id="line" style="height:20px;border:1px solid"></div>
    <div id="pic"><svg width="20" height="20"><circle r="9"/></svg></div><style>#mark::before{content:"✓"}</style><div id="mark"></div>`, 200);
  await failsWith(app.expect({ visible: { id: 'empty' } }), 'visible', /빈 상자/);
  for (const id of ['bar', 'line', 'pic', 'mark']) await app.expect({ visible: { id } });
  await app.tap({ id: 'empty' });
  assert.equal(await web.inPage('S.hit'), 1);
});

const ONLY = (js: string) => `<input id="a" oninput="this.value=${js}">`;
for (const [name, html, text, value, told] of [
  ['the decimal point is lost', ONLY("this.value.replace(/\\D/g,'')"), '1.5', '15', 'lost'],
  ['the minus sign is lost', ONLY("this.value.replace(/\\D/g,'')"), '-5000', '5000', 'lost'],
  ['the range sign is lost', ONLY("this.value.replace(/\\D/g,'')"), '3-5', '35', true],
  ['the percent sign is lost', ONLY("this.value.replace(/\\D/g,'')"), '10%', '10', 'lost'],
  ['the text is cut off', '<input id="a" maxlength="3">', '12345', '123', 'lost'],
  ['a decimal point appears', '<input id="a" onkeyup="if(event.key==\'0\'&&this.value==\'1000\')this.value=\'10.00\'">', '1000', '10.00', true],
  ['it turns negative', '<input id="a" onkeyup="if(this.value==\'50\')this.value=\'-50\'">', '50', '-50', true],
  ['a unit is added', '<input id="a" onkeyup="if(this.value==\'50\')this.value=\'50원\'">', '50', '50원', true],
  ['hyphens are added to a phone number', ONLY("this.value.replace(/\\D/g,'').replace(/^(\\d{3})(\\d{4})(\\d)/,'$1-$2-$3')"), '01012345678', '010-1234-5678', false],
  ['commas are added to an amount', ONLY("Number(this.value.replace(/\\D/g,'')).toLocaleString('ko')"), '15000', '15,000', false],
  ['it turns into capitals', ONLY('this.value.toUpperCase()'), 'welcome10', 'WELCOME10', false],
  ['a card number is spaced out', ONLY("this.value.replace(/\\D/g,'').replace(/(.{4})(?=.)/g,'$1 ')"), '4111222233334444', '4111 2222 3333 4444', false],
  ['it goes in as it is', '<input id="a">', '-1.5% (A/B)', '-1.5% (A/B)', false],
  ['the app drops the commas', ONLY("this.value.replace(/\\D/g,'')"), '1,512,000', '1512000', false],
  ['the app drops the hyphens of a phone number', ONLY("this.value.replace(/\\D/g,'')"), '010-1234-5678', '01012345678', false],
  ['the app adds the dots of a date', ONLY("this.value.replace(/\\D/g,'')"), '2026.12.23', '20261223', false],
  ['a digit is lost from separated text', '<input id="a" oninput="this.value=this.value.replace(/\\D/g,\'\').slice(0,8)">', '010-1234-5678', '01012345', 'lost'],
  ['the dots of an IP address are lost', ONLY("this.value.replace(/\\D/g,'')"), '192.168.0.1', '19216801', true],
  ['the dots of an IP address with two-digit parts are lost', ONLY("this.value.replace(/\\D/g,'')"), '10.20.30.40', '10203040', true],
  ['the hyphen of a house number is lost', ONLY("this.value.replace(/\\D/g,'')"), '12-3-4', '1234', true],
  ['the dots of a version are lost', ONLY("this.value.replace(/\\D/g,'')"), '1.2.3', '123', true],
  ['the app drops the hyphens of a business number', ONLY("this.value.replace(/\\D/g,'')"), '123-45-67890', '1234567890', false],
  ['the comma is not a thousands separator', ONLY("this.value.replace(/\\D/g,'')"), '1,5', '15', true],
  ['a date with dots goes in as it is', '<input id="a">', '2026.12.23', '2026.12.23', false],
] as const) test(`${told === 'lost' ? 'Fails' : told ? 'Leaves a note' : 'Says nothing'} when something else went in: ${name}`, async () => {
  const app = await web.show(html);
  if (told === 'lost') await short(app, 'a', text); else await app.type({ id: 'a' }, text);
  assert.equal(await web.inPage('a.value'), value);
  assert.equal(app.notes.some((n) => /다르게 들어감/.test(n)), told === true, app.notes.join());
});

test('A field that the app takes and empties right after typing does not count as missing text', async () => {
  const app = await web.show(`<input id="code" oninput="if(this.value.length==4){S.code=this.value;this.value=''}"><input id="tag" onkeydown="if(event.key==','){event.preventDefault();S.tag=this.value;tags.textContent=this.value;this.value=''}"><p id="tags"></p><input id="num" oninput="this.value=this.value.replace(/\\D/g,'')">`);
  await app.type({ id: 'code' }, '1234');
  await app.type({ id: 'tag' }, '사과,');
  assert.deepEqual(await web.inPage('[S.code,S.tag]'), ['1234', '사과']);
  // The tag shows up on the screen, but nothing tells what became of the code.
  assert.equal(app.notes.length, 1, app.notes.join());
  await short(app, 'num', 'abc');
  await short(app, 'num', 'a');
});

test('Does not say that something is in the way of a button that stays transparent', async () => {
  const app = await web.show('<button style="opacity:0" onclick="S.tapped=1">저장</button><p>주문</p>');
  await assert.rejects(app.tap({ text: '저장' }), (e: Error & { condition?: string }) => e.condition === 'visible' && /투명해서 보이지 않음/.test(e.message) && !/가로막/.test(e.message));
  assert.equal(await web.inPage('S.tapped'), undefined);
});

