import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { lab } from './pages.ts';

// Some apps draw their error messages with CSS: .error::after { content: attr(data-error) }. People see them, but they are not in the text of the page.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

type Move = (a: App) => Promise<unknown>;
type Result = 'passed' | 'noted' | 'failed';
const tap = (text: string): Move => (a) => a.tap({ text }), see = (text: string): Move => (a) => a.expect({ visible: { text } }), gone = (text: string): Move => (a) => a.expect({ notVisible: { text } });
const check = (name: string, html: string, moves: Move[], want: Result) => test(name, async () => {
  await web.show(html);
  const r = await runSteps('시험', [(a: App) => a.open({ reset: true }), ...moves].map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: 1_800, outDir });
  assert.equal(r.status === 'failed' ? 'failed' : r.notes.length ? 'noted' : 'passed', want, JSON.stringify(r));
});

const WRONG = '이메일이 틀렸습니다', RED = '.err::after{content:attr(data-e);color:#c00}', SHOW = `m.className='err';m.dataset.e='${WRONG}'`, SAID = "p.textContent='저장했습니다'";
const page = (js: string, css = RED, html = '<div id="m"></div>') => `<style>${css}</style><h1>내 정보</h1><input aria-label="이메일">${html}<p id="p">안내</p><button onclick="${js}">저장</button>`;
/** A text that CSS holds ready but does not show. */
const hidden = (css: string) => page(SAID, `#m{width:200px;height:20px;position:relative}#m::after{content:'${WRONG}';${css}}`);
const wrong = [tap('저장'), see('내 정보'), gone(WRONG)], saved = [tap('저장'), see('저장했습니다'), gone(WRONG)], shown = [tap('저장'), see(WRONG)];

for (const [what, html] of [
  ['in an empty box', page(SHOW)],
  ['on a box around the field', page(SHOW, RED, '<div id="m"><input></div>')],
  ['in an empty span inside a line', page(SHOW, RED, '<p>이메일 <span id="m"></span></p>')],
  ['in a shadow root', page("h.shadowRoot.querySelector('div').className='err'", '', `<div id="h"></div><script>h.attachShadow({mode:'open'}).innerHTML='<style>.err::after{content:"${WRONG}"}</style><div></div>'</script>`)],
  ['further down, where it takes scrolling to see it', page(SHOW, `${RED}#m{margin-top:1500px}`)],
  ['with a position of its own', page(SHOW, `${RED}#m{position:relative;height:20px}.err::after{position:absolute;left:0;top:0}`)],
  ['0.4 seconds later', page(`setTimeout(()=>{${SHOW}},400)`)],
  ['next to a box without a size', page(SHOW, `${RED}#m{position:absolute}.err::after{position:absolute;white-space:nowrap}`)],
] as const) check(`Bug, fails: an error is drawn with CSS ${what}`, html, wrong, 'failed');
test('Does not say that nothing has changed when CSS has drawn an error', async () => {
  const app = await web.show(page(SHOW), 600);
  await app.tap({ text: '저장' });
  await assert.rejects(app.expect({ notVisible: { text: WRONG } }), (e: Error) => { assert.match(e.message, /이메일이 틀렸습니다/); assert.doesNotMatch(e.message, /달라지지 않음/); return true; });
});
check('An error that CSS draws as part of a longer text is noted', page(`m.className='err';m.dataset.e='앗, ${WRONG}. 다시'`), wrong, 'noted');

check('Passes: an error drawn with CSS is seen', page(SHOW), shown, 'passed');
check('Passes: such an error comes up a little later', page(`setTimeout(()=>{${SHOW}},600)`), shown, 'passed');
check('Passes: such an error goes away once the field is right', page(`m.className=m.className?'':'err';m.dataset.e='${WRONG}'`), [tap('저장'), see(WRONG), tap('저장'), see('안내'), gone(WRONG)], 'passed');
check('Passes: such an error goes away by itself', page(`${SHOW};setTimeout(()=>m.className='',800)`), [tap('저장'), see(WRONG), gone(WRONG)], 'passed');
check('Such an error that was there before the tap already is noted', page(SAID, RED, `<div id="m" class="err" data-e="${WRONG}"></div>`), [see(WRONG), tap('저장'), see(WRONG)], 'noted');
check('Fails: such an error never comes up', page(SAID), shown, 'failed');
check('Fails: such an error is behind a window', page(`${SHOW};w.hidden=false`, `${RED}#w{position:fixed;inset:0;background:#fff}`, '<div id="m"></div><div id="w" hidden>잠시만요</div>'), shown, 'failed');
check('The words before a name that CSS draws are found', page('', "#m::before{content:'필수: '}", '<div id="m">이름</div>'), [see('필수:'), see('이름')], 'passed');

