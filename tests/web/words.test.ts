import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// How the text on the screen is compared with the text in a test.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

test('Finds an error on the screen with quotes typed on a keyboard', async () => {
  const app = await web.show('<h1>Settings</h1><p>We couldn’t save your changes</p><p>Loading…</p>', 500);
  for (const text of ["We couldn't save your changes", 'Loading...']) {
    await failsWith(app.expect({ notVisible: { text } }), 'matches', /보이면 안 되는 요소가 보임/);
    await app.expect({ visible: { text } });
  }
});

test('Treats them as the same text when tapping, typing and checking values and text too', async () => {
  const app = await web.show('<label>Friend’s name <input></label><button data-testid="b" onclick="this.textContent=\'You’re in — welcome\'">Don’t wait</button>', 1_000);
  await app.type({ field: "Friend's name" }, 'O’Neil');
  await app.expect({ visible: { field: "Friend's name" }, value: "O'Neil" });
  await app.tap({ role: 'button', name: "Don't wait" });
  await app.expect({ visible: { id: 'b' }, text: "You're in - welcome" });
  await failsWith(app.expect({ visible: { id: 'b' }, text: "You're in - Welcome" }), 'matches');
});

for (const [what, js] of [
  ['right after the tap', "alert('저장하지 못했습니다')"],
  ['later', "setTimeout(()=>alert('저장하지 못했습니다'),300)"],
  ['one of several lines', "alert('알림\\n저장하지 못했습니다\\n다시 해 주세요')"],
] as const) test(`An error in an alert also counts as shown: ${what}`, async () => {
  const app = await web.show(`<h1>설정</h1><button onclick="${js}">저장</button><button>취소</button>`, 900);
  await app.tap({ text: '저장' });
  await app.expect({ visible: { text: '설정' } });
  await failsWith(app.expect({ notVisible: { text: '저장하지 못했습니다' } }), 'matches', /알림 창에 나옴: "[\s\S]*저장하지 못했습니다/);
  // After the next action, earlier windows no longer matter.
  await app.tap({ text: '취소' });
  await app.expect({ notVisible: { text: '저장하지 못했습니다' } });
});

test('Also counts an alert that appears while typing', async () => {
  const app = await web.show(`<label>이름 <input oninput="alert('쓸 수 없는 이름입니다')"></label>`, 600);
  await app.type({ field: '이름' }, '가');
  await failsWith(app.expect({ notVisible: { text: '쓸 수 없는 이름입니다' } }), 'matches', /알림 창에 나옴/);
  assert.match(web.driver.events().at(-1)!.message, /쓸 수 없는 이름입니다/);
});

const TRASH = '<svg width="20" height="20"><circle cx="10" cy="10" r="9"/></svg>';
for (const [how, html] of [
  ['aria-label', `<button aria-label="삭제">${TRASH}</button>`],
  ['text pushed off the screen', '<button style="text-indent:-9999px;overflow:hidden;width:60px;height:30px;background:red">삭제</button>'],
  ['text clipped to 1 pixel', `<button>${TRASH}<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">삭제</span></button>`],
  ['text of size 0', `<button style="font-size:0">${TRASH}삭제</button>`],
  ['a transparent text color', `<button style="color:transparent">${TRASH}삭제</button>`],
] as const) test(`A button that is only a picture is not visible by text, but is visible by role and name: ${how}`, async () => {
  const app = await web.show(`${html}<p>설정</p>`, 300);
  await failsWith(app.expect({ visible: { text: '삭제' } }), 'visible', /role: button, name: 삭제/);
  await app.expect({ visible: { role: 'button', name: '삭제' } });
  await app.tap({ role: 'button', name: '삭제' });
});

for (const [how, html] of [
  ['aria-label', `<button aria-label="삭제">${TRASH}</button>`], ['the title of an SVG picture', '<button><svg width="20" height="20"><title>삭제</title><circle cx="10" cy="10" r="9"/></svg></button>'], ['the alt of a picture', '<button><img alt="삭제" width="20" height="20" src="/white.gif"></button>'],
] as const) test(`Tapping a picture button by its text shows the line to write instead: ${how}`, async () => {
  const app = await web.show(`${html}<button>삭제한 항목 보기</button>`, 300);
  await failsWith(app.tap({ text: '삭제' }), 'exists', /tap: \{ role: button, name: 삭제 \}/);
  await app.tap({ role: 'button', name: '삭제' });
  // Nothing has that name, so there is nothing to suggest.
  const e = await app.tap({ text: '저장' }).catch((e: Error) => e);
  assert.doesNotMatch(String(e), /role: button, name:/);
});

test('A name with marks is quoted in the line to write instead', async () => {
  const app = await web.show(`<button aria-label="Delete: all">${TRASH}</button>`, 300);
  await failsWith(app.tap({ text: 'Delete: all' }), 'exists', /name: "Delete: all" \}/);
});

