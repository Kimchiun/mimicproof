import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Text that scrolling cannot reach is text that nobody can see.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const rows = (n: number) => Array.from({ length: n }, (_, i) => `<div style="height:60px">줄 ${i}</div>`).join('');
const menu = { visible: { text: '메뉴' } }, noMenu = { notVisible: { text: '메뉴' } }, OUT = /스크롤해도 (나오지 않음|닿지 않는 곳에 있음)/;
/** A header that hides when scrolling down and appears when scrolling up. S.port is the box that scrolls. */
const hides = (how: string, by: string) => `<header id="hd" style="${how};top:0;left:0;right:0;background:#eee;transition:transform .15s"><div style="height:50px">메뉴</div><div style="height:50px">검색</div></header>`
  + `<script>addEventListener('scroll',(e)=>{const t=e.target===document?document.scrollingElement:e.target;hd.style.transform=t.scrollTop>(S.last??0)?'translateY(${by})':'';S.last=t.scrollTop;S.port=t},true)</script>`;
const BODY = '<style>html{height:100%;overflow:hidden}body{height:100%;margin:0;overflow:auto}</style>';

for (const [what, html, scroll] of [
  ['the page', (h: string) => h + rows(40), 'document.scrollingElement'],
  ['an inner box', (h: string) => `<p>안내</p><div id="box" style="height:300px;overflow:auto">${h}${rows(40)}</div>`, 'box'],
  ['body', (h: string) => BODY + h + rows(40), 'document.body'],
] as const) for (const [how, by] of [['position:sticky', '-100%'], ['position:sticky', '-50px'], ['position:fixed', '-100%']] as const) {
  if (what === 'an inner box' && how === 'position:fixed') continue;
  test(`A header that hides on scrolling down is not visible while hidden: scrolling ${what}, ${how}, ${by}`, async () => {
    const app = await web.show(html(hides(how, by)), 700);
    await app.expect(menu);
    await web.inPage(`(${scroll}.scrollTo(0,900),void 0)`);
    await app.expect(noMenu);
    assert.deepEqual(app.notes, []);
    await failsWith(app.expect(menu), 'visible', OUT);
    if (by === '-50px') await app.expect({ visible: { text: '검색' } });
    await web.inPage(`(${scroll}.scrollTo(0,800),void 0)`);
    await app.expect(menu);
    await failsWith(app.expect(noMenu), 'matches', /보이면 안 되는 요소가 보임/);
  });
}

for (const how of ['fixed', 'sticky']) for (const inner of ['메뉴', '<b>메뉴</b>']) for (const top of [0, 600]) test(`Text in a header that shows only its empty bottom is not visible: ${how}, ${inner}, scrolled ${top} pixels`, async () => {
  const app = await web.show(`<header id="hd" style="position:${how};top:0;left:0;right:0;height:120px;background:#eee;transform:translateY(-50%)">${inner}</header>${rows(40)}`, 400);
  await web.inPage(`(scrollTo(0,${top}),void 0)`);
  await app.expect(noMenu);
  await failsWith(app.expect(menu), 'visible', OUT);
  // When checking by ID alone without any text, it is enough if the box is visible.
  await app.expect({ visible: { id: 'hd' } });
  await assert.rejects(app.expect({ visible: { id: 'hd' }, text: '메뉴' }), /스크롤해도 나오지 않음|문구 기대 "메뉴", 실제 없음/);
});

