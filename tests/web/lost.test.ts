import '../ko.ts';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { App } from '../../src/core/engine.ts';
import { runSteps } from '../../src/core/run.ts';
import { lab } from './pages.ts';

// A row that comes up after a tap and goes away again. If it has what the test has typed, the app has lost it. The same thing happens in apps that work when a job is done or a message ends, so each screen says what should come out.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

type Move = (a: App) => Promise<unknown>;
/** failed: the test fails. noted: it passes with a note that the text went away. silent: it passes without a word. */
type Want = 'failed' | 'noted' | 'silent';
const GOES = 700, LIMIT = 1_500, GONE = /지켜보는 동안 사라짐/;
const tap = (text: string): Move => (a) => a.tap({ text }), see = (text: string): Move => (a) => a.expect({ visible: { text } }), gone = (text: string): Move => (a) => a.expect({ notVisible: { text } });
const type = (text: string): Move => (a) => a.type({ role: 'textbox' }, text);
/** The test types a comment, posts it and checks it. again: it also taps another button and checks the comment once more. */
async function outcome(html: string, seen: string, { words = '고마워요', again = false }: { words?: string; again?: boolean }) {
  await web.show(html, 100).catch(() => undefined);
  const moves = [(a: App) => a.open({ reset: true }), ...(words ? [type(words)] : []), tap('올리기'), see(seen), ...(again ? [tap('좋아요'), see(seen)] : []), gone('오류')];
  const r = await runSteps('시험', moves.map((m, i) => ({ title: `단계 ${i}`, run: async (a: App) => { await m(a); } })), { web: { url: web.url } }, web.driver, { timeoutMs: LIMIT, outDir });
  return { r, got: (r.status !== 'passed' ? r.status : r.notes.some((n) => GONE.test(n)) ? 'noted' : 'silent') as Want, rest: r.notes.filter((n) => !GONE.test(n)) };
}
const screen = (want: Want, name: string, html: string, seen = '고마워요', { words, again = want }: { words?: string; again?: Want | false } = {}) => {
  for (const twice of again === false ? [false] : [false, true]) test(`${twice ? again : want}: ${name}${twice ? ', checked again after another tap' : ''}`, async () => {
    const { r, got } = await outcome(html, seen, { again: twice, ...(words !== undefined && { words }) });
    assert.equal(got, twice ? again : want, JSON.stringify(r));
  });
};

const FORM = `<input aria-label="댓글" id="i"><button onclick="go()">올리기</button><button onclick="k.textContent='좋아함'">좋아요</button><p id="k"></p>`;
/** A list that gets a row with what was typed ($), and loses it after a while. put: how the row is added. end: what else happens as it goes. */
const post = (list: string, row: string, { tag = 'li', cls = '', end = '', also = '', keep = false, more = '' } = {}) =>
  `<h1>글</h1><p>오늘은 맑음</p>${list}${FORM}${more}<script>go=()=>{const e=document.createElement('${tag}');e.className='${cls}';e.innerHTML=${JSON.stringify(row)}.replaceAll('$',i.value);c.append(e);${keep ? '' : "i.value='';"}${also};setTimeout(()=>{e.remove();${end}},${GOES})}</script>`;