for (const [how, html] of [
  ['text pushed off the screen', '<h1 style="text-indent:-9999px;overflow:hidden;width:80px;height:20px;background:red">상점</h1>'],
  ['text clipped to 1 pixel', `<h1>${TRASH}<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)">상점</span></h1>`],
  ['a description of the picture', '<h1><img alt="상점" width="80" height="20" src="data:image/svg+xml,<svg xmlns=\'http://www.w3.org/2000/svg\'/>"></h1>'],
] as const) test(`A logo heading with hidden text is written by role and name: ${how}`, async () => {
  const app = await web.show(`${html}<p>설정</p>`, 300);
  await app.expect({ visible: { role: 'heading', name: '상점' } });
  await failsWith(app.expect({ visible: { text: '상점' } }), 'visible', /name: 상점/);
  await failsWith(app.expect({ notVisible: { role: 'heading', name: '상점' } }), 'matches');
});

test('A heading with extra hidden text can be written by the text people see, and a heading hidden as a whole is not visible', async () => {
  const hide = 'style="position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)"';
  const app = await web.show(`<h1>주문<span ${hide}> 현재 화면</span></h1><h2 ${hide}>목차</h2>`, 300);
  await app.expect({ visible: { role: 'heading', name: '주문' } });
  await app.expect({ visible: { text: '주문' } });
  await failsWith(app.expect({ visible: { role: 'heading', name: '목차' } }), 'visible');
});

test('A linked picture and a heading with the same name count as one heading', async () => {
  const hidden = '<span style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)">주문 내역</span>';
  const app = await web.show(`<a href="#" data-testid="link">${TRASH}${hidden}</a><h2>주문 내역</h2>`, 300);
  await app.expect({ visible: { text: '주문 내역' } });
  await app.expect({ visible: { text: '주문 내역' }, count: 1 });
  await failsWith(app.expect({ visible: { id: 'link' }, text: '주문 내역' }), 'matches');
});

for (const [html, words] of [
  ['<div>저장하지 못했습니다 <button>×</button></div>', '저장하지 못했습니다'],
  ['<div>저장하지 못했습니다 <a href="#">다시 시도</a></div>', '저장하지 못했습니다'],
  ['<div><strong>오류</strong> 저장하지 못했습니다</div>', '저장하지 못했습니다'],
  ['<style>.material-icons{font-family:"Material Icons"}</style><div><span class="material-icons">error</span>저장하지 못했습니다</div>', '저장하지 못했습니다'],
  ['<div>저장하지 못했습니다<br>다시 해 주세요</div>', '저장하지 못했습니다'],
  ['<div>저장하지 <b>못했습니다</b> <button>×</button></div>', '저장하지 못했습니다'],
  ['<p>저장하지 못했습니다.</p>', '저장하지 못했습니다'],
  ['<div>저장하지 못했습니다<a href="#" style="margin-left:8px">다시 시도</a></div>', '저장하지 못했습니다'],
  ['<div>저장하지 못했습니다<button>다시</button></div>', '저장하지 못했습니다'],
  ['<ul><li>사과 <button>삭제</button></li></ul>', '사과'],
  ['<ul><li>사과 <span>12,000원</span></li></ul>', '사과'],
  ['<table><tr><td>사과<br><small>빨강</small></td></tr></table>', '사과'],
  ['<input type="submit" value="사과">', '사과'],
] as const) test(`Does not pass "not visible" for text that is on the screen: ${html}`, async () => {
  const app = await web.show(`<h1>결과</h1>${html}`, 250);
  await failsWith(app.expect({ notVisible: { text: words } }), 'matches', /보이면 안 되는 요소가 보임/);
});