for (const [what, css] of [
  ['transparent', 'opacity:0'], ['hidden', 'visibility:hidden'], ['made as small as a dot', 'display:block;transform:scale(0)'], ['cut off', 'position:absolute;clip:rect(0 0 0 0);width:1px;height:1px;overflow:hidden'],
  ['only there to keep the place free for bold text', 'display:block;height:0;overflow:hidden'], ['far outside the screen', 'position:absolute;left:-9999px'],
] as const) check(`Passes: a text that CSS holds ready is ${what}`, hidden(css), saved, 'passed');
check('Passes: the box around such a text is hidden', page(SAID, `${RED}#x{display:none}`, `<div id="x"><div class="err" data-e="${WRONG}"></div></div>`), saved, 'passed');
check('Passes: a field has no ::after, whatever the styles say', page(SAID, `input::after{content:'${WRONG}'}`), saved, 'passed');
check('Passes: the word of an icon font is a picture', page(SAID, "#m::before{content:'delete';font-family:'Material Icons'}"), [tap('저장'), see('저장했습니다'), gone('delete')], 'passed');

// Where a text drawn with CSS is: cut off, behind something, in several lines or further down.
const more = (css: string, html = '<div id="x"></div>') => `<style>${css}</style><h1>안내</h1>${html}<button onclick="n.textContent='저장했습니다'">저장</button><p id="n"></p>`;
const without = (text: string) => [tap('저장'), see('저장했습니다'), gone(text)];
/** A switch that is as wide as one of its two words. The other one is cut off. */
const toggle = (css: string, on: boolean, js = "w.classList.add('on')") => `<style>.sw{display:block;width:90px;height:30px;overflow:hidden}.in{width:200%;margin-left:-100%;${css}}.in::before{content:"켜짐"}.in::after{content:"꺼짐"}.on .in{margin-left:0}</style><h1>설정</h1><label class="sw${on ? ' on' : ''}" id="w"><span class="in"></span></label><button onclick="${js}">바꾸기</button>`;
const copy = (css: string, js: string) => `<style>#b{position:relative;overflow:hidden;width:120px;height:30px}#b::after{content:"복사했습니다";${css};background:#fff}#b.on::after{top:0!important;transform:none!important}</style><h1>공유</h1><button id="b" onclick="${js}">복사</button><button onclick="n.textContent='저장했습니다'">저장</button><p id="n"></p>`;
const BELOW = 'position:absolute;left:0;top:100%;width:100%;height:100%', MOVED = 'position:absolute;inset:0;transform:translateY(100%)', RAISE = "b.className='on'";
for (const [how, css] of [['flex', 'display:flex}.in::before,.in::after{width:50%'], ['float', 'display:block}.in::before,.in::after{float:left;width:50%']] as const) {
  check(`Passes: only one word of a switch shows (${how})`, toggle(css, true), [see('켜짐'), gone('꺼짐')], 'passed');
  check(`Passes: tapping turns the switch on (${how})`, toggle(css, false), [see('꺼짐'), tap('바꾸기'), see('켜짐'), gone('꺼짐')], 'passed');
  check(`Bug, fails: the switch does not turn on (${how})`, toggle(css, false, ''), [tap('바꾸기'), see('켜짐')], 'failed');
}
for (const [how, css] of [['below the button', BELOW], ['moved out of the button', MOVED]] as const) {
  check(`Bug, fails: a message waits ${how} and never comes up`, copy(css, ''), [tap('복사'), see('복사했습니다')], 'failed');
  check(`Passes: a message waits ${how} and comes up`, copy(css, RAISE), [tap('복사'), see('복사했습니다')], 'passed');
  check(`Passes: a message waits ${how} while something else happens`, copy(css, RAISE), without('복사했습니다'), 'passed');
}
check('Passes: a message slides up', copy(`${MOVED};transition:all .3s`, RAISE), [tap('복사'), see('복사했습니다')], 'passed');

for (const [where, css, html] of [
  ['the closed part of a menu', '#x{width:40px;overflow:hidden;white-space:nowrap}#x::after{content:"휴지통";margin-left:50px}', undefined],
  ['the closed part of a menu, next to an icon', 'nav{width:40px;overflow:hidden;white-space:nowrap}a{display:block;padding-left:48px}a::after{content:attr(data-t)}', '<nav><a data-t="휴지통" href="#a"></a></nav>'],
  ['a bar below the screen', '#x::after{content:"휴지통";position:fixed;left:0;bottom:-60px;height:50px}', undefined],
  ['a closed box, on an element without a size', '#x{max-height:0;overflow:hidden}i{position:relative}i::after{content:"휴지통";position:absolute;top:0;left:0}', '<div id="x"><i></i></div>'],
  ['a group that is nearly transparent', '#o{opacity:.02}#x::after{content:"휴지통"}', '<div id="o"><p id="x"></p></div>'],
  ['a column of a table that is not displayed', 'td::before{content:attr(data-l);display:none}', '<table><tr><td data-l="휴지통">김</td></tr></table>'],
  ['the part of a box that is cut off for good', '#x{height:100px;overflow:hidden}i{display:block;height:500px}#x::after{content:"휴지통"}', '<div id="x"><i></i></div>'],
  ['the wide part of a text box, but the words are next to it', '#x{position:relative;width:100px;height:30px;overflow:hidden}#x::after{content:"휴지통";position:absolute;left:-190px;width:200px;text-align:center}', undefined],
] as const) {
  check(`Passes: the words are in ${where}`, more(css, html), without('휴지통'), 'passed');
  check(`Fails: the words should show but are in ${where}`, more(css, html), [see('휴지통')], 'failed');
}

