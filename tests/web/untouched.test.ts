import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// If a mere check changes the app, the steps after it run on a different screen.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

const T = '환불 안내', seen = { visible: { text: T } };
const cover = (paint: string) => `<div style="position:fixed;inset:0;pointer-events:none;background:${paint}"></div>`;
const GLOW = cover('linear-gradient(rgba(0,0,0,.04),transparent)');
/** A transparent image. The rules cannot tell whether it is see-through. */
const PICTURE = cover(`url('data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2220%22 height=%2220%22><path d=%22M0 0h4v4z%22 fill-opacity=%22.1%22/></svg>')`);
/** A moving image. Only its first frame is transparent, so the file alone does not tell. */
const BLINK = cover('url(/blink.gif)');
const rows = (n: number, from = 0) => Array.from({ length: n }, (_, i) => `<div style="height:60px">${i + from === 25 ? T : `줄 ${i + from}`}</div>`).join('');
/** Groups that are drawn when they come into view. */
const CV = 'content-visibility:auto;contain-intrinsic-size:auto 40px';
const rest = () => web.inPage('new Promise((r) => setTimeout(r, 250))');

for (const [paint, deco] of [['gradient', GLOW], ['picture', PICTURE]] as const) for (const [what, html, start, state, want] of [
  ['a list that loads more at the bottom', `<div id="l">${rows(30)}</div><div id="end" style="height:1px"></div><script>new IntersectionObserver(([e])=>{if(e.isIntersecting)for(let i=0;i<10;i++)l.append(Object.assign(document.createElement('div'),{textContent:'더'}))}).observe(end)</script>`, '', 'l.children.length', 30],
  ['a notification marked as read when it comes into view', `${rows(40)}<script>S.read=0;for(const d of document.querySelectorAll('div'))if(d.textContent==='${T}')new IntersectionObserver(([e])=>{if(e.isIntersecting)S.read++}).observe(d)</script>`, '', 'S.read', 0],
  ['a picture loaded when it comes into view', `${rows(24)}<img id="i" loading="lazy" height="60" src="/late.png">${rows(20, 24)}<div style="height:200px"></div><img id="j" loading="lazy" height="60" src="/later.png">`, '', `performance.getEntriesByType('resource').filter((r)=>/later/.test(r.name)).length`, 0],
  ['a menu that closes when the mouse leaves', `<div id="menu" onmouseleave="pop.hidden=true"><button onclick="pop.hidden=false">메뉴</button><div id="pop" hidden>내 주문</div></div>${rows(40)}`, '메뉴', 'pop.hidden', false],
] as const) test(`Checking alone does not change the app: ${what}, under a see-through ${paint}`, async () => {
  const app = await web.show(html + deco, 600);
  if (start) await app.tap({ text: start });
  await rest();
  await app.expect(seen);
  await rest();
  assert.equal(await web.inPage(state), want);
  assert.equal(await web.inPage('scrollY'), 0);
});

test('Sees text off the screen correctly even when a header shrinks on scrolling', async () => {
  const html = `<div id="top" style="height:1px"></div><div id="hd" style="position:sticky;top:0;height:160px;background:#eef">머리글</div>${rows(40)}<script>new IntersectionObserver(([e])=>{hd.style.height=e.isIntersecting?'160px':'60px'}).observe(top_=document.getElementById('top'))</script>`;
  for (const deco of [GLOW, PICTURE]) {
    await (await web.show(html + deco, 600)).expect(seen);
    await failsWith((await web.show(html + deco, 400)).expect({ notVisible: { text: T } }), 'matches', /보이면 안 되는/);
  }
});

test('Also sees text that takes a lot of scrolling, such as the bottom of a long sticky menu', async () => {
  const app = await web.show(`<div style="display:flex"><aside style="position:sticky;top:0;align-self:flex-start;width:200px"><div style="height:1100px">메뉴</div><b>${T}</b></aside><main style="height:90000px">본문</main></div>`, 400);
  await app.expect(seen);
  assert.deepEqual(app.notes, []);
});