test('Text that is gone, part of other words, or covered is not visible', async () => {
  const app = await web.show(`<h1>결과</h1><ul><li>사과 주스 <button>삭제</button></li><li style="display:none">사과 <button>삭제</button></li><li style="opacity:0">사과 <button>삭제</button></li></ul>
    <select><option>사과</option><option selected>배</option></select><input placeholder="사과" value="배"><div>12,000원 <button>사과 담기</button></div>
    <p>사과<span>나무</span></p><p><span>풋</span>사과</p>`, 250);
  await app.expect({ notVisible: { text: '사과' } });
});

test('A button named by its value is also found and tapped by its text', async () => {
  const app = await web.show('<input type="submit" value="저장" onclick="S.hit=1"><p>설정</p>', 500);
  await app.expect({ visible: { text: '저장' } });
  await app.tap({ text: '저장' });
  assert.equal(await web.inPage('S.hit'), 1);
});

test('Finds the name that a screen reader reads when it is written with the role', async () => {
  const app = await web.show(`<a href="#"><img alt="쇼핑몰" width="20" height="20" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Ccircle r='9'/%3E%3C/svg%3E"></a><button><span class="material-icons" aria-hidden="true">delete</span>삭제</button>`, 500);
  await app.expect({ visible: { role: 'link', name: '쇼핑몰' } });
  await app.tap({ role: 'link', name: '쇼핑몰' });
  await app.expect({ visible: { role: 'button', name: '삭제' } });
  await app.expect({ notVisible: { text: '쇼핑몰' } });
});

for (const [what, html] of [['a typed value', '<input value="사과">'], ['a placeholder', '<input placeholder="사과">'], ['a selected option', '<select><option>배</option><option selected>사과</option></select>']] as const)
  test(`Text that is only in a field is correctly "not visible", but leaves a note: ${what}`, async () => {
    const app = await web.show(`<h1>주소</h1>${html}<input type="password" value="비밀번호1"><input type="range" value="50">`, 250);
    for (const text of ['사과', '비밀번호1', '50']) await app.expect({ notVisible: { text } });
    app.finish();
    assert.equal(app.notes.length, 1, app.notes.join());
    assert.match(app.notes[0]!, /"사과"이\(가\) 글자로는 없지만 칸에 들어 있음: (textbox|combobox)/);
  });

test('Does not say that text is missing from the screen when it is part of a longer text or only in a field', async () => {
  const app = await web.show('<p>저장하지 못했습니다. 다시 해 주세요.</p><select><option>부산</option><option selected>서울</option></select>', 250);
  await failsWith(app.expect({ visible: { text: '저장하지 못했습니다' } }), 'matches', /더 긴 글의 일부임: "저장하지 못했습니다\. 다시 해 주세요\."/);
  await failsWith(app.expect({ visible: { text: '서울' } }), 'matches', /칸에 들어 있는 값이라 화면의 글자로 세지 않음: combobox/);
  await failsWith(app.expect({ visible: { text: '대구' } }), 'exists', /찾는 요소/);
});

test('A transparent hidden name is also the name of an icon button', async () => {
  const pic = '<svg width="20" height="20"><rect width="20" height="20"/></svg>', app = await web.show(`<p>사과</p><button onclick="S.hit=1">${pic}<span style="opacity:0">삭제</span></button><button>메뉴<i style="opacity:0">열기</i></button>`, 250);
  await app.expect({ visible: { role: 'button', name: '삭제' } });
  await app.expect({ visible: { role: 'button', name: '메뉴' } });
  await failsWith(app.expect({ visible: { text: '삭제' } }), 'visible');
  await app.tap({ text: '삭제' });
  assert.equal(await web.inPage('S.hit'), 1);
});