for (const [what, html] of [
  ['only the first line of a long text is hidden', `<header style="position:fixed;top:0;width:60px;transform:translateY(-22px);background:#eee;line-height:22px">메뉴 하나 둘 셋 넷 다섯 여섯</header>${rows(40)}`],
  ['the lower half of the text shows', `<header style="position:sticky;top:0;background:#eee;transform:translateY(-50%);line-height:60px;font-size:40px">메뉴 하나 둘 셋 넷 다섯 여섯</header>${rows(40)}`],
  ['only the empty space above it is on the screen, and scrolling brings it out', `<div style="height:700px"></div><div style="padding-top:300px">메뉴 하나 둘 셋 넷 다섯 여섯</div>${rows(10)}`],
  ['the bottom of a box that scrolls itself', `<div style="height:80px;width:200px;overflow:auto"><div style="height:400px"></div>메뉴 하나 둘 셋 넷 다섯 여섯</div>`],
  ['the bottom of a box that is off the screen', `<div style="height:1200px"></div><div style="height:80px;width:200px;overflow:auto"><div style="height:400px"></div>메뉴 하나 둘 셋 넷 다섯 여섯</div>`],
] as const) test(`Text that can be reached is visible: ${what}`, async () => {
  const app = await web.show(html, 400);
  await app.expect({ visible: { text: '메뉴 하나 둘 셋 넷 다섯 여섯' } });
  assert.deepEqual(app.notes, []);
});

const ASIDE = `<div style="display:flex"><aside style="position:sticky;top:0;align-self:flex-start;width:200px;transform:translateY(-10%)"><div>처음</div><div style="height:700px"></div><section><h3 style="position:sticky;top:0;margin:0;background:#eee">메뉴</h3><div style="height:500px"></div></section><div>끝</div></aside><main style="flex:1">${rows(60)}</main></div>`;
const LIFTED = (how: string, bar = '') => `<section style="${how}"><p>안내</p><h3 style="position:sticky;top:0;margin:0;background:#eee;${bar}"><b>메뉴</b></h3>${rows(40)}<div>끝</div></section>${rows(20)}`;
for (const [what, html, tops] of [
  ['a sticky title in a section moved up', LIFTED('transform:translateY(-10%)'), [0, 300, 900]],
  ['an enlarged sticky title in a section moved up', LIFTED('transform:translateY(-50%)', 'top:20px;zoom:1.25'), [0, 700, 9999]],
  ['a moved sticky title on a shrunk screen', `<style>body{zoom:.8}</style>${LIFTED('translate:0 -20%')}`, [300]],
  ['a sticky title in a long side menu moved up', ASIDE, [0, 700, 9999]],
  ['a sticky header on a shrunk screen', `<style>body{transform:scale(.8);transform-origin:0 0}</style><header style="position:sticky;top:0;height:60px;background:#eee">메뉴</header>${rows(60)}<div>끝</div>`, [0, 700, 9999]],
  ['a sticky title in an enlarged box', `<div style="transform:scale(1.2);transform-origin:0 0"><div style="height:300px"></div><h3 style="position:sticky;top:20px;margin:0;background:#eee">메뉴</h3>${rows(20)}</div><div style="height:900px"></div><div>끝</div>`, [0, 700, 9999]],
] as const) for (const top of tops) test(`Tells what can be reached under stacked transforms: ${what}, scrolled ${top} pixels`, async () => {
  const app = await web.show(html, 400), place = (text: string) => `[...document.querySelectorAll('header,h3,div')].findLast((e)=>e.textContent==='${text}').getBoundingClientRect()`;
  await web.inPage(`(scrollTo(0,${top}),void 0)`);
  // The right answer comes from really scrolling, which is undone before the check.
  for (const text of ['메뉴', '끝']) {
    const real = await web.inPage<boolean>(`(()=>{const y=scrollY,e=()=>${place(text)};let ok=false;for(let t=0;t<=document.documentElement.scrollHeight&&!ok;t+=10){scrollTo(0,t);const r=e();ok=(r.top+r.bottom)/2>0&&(r.top+r.bottom)/2<innerHeight}scrollTo(0,y);return ok})()`);
    await app.expect(real ? { visible: { text } } : { notVisible: { text } });
    await failsWith(app.expect(real ? { notVisible: { text } } : { visible: { text } }), real ? 'matches' : 'visible');
  }
  assert.deepEqual(app.notes, []);
});

