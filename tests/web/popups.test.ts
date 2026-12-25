import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import type { Popup } from '../../src/core/popups.ts';
import { lab, passes, runs, stops } from './pages.ts';

// Windows that only come up now and then, such as an offer. The config file says which ones may be closed.
let web: Awaited<ReturnType<typeof lab>>, outDir = '';
before(async () => { web = await lab(); outDir = await mkdtemp(join(tmpdir(), 'mimicproof-')); });
after(async () => { await web.close(); await rm(outDir, { recursive: true, force: true }); });

const OFFER: Popup = { visible: { text: 'Special offer' }, tap: { text: 'Close' } }, CLOSED = 'Closed the window "Special offer"';
/** The page has a "Close" of its own, which nobody may tap instead. */
const PAGE = `<h1>Orders</h1><p>Apple</p><button onclick="n.textContent='Ordered'">Order</button><p id="n"></p><button onclick="S.wrong=1">Close</button>`;
const run = async (html: string, steps: string, popups: Popup[] = [OFFER], timeoutMs?: number) => {
  const r = await runs(web, html, steps, outDir, timeoutMs, { popups });
  assert.equal(await web.inPage('S.wrong'), undefined, 'tapped the button of the page');
  return r;
};
const closed = (r: Awaited<ReturnType<typeof run>>) => r.steps.flatMap((s) => s.closed ?? []);
const FULL = 'position:fixed;inset:0', CARD = 'width:300px;margin:60px auto;background:#fff', INNER = '<h2>Special offer</h2><p>20% off</p>', X = '<button onclick="w.remove()">Close</button>';
const ORDER = '- tap: Order\n- expect: { visible: Ordered }';

for (const [what, html] of [
  ['a card in a layer over the whole screen', `<div id="w" style="${FULL};background:#0008"><div style="${CARD}">${INNER}${X}</div></div>`],
  ['a layer with the button next to the card', `<div id="w" style="${FULL};background:#0008"><div style="${CARD}">${INNER}</div>${X}</div>`],
  ['a box over the page with a layer of its own behind it', `<div id="w"><div style="${FULL};background:#0008"></div><div role="dialog" style="position:fixed;inset:20px auto auto 0;width:400px;height:300px;background:#fff">${INNER}${X}</div></div>`],
  ['<dialog>', `<dialog id="w">${INNER}${X}</dialog><script>w.showModal()</script>`],
  ['a popover', `<div id="w" popover style="width:100%;height:100%">${INNER}${X}</div><script>w.showPopover()</script>`],
  ['a box that is placed over the page', `<div id="w" style="position:absolute;inset:0 auto auto 0;width:500px;height:400px;background:#fff">${INNER}${X}</div>`],
  ['a box that slides in', `<style>@keyframes in{from{transform:translateY(-500px)}}</style><div id="w" style="position:fixed;inset:0 auto auto 0;width:500px;height:400px;background:#fff;animation:in .4s">${INNER}${X}</div>`],
  ['a box whose button works later', `<div id="w" style="position:fixed;inset:0 auto auto 0;width:500px;height:400px;background:#fff">${INNER}<button id="x">Close</button></div><script>setTimeout(()=>x.onclick=()=>w.remove(),500)</script>`],
] as const) test(`Closes ${what} when it is in the way, and says so`, async () => {
  const r = await run(PAGE + html, ORDER, undefined, 3_000);
  passes(r);
  assert.deepEqual(closed(r), [CLOSED]);
});

test('Leaves it alone as long as nothing is held up', async () => {
  const r = await run(`${PAGE}<div id="w" style="position:fixed;right:0;bottom:0;background:#eee">${INNER}${X}</div>`, ORDER);
  passes(r);
  assert.deepEqual(closed(r), []);
  assert.equal(await web.inPage('!!document.getElementById("w")'), true);
});