test('Text that never comes into view wherever it is scrolled is not visible', async () => {
  const app = await web.show(`<div style="height:300px;overflow:auto"><div style="position:sticky;top:0;height:50px"><div style="position:absolute;top:600px"><b>${T}</b></div></div></div>`, 400);
  await failsWith(app.expect(seen), 'visible', /스크롤해도 나오지 않음/);
  await app.expect({ notVisible: { text: T } });
});

test('A speech bubble tail that is not drawn is not a cover', async () => {
  const app = await web.show(`<style>#w{position:relative;width:20px;height:20px;margin-top:900px}#w::after{content:'';display:none;position:absolute;bottom:-10px;left:50%;width:600px;height:600px;background:#fff}</style><div id="w"></div><b>${T}</b>`, 400);
  await app.expect(seen);
  assert.deepEqual(app.notes, []);
});

test('Also sees text that shows only when two scroll boxes move separately', async () => {
  const app = await web.show(`<div style="height:110px"></div><div style="height:120px;overflow:auto;width:300px"><div style="position:sticky;top:0;height:20px;background:#cde">머리</div><div style="height:60px"></div><b>${T}</b><div style="height:200px"></div></div><div style="height:3000px"></div><div style="position:fixed;left:0;top:39px;width:340px;height:761px;background:#fff">창</div>`, 400);
  await app.expect(seen);
});

test('For text off the screen that it cannot take a picture of, tells how to check it', async () => {
  const app = await web.show(rows(40) + BLINK, 600);
  await app.expect(seen);
  assert.match(app.notes.join(), /scrollTo/);
  const again = await web.show(rows(40) + BLINK.replace('blink', 'clear'), 600);
  await again.scrollTo({ text: T });
  await again.expect(seen);
  assert.deepEqual(again.notes, []);
});

test('Checks many equal texts at once', async () => {
  const many = '<button>담기</button>'.repeat(200), lid = (n: number) => `<div style="position:absolute;inset:0;pointer-events:none;background:linear-gradient(#fff,#eee)"></div>`.repeat(n);
  for (const deco of [GLOW, PICTURE]) {
    const app = await web.show(many + deco, 5_000), t = performance.now();
    await app.expect({ visible: { text: '담기' }, count: 200 });
    assert.deepEqual(app.notes, []);
    assert.ok(performance.now() - t < 3_000, `${Math.round(performance.now() - t)}ms`);
  }
  // Count without the ones that are covered.
  const some = await web.show(`<style>span{position:relative;display:inline-block}</style>${`<span><button>담기</button></span><span><button>담기</button>${lid(1)}</span>`.repeat(20)}${PICTURE}`, 3_000);
  await some.expect({ visible: { text: '담기' }, count: 20 });
});

for (const [what, html, text] of [
  ['number emoji', '<h1>1️⃣</h1>', '1️⃣'],
  ['a paragraph with a large first letter', `<style>p{margin:0;position:relative;font:16px Arial}p::first-letter{font-size:64px}</style><p>가나다라<span style="position:absolute;left:0;top:44px;width:400px;height:40px;background:#fff"></span></p>`, '가나다라'],
  ['a paragraph with a large first line', `<style>p{margin:0;position:relative;width:300px;font:16px Arial}p::first-line{font-size:48px}</style><p>가나다라<br>마바사<span style="position:absolute;left:0;top:32px;width:400px;height:60px;background:#fff"></span></p>`, '가나다라 마바사'],
] as const) test(`Does not call visible text covered: ${what}`, async () => {
  for (const deco of ['', GLOW, PICTURE]) { const app = await web.show(html + deco, 500); await app.expect({ visible: { text } }); assert.deepEqual(app.notes, []); }
});

test('Text is not visible when all its strokes are hidden, even if the spacing at the end shows', async () => {
  // Letter spacing stays on the side the text is written towards. For Korean that is the right side, even in a box written from right to left.
  for (const [dir, text, bar] of [['ltr', '주문 완료', 'left:0;right:22px'], ['rtl', '주문 완료', 'left:0;right:22px'], ['rtl', 'הזמנה הושלמה', 'left:22px;right:0']] as const) {
    const page = (style: string) => `<h1 dir="${dir}" style="margin:0;position:relative;display:inline-block;letter-spacing:24px;font-family:Arial">${text}<span style="position:absolute;top:0;bottom:0;${style};background:#ddd"></span></h1>`;
    await failsWith((await web.show(page(bar), 400)).expect({ visible: { text } }), 'visible', /덮/);
    // Leaving the other side open uncovers the text.
    await (await web.show(page(bar.includes('right:22') ? 'left:22px;right:0' : 'left:0;right:22px'), 400)).expect({ visible: { text } });
  }
});