test('A header that is still appearing is judged after it has fully appeared', async () => {
  const app = await web.show(`<header id="hd" style="position:sticky;top:0;height:50px;background:#eee;transform:translateY(-100%);transition:transform .4s">메뉴</header>${rows(40)}<button style="position:fixed;bottom:0;right:0" onclick="hd.style.transform=''">열기</button>`, 1_500);
  await app.expect(noMenu);
  await web.inPage(`(document.querySelector('button').click(),void 0)`);
  await app.expect(menu);
});

test('Does not count text that cannot be reached', async () => {
  const app = await web.show(`<header style="position:sticky;top:0;height:50px;background:#eee;transform:translateY(-100%)"><b>메뉴</b></header><p>메뉴</p><p>메뉴</p>${rows(40)}`, 400);
  await web.inPage('(scrollTo(0,300),void 0)');
  await app.expect({ visible: { text: '메뉴' }, count: 2 });
  await failsWith(app.expect({ visible: { text: '메뉴' }, count: 3 }), 'matches', OUT);
});

// A chat list with the box mirrored and every row mirrored back, so that new messages come in at the bottom. Inverted lists of React Native are made this way on the web.
const talk = (box: string, line: string, more = '') => `<p>대화</p><div id="box" style="width:300px;height:400px;overflow:auto;${box}">${Array.from({ length: 40 }, (_, i) => `<div style="${line}">말 ${i}</div>`).join('')}${more}</div>${rows(3)}`;
const ROW = 'height:40px;';
for (const [what, box, line] of [
  ['flipped upside down', 'transform:scaleY(-1)', `${ROW}transform:scaleY(-1)`],
  ['flipped with scale', 'scale:1 -1', `${ROW}scale:1 -1`],
  ['turned half way around', 'transform:rotate(180deg)', `${ROW}transform:rotate(180deg)`],
  ['turned half way around, rows upright', 'rotate:180deg', ROW],
  ['a horizontal list flipped left to right', 'transform:scaleX(-1);display:flex', 'flex:0 0 120px;transform:scaleX(-1)'],
  ['a horizontal list made by turning it on its side', 'margin-left:60px;transform:rotate(-90deg)', 'width:120px;height:120px;transform:rotate(90deg)'],
  ['a list turned on its side in reverse', 'transform:rotate(90deg) scale(.8)', ROW],
  ['a slanted list', 'transform:rotate(-8deg)', ROW],
  ['a list stacked in reverse (for comparison)', 'display:flex;flex-direction:column-reverse', `${ROW}flex:none`],
  ['a normal list (for comparison)', '', ROW],
] as const) for (const end of [false, true]) test(`Text that scrolling brings out is visible in flipped or turned lists too: ${what}, ${end ? 'after scrolling to the end' : 'at the start'}`, async () => {
  const app = await web.show(talk(box, line), 600);
  if (end) await web.inPage(`(box.scrollTo(box.scrollWidth*(${what === 'a list stacked in reverse (for comparison)'}?-1:1),box.scrollHeight*(${what === 'a list stacked in reverse (for comparison)'}?-1:1)),void 0)`);
  const place = () => web.inPage<string>('[scrollX,scrollY,box.scrollLeft,box.scrollTop].join()'), before = await place();
  for (const n of [0, 20, 39]) { await app.expect({ visible: { text: `말 ${n}` } }); await failsWith(app.expect({ notVisible: { text: `말 ${n}` } }), 'matches'); }
  assert.deepEqual(app.notes, []);
  assert.equal(await place(), before);
  for (const n of [39, 0]) await app.tap({ text: `말 ${n}` });
});

test('In a flipped list too, text pushed out of the box cannot be reached', async () => {
  const app = await web.show(talk('transform:scaleY(-1);position:relative', `${ROW}transform:scaleY(-1)`, '<div style="position:absolute;top:-60px;transform:scaleY(-1)">숨긴 말</div>'), 400);
  await app.expect({ notVisible: { text: '숨긴 말' } });
});

