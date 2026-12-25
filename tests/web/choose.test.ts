import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { lab } from './pages.ts';

// The browser draws the list of a select box outside of the page, so it takes a command of its own to choose from it.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

type Move = (a: App) => Promise<unknown>;
const BOX = { field: '배송' };
const pick = (option: string, from = BOX, under?: string): Move => (a) => a.choose(from, option, { under }), see = (text: string): Move => (a) => a.expect({ visible: { text } }), shows = (value: string): Move => (a) => a.expect({ visible: BOX, value });
/** want: passes without a note if it is empty, passes with that note, or fails with that message. */
const check = (name: string, html: string, moves: Move[], want: { note?: string; error?: string } = {}) => test(name, async () => {
  await web.show(html);
  const r = await runSteps('시험', [(a: App) => a.open({ reset: true }), ...moves].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: 1_800, outDir }), all = JSON.stringify(r);
  if (want.error) { const error = r.steps.map((s) => s.error).find((e) => e !== undefined); assert.ok(error?.includes(want.error), all); return; }
  assert.equal(r.status, 'passed', all);
  if (want.note) assert.ok(r.notes.some((n) => n.includes(want.note!)), all); else assert.deepEqual(r.notes, []);
});

const SOME = '<option value="">고르세요</option><option value="q">퀵</option><option value="t">택배</option><option value="d" disabled>드론</option>', TOLD = "k.textContent=s.selectedOptions[0].label+' 선택'";
const box = (js = TOLD, options = SOME, attributes = '', more = '') => `<h1>주문</h1><label>배송 <select id="s" ${attributes}>${options}</select></label><p id="k"></p><script>s.onchange=()=>{${js}}</script>${more}`;
const GROUPS = '<optgroup label="서울"><option>중구</option></optgroup><optgroup label="부산"><option value="b">중구</option><option>남구</option></optgroup>';
const cover = (style: string) => `<div id="w" style="position:fixed;inset:0;background:#fff">잠시만요</div><script>${style}</script>`;

check('Chooses a line by the words that people see', box(), [pick('퀵'), see('퀵 선택'), shows('퀵')]);
check('Tells apps that only listen for input', box('').replace('s.onchange=()=>{}', "s.oninput=()=>{k.textContent='바뀜'}"), [pick('퀵'), see('바뀜')]);
check('Does nothing when the line is already chosen', box("k.textContent='또 고름'", SOME.replace('value="q"', 'value="q" selected'), '', "<script>k.textContent='그대로'</script>"), [pick('퀵'), see('그대로'), shows('퀵')]);
check('Shows what is in the list when the line is not', box(), [pick('비행기')], { error: '목록에 "비행기"이(가) 없음. 있는 것: "고르세요", "퀵", "택배", "드론"' });
check('Does not look at the values behind the lines', box(), [pick('q')], { error: '목록에 "q"이(가) 없음' });
check('Does not choose a line that is sold out', box(), [pick('드론')], { error: '목록에 "드론"이(가) 있지만 지금은 고를 수 없음' });
check('Does not choose a line that people cannot see', box(TOLD, SOME.replace('value=""', 'hidden')), [pick('고르세요')], { error: '있는 것: "퀵"' });
check('Waits for a list that comes late', box(TOLD, '<option>불러오는 중</option>', '', `<script>setTimeout(()=>s.innerHTML='${SOME}',700)</script>`), [pick('퀵'), see('퀵 선택')]);
check('Waits for a list that is only loaded when the box gets the focus', box(TOLD, '<option>고르세요</option>', '', `<script>s.onfocus=()=>setTimeout(()=>{if(s.length<2)s.innerHTML='${SOME}'},300)</script>`), [pick('퀵'), see('퀵 선택')]);
check('Waits until the box is no longer disabled', box(TOLD, SOME, 'disabled', '<script>setTimeout(()=>s.disabled=false,600)</script>'), [pick('퀵'), see('퀵 선택')]);
check('Does not choose from a disabled box', `<fieldset disabled>${box()}</fieldset>`, [pick('퀵')], { error: '요소가 비활성 상태임' });
check('Does not choose from a box that is covered', box(TOLD, SOME, '', cover('')), [pick('퀵')], { error: '잠시만요' });
check('Waits until nothing covers the box', box(TOLD, SOME, '', cover('setTimeout(()=>w.remove(),700)')), [pick('퀵'), see('퀵 선택')]);
check('Scrolls to a box further down', `<div style="height:3000px"></div>${box()}`, [pick('퀵'), see('퀵 선택')]);
check('Keeps what was chosen before if several can be', box("k.textContent=[...s.selectedOptions].map((o)=>o.label).join('+')", '<option>가</option><option>나</option><option>다</option>', 'multiple'), [pick('가'), pick('다'), see('가+다'), shows('가, 다')]);
check('Shows how to tell lines with the same words apart', box(TOLD, GROUPS), [pick('중구')], { error: '- choose: { from: 배송, under: 서울, option: 중구 }' });
check('Chooses a line under a heading', box('k.textContent=s.value', GROUPS), [pick('중구', BOX, '부산'), see('b')]);
check('Shows the headings when there is no such heading', box(TOLD, GROUPS), [pick('중구', BOX, '대구')], { error: '"대구" 묶음이 없음. 있는 묶음: "서울", "부산"' });
check('Only looks under the heading', box(TOLD, GROUPS), [pick('남구', BOX, '서울')], { error: '목록에 "남구"이(가) 없음. 있는 것: "중구"' });
check('Ignores line breaks and extra spaces', box(TOLD, '<option>가</option><option>\n  퀵   배송\n </option>'), [pick('퀵 배송'), see('퀵 배송 선택')]);
check('Chooses inside a shadow root', '<div id="h"></div><script>const r=h.attachShadow({mode:"open"});r.innerHTML="<label>배송 <select><option>가</option><option>퀵</option></select></label><p></p>";r.querySelector("select").onchange=(e)=>r.querySelector("p").textContent=e.target.value+" 선택"</script>', [pick('퀵'), see('퀵 선택')]);
check('Goes on when the app draws a new box after every choice', `<h1>주문</h1><div id="w"></div><script>const draw=(v)=>{w.innerHTML='<label>배송 <select>'+['고르세요','퀵','택배'].map((o)=>'<option'+(o===v?' selected':'')+'>'+o+'</option>').join('')+'</select></label><p>'+v+' 선택</p>';w.querySelector('select').onchange=(e)=>draw(e.target.value)};draw('고르세요')</script>`, [pick('퀵'), see('퀵 선택'), pick('택배'), see('택배 선택')]);
check('A choice that changes nothing on the screen does not pass', box(''), [pick('퀵'), see('3,000원')], { error: '요소가 화면에 없음' });