for (const [what, html, start, state, want] of [
  ['a footer below a list that loads more', `<div id="l">${`<div style="height:60px;${CV}">줄</div>`.repeat(120)}</div><div id="end" style="height:1px"></div><footer style="${CV}"><p>${T}</p></footer><script>new IntersectionObserver(([e])=>{if(e.isIntersecting)for(let i=0;i<10;i++)l.append(Object.assign(document.createElement('div'),{textContent:'더'}))}).observe(end)</script>`, '', 'l.children.length', 120],
  ['a group marked as read when it comes into view', `<div style="height:3000px"></div><section id="s" style="${CV}"><p>${T}</p></section><script>S.read=0;new IntersectionObserver(([e])=>{if(e.isIntersecting)S.read++}).observe(s)</script>`, '', 'S.read', 0],
  ['a menu that closes when the mouse leaves, and groups', `<div id="menu" onmouseleave="pop.hidden=true"><button onclick="pop.hidden=false">메뉴</button><div id="pop" hidden>내 주문</div></div><div style="height:3000px"></div><section style="${CV}"><p>${T}</p></section>`, '메뉴', 'pop.hidden', false],
] as const) test(`Checking alone does not change the app: ${what}`, async () => {
  const app = await web.show(html, 600);
  if (start) await app.tap({ text: start });
  await rest();
  await app.expect(seen);
  await rest();
  assert.equal(await web.inPage(state), want);
  assert.equal(await web.inPage('scrollY'), 0);
  assert.deepEqual(app.notes, []);
});

for (const [what, html] of [
  ['a group with only a slot in a shadow root', `<x-card><div style="height:400px"></div><p>${T}</p></x-card><script>document.querySelector('x-card').attachShadow({mode:'open'}).innerHTML='<style>:host{display:block;${CV}}</style><slot></slot>'</script>`],
  ['a group whose only child is display: contents', `<section style="${CV}"><div style="display:contents"><div style="height:400px"></div><p>${T}</p></div></section>`],
  ['a group with nested display: contents after a hidden child', `<section style="${CV}"><b hidden></b><div style="display:contents"><div style="display:contents"><div style="height:400px"></div><p>${T}</p></div></div></section>`],
] as const) test(`Also opens groups whose children have no box: ${what}`, async () => {
  const page = `<div style="height:3000px"></div>${html}`;
  const app = await web.show(page, 400);
  await app.expect(seen);
  assert.deepEqual(app.notes, []);
  await failsWith((await web.show(page, 400)).expect({ notVisible: { text: T } }), 'matches', /보이면 안 되는/);
});

test('Counts right away in a long list made of groups', async () => {
  const app = await web.show(`<div style="height:80px;${CV}"><button>담기</button></div>`.repeat(500), 5_000), t = performance.now();
  await app.expect({ visible: { text: '담기' }, count: 500 });
  assert.deepEqual(app.notes, []);
  assert.ok(performance.now() - t < 3_000, `${Math.round(performance.now() - t)}ms`);
});

for (const [what, css] of [
  ['the whole screen is written vertically', 'html{writing-mode:vertical-rl}'], ['only body is written vertically', 'body{writing-mode:vertical-rl}'], ['only body is right to left', 'body{direction:rtl}'], ['written vertically and from bottom to top', 'body{writing-mode:vertical-rl;direction:rtl}'],
  ['a chat stacked from the bottom', '#b{height:300px;overflow:auto;display:flex;flex-direction:column-reverse}#b>*{flex:none}'], ['a strip stacked from the right', '#b{width:300px;overflow:auto;display:flex;flex-direction:row-reverse}#b>*{flex:none}'],
] as const) test(`Calls reachable text visible even when scrolling runs the other way: ${what}`, async () => {
  const page = `<style>${css}</style><div id="b"><p>처음</p><div style="inline-size:2500px;block-size:3000px"></div><p>${T}</p></div>`;
  await (await web.show(page, 400)).expect(seen);
  await failsWith((await web.show(page, 400)).expect({ notVisible: { text: T } }), 'matches', /보이면 안 되는/);
});