test('In a flipped list, tells text under a floating element that scrolling brings out apart from text that stays hidden', async () => {
  // It covers the bottom 60 pixels of the screen. The first row of the mirrored list is at the very bottom of the box and cannot be moved up any further.
  const app = await web.show(`<div style="position:relative;width:300px">${talk('transform:scaleY(-1)', `${ROW}transform:scaleY(-1)`).replace('<p>대화</p>', '').replace(rows(3), '')}<div style="position:absolute;left:0;right:0;bottom:0;height:60px;background:#fff"></div></div>`, 400);
  await failsWith(app.expect({ visible: { text: '말 0' } }), 'visible', /덮/);
  await app.expect({ visible: { text: '말 1' } });
  await app.expect({ visible: { text: '말 39' } });
});

for (const [box, line] of [['transform:scaleY(-1)', 'transform:scaleY(-1)'], ['', '']]) test(`A date that sticks inside a list: ${box || 'a normal list'}`, async () => {
  const app = await web.show(`<div id="box" style="width:300px;height:400px;overflow:auto;${box}">${[1, 2, 3].map((d) => `<section><div style="position:sticky;top:0;height:30px;background:#eee;${line}">${d}일</div>${Array.from({ length: 15 }, (_, i) => `<div style="${ROW}${line}">말 ${d}-${i}</div>`).join('')}</section>`).join('')}</div>`, 400);
  for (const top of [0, 300, 900, 9999]) {
    await web.inPage(`(box.scrollTo(0,${top}),void 0)`);
    for (const text of ['1일', '2일', '3일', '말 1-0', '말 2-7', '말 3-14']) await app.expect({ visible: { text } });
  }
  assert.deepEqual(app.notes, []);
});

test('Text fixed inside a group that is drawn on coming into view moves with the group', async () => {
  const app = await web.show(`${rows(30)}<div style="content-visibility:auto;height:200px"><div style="position:fixed;top:20px">묶음 안의 글자</div></div>${rows(5)}`, 400);
  await app.expect({ visible: { text: '묶음 안의 글자' } });
});

for (const [what, css, seen] of [
  ['placed with anchor()', 'top:anchor(bottom);left:anchor(left)', true],
  ['placed with position-area', 'position-area:bottom', true],
  ['only the name is written, and it is fixed off the screen', 'top:-200px;left:0', false],
] as const) test(`Fixed text anchored to another element scrolls with that element: ${what}`, async () => {
  const app = await web.show(`${rows(30)}<button style="anchor-name:--a">단추</button><div style="position:fixed;position-anchor:--a;${css}">도움말</div>${rows(10)}`, 600);
  await app.expect({ [seen ? 'visible' : 'notVisible']: { text: '도움말' } } as never);
  if (seen) await failsWith(app.expect({ notVisible: { text: '도움말' } }), 'matches');
  assert.deepEqual(app.notes, []);
});

for (const how of ['scale:.8', 'transform:scale(.8)', 'transform:scaleY(-1)']) test(`Knows about a cover off the screen inside an enlarged or flipped box: ${how}`, async () => {
  const app = await web.show(`<style>.cover::before{content:'';position:absolute;inset:0;background:#fff}</style>${rows(20)}<div style="${how}"><div style="${how.includes('-1') ? how : ''}"><div class="cover" style="position:relative;width:200px">덮인 글자</div><div style="position:relative;width:200px">옆의 글자</div></div></div>${rows(20)}`, 400);
  await failsWith(app.expect({ visible: { text: '덮인 글자' } }), 'visible', /덮/);
  await app.expect({ visible: { text: '옆의 글자' } });
  assert.deepEqual(app.notes, []);
});