test('Closes it when it covers what a check looks for, also if it comes late', async () => {
  const late = `<script>setTimeout(()=>{document.body.insertAdjacentHTML('beforeend','<div id="w" style="${FULL};background:#fff">${INNER.replaceAll("'", '')}<button onclick="w.remove()">Close</button></div>')},300)</script>`;
  const r = await run(PAGE.replace("n.textContent='Ordered'", "setTimeout(()=>n.textContent='Ordered',700)") + late, ORDER, undefined, 3_000);
  passes(r);
  assert.deepEqual(closed(r), [CLOSED]);
});

test('Closes it again if it comes back in a later step', async () => {
  const again = `<script>const offer=()=>{document.body.insertAdjacentHTML('beforeend','<div id="w" style="${FULL};background:#fff">${INNER}<button onclick="w.remove()">Close</button></div>')};offer();n.previousElementSibling.addEventListener('click',()=>setTimeout(offer,50))</script>`;
  const r = await run(PAGE.replace("n.textContent='Ordered'", "setTimeout(()=>n.textContent='Ordered',500)") + again, ORDER, undefined, 3_000);
  passes(r);
  assert.deepEqual(closed(r), [CLOSED, CLOSED]);
});

test('Bug, fails: the window does not close, and the result says that it was tried', async () => {
  const r = await run(`${PAGE}<div id="w" style="${FULL};background:#fff">${INNER}<button onclick="S.tries=(S.tries||0)+1">Close</button></div>`, '- tap: Order');
  stops(r, /in the way[\s\S]*"Close" was tapped once, but the window is still there/);
  assert.deepEqual(closed(r), []);
});
test('Taps only once in each step', async () => assert.equal(await web.inPage('S.tries'), 1));
test('Says how to write a picture button that closes the window', async () => {
  const x = `<div id="w" style="${FULL};background:#fff">${INNER}<button aria-label="Close" onclick="w.remove()">×</button></div>`, told = /no button in that window shows the text "Close"[\s\S]*(tap: \{ role: button, name: "Close" \})/;
  const r = await run(PAGE + x, '- tap: Order');
  stops(r, told);
  assert.deepEqual(closed(r), []);
  passes(await run(PAGE + x, ORDER, [{ ...OFFER, tap: { role: 'button', name: 'Close' } }]));
});

test('Bug, fails: what the test looks for is in the window itself, so the window stays', async () => {
  const r = await run(`${PAGE}<div id="w" style="${FULL};background:#fff">${INNER}${X}<button disabled>Get it</button></div>`, '- tap: Get it');
  stops(r, /disabled/);
  assert.deepEqual(closed(r), []);
});

const NOTE = '<div><h2>Special offer</h2><p>20% off</p></div>';
for (const [what, html] of [
  ['the text is on the page itself', `${PAGE}${NOTE}`],
  ['the app has fixed its whole page to the screen', `<div style="${FULL};overflow:auto">${PAGE}${NOTE}</div>`],
  ['the app has fixed the page below its title', `<header style="height:60px">Shop</header><div style="position:fixed;inset:60px 0 0;overflow:auto">${PAGE}${NOTE}</div>`],
] as const) test(`Does not tap another "Close" when ${what}`, async () => {
  const r = await run(html, '- tap: Pay');
  stops(r, /"Special offer" is under popups in mimicproof\.config\.yaml, but the page does not show where its window begins and ends[\s\S]*in: \{ id: offer \}/);
  assert.deepEqual(closed(r), []);
});
test('With the window named, closes it there too', async () => {
  const r = await run(`${PAGE.replace('<button onclick="n', '<div id="offer"><p>Special offer</p><button onclick="offer.remove();o.disabled=false">Close</button></div><button id="o" disabled onclick="n')}`, ORDER, [{ ...OFFER, in: { id: 'offer' } }]);
  passes(r);
  assert.deepEqual(closed(r), [CLOSED]);
});