/** Text outside the screen, where no picture can be taken, and the cover on top of it. */
const below = (lid: string) => `<div style="height:3000px"></div><div style="position:relative;display:inline-block"><h1 style="margin:0;font:24px Arial">${T}</h1>${lid}</div><div style="height:3000px"></div>`;
const lid = (css: string) => `<div style="position:absolute;inset:-4px;${css}"></div>`;

test('Uses files already loaded to tell whether a picture over text off the screen is see-through, and does not ask the server again', async () => {
  for (const [html, want] of [
    [lid('background:url(/clear.gif) no-repeat'), 'seen'], [lid('background:url(/clear.gif)'), 'seen'], ['<img src="/clear.gif" style="position:absolute;inset:0;width:100%;height:100%">', 'seen'],
    [lid('background:url(/white.gif)'), 'covered'], ['<img src="/white.gif" style="position:absolute;inset:0;width:100%;height:100%">', 'covered'],
    // Images that only fill one corner and moving images are not decided by the rules.
    [lid('background:url(/white.gif) no-repeat'), 'unsure'], [lid('background:url(/blink.gif)'), 'unsure'],
  ] as const) {
    const app = await web.show(below(html), 400);
    await rest();
    const asked = web.images;
    if (want === 'covered') await failsWith(app.expect(seen), 'visible', /덮/);
    else { await app.expect(seen); assert.equal(app.notes.length, want === 'unsure' ? 1 : 0, html); }
    assert.equal(web.images, asked);
  }
});

test('A band over text off the screen that fades in one direction is judged by its strength at that point', async () => {
  for (const [css, want] of [
    ['background:linear-gradient(270deg,#fff 40%,transparent)', 'seen'], ['background:linear-gradient(to right,transparent -200%,#fff -50%)', 'covered'],
    ['background:linear-gradient(to right,#fff 200%,transparent 300%)', 'covered'], ['background:linear-gradient(transparent -30%,rgba(255,255,255,.9) 0,#fff 60px)', 'seen'],
    // Mirrored bands are not calculated, and with two solid bands the text may show between them.
    ['background:linear-gradient(to right,#fff 200%,transparent 300%);transform:scaleX(-1)', 'unsure'], ['background:linear-gradient(to right,#fff 30%,transparent 30% 40%,#fff 40%)', 'unsure'],
  ] as const) {
    const app = await web.show(below(lid(css)), 400);
    if (want === 'covered') await failsWith(app.expect(seen), 'visible', /덮/);
    else { await app.expect(seen); assert.equal(app.notes.length, want === 'unsure' ? 1 : 0, css); }
  }
});

/** A transparent canvas over the whole box. The rules cannot tell whether it is see-through. */
const GLASS = '<canvas width="600" height="120" style="position:absolute;left:0;top:0;pointer-events:none"></canvas>';

test('When several texts are captured together, the blur of a neighbor does not make hidden text visible', async () => {
  for (const [gap, blur, own] of [[8, 'blur(12px)', false], [24, 'blur(30px)', false], [8, 'blur(8px) saturate(3)', false], [8, 'blur(6px)', true]] as const) {
    const at = (i: number) => 20 + i * (64 + gap), words = [0, 1, 2].map((i) => `<span style="position:absolute;left:${at(i)}px;top:40px;width:64px">담기</span>`).join('');
    const html = `<div style="position:relative;width:600px;height:120px;font:700 32px Arial"><div style="${own ? `filter:${blur}` : ''}">${words}</div><canvas id="c" width="68" height="40" style="position:absolute;left:${at(1) - 2}px;top:38px"></canvas>${own ? '' : `<div style="position:absolute;inset:0;pointer-events:none;backdrop-filter:${blur};background:rgba(255,255,255,.1)"></div>`}${GLASS}</div><script>{const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,68,40)}</script>`;
    await failsWith((await web.show(html, 400)).expect({ visible: { text: '담기' }, count: 3 }), 'matches', /./);
    if (!own) await (await web.show(html, 400)).expect({ visible: { text: '담기' }, count: 2 });
  }
});

