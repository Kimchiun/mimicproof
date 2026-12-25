import '../ko.ts';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { failsWith, lab } from './pages.ts';
import { parseFlow } from '../../src/core/flow.ts';

const web = await lab();
after(() => web.close());
const run = async (app: Awaited<ReturnType<typeof web.show>>, steps: string) => {
  for (const s of parseFlow(`app: shop\nsteps:\n${steps}`, { file: 't.yaml', env: {}, include: () => { throw new Error(); } }).steps) await s.run(app);
};

test('Reads the state of a checkbox that is turned into an on/off switch', async () => {
  const app = await web.show('<label><input type="checkbox" role="switch" id="a" checked> 알림</label><label><input type="checkbox" role="switch" id="b"> 광고</label><button role="switch" aria-checked="true" id="c">위치</button><label><input type="checkbox" role="button" id="d" checked> 굵게</label>');
  for (const [id, checked] of [['a', true], ['b', false], ['c', true], ['d', true]] as const) await app.expect({ visible: { id }, checked });
  await app.tap({ role: 'switch', name: '광고' });
  await app.expect({ visible: { role: 'switch', name: '광고' }, checked: true });
});

test('Also types into a field with autocomplete', async () => {
  const app = await web.show('<input role="combobox" id="q" aria-label="검색어"><input type="file" id="f">');
  await app.type({ id: 'q' }, '사과');
  assert.equal(await web.inPage('q.value'), '사과');
  await failsWith(app.type({ id: 'f' }, '사진'), 'editable');
});

test('Finds a field from the text of its label alone', async () => {
  const app = await web.show(`<h2>받는 사람</h2><label for="n">받는 사람 *</label><input id="n"><label>주소: <input id="a"></label><input id="m" placeholder="배송 메모"><input role="combobox" aria-label="City" id="c">`);
  await run(app, '  - type: { into: 받는 사람, text: 김하늘 }\n  - type: { into: 주소, text: 서울 }\n  - type: { into: 배송 메모, text: 문 앞 }\n  - type: { into: city, text: 중구 }\n  - clear: 주소\n');
  assert.deepEqual(await web.inPage('[n.value, a.value, m.value, c.value]'), ['김하늘', '', '문 앞', '중구']);
});

test('When a field is not found, names the fields on the screen', async () => {
  const app = await web.show('<label>주소 <input></label><input id="q"><p>받는 사람</p><label>이름 <input></label><label>이름 <input></label>', 300);
  await failsWith(run(app, '  - type: { into: 받는 사람, text: 김 }\n'), 'exists', /입력란 "받는 사람"[\s\S]*화면에 있는 입력란: "주소", id="q"/);
  await failsWith(run(app, '  - type: { into: 이름, text: 김 }\n'), 'unique');
  // If the text itself was picked, tells how to pick the field.
  const label = await web.show('<label for="n">받는 사람</label><input id="n">', 300);
  await failsWith(label.type({ text: '받는 사람' }, '김'), 'editable', /into: 받는 사람/);
});

test('When there is nothing to tap or to check, names the buttons on the screen', async () => {
  const app = await web.show('<button>취소</button><a href="#">홈으로</a><button style="opacity:0">숨은 버튼</button><p>안내</p>', 300);
  await failsWith(app.tap({ id: 'pay' }), 'exists', /화면에 있는 버튼과 링크: "취소", "홈으로"$|화면에 있는 버튼과 링크: "취소", "홈으로"\n/m);
  await failsWith(app.expect({ visible: { id: 'pay' } }), 'exists', /화면에 있는 버튼과 링크: "취소", "홈으로"\n/);
});

test('Tells for how long a message was there that has gone away again', async () => {
  const app = await web.show(`<button onclick="setTimeout(()=>{const p=document.body.appendChild(document.createElement('p'));p.textContent='저장하지 못했습니다';setTimeout(()=>p.remove(),500)},100)">저장</button>`, 1_500);
  await app.tap({ text: '저장' });
  await failsWith(app.expect({ visible: { text: '저장했습니다' } }), 'exists', /떴다가 사라진 글자: "저장하지 못했습니다" \(0\.[4-9]초\)/);
});

test('When the screen did not change, says what was tapped, and says nothing for actions that do not change text', async () => {
  const app = await web.show('<label><input type="checkbox" id="c"> 문 앞에 두기</label><button>주문</button><input id="n">', 300);
  await app.tap({ text: '주문' });
  await failsWith(app.expect({ visible: { text: '완료' } }), 'exists', /마지막으로 누른 것: .*"주문"[\s\S]*글자는 누르기 전과 같음/);
  await app.tap({ id: 'c' });
  await failsWith(app.expect({ visible: { text: '완료' } }), 'exists', /^((?!달라지지 않음)[\s\S])*$/);
  await app.type({ id: 'n' }, '김');
  await failsWith(app.expect({ visible: { text: '완료' } }), 'exists', /^((?!달라지지 않음)[\s\S])*$/);
});

test('When the last tap opened a new window that is still open, says so', async () => {
  const link = (words: string, more = '') => `<a href="/frame?token=abc123" target="_blank" ${more}>${words}</a>`, missing = { visible: { text: '카드 결제' } }, opened = /마지막으로 누른 것: .*"약관".*새 창이 열림/, none = /^((?!새 창)[\s\S])*$/;
  const app = await web.show(`${link('약관')}<button>그대로</button>`, 400);
  await app.tap({ text: '약관' });
  await assert.rejects(app.expect(missing), (e: Error) => { assert.match(e.message, opened); assert.doesNotMatch(e.message, /누르기 전과 같음|abc123/); return true; });
  // A window from an earlier tap is not what this one has done.
  await app.tap({ text: '그대로' });
  await failsWith(app.expect(missing), 'exists', none);
  const both = await web.show(`${link('약관', 'onclick="p.textContent=\'팝업을 허용해 주세요\'"')}<p id="p"></p>`, 400);
  await both.tap({ text: '약관' });
  await failsWith(both.expect(missing), 'exists', /나타난 글자: "팝업을 허용해 주세요"[\s\S]*새 창이 열림/);
  // A link to a file opens a window that closes again as the download begins.
  const closed = await web.show('<a href="/file" target="_blank">받기</a><button onclick="const w=window.open(\'/frame\');setTimeout(()=>w.close(),100)">잠깐</button><button onclick="setTimeout(()=>window.open(\'/frame\'),700)">나중에</button>', 1_000);
  for (const words of ['받기', '잠깐']) { await closed.tap({ text: words }); await failsWith(closed.expect(missing), 'exists', none); }
  await closed.tap({ text: '나중에' });
  await failsWith(closed.expect(missing), 'exists', /새 창이 열림/);
  // The server of the new window takes its time. Each window is told once.
  web.wait = 1_500;
  const slow = await web.show('<a href="/wait" target="_blank">약관</a>', 300);
  await slow.tap({ text: '약관' });
  const told = () => web.driver.events().filter((e) => /\/wait$/.test(e.message)).map((e) => e.window);
  assert.deepEqual(told(), ['open']);
  await failsWith(slow.expect(missing), 'exists', /새 창이 열림/);
  await web.inPage('new Promise((r) => setTimeout(r, 1500))');
  assert.deepEqual(told(), ['open']);
});

test('A secret made only of spaces does not mask other text', async () => {
  const app = await web.show('<input id="p"><p>주문 완료</p>', 300);
  await app.type({ id: 'p' }, ' ', { secret: true });
  assert.equal(app.redact('  주문 완료'), '  주문 완료');
});