// Text that shows when scrolled sideways. It is only hidden for now, by a floating arrow or a sticky cell.
const cards = (n: number, more = '') => Array.from({ length: n }, (_, i) => `<div style="flex:0 0 150px;height:80px">카드${i}${more}</div>`).join('');
const strip = (inner: string, arrow: string) => `<div style="position:relative;width:630px"><div id="box" style="width:630px;overflow-x:auto;display:flex">${inner}</div>${arrow}</div>`;
const NEXT = '<button style="position:absolute;right:0;top:0;width:80px;height:80px">다음</button>', PREV = '<button style="position:absolute;left:0;top:0;width:80px;height:80px">이전</button>';
const sheet = (head: string) => `<table style="border-spacing:0;table-layout:fixed;width:1480px">${Array.from({ length: 12 }, (_, r) => `<tr>${Array.from({ length: 10 }, (_, c) => `<td style="width:148px;height:40px;padding:0;background:#fff;${c ? '' : 'position:sticky;left:0;z-index:1;'}${r ? '' : head}">칸${r}-${c}</td>`).join('')}</tr>`).join('')}</table>`;
const TOPROW = 'position:sticky;top:0;z-index:2;';
for (const [what, html, texts, at] of [
  ['a card under the "next" arrow', strip(cards(12), NEXT), ['카드4', '카드11'], [0, 0]],
  ['a price under a round arrow', strip(Array.from({ length: 12 }, (_, i) => `<div style="flex:0 0 150px;height:80px;position:relative">카드${i}<b style="position:absolute;left:0;top:20px">${i}원</b></div>`).join(''), '<button style="position:absolute;right:0;top:10px;width:40px;height:40px;border-radius:50%">›</button>'), ['4원', '11원'], [0, 0]],
  ['a card under the "previous" arrow after scrolling', strip(cards(12), PREV + NEXT), ['카드1', '카드3'], [160, 0]],
  ['a table with a sticky first column, scrolled', `<div id="box" style="width:600px;overflow:auto">${sheet('')}</div>`, ['칸3-1', '칸3-9', '칸3-0'], [140, 0]],
  ['a table with a sticky first column and header, scrolled', `<div id="box" style="width:600px;height:200px;overflow:auto">${sheet(TOPROW)}</div>`, ['칸3-1', '칸4-1', '칸0-1', '칸11-9'], [140, 130]],
  ['a strip of cards with a sticky name on the left', strip(`<div style="flex:0 0 120px;position:sticky;left:0;background:#fff;z-index:1">이름</div>${cards(12)}`, ''), ['이름', '카드0', '카드2'], [150, 0]],
  ['a table in a page that scrolls sideways', `<div id="box" style="display:none"></div><div style="width:3000px">${sheet('')}</div>`, ['칸3-1', '칸3-9'], [140, 0]],
  ['a strip of cards in a right-to-left language', strip(cards(12), PREV).replace('display:flex', 'display:flex;direction:rtl'), ['카드4', '카드11'], [0, 0]],
] as const) test(`Text that scrolling sideways brings out is visible: ${what}`, async () => {
  const app = await web.show(html, 500), place = () => web.inPage<string>('[scrollX,scrollY,box.scrollLeft,box.scrollTop].join()');
  await web.inPage(`(box.scrollTo(${at}),scrollTo(${at}),void 0)`);
  const before = await place();
  for (const text of texts) {
    await app.expect({ visible: { text } });
    await failsWith(app.expect({ notVisible: { text } }), 'matches');
  }
  assert.deepEqual(app.notes, []);
  assert.equal(await place(), before);
  for (const text of texts) { await app.scrollTo({ text }); await app.expect({ visible: { text } }); }
});