test('Says so if the button is not in the window, or is there twice', async () => {
  const box = (inner: string) => `${PAGE}<div id="w" style="${FULL};background:#fff">${INNER}${inner}</div>`;
  stops(await run(box('<button>Later</button>'), '- tap: Order'), /there is no "Close" in that window/);
  stops(await run(box(X + X), '- tap: Order'), /"Close" is in that window more than once/);
});

test('A window that is not on the screen changes nothing', async () => stops(await run(PAGE, '- tap: Pay'), /^(?![\s\S]*popups)[\s\S]*not on the screen/));

test('Finds the button of the window by the word on it, although the page has one that is really called that', async () => {
  const html = `${PAGE}<div id="w" style="${FULL};background:#0008"><div style="${CARD}">${INNER}<button aria-label="Dismiss the offer" onclick="w.remove()">Close</button></div></div>`;
  const r = await run(html, ORDER, [{ ...OFFER, tap: { role: 'button', name: 'Close' } }]);
  passes(r);
  assert.deepEqual(closed(r), [CLOSED]);
});

/** The page and the window both have an "OK". */
const COOKIES: Popup = { visible: { text: 'We use cookies' }, tap: { text: 'OK' } }, OK = `<h1>Orders</h1><button onclick="n.textContent='Ordered'">OK</button><p id="n"></p>`;
const cookies = (js = 'w.remove()') => `<div id="w" role="dialog" style="${FULL};background:#fff">We use cookies <button onclick="${js}">OK</button></div>`, SHUT = 'Closed the window "We use cookies"';
test('If the page also has what the step looks for, closes the window first, as on a day without it', async () => {
  const steps = '- tap: OK\n- expect: { visible: Ordered }';
  passes(await run(OK, steps, [COOKIES]));
  const r = await run(OK + cookies(), steps, [COOKIES], 3_000);
  passes(r);
  assert.deepEqual(closed(r), [SHUT]);
  stops(await run(OK + cookies(''), steps, [COOKIES]), /"OK" was tapped once, but the window is still there/);
  // The same if only the word on the button of the window fits.
  const offer = await run(`<button onclick="n.textContent='Saved'">Save</button><p id="n"></p><div id="w" role="dialog" style="${FULL};background:#fff">${INNER}<button onclick="w.remove()">Close</button><button aria-label="Save 20% now" onclick="S.wrong=1">Save</button></div>`, '- expect: { visible: { role: button, name: Save } }\n- tap: { role: button, name: Save }\n- expect: { visible: Saved }', undefined, 3_000);
  passes(offer);
  assert.deepEqual(closed(offer), [CLOSED]);
});
test('Leaves the window to a test that uses it', async () => {
  // What the step looks for is only there.
  const only = await run('<p>Home</p>' + cookies(), '- tap: OK\n- expect: { visible: Home }\n- expect: { notVisible: We use cookies }', [COOKIES]);
  passes(only);
  // The test has just checked the text of the window.
  const known = await run(OK + cookies(), '- expect: { visible: We use cookies }\n- tap: OK\n- expect: { visible: { text: OK } }\n- expect: { notVisible: We use cookies }\n- expect: { notVisible: Ordered }', [COOKIES]);
  assert.equal(known.status, 'passed', JSON.stringify(known));
  assert.deepEqual([closed(only), closed(known)], [[], []]);
  // But if the window does not have what the next step looks for, it is only in the way.
  const way = await run(PAGE + `<div id="w" role="dialog" style="${FULL};background:#fff">${INNER}${X}</div>`, `- expect: { visible: Special offer }\n${ORDER}`, undefined, 3_000);
  passes(way);
  assert.deepEqual(closed(way), [CLOSED]);
});