test('When a picture off the screen does not fill its box, it is not called a cover, and earlier checks do not change the answer', async () => {
  const image = (style: string) => below(`<img src="/white.gif" style="position:absolute;left:-4px;top:-4px;width:128px;height:38px;${style}">`);
  for (const style of ['object-position:0 20px', 'object-fit:contain;width:60px', 'object-fit:cover;object-position:0 150%', 'object-view-box:inset(0 0 -100% 0)']) for (const before of [false, true]) {
    const app = await web.show(image(style), 800);
    if (before) await app.expect(seen);
    await app.scrollTo({ text: T });
    const told = app.notes.length;
    await app.expect(seen);
    assert.equal(app.notes.length, told, style);
    await failsWith(app.expect({ notVisible: { text: T } }), 'matches', /보이면 안 되는/);
  }
  await failsWith((await web.show(image('object-fit:cover;object-position:0 50%'), 400)).expect(seen), 'visible', /덮/);
});

test('Does not call text visible from the gradient alone when only its corner shows through', async () => {
  const deco = lid('background-image:linear-gradient(200deg,transparent,#fff 20%);background-color:rgba(255,255,255,.7)');
  // The see-through corner is above the underscores, so there are no strokes in it, whatever the font.
  const page = `<div style="position:relative;display:inline-block;margin:20px"><h1 style="margin:0;font:24px Arial">주문 완료 ____</h1>${deco}</div>`, done = { visible: { text: '주문 완료 ____' } };
  await failsWith((await web.show(page, 400)).expect(done), 'visible', /덮/);
  const app = await web.show(`<div style="height:3000px"></div>${page}<div style="height:3000px"></div>`, 1_500);
  await app.expect(done);
  assert.equal(app.notes.length, 1);
  await app.scrollTo({ text: '주문 완료 ____' });
  await failsWith(app.expect(done), 'visible', /덮/);
});

test('Text is covered when see-through covers add up until it cannot be seen', async () => {
  const white = (a: number, inside = '') => `<div style="position:absolute;inset:-4px;background:rgba(255,255,255,${a})">${inside}</div>`;
  for (const [html, covered] of [
    [white(.95) + white(.95), true], [white(.8) + white(.8) + white(.95), true], [white(.95, white(.95)), true],
    [white(.5) + white(.5), false], [white(.95), false],
    // If the outer element is see-through, that much shows through however much overlaps inside it.
    [`<div style="opacity:.8">${white(.95) + white(.95) + white(.95)}</div>`, false],
  ] as const) for (const page of [`<div style="position:relative;display:inline-block"><h1 style="margin:0;font:24px Arial">${T}</h1>${html}</div>`, below(html)]) {
    const app = await web.show(page, 400);
    if (covered) await failsWith(app.expect(seen), 'visible', /덮/); else { await app.expect(seen); assert.deepEqual(app.notes, [], html); }
  }
});

test('Knows what is see-through even with several data: SVG patterns or pictures over text off the screen', async () => {
  const svg = (inside: string) => `url(data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20'>${inside}</svg>`).replace(/'/g, '%27')})`;
  const many = Array.from({ length: 30 }, (_, i) => lid(`background:url(/clear.gif?${i})`)).join('');
  for (const html of [lid(`background:${svg("<path d='M0 0h4v4z' fill-opacity='.1'/>")}`), many]) {
    const app = await web.show(below(html), 2_000);
    await rest();
    const asked = web.images;
    await app.expect(seen);
    assert.deepEqual(app.notes, []);
    assert.equal(web.images, asked);
  }
  await failsWith((await web.show(below(lid(`background:${svg("<rect width='20' height='20' fill='gold'/>")}`)), 400)).expect(seen), 'visible', /덮/);
});