for (const [what, css, text, html] of [
  ['a bar that has come up', '#x::after{content:"저장 실패";position:fixed;left:0;bottom:0;height:50px}', '저장 실패', undefined],
  ['two lines', '#x::after{content:"저장하지 못했습니다\\A 다시 눌러 주세요";white-space:pre}', '저장하지 못했습니다 다시 눌러 주세요', undefined],
  ['a line break that counts as a space', '#x::after{content:"저장하지 못했습니다\\A 다시"}', '저장하지 못했습니다 다시', undefined],
  ['a text after a picture', '#x::after{content:url("data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACwAAAAAAQABAAACAkQBADs=") "확인 필요"}', '확인 필요', undefined],
  ['a backslash', '#x::after{content:"C:\\\\abc 없음"}', 'C:\\abc 없음', undefined],
  ['a number that CSS counts', '#x::after{counter-increment:n 2;content:"오류 " counter(n) "건"}', '오류 2건', undefined],
  ['nothing but such a number', '#x::after{counter-increment:n 7;content:counter(n)}', '7', undefined],
  ['a text that does not fit', '#x{width:120px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}#x::after{content:"아주 긴 안내 글이 여기에 있습니다"}', '아주 긴 안내 글이 여기에 있습니다', undefined],
  ['an element without a size', '#x{position:absolute}#x::after{content:"오류입니다";position:absolute;white-space:nowrap;bottom:0;pointer-events:none}', '오류입니다', undefined],
  ['an element with others in it', '#x::after{content:"완료됨"}', '완료됨', '<div id="x"><p>본문</p></div>'],
  ['a color marked as important', '#x::after{content:"완료됨";color:#c00!important}', '완료됨', undefined],
  ['letters filled with a gradient', '#x::after{content:"완료됨";background:linear-gradient(90deg,#f00,#00f);-webkit-background-clip:text;-webkit-text-fill-color:transparent}', '완료됨', undefined],
  ['an emoji', '#x::after{content:"🎉"}', '🎉', undefined],
  ['a moving background', '@keyframes k{to{background-position:200px 0}}#x{background:linear-gradient(90deg,#fff,#ddd,#fff) 0 0/200px;animation:k 1s linear infinite}#x::after{content:"완료됨"}', '완료됨', undefined],
  ['tilted letters', '#x::after{content:"완료됨";display:inline-block;transform:rotate(-20deg)}', '완료됨', undefined],
  ['a box twice as large', '#x{transform:scale(2);transform-origin:0 0;width:100px;overflow:hidden;margin-bottom:40px}#x::after{content:"완료됨"}', '완료됨', undefined],
  ['a box that scrolls', '#o{height:100px;overflow:auto}#x{margin-top:20px}#x::after{content:"완료됨"}', '완료됨', '<div id="o"><p id="x"></p></div>'],
] as const) {
  check(`Passes: the words are visible in ${what}`, more(css, html), [see(text)], 'passed');
  check(`Bug, fails: the words should be gone but are in ${what}`, more(css, html), without(text), 'failed');
}

for (const [what, css, html] of [
  ['a window', '#w{position:fixed;inset:0;background:#fff}', '<div id="x"></div><div id="w">잠시만요</div>'],
  ['something that takes no taps', '#c{position:fixed;left:0;top:60px;width:400px;height:60px;background:#eee;pointer-events:none}', '<div id="x"></div><div id="c"></div>'],
  ['a small box inside the same element', '#x{position:relative;width:300px;height:40px}#c{position:absolute;left:0;top:0;width:80px;height:40px;background:#fff}', '<div id="x"><div id="c"></div></div>'],
  ['the background of its own element', '#x{position:relative;width:200px;height:30px;z-index:0}#x::after{position:absolute;top:0;left:0;z-index:-1}p{margin:0;background:#fff;height:30px}', '<div id="x"><p>앞</p></div>'],
] as const) check(`Fails: the words should show but are behind ${what}`, more(`#x::after{content:"완료됨"}${css}`, html), [see('완료됨')], 'failed');
check('Passes: a veil that people can see through lies on top', more('#x::after{content:"완료됨"}#c{position:fixed;inset:0;background:rgba(0,0,0,.3);pointer-events:none}', '<div id="x"></div><div id="c"></div>'), [see('완료됨')], 'passed');
check('Fails: a closed shadow root cuts the element off that the words belong to', `<h1>안내</h1><style>#x::after{content:"잘린 글자"}</style><div id="h"><p id="x" style="margin-top:200px"></p></div><script>h.attachShadow({mode:'closed'}).innerHTML='<div style="height:50px;overflow:hidden"><slot></slot></div>'</script>`, [see('잘린 글자')], 'failed');
check('Passes: the page has been scrolled', `<style>body{height:3000px}#x{margin-top:900px}#x::after{content:"완료됨"}</style><h1>안내</h1><p id="x"></p><script>scrollTo(0,500)</script>`, [see('완료됨')], 'passed');