for (const [what, html] of [
  ['text that stays under the arrow even at the end', strip(`${cards(8)}<div style="flex:0 0 150px;text-align:right">끝</div>`, NEXT)],
  ['a cover over the whole strip', strip(cards(8).replace('카드7', '끝'), '<div style="position:absolute;inset:0;background:#fff"></div>')],
  ['a cover that moves with the text', strip(`${cards(8)}<div style="flex:0 0 150px;position:relative">끝<i style="position:absolute;inset:0;background:#fff"></i></div>`, NEXT)],
] as const) test(`Text that stays hidden after scrolling sideways is not visible: ${what}`, async () => {
  const app = await web.show(html, 500);
  await failsWith(app.expect({ visible: { text: '끝' } }), 'visible', /덮/);
  await app.expect({ notVisible: { text: '끝' } });
});

test('In a table with a sticky first column and header, every cell is visible wherever it is scrolled', async () => {
  const app = await web.show(`<div id="box" style="width:500px;height:180px;overflow:auto">${sheet(TOPROW)}</div>`, 500);
  for (const at of ['0,0', '70,20', '140,60', '333,100', '9999,9999']) {
    await web.inPage(`(box.scrollTo(${at}),void 0)`);
    for (let r = 0; r < 12; r += 3) for (let c = 0; c < 10; c += 2) await app.expect({ visible: { text: `칸${r}-${c}` } });
  }
  assert.deepEqual(app.notes, []);
});

// Only the empty part of the box is on the screen; the text has gone past the top. A sheet covers the text, so scrolling back does not bring it out.
const VEIL = '<i style="position:absolute;inset:0;background:#ccc"></i>';
for (const [port, wrap] of [
  ['an inner box', (h: string) => `<main id="box" style="height:600px;overflow:auto">${h}</main>`],
  ['body', (h: string) => `<style>html{height:100%;overflow:hidden}body{height:100%;margin:0;overflow:auto}</style><script>addEventListener('load',()=>{window.box=document.body})</script>${h}`],
  ['the page', (h: string) => `<style>body{margin:0}</style><script>addEventListener('load',()=>{window.box=document.scrollingElement})</script>${h}`],
] as const) for (const [what, row] of [
  ['a row under a full cover', `<div id="row" style="position:relative;height:90px">대상${VEIL}</div>`],
  ['a button under a loading cover', `<button id="row" style="position:relative;display:block;height:44px;padding:0 0 24px">대상${VEIL}</button>`],
  ['a table cell', `<table style="border-spacing:0"><tr><td id="row" style="position:relative;height:90px;vertical-align:top">대상${VEIL}</td></tr></table>`],
  ['a row covered with ::after', '<style>#row::after{content:"";position:absolute;inset:0;background:#ccc}</style><div id="row" style="position:relative;height:90px">대상</div>'],
  ['a row without a cover (for comparison)', '<div id="row" style="position:relative;height:90px">대상</div>'],
] as const) test(`Text in a box that shows only its empty side: scrolling ${port}, ${what}`, async () => {
  const app = await web.show(wrap(rows(15) + row + rows(20)), 400), open = what.includes('for comparison');
  for (const inside of [0, 22, 30, 38]) {
    await web.inPage(`(box.scrollTop=0,box.scrollTop=row.getBoundingClientRect().top-(box===document.scrollingElement?0:box.getBoundingClientRect().top)+${inside},void 0)`);
    await app.expect(open ? { visible: { text: '대상' } } : { notVisible: { text: '대상' } });
    await failsWith(app.expect(open ? { notVisible: { text: '대상' } } : { visible: { text: '대상' } }), open ? 'matches' : 'visible');
  }
});

test('In an app where an inner box scrolls too, text in a hidden sticky header is not visible', async () => {
  const app = await web.show(`<main id="box" style="height:600px;overflow:auto"><header style="position:sticky;top:0;height:120px;background:#eee;transform:translateY(-50%)">메뉴</header>${rows(40)}</main>`, 400);
  for (const top of [0, 600]) { await web.inPage(`(box.scrollTo(0,${top}),void 0)`); await app.expect(noMenu); await failsWith(app.expect(menu), 'visible'); }
});