test('Knows that the screen has settled when scrolled right after a check, and the app sees the scroll too', async () => {
  const page = `<script>S.seen=[];addEventListener('scroll',()=>S.seen.push(Math.round(scrollY)),true)</script>${below('')}`;
  for (let i = 0; i < 3; i++) {
    const app = await web.show(page, 1_500);
    await app.expect(seen);
    await app.scrollTo({ text: T });
    await rest();
    const [told, now] = JSON.parse(await web.inPage('JSON.stringify([S.seen, Math.round(scrollY)])')) as [number[], number];
    assert.ok(now > 0);
    assert.equal(told.at(-1), now);
    // Even when checking right after a scroll, a signal that has not been delivered yet is not swallowed.
    await web.inPage('(S.seen.length = 0, void 0)');
    const node = (await web.driver.snapshot()).nodes.find((n) => n.text === T && n.role === 'heading')!;
    await web.inPage('scrollTo(0, 0)');
    await web.driver.inspect([node.id], 'text');
    await rest();
    assert.deepEqual(JSON.parse(await web.inPage('JSON.stringify(S.seen)')), [0]);
  }
});

test('No scroll events reach the app during a check, not even inside a shadow root', async () => {
  const app = await web.show(`<div id="h"></div><script>S.seen=[];{const r=h.attachShadow({mode:'open'});r.innerHTML='<div id="b" style="height:200px;overflow:auto"><div style="height:900px"></div><p>${T}</p><div style="height:900px"></div></div>';for(const t of ['scroll','scrollend'])r.getElementById('b').addEventListener(t,()=>S.seen.push(t))}</script>`, 600);
  await app.expect(seen);
  await rest();
  assert.deepEqual(JSON.parse(await web.inPage('JSON.stringify([S.seen, h.shadowRoot.getElementById("b").scrollTop])')), [[], 0]);
});

// Smooth scrolling started by the app has to go on while something is being checked.
for (const [what, html, start, first, last] of [
  ['a chat that moves down when a new message comes', `<div id="b" style="height:300px;overflow:auto">${rows(60)}<i id="end" style="display:block;height:1px"></i></div><button>보내기</button><p id="read"></p><script>
    new IntersectionObserver(([e])=>{if(e.isIntersecting&&S.sent)read.textContent='모두 읽음'},{root:b}).observe(end);
    document.querySelector('button').onclick=()=>setTimeout(()=>{S.sent=1;end.insertAdjacentHTML('beforebegin','<div style="height:100px"><b>새 말</b></div>');b.scrollTo({top:1e6,behavior:'smooth'})},800)</script>`, '보내기', '새 말', '모두 읽음'],
  ['a product page that scrolls smoothly to the reviews', `<style>html{scroll-behavior:smooth}</style><button style="position:fixed;top:0;right:0">후기 보기</button><p id="now" style="position:fixed;top:30px;right:0"></p><div style="height:4000px">상품 설명</div><h2 id="rv">구매 후기</h2><p>추천합니다</p><div style="height:2000px"></div><script>
    new IntersectionObserver(([e])=>{now.textContent=e.isIntersecting?'후기 읽는 중':''}).observe(rv);document.querySelector('button').onclick=()=>setTimeout(()=>{location.hash='rv'},300)</script>`, '후기 보기', '추천합니다', '후기 읽는 중'],
] as const) test(`Checking does not stop the smooth scrolling of the app: ${what}`, async () => {
  for (let i = 0; i < 3; i++) {
    const app = await web.show(html, 3_000);
    await app.tap({ text: start });
    await app.expect({ visible: { text: first } });
    await app.expect({ visible: { text: last } });
  }
});

test('Checking a screen that snaps to steps does not move it to another step', async () => {
  // It rests between two steps, because each step is taller than the screen.
  const app = await web.show(`<style>body{margin:0;font:16px Arial}html{scroll-snap-type:y proximity}.row{height:900px;scroll-snap-align:start}</style>${Array.from({ length: 30 }, (_, i) => `<div class="row">줄 ${i}번</div>`).join('')}`, 1_600);
  await web.inPage('scrollTo(0,400)');
  await rest();
  assert.equal(await web.inPage('scrollY'), 400);
  await web.inPage("addEventListener('scroll',()=>S.moved=(S.moved??0)+1)");
  await app.expect({ visible: { text: '줄 25번' } });
  await rest();
  assert.deepEqual(await web.inPage('[scrollY, S.moved ?? 0]'), [400, 0]);
});