for (const [what, html] of [
  ['a card in a layer over the whole screen', (inner: string) => `<div style="${FULL};background:#0008"><div style="${CARD}">${inner}</div></div>`],
  ['a box with the layer next to it', (inner: string) => `<div><div style="${FULL};background:#0008"></div><div role="dialog" style="position:fixed;inset:200px auto auto 0;width:400px;height:300px;background:#fff">${inner}</div></div>`],
  ['<dialog>', (inner: string) => `<dialog id="w">${inner}</dialog><script>w.showModal()</script>`],
] as const) test(`Says what the window in the way says if the config file has it in other words: ${what}`, async () => {
  const near = await run(PAGE + html(INNER.replace('Special offer', 'Special offers for you') + X), '- tap: Order');
  stops(near, /in the way[\s\S]*Under popups in mimicproof\.config\.yaml, a window is written as "Special offer", but the one in the way says "Special offers for you"/i);
  const other = await run(PAGE + html(`<h2>Use cookies?</h2>${X}`), '- tap: Order');
  stops(other, /The window in the way is not under popups in mimicproof\.config\.yaml\. Written there: "Special offer"\. In the window: "Use cookies\?", "Close"/);
});
test('Does not take an error for a window of the config file because of its button or a part of a word', async () => {
  const cover = (inner: string) => `${PAGE}<div id="w" style="${FULL};background:#0008"><div style="${CARD}">${inner}</div></div>`, error = '<p>Something went wrong. Your address was not saved.</p>';
  for (const [listed, inner] of [
    ['We use cookies', `${error}<button>OK</button>`], ['We use cookies', `<h2>OK</h2>${error}`], ['Is this still your address?', `<h2>Address</h2>${error}`], ['Close the offer', `${error}<button>Close</button>`],
    ['알림을 확인하세요', '<p>주소를 저장하지 못했습니다.</p><button>확인</button>'], ['알림을 확인하세요', '<h2>확인</h2><p>주소를 저장하지 못했습니다.</p>'],
  ] as const) stops(await run(cover(inner), '- tap: Order', [{ visible: { text: listed }, tap: { text: 'OK' } }], 700), /^(?![\s\S]*is written as)[\s\S]*The window in the way is not under popups/);
  // These may be the same window. People decide.
  for (const [listed, inner, says] of [
    ['We use cookies', '<p>We use cookies to remember you.</p>', 'We use cookies to remember you.'], ['Special offer for you', '<h2>Special offer</h2>', 'Special offer'],
    ['쿠키를 사용', '<p>이 사이트는 쿠키를 사용합니다</p>', '이 사이트는 쿠키를 사용합니다'], ['使用 Cookie', '<p>我们使用 Cookie 来记住您</p>', '我们使用 Cookie 来记住您'],
  ] as const) stops(await run(cover(`${inner}<button>OK</button>`), '- tap: Order', [{ visible: { text: listed }, tap: { text: 'OK' } }], 700), new RegExp(`is written as "${listed}", but the one in the way says "${says}"\\. If that is the same window, [^\\n]*Never list an error message there`));
  stops(await run(cover(`${error}<button>Accept all cookies</button>`), '- tap: Order', [{ visible: { role: 'button', name: 'Accept all cookie' }, tap: { text: 'OK' } }], 700), /is written as "button Accept all cookie", but the one in the way says "Accept all cookies"/);
});
test('Says the same if the window covers what a check looks for, and nothing if no window is in the way', async () => {
  stops(await run(`${PAGE}<div style="${FULL};background:#fff">${INNER.replace('Special offer', 'Special ofer')}</div>`, '- expect: { visible: Apple }'), /written as "Special offer", but the one in the way says "Special ofer"/);
  stops(await run(PAGE.replace('<button onclick="n', '<button disabled onclick="n'), '- tap: Order'), /^(?![\s\S]*popups)[\s\S]*disabled/);
  // Without the list there is nothing to correct.
  stops(await run(`${PAGE}<div style="${FULL};background:#fff">${INNER}</div>`, '- tap: Order', []), /^(?![\s\S]*popups)[\s\S]*in the way/);
});