test('Text in an alert is compared the same way as text on the screen', async () => {
  const E = '저장하지 못했습니다', rows = '<ul id="l"><li>사과</li><li>배</li></ul>';
  const fails = await web.show(`${rows}<button onclick="alert('${E}. 다시 해 주세요.')">저장</button>`, 250);
  await fails.tap({ text: '저장' });
  await failsWith(fails.expect({ notVisible: { text: E } }), 'matches', /알림 창/);
  // The name of what was removed appears as a line of the window.
  for (const [js, passes] of [['l.firstElementChild.remove();', true], ['', false]] as const) {
    const app = await web.show(`${rows}<button onclick="${js}alert('사과\\n장바구니에서 뺐습니다')">빼기</button>`, 250);
    await app.tap({ text: '빼기' });
    await app.expect({ visible: { text: '배' } });
    const check = app.expect({ notVisible: { text: '사과' } });
    if (passes) await check; else await failsWith(check, 'matches');
  }
});

test('Says what to write for an element that tapping and typing do nothing for, or that it cannot handle it yet', async () => {
  const app = await web.show('<select aria-label="지역"><option>부산</option><option selected>서울</option></select><label>사진 <input type="file"></label>', 250);
  await failsWith(app.tap({ text: '부산' }), 'visible', /- choose: \{ from: 지역, option: 부산 \}/);
  await failsWith(app.type({ role: 'combobox', name: '지역' }, '부산'), 'editable', /- choose: \{ from: 지역, option: \.\.\. \}/);
  await failsWith(app.type({ role: 'textbox', name: '사진' }, 'a.png'), 'editable', /파일 올리기는 아직 지원하지 않음/);
});

// The title inside an SVG picture is its name for screen readers and a tooltip. It is not drawn on the screen.
const pic = (title: string, attrs = 'role="img"') => `<svg width="20" height="20" ${attrs}><title>${title}</title><desc>${title} 그림</desc><circle cx="10" cy="10" r="9"/></svg>`;
for (const [what, html, check] of [
  ['the text next to it is found by itself', `<p>${pic('저장됨')} 주문 5</p>`, { visible: { text: '주문 5' } }],
  ['also without a role', `<p>${pic('저장됨', '')} 주문 5</p>`, { visible: { text: '주문 5' } }],
  ['the title is not on the screen', `<p>${pic('저장됨')} 주문 5</p>`, { notVisible: { text: '저장됨' } }],
  ['a button with a picture and text', `<button>${pic('카드')} 결제</button>`, { visible: { text: '결제' } }],
  ['a link with a picture and text', `<a href="#">${pic('집')}홈</a>`, { visible: { text: '홈' } }],
  ['the name of a button with only a picture', `<button>${pic('삭제')}</button>`, { visible: { role: 'button', name: '삭제' } }],
  ['the name of a button with both', `<button>${pic('카드')} 결제</button>`, { visible: { role: 'button', name: '카드 결제' } }],
  ['a picture hidden from screen readers gives no name', `<button>${pic('카드', 'aria-hidden="true"')} 결제</button>`, { visible: { role: 'button', name: '결제' } }],
  ['the picture itself, by role and name', `<p>${pic('저장됨')}</p>`, { visible: { role: 'image', name: '저장됨' } }],
  ['text drawn in the picture is still text', '<svg width="200" height="40"><title>매출</title><text x="10" y="20">1월 매출<title>자세한 설명</title></text></svg>', { visible: { text: '1월 매출' } }],
  ['the tooltip of one bar in a chart is not text', '<svg width="200" height="40"><rect width="30" height="30"><title>300만 원</title></rect></svg><p>매출</p>', { notVisible: { text: '300만 원' } }],
  ['data about the file is not text', '<svg width="20" height="20"><metadata>만든 사람</metadata><circle cx="10" cy="10" r="9"/></svg><p>끝</p>', { notVisible: { text: '만든 사람' } }],
] as const) test(`The title of an SVG picture: ${what}`, async () => {
  const app = await web.show(html, 300);
  await app.expect(check);
});

test('A check for the title of an SVG picture as visible text fails and says that it is the name of a picture', async () => {
  const app = await web.show(`<p>${pic('저장됨')} 주문 5</p>`, 300);
  await failsWith(app.expect({ visible: { text: '저장됨' } }), 'visible', /image/);
  await failsWith((await web.show(`<button>${pic('삭제')}</button>`, 300)).expect({ visible: { text: '삭제' } }), 'visible', /삭제/);
});