test('Checking a picture carousel does not tell the app that it was turned', async () => {
  const app = await web.show(`<style>#c{width:400px;height:200px;overflow:auto;white-space:nowrap;scroll-snap-type:x mandatory}#c div{display:inline-block;width:400px;height:200px;scroll-snap-align:start}</style><div id="c">${Array.from({ length: 6 }, (_, i) => `<div>그림 ${i}번</div>`).join('')}</div><script>S.log=[];for(const t of ['scroll','scrollend','scrollsnapchange','scrollsnapchanging'])c.addEventListener(t,()=>S.log.push(t))</script>`, 600);
  await rest();
  await web.inPage('(S.log.length=0,void 0)');
  await app.expect({ visible: { text: '그림 4번' } });
  await rest();
  assert.equal(await web.inPage('S.log.join()'), '');
});

test('When frosted glass is in a pseudo-element or a closed shadow root, the blur of a neighbor does not make hidden text visible', async () => {
  const words = [0, 1, 2].map((i) => `<span style="position:absolute;left:${20 + i * 72}px;top:40px;width:64px">담기</span>`).join(''), glass = 'backdrop-filter:blur(12px);background:rgba(255,255,255,.1)';
  const page = (more: string) => `<div id="box" style="position:relative;width:600px;height:120px;font:700 32px Arial"><div>${words}</div><canvas id="c" width="68" height="40" style="position:absolute;left:90px;top:38px"></canvas>${GLASS}</div><script>{const x=c.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,68,40)}</script>${more}`;
  for (const more of [`<style>#box::after{content:"";position:absolute;inset:0;pointer-events:none;${glass}}</style>`, `<style>dialog::backdrop{${glass}}</style><dialog id="d" style="margin:300px 0 0 0">안내</dialog><script>d.showModal()</script>`,
    `<div id="h"></div><script>h.attachShadow({mode:'closed'}).innerHTML='<div style="position:absolute;left:0;top:0;width:620px;height:140px;pointer-events:none;${glass}"></div>'</script>`]) {
    await failsWith((await web.show(page(more), 400)).expect({ visible: { text: '담기' }, count: 3 }), 'matches');
    await (await web.show(page(more), 400)).expect({ visible: { text: '담기' }, count: 2 });
  }
});

// Undoing the transform of a sticky element shortens the scrollable length, so the browser pulls the scroll back.
const wide = 'width:3000px;height:20px';
for (const [what, html] of [
  ['a bar hidden below', `<div>${rows(50)}</div><div style="position:sticky;bottom:0;height:80px;transform:translateY(100%)">막대</div>`],
  ['a bar hidden with translate', `<div>${rows(50)}</div><div style="position:sticky;bottom:0;height:80px;translate:0 calc(100% - 3px)">막대</div>`],
  ['an enlarged header', `<div style="position:sticky;top:0;left:0;height:40px;transform:scale(1.5)">머리글</div>${rows(50)}`],
  ['a rotated header', `<div style="position:sticky;top:0;height:40px;rotate:20deg">머리글</div>${rows(50)}`],
  ['an enlarged header on a wide screen', `<div style="position:sticky;left:0;top:0;width:900px;height:40px;scale:1.5">머리글</div>${rows(50)}<div style="${wide}"></div>`],
] as const) for (const inner of [false, true]) test(`Checking a screen scrolled to the very end does not move it: ${what}${inner ? ', inner scroll box' : ''}`, async () => {
  const app = await web.show(`${inner ? `<div id="b" style="height:500px;width:900px;overflow:auto">${html}</div>` : html}<script>S.log=[]</script>`, 600);
  const box = inner ? 'b' : 'document.scrollingElement', at = `[${box}.scrollLeft,${box}.scrollTop].join()`;
  await web.inPage(`(${box}.scrollTo(1e6,1e6),void 0)`);
  await rest();
  const from = await web.inPage(at);
  await web.inPage(`(['scroll','scrollend'].forEach((t)=>addEventListener(t,()=>S.log.push(t),true)),void 0)`);
  await app.expect(seen);
  await app.expect({ notVisible: { text: '없는 글자' } });
  await rest();
  assert.equal(await web.inPage(at), from);
  assert.equal(await web.inPage('S.log.join()'), '');
});