const UL = '<ul id="c"><li>좋아요 많이</li><li>잘 읽었어요</li></ul>', NAMED = '<ul id="c"><li><b>이바다</b><p>첫 댓글</p><small>어제</small></li></ul>', ROW = '<b>김하늘</b><p>$</p><small>방금</small>';
const table = (...cells: string[]) => `<table><tbody id="c">${['사과', '배'].map((n) => `<tr><td>${n}</td>${cells.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const boxes = (cls: string, ...inner: string[]) => `<div id="c">${inner.map((h) => `<div${cls && ` class="${cls}"`}>${h}</div>`).join('')}</div>`;

screen('failed', 'a comment of one line', post(UL, '$'));
screen('failed', 'a comment with a name and a time', post(NAMED, ROW));
screen('failed', 'the same when the name is checked', post(NAMED, ROW), '김하늘');
screen('failed', 'a comment that is still in its field', post(NAMED, ROW, { keep: true }));
screen('failed', 'a comment, and the number of comments goes back', post(`<p id="n">댓글 2개</p>${UL}`, '$', { also: "n.textContent='댓글 3개'", end: "n.textContent='댓글 2개'" }));
screen('failed', 'a comment while a clock is running', post(UL, '$', { more: "<p id=w>14:05:01</p><p id=x>접속 1초</p><script>let s=1;setInterval(()=>{s++;w.textContent='14:05:'+String(s).padStart(2,'0');x.textContent='접속 '+s+'초'},300)</script>" }));
screen('failed', 'a comment after a bold name', post('<ul id="c"><li><b>이바다</b> 첫 댓글</li></ul>', '<b>김하늘</b> $'), '김하늘');
screen('failed', 'a comment with a time behind it', post(UL, '<span>$</span> <small>방금</small>'));
screen('failed', 'a comment with a button', post('<ul id="c"><li>좋아요 많이 <button>삭제</button></li></ul>', '<span>$</span> <button>삭제</button>'));
screen('failed', 'a row of a table', post(table('1개'), '<td>$</td><td>3개</td>', { tag: 'tr' }));
screen('failed', 'a row of a table with one column', post(table(), '<td>$</td>', { tag: 'tr' }));
screen('failed', 'a comment in a list made of boxes', post(boxes('c', '<b>이바다</b><p>첫 댓글</p>', '<b>박구름</b><p>둘째 댓글</p>'), '<b>김하늘</b><p>$</p>', { tag: 'div', cls: 'c' }));
screen('failed', 'a comment of one line in a list made of boxes', post(boxes('c', '첫 댓글', '둘째 댓글'), '$', { tag: 'div', cls: 'c' }));
screen('failed', 'the first comment, and "No comments" comes back', post('<ul id="c"><li id="o">댓글이 없습니다</li></ul>', '$', { also: 'o.remove()', end: 'c.append(o)' }));
screen('failed', 'the first comment of an empty list', post('<ul id="c"></ul>', '$'));
screen('failed', 'a comment when the whole list is drawn anew', `<h1>글</h1><ul id="c"></ul>${FORM}<script>const d=(a)=>{c.innerHTML=a.map((t)=>'<li>'+t+'</li>').join('')},A=['좋아요 많이','잘 읽었어요'];d(A);go=()=>{d([...A,i.value]);i.value='';setTimeout(()=>d(A),${GOES})}</script>`);
screen('failed', 'a comment that is in another place of the list', post(UL, '$', { also: 'c.prepend(e)' }));

// Apps that work.
screen('silent', 'the comment moves to another place', post(UL, '$', { end: 'c.prepend(e)' }));
screen('noted', 'a job with the typed name is done', post('<ul id="c"><li>사진 옮기는 중</li></ul>', '<b>$</b> <small>만드는 중</small>'));
screen('noted', 'a job in English', post('<ul id="c"><li>Moving pictures</li></ul>', '<b>$</b> <small>Uploading…</small>'));
screen('silent', 'a picture is uploaded, and there is one more', post('<p id="n">사진 3장</p><ul id="c"><li>산.jpg <small>올리는 중</small></li></ul>', '<b>$</b> <small>올리는 중</small>', { end: "n.textContent='사진 4장'" }), '고마워요', { again: 'silent' });
screen('silent', 'the same without a number, and the picture comes up', post('<div id="g"><img src="/white.gif" width="50" height="50"></div><ul id="c"><li>산.jpg <small>올리는 중</small></li></ul>', '<b>$</b> <small>올리는 중</small>', { end: `g.insertAdjacentHTML('beforeend','<img src="/white.gif" width="50" height="50">')` }));
screen('noted', 'a comment that has to be approved', post(UL, '<b>$</b> <small>승인되면 보입니다</small>'));
screen('noted', 'the comment is on the next page', post(UL, '$', { more: '<nav><button>1</button><button>2</button><button>다음</button></nav>' }));
screen('noted', 'the comment is among those that are not shown', post(UL, '$', { more: '<button>댓글 더 보기</button>' }));
screen('noted', 'a message in a list of messages names what was typed', post('<ul id="c"><li>인터넷이 느립니다</li></ul>', '$를 담았습니다'), '고마워요를 담았습니다');
screen('noted', 'the same with the name in bold', post('<ul id="c"><li>인터넷이 느립니다</li></ul>', '<b>$</b> 저장했습니다'), '고마워요 저장했습니다');
screen('silent', 'a message with only the typed text that is marked as one', post('<div id="c"></div>', '<p role="status">$</p>', { tag: 'div' }), '고마워요', { again: 'noted' });
screen('silent', 'a floating message with only the typed text', post('<div id="c"></div>', '<p style="position:fixed;right:10px;bottom:10px;background:#fff">$</p>', { tag: 'div' }), '고마워요', { again: 'noted' });
screen('silent', 'the comment is still named in another line', post(UL, '$', { end: "k.textContent='방금 쓴 글: 고마워요 (1)'" }), '고마워요');
screen('noted', 'new comments push it out of the list', post(UL, '$', { end: "c.innerHTML='<li>넷째 글</li><li>다섯째 글</li>'" }), '고마워요', { again: 'failed' });

screen('noted', 'only the name is left of the row', post(NAMED, '<b>김하늘</b><p>$</p>', { end: "c.insertAdjacentHTML('beforeend','<li><b>김하늘</b></li>')" }));

// The outcome does not depend on how many texts are in a row that has nothing typed in it.
for (const [what, html, seen] of [
  ['a table with two columns', post(table('1개'), '<td>포도</td><td>3개</td>', { tag: 'tr' }), '포도'], ['a table with one column', post(table(), '<td>포도</td>', { tag: 'tr' }), '포도'],
  ['boxes with a name', post(boxes('c', '<b>이바다</b><p>첫 댓글</p>', '<b>박구름</b><p>둘째 댓글</p>'), '<b>김하늘</b><p>포도</p>', { tag: 'div', cls: 'c' }), '포도'], ['boxes with one text', post(boxes('c', '첫 댓글', '둘째 댓글'), '포도', { tag: 'div', cls: 'c' }), '포도'],
  ['a list', post(UL, '포도'), '포도'],
] as const) {
  screen('noted', `a row that nobody typed goes away from ${what}`, html, seen, { words: '' });
  screen('silent', `the same, and something else comes up: ${what}`, html.replace('<h1>글</h1>', '<h1>글</h1><p id="n">모두 3개</p>').replace('e.remove();', "e.remove();n.textContent='모두 4개';"), seen, { words: '' });
}
