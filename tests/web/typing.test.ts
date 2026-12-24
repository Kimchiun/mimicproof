import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { failsWith, lab } from './pages.ts';

// When the text left in the field differs from what was written.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const field = { field: '칸' };
/** A field that runs js at every character. t is the field and v is its value. */
const box = (js: string, attrs = '') => `<label>칸 <input id="t" ${attrs}></label><p id="tags"></p><p id="m"></p><button onclick="m.textContent='저장: '+t.value">저장</button><script>t.oninput=()=>{let v=t.value;${js}}</script>`;
const TAGS = "while(/[,\\s]/.test(v.trim()+(/[,\\s]$/.test(v)?',':''))&&/[^,\\s][,\\s]/.test(v)){const [,a,b]=/^\\s*([^,\\s]+)[,\\s](.*)$/.exec(v);tags.textContent+=a+'/';v=b}t.value=v";

for (const [what, html, typed, held] of [
  ['two tags', box(TAGS), '사과, 바나나', '바나나'],
  ['two tags, with a comma at the end', box(TAGS), '사과, 바나나,', ''],
  ['two emails', box(TAGS), 'a@x.com b@y.com', 'b@y.com'],
  ['a country code is added', box("v=v.replace(/\\D/g,'').replace(/^82/,'').replace(/^0/,'');t.value=v?'+82 '+v:''"), '01012345678', '+82 1012345678'],
  ['an address that is already written in front', box("t.value=v.replace(/^https?:\\/\\//,'')"), 'https://example.com', 'example.com'],
  ['turned into an emoji', box("t.value=v.replace(':)','🙂')"), '좋아요 :)', '좋아요 🙂'],
] as const) test(`A change that keeps the meaning leaves a note instead of failing: ${what}`, async () => {
  const app = await web.show(html);
  await app.type(field, typed);
  assert.equal((await web.inPage<string>('t.value')).trim(), held);
  await app.tap({ text: '저장' });
  await app.expect({ visible: { id: 'm' }, text: `저장: ${held}` });
  assert.equal(app.notes.length, 1, app.notes.join());
  assert.match(app.notes[0]!, /적은 것과 다르게 들어감/);
});

test('In a field that turns quotes into curly ones, the text went in as written', async () => {
  const app = await web.show(box("t.value=v.replace(\"'\",'’')"));
  await app.type(field, "don't");
  assert.deepEqual(app.notes, []);
});

for (const [what, js, attrs, typed, held] of [
  ['takes only three letters', 't.value=v.slice(0,3)', '', '가나다라', '가나다'],
  ['maxlength', '', 'maxlength="3"', '가나다라', '가나다'],
  ['takes only digits', "t.value=v.replace(/\\D/g,'')", '', '스물', ''],
  ['blocks the decimal point', "t.value=v.replace(/\\D/g,'')", '', '1.5', '15'],
] as const) {
  test(`Cannot move on unchecked when text is missing: ${what}`, async () => {
    const app = await web.show(box(js, attrs));
    await app.type(field, typed);
    await failsWith(app.tap({ text: '저장' }), 'typed', new RegExp(`입력[\\s\\S]*지금 칸에 있는 것: "${held}"[\\s\\S]*칸에 남은 값을 확인해야 함`));
    assert.equal(await web.inPage('m.textContent'), '');
    // It is not a pass even if this is the last step.
    const last = await web.show(box(js, attrs));
    await last.type(field, typed);
    last.finish();
    assert.match(last.flaws.join(), /적은 글자가 일부 들어가지 않음/);
  });
  test(`Checking the value that is left makes it a test of what the field blocks: ${what}`, async () => {
    const app = await web.show(box(`${js};m.textContent=t.value.length+'/3'`, attrs));
    await app.type(field, typed);
    await app.expect({ visible: { id: 'm' }, text: `${held.length}/3` });
    await app.expect({ visible: { id: 't' }, value: held });
    await app.tap({ text: '저장' });
    await app.expect({ visible: { id: 'm' }, text: `저장: ${held}` });
    app.finish();
    assert.deepEqual([app.notes, app.flaws], [[], []]);
    // If another value was written, the check fails.
    const other = await web.show(box(js, attrs), 200);
    await other.type(field, typed);
    await failsWith(other.expect({ visible: { id: 't' }, value: typed }), 'matches');
  });
}

test('Leaves no note when the value is checked, even if the app added something', async () => {
  const app = await web.show(box("t.value=v.replace(/원?$/,'원')"));
  await app.type(field, '5');
  await app.expect({ visible: field, value: '5원' });
  assert.deepEqual(app.notes, []);
});

test('Fails right away when part of a password is missing', async () => {
  const app = await web.show(box('t.value=v.slice(0,3)', 'type="password"'));
  await failsWith(app.type(field, 'abcdef'), 'typed', /3글자/);
});

for (const [what, sizes, typed] of [['phone number', [3, 4, 4], '01012345678'], ['business number', [3, 2, 5], '1234567890']] as const) test(`Types across fields of different lengths at once: ${what}`, async () => {
  const app: App = await web.show(sizes.map((n, i) => `<input aria-label="${i ? `뒤 ${i}` : '칸'}" maxlength="${n}" oninput="if(value.length>=${n})nextElementSibling?.focus()">`).join(''));
  await app.type({ name: '칸' }, typed);
  assert.equal(await web.inPage("[...document.querySelectorAll('input')].map((e)=>e.value).join('')"), typed);
  assert.deepEqual(app.notes, []);
});

test('Does not put the extra text into a next field of another kind', async () => {
  const app = await web.show(`<input aria-label="칸" maxlength="8" oninput="if(value.length>=8)nextElementSibling.focus()"><input aria-label="전화번호" maxlength="11">`, 600);
  await failsWith(app.type({ name: '칸' }, '199001011'), 'focused');
  assert.equal(await web.inPage("document.querySelectorAll('input')[1].value"), '');
});

// Not every field that empties at a comma or space is a tag field.
const CHIP = (key: string, js: string) => `<p id="n">0/20</p><p id="l"></p><input aria-label="칸"><script>const t=document.querySelector('input'),names={'hana@x.com':'하나 김','bada@x.com':'이바다'},add=(s)=>{const b=document.createElement('b');b.textContent=s;l.append(b,' ')};t.oninput=()=>{const v=t.value.slice(0,-1).trim();if(t.value.at(-1)==='${key}'&&v.length>1){t.value='';${js}}}</script>`;
for (const [what, html, typed, kept] of [
  ['shown as it is', CHIP(',', 'add(v)'), '사과,바나나,', true], ['takes an address and shows a name', CHIP(',', 'add(names[v])'), 'hana@x.com,bada@x.com,', true], ['shown after 0.5 seconds', CHIP(',', 'setTimeout(()=>add(names[v]),500)'), 'hana@x.com,bada@x.com,', true],
  ['typing a space loses the text before it', CHIP(' ', ''), '김밥 하늘', false], ['typing a comma loses the text before it', CHIP(',', ''), '서울, 강남', false], ['the text is lost and only the count changes', CHIP(' ', "n.textContent='1/20'"), '김밥 하늘', false],
] as const) test(`Text that a field takes has to appear on the screen: ${what}`, async () => {
  const app = await web.show(html);
  await app.type(field, typed);
  app.finish();
  assert.equal(app.flaws.length === 0, kept, app.flaws.join());
  assert.equal(app.notes.length, kept ? 1 : 0, app.notes.join());
});