test('A button that turns on only after reading to the end can still be tapped after checking text in the middle', async () => {
  const app = await web.show(`${rows(50)}<div style="position:sticky;bottom:0;height:80px;transform:translateY(100%)">막대</div><button id="ok" style="position:fixed;top:0;right:0" disabled onclick="S.ok=1">동의</button><script>const f=()=>{ok.disabled=scrollY+innerHeight<document.documentElement.scrollHeight-5};addEventListener('scroll',f)</script>`, 600);
  await web.inPage('(scrollTo(0,1e6),void 0)');
  await rest();
  await app.expect(seen);
  await app.tap({ text: '동의' });
  assert.equal(await web.inPage('S.ok'), 1);
});

// Apps where body scrolls. If html is hidden or auto, the scroll settings of body do not move to the window.
for (const outer of ['hidden', 'auto', 'clip']) {
  const page = (body: string) => `<style>html{height:100%;overflow:${outer}}body{height:100%;margin:0;overflow:auto}</style>${body}`, hidden = { notVisible: { text: T } };
  test(`Also judges by scrolling in an app where body is the scroll box: html is ${outer}`, async () => {
    const covered = page(`${rows(24)}<div style="position:relative;height:60px">${T}<div style="position:absolute;inset:0;background:#fff"></div></div>${rows(20, 26)}`);
    await (await web.show(covered, 400)).expect(hidden);
    await failsWith((await web.show(covered, 400)).expect(seen), 'visible', /덮/);
    const plain = await web.show(page(rows(60)), 400);
    await plain.expect(seen);
    assert.deepEqual(plain.notes, []);
    for (const how of ['fixed', 'sticky']) {
      const app = await web.show(page(`<div style="position:${how};top:0;left:0;right:0;height:100px;background:#eef">머리글</div>${rows(60)}`), 400);
      await web.inPage(`(document.body.scrollTo(0,${25 * 60 + (how === 'sticky' ? 100 : 0) - 20}),void 0)`);
      await rest();
      await app.expect(seen);
      assert.deepEqual(app.notes, []);
      await failsWith(app.expect(hidden), 'matches');
    }
  });
}
test('When only html scrolls and body clips what overflows, judges by scrolling the window', async () => {
  const app = await web.show(`<style>html{overflow:auto}body{margin:0;overflow:hidden}</style><div style="position:fixed;top:0;left:0;right:0;height:100px;background:#eef">머리글</div>${rows(60)}`, 400);
  await web.inPage('(scrollTo(0,1480),void 0)');
  await rest();
  await app.expect(seen);
});

test('Opening groups that are drawn on coming into view does not stop the smooth scrolling of the app', async () => {
  const item = (i: number) => `<div style="content-visibility:auto;contain-intrinsic-size:auto 400px"><div style="height:60px">${i === 3 ? T : `줄 ${i}`}</div></div>`, list = Array.from({ length: 60 }, (_, i) => item(i)).join('');
  for (const inner of [false, true]) {
    const app = await web.show(`<style>html,#b{overflow-anchor:none}</style>${inner ? `<div id="b" style="height:500px;overflow:auto">${list}</div>` : list}`, 600), box = inner ? 'b' : 'document.scrollingElement';
    for (let i = 0; i < 2; i++) { await web.inPage(`(${box}.scrollTo(0,1e6),void 0)`); await rest(); }
    await web.inPage(`(${box}.scrollTo({top:0,behavior:'smooth'}),void 0)`);
    await app.expect(seen);
    await web.inPage('new Promise((r) => setTimeout(r, 1500))');
    assert.equal(await web.inPage(`${box}.scrollTop`), 0);
  }
});