check('Tells that the app put another line in place of the chosen one', box("s.selectedIndex=0;k.textContent='안 됩니다'"), [pick('퀵'), see('안 됩니다')], { note: '"퀵"을(를) 골랐지만 앱이 "고르세요"(으)로 바꿈' });
check('Does not tell so when the test checks what is in the box', box("s.selectedIndex=0;k.textContent='담김'"), [pick('퀵'), see('담김'), shows('고르세요')]);
check('Does not tell so when the choice has moved to a tag', box("k.textContent=s.selectedOptions[0].label+' ×';s.selectedIndex=0"), [pick('퀵'), see('퀵 ×')]);
for (const ms of [80, 1_300]) check(`Does not tell so when the app shows the choice after ${ms} ms, as with a state in the address`, box(`const i=s.selectedIndex;s.selectedIndex=0;setTimeout(()=>{s.selectedIndex=i;${TOLD}},${ms})`), [pick('퀵'), see('퀵 선택')]);

const over = (style: string, seen = '<button>고르세요 ▾</button>') => `<h1>주문</h1><div style="position:relative;width:160px;height:30px"><label>배송 <select id="s" style="${style}">${SOME}</select></label>${seen}</div><p id="k"></p><script>s.onchange=()=>{${TOLD}}</script>`;
for (const [how, style] of [['one pixel', 'position:absolute;width:1px;height:1px;clip:rect(0 0 0 0)'], ['not displayed', 'display:none'], ['narrow and transparent', 'position:absolute;left:50%;bottom:0;width:.5px;height:100%;padding:0;border:0;opacity:0']] as const) check(`Does not choose from a box that the app has hidden to draw its own: ${how}`, over(style), [pick('퀵')], { error: '눈에 보이는 상자를 tap으로' });
check('Chooses from a transparent box that lies over a picture of it', over('position:absolute;inset:0;width:100%;opacity:0', '<span>고르세요 ▾</span>'), [pick('퀵'), see('퀵 선택')]);
check('Shows what to write for a list that the app draws itself', '<h1>주문</h1><div role="combobox" aria-label="배송" tabindex="0">고르세요</div>', [pick('퀵')], { error: '- tap: { role: combobox, name: 배송 } 다음에 - tap: 퀵' });
const PLAIN = "<div id='l' hidden><button onclick=\"k.textContent='퀵 선택'\">퀵</button><button>택배</button></div><p id='k'></p>", opens = "onclick=\"l.hidden=false\"";
for (const [how, html, tap] of [
  ['that has the name', `<h1>주문</h1><button aria-label="배송" ${opens}>고르세요</button>${PLAIN}`, '- tap: { role: button, name: 배송 }'],
  ['that has the text', `<h1>주문</h1><button ${opens}>배송</button>${PLAIN}`, '- tap: { role: button, name: 배송 }'],
  ['next to the text', `<h1>주문</h1><button>담기</button><div><span>배송</span> <button ${opens}>고르세요</button></div>${PLAIN}`, '- tap: { role: button, name: 고르세요 }'],
] as const) check(`Shows what to write for a list behind an ordinary button ${how}`, html, [pick('퀵')], { error: `"배송"(이)라는 선택 상자는 화면에 없지만 버튼이 있음. 앱이 직접 그린 목록이면 두 단계로 적으면 됨: ${tap} 다음에 - tap: 퀵` });
check('What it shows works', `<h1>주문</h1><div><span>배송</span> <button ${opens}>고르세요</button></div>${PLAIN}`, [(a) => a.tap({ role: 'button', name: '고르세요' }), (a) => a.tap({ text: '퀵' }), see('퀵 선택')]);
check('Does not guess which button it is if there are several', '<h1>주문</h1><div><span>배송</span> <button>고르세요</button> <button>도움말</button></div>', [pick('퀵')], { error: '찾는 요소: 입력란 "배송"' });
check('Shows what to write for a field to type into', '<h1>주문</h1><label>배송 <input></label>', [pick('퀵')], { error: '- type: { into: 배송, text: 퀵 }' });

test('The name of a field is its label without the lines of its list and without an error that is not shown', async () => {
  const app = await web.show(`<label>배송 <select><option>퀵</option></select></label><label>이름 <input><span style="display:none">꼭 적어 주세요</span></label><label style="display:none" for="m">메모</label><textarea id="m"></textarea>`);
  for (const field of ['배송', '이름', '메모']) await app.expect({ visible: { field } });
});
