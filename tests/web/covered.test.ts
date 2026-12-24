import '../ko.ts';
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { failsWith, lab } from './pages.ts';

const web = await lab();
after(() => web.close());

const DONE = '<h1>주문 완료</h1>', WHITE = 'background:#fff';
const over = (style: string, inside = '이벤트 안내') => `<div style="position:fixed;inset:0;${style}">${inside}</div>`;
const PICTURE = (inside: string) => `background:url(&quot;data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'>${inside}</svg>`)}&quot;)`;
const GOLD = PICTURE("<rect width='10' height='10' fill='gold'/>").replace(/^background:url\(&quot;|&quot;\)$/g, '');
const CAPTION = (text: string) => `<div style="position:relative;height:80px"><img width="300" height="80" src="${GOLD}" style="position:absolute;left:0;top:0;object-fit:cover"><p style="position:absolute;left:10px;top:10px;margin:0;font-size:30px;pointer-events:none">${text}</p></div>`;
const HEADER = `<div style="position:fixed;top:0;left:0;right:0;height:120px;${WHITE};z-index:9">머리글</div>`;
const closed = (inside: string) => `<script>h.attachShadow({mode:'closed'}).innerHTML='${inside}'</script>`;
const CORNER = `<div id="h" style="position:fixed;right:10px;bottom:10px;width:200px;height:40px;pointer-events:none"></div>${closed('<div style="background:#333;color:#fff">알림</div>')}`;
/** Forty pieces of confetti fall. before is drawn first in every frame. */
const CONFETTI = (before: string) => `<canvas id="c" width="1280" height="720" style="position:fixed;inset:0;pointer-events:none"></canvas><script>{let n=0;const g=c.getContext('2d'),p=Array.from({length:40},(_,i)=>[i*31%400,i*17%200]);S.stop=()=>{S.off=1;g.clearRect(0,0,1280,720)};(function f(){if(S.off)return;n++;g.clearRect(0,0,1280,720);${before}for(const q of p){q[1]=(q[1]+3)%200;g.fillStyle='hsl('+q[0]+' 90% 50%)';g.fillRect(q[0],q[1],6,6)}requestAnimationFrame(f)})()}</script>`;
const LONG = '<div style="height:3000px">긴 화면</div>';
/** A link that has a background but paints nothing in the area of the box inside it. It overlaps the text right above. */
const LINK = `<div style="margin-top:-50px"><a style="position:relative;${WHITE}"><div style="height:80px"></div></a></div>`;

for (const [name, html] of [
  ['an opaque screen', DONE + over(WHITE)],
  ['an opaque dialog', `${DONE}<dialog id="d" style="width:100vw;height:100vh;max-width:none;max-height:none;margin:0;border:0;padding:0;${WHITE}">이벤트</dialog><script>d.showModal()</script>`],
  ['a dialog backdrop that is not see-through', `<style>dialog::backdrop{${WHITE}}</style>${DONE}<dialog id="d">이벤트</dialog><script>d.showModal()</script>`],
  ['a screen shown over an inert page', `<main inert>${DONE}</main>${over(WHITE)}`],
  ['a window that covers only the text of a wide paragraph', `<h1 style="margin:0">주문 완료</h1><div style="position:absolute;left:0;top:0;width:400px;height:200px;${WHITE}">창</div>`],
  // Pages and elements that take no touches, and covers of several kinds.
  ['a screen over a page that gets no touches', `<main style="pointer-events:none">${DONE}</main>${over(WHITE)}`],
  ['a screen shown while body gets no touches', `<style>body{pointer-events:none}</style>${DONE}${over(`${WHITE};pointer-events:auto`)}`],
  ['a screen over text that gets no touches', `<h1 style="pointer-events:none">주문 완료</h1>${over(WHITE)}`],
  ['a loading picture inside a button', '<button style="position:relative;width:200px;height:50px">주문 완료<span style="position:absolute;inset:0;background:#06f"></span></button>'],
  ['a gray skeleton inside a box', '<div style="position:relative;width:300px;height:50px">주문 완료<div style="position:absolute;inset:0;background:#eee"></div></div>'],
  ['a screen stacked in the same grid cell', `<div style="display:grid"><main inert style="grid-area:1/1">${DONE}</main><div style="grid-area:1/1;${WHITE};z-index:1;height:80px"></div></div>`],
  ['a sticky box as the cover', `<main inert><h1 style="margin:0">주문 완료</h1></main><div style="position:sticky;top:0;margin-top:-60px;height:80px;${WHITE}"></div>`],
  ['a screen inside a closed shadow root', `${DONE}<div id="h"></div><script>h.attachShadow({mode:'closed'}).innerHTML='<div style="position:fixed;inset:0;${WHITE}"></div>'</script>`],
  // From outside, an element with a closed shadow root looks just like an ordinary box.
  ['a closed shadow root whose host fills the screen', `${DONE}<div id="h" style="position:fixed;inset:0"></div>${closed(`<div style="height:100%;${WHITE}"></div>`)}`],
  ['a closed shadow root whose host is attached to the text', `<h1 style="margin:0">주문 완료</h1><div id="h"></div>${closed(`<div style="position:fixed;inset:0;${WHITE}"></div>`)}`],
  ['a closed shadow root that gets no touches', `${DONE}<div id="h" style="position:fixed;inset:0;pointer-events:none"></div>${closed(`<div style="height:100%;${WHITE}"></div>`)}`],
  ['a closed shadow root with no size that gets no touches', `${DONE}<div id="h" style="pointer-events:none"></div>${closed(`<div style="position:fixed;inset:0;${WHITE}"></div>`)}`],
  ['a closed shadow root that covers the text it holds', `<div id="h" style="position:relative">${DONE}</div>${closed(`<slot></slot><div style="position:absolute;inset:0;${WHITE}"></div>`)}`],
  ['a closed shadow root inside a closed shadow root', `${DONE}<div id="h" style="position:fixed;inset:0"></div><script>const inner=h.attachShadow({mode:'closed'}).appendChild(document.createElement('div'));inner.style.height='100%';inner.attachShadow({mode:'closed'}).innerHTML='<div style="height:100%;${WHITE}"></div>'</script>`],
  ['a closed shadow root written in HTML', `${DONE}<div style="position:fixed;inset:0"><template shadowrootmode="closed"><div style="height:100%;${WHITE}"></div></template></div>`],
  ['text behind the background of its parent', `<div style="${WHITE}"><h1 style="position:relative;z-index:-1">주문 완료</h1></div>`],
  // None of these covers take touches.
  ['a cover drawn with body::after', `<style>body::after{content:'';position:fixed;inset:0;${WHITE};pointer-events:none}</style>${DONE}`],
  ['a skeleton drawn with ::after of the box', `<style>#w::after{content:'';position:absolute;inset:0;background:#eee;pointer-events:none}</style><div id="w" style="position:relative">${DONE}</div>`],
  ['a cover drawn with ::before of the next box', `<style>#w::before{content:'';position:absolute;left:0;top:0;width:100vw;height:100vh;${WHITE};pointer-events:none}</style>${DONE}<div id="w"></div>`],
  ['a cover inside an open shadow root', `${DONE}<div id="h"></div><script>h.attachShadow({mode:'open'}).innerHTML='<div style="position:fixed;inset:0;${WHITE};pointer-events:none"></div>'</script>`],
  ['text hidden by two covers together', `${DONE}<div style="position:fixed;left:0;top:0;width:60px;height:100%;${WHITE};pointer-events:none"></div><div style="position:fixed;left:60px;top:0;right:0;height:100%;${WHITE};pointer-events:none"></div>`],
  ['text and a cover that get no touches through inline styles', `<h1 style="pointer-events:none!important">주문 완료</h1>${over(`${WHITE};pointer-events:none!important`)}`],
  ['covered text inside an inert screen', `<main inert><div style="position:relative">${DONE}<div style="position:absolute;inset:0;${WHITE}"></div></div></main>`],
  ['covered text behind a dialog', `<div style="position:relative">${DONE}<div style="position:absolute;inset:0;${WHITE}"></div></div><dialog id="d" style="margin-top:300px">창</dialog><script>d.showModal()</script>`],
  ['a closed cover behind 250 empty elements', `${DONE}${'<button style="position:relative">눌러<span style="position:absolute;inset:0;pointer-events:none"></span></button>'.repeat(250)}<div id="h" style="position:fixed;left:0;top:0;width:0;height:0;pointer-events:none"></div>${closed(`<div style="position:fixed;inset:0;${WHITE}"></div>`)}`],
  // Pseudo-elements that are hard to notice because of !important, layers or grids.
  ['::after that gets no touches, written so that it cannot be overridden', `<style>body::after{content:'';position:fixed;inset:0;${WHITE};pointer-events:none!important}</style>${DONE}`],
  ['::after that cannot be overridden from a cascade layer', `<style>@layer u{#w::after{content:'';position:absolute;inset:0;${WHITE};pointer-events:none!important}}</style><div id="w" style="position:relative">${DONE}</div>`],
  ['::after stacked in a grid', `<style>#g{display:grid}#g>*,#g::after{grid-area:1/1}#g::after{content:'';${WHITE};z-index:1}</style><div id="g">${DONE}</div>`],
  ['::after stacked in a grid that gets no touches', `<style>#g{display:grid}#g>*,#g::after{grid-area:1/1}#g::after{content:'';${WHITE};z-index:1;pointer-events:none}</style><div id="g">${DONE}</div>`],
  ['a gray bar that hides only the strokes of the text', '<h1 style="margin:0;position:relative;display:inline-block">주문 완료<span style="position:absolute;left:0;right:0;top:12%;bottom:12%;background:#ddd"></span></h1>'],
  ['a bar that hides only the strokes and gets no touches', '<h1 style="margin:0;position:relative;display:inline-block">주문 완료<span style="position:absolute;left:0;right:0;top:12%;bottom:12%;background:linear-gradient(90deg,#ddd,#eee);pointer-events:none"></span></h1>'],
  ['a screen over SVG text', `<svg width="300" height="100"><text x="20" y="40" font-size="24" pointer-events="none">주문 완료</text></svg>${over(`${WHITE};pointer-events:none`)}`],
  ['a bar over SVG text', '<svg width="300" height="100"><text x="20" y="40" font-size="24" pointer-events="none">주문 완료</text><rect width="300" height="100" fill="#9cf" pointer-events="none"/></svg>'],
  ['a box shadow with a large spread', `${DONE}<div style="position:fixed;left:500px;top:300px;width:100px;height:50px;box-shadow:0 0 0 3000px #333"></div>`],
  ['an almost opaque screen', DONE + over(`${WHITE};opacity:.999`)],
  // Limits that were known before.
  ['an opaque screen that gets no touches', DONE + over(`${WHITE};pointer-events:none`)],
  ['a screen drawn with ::before', `<style>#w::before{content:'';position:absolute;inset:0;${WHITE}}</style><div id="w" style="position:relative">${DONE}</div>`],
  ['an opaque picture', `${DONE}${over(PICTURE("<rect width='10' height='10' fill='gold'/>"))}`],
  ['a box that covers exactly the text', `<div style="position:relative">${DONE}<div style="position:absolute;left:0;top:0;width:200px;height:60px;${WHITE}"></div></div>`],
  ['an opaque box on a see-through screen', DONE + over('background:rgba(0,0,0,.4)', `<div style="width:600px;height:300px;${WHITE}">이벤트</div>`)],
  ['a cover on a screen that does not scroll', `<style>body{overflow:hidden}</style>${DONE}${LONG}${over(WHITE)}`],
  ['lower on the page, with everything covered', LONG + DONE + over(WHITE)],
  ['tilted text under a box tilted the same way', `<div style="rotate:6deg;width:300px;margin-top:300px"><div style="position:relative;width:180px">${DONE.replace('<h1', '<h1 style="margin:0"')}<div style="position:absolute;inset:0;${WHITE}"></div></div></div>${LONG}`],
  // Decided by the rules alone. It is outside the screen, so no picture can be taken.
  ['off the screen, under an opaque gradient', LONG + DONE + over('background:linear-gradient(#fff,#eee);pointer-events:none')],
  ['off the screen, under a centered ::after', `${LONG}<style>#w::after{content:'';position:absolute;left:50%;top:50%;width:100%;height:100%;transform:translate(-50%,-50%);${WHITE}}</style><div id="w" style="position:relative">${DONE}</div>`],
  ['off the screen, under a box painted only inside its border', LONG + DONE + over(`${WHITE};border:2px solid rgba(0,0,0,.2);background-clip:padding-box`)],
  ['under a bottom bar even when scrolled to the end', `${LONG}${DONE}<div style="position:fixed;left:0;right:0;bottom:0;height:120px;${WHITE}">구매하기</div>`],
  ['under the front card of a sideways stack', `<div style="position:relative;height:90px">${DONE}<div style="position:absolute;inset:0;${WHITE}">둘째 장</div></div>`],
] as const) test(`Fully covered text is not visible: ${name}`, async () => {
  const app = await web.show(html, 400);
  await failsWith(app.expect({ visible: { text: '주문 완료' } }), 'visible', /덮/);
});

for (const [name, html] of [
  ['nothing covers it', DONE],
  ['a see-through picture', DONE + over(PICTURE(''))],
  ['a see-through screen', DONE + over('background:rgba(0,0,0,.4)')],
  ['under a transparent border with no background', DONE + over(`${WHITE};border:120px solid transparent;background-clip:padding-box`)],
  ['under padding with no background', DONE + over(`${WHITE};padding:120px;background-clip:content-box`)],
  ['under a gradient that does not repeat and is moved aside', DONE + over('background:linear-gradient(#fff,#eee) 400px 0 no-repeat')],
  ['a screen without a background', DONE + over('')],
  ['a screen that turned transparent', DONE + over(`${WHITE};opacity:0`)],
  ['a screen that turned half transparent', DONE + over(`${WHITE};opacity:.5`)],
  ['a notification that gets no touches', `${over(WHITE)}<p style="position:fixed;top:0;pointer-events:none">주문 완료</p>`],
  ['a dialog that covers only the middle', `${DONE}<dialog id="d">이벤트</dialog><script>d.showModal()</script>`],
  ['a see-through screen over an inert page', `<main inert>${DONE}</main>${over('background:rgba(0,0,0,.4)')}`],
  ['text inside a dialog', `<dialog id="d" style="${WHITE}">${DONE}</dialog><script>d.showModal()</script>`],
  ['text inside a shadow root', `<div id="s" style="${WHITE}"></div><script>s.attachShadow({mode:'open'}).innerHTML='<div style="${WHITE}"><h1>주문 완료</h1></div>'</script>`],
  ['a window that covers only the space next to the text', `<h1 style="margin:0">주문 완료</h1><div style="position:absolute;left:180px;top:0;width:1020px;height:200px;${WHITE}">창</div>`],
  ['a notification that gets no touches, over the page', `<div style="${WHITE};height:200px">본문</div><p style="position:fixed;top:20px;left:20px;margin:0;pointer-events:none">주문 완료</p>`],
  ['a fixed background behind an inert page', `<div style="position:fixed;inset:0;background:#eef;z-index:-1"></div><main inert>${DONE}</main>${over('background:rgba(0,0,0,.4)')}`],
  ['text on a decorative background that gets no touches', `<div style="position:fixed;inset:0;background:#eef;pointer-events:none;z-index:-1"></div>${DONE}`],
  ['gradient text on a decorative background', `<div style="position:fixed;inset:0;background:#eef;pointer-events:none;z-index:-1"></div><h1 style="background:linear-gradient(90deg,red,blue);-webkit-background-clip:text;color:transparent">주문 완료</h1>`],
  ['magenta text under a see-through picture', `<h1 style="color:#f0f">주문 완료</h1>${over(PICTURE(''))}`],
  ['sky blue text under a see-through picture', `<h1 style="color:oklch(0.9 0.15 195)">주문 완료</h1>${over(PICTURE(''))}`],
  ['only one of several text colors shows', `<h1>주문 <span style="color:#fff;background:#06f">완료</span></h1><div style="position:fixed;left:0;top:0;width:88px;height:100px;${WHITE};pointer-events:none"></div>`],
  ['text under a 98% opaque picture', DONE + over('background:linear-gradient(rgba(255,255,255,.98),rgba(255,255,255,.98))')],
  ['text on a picture', `<div style="position:relative"><img width="400" height="100" src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='100'%3E%3Crect width='400' height='100' fill='gold'/%3E%3C/svg%3E" style="position:absolute;left:0;top:0"><h1 style="position:relative">주문 완료</h1></div>`],
  ['slotted text inside a part with a background', `<x-button id="s">주문 완료</x-button><script>s.attachShadow({mode:'open'}).innerHTML='<button style="background:#06f;color:#fff"><slot></slot></button>'</script>`],
  ['a highlighted hint that dims the rest', `${DONE}<div style="position:fixed;left:500px;top:300px;width:100px;height:50px;box-shadow:0 0 0 3000px rgba(0,0,0,.5)"></div>`],
  ['a background that moves underneath', `<style>@keyframes m{to{transform:translateX(50px)}}</style><div style="position:relative">${DONE}<div style="position:absolute;top:0;left:-80px;width:60px;height:60px;${WHITE};animation:m .5s infinite alternate"></div></div>`],
  ['text under a transparent closed shadow root', `${DONE}<div id="h" style="position:fixed;inset:0"></div>${closed('<p style="margin-top:300px">알림</p>')}`],
  ['text slotted into a closed shadow root', `<div id="h">${DONE}</div>${closed(`<section style="${WHITE}"><slot></slot></section>`)}`],
  // Behind a dialog or on a screen made inert, but visible.
  ['text on a box in an inert screen', `<main inert style="position:relative"><div style="position:absolute;left:0;top:0;width:300px;height:80px;background:#9cf"></div><h1 style="position:relative">주문 완료</h1></main>`],
  ['text that shows through behind a dialog', `${DONE}<dialog id="d" style="margin-top:300px">창</dialog><script>d.showModal()</script>`],
  // A message in the corner of the screen uses a closed shadow root.
  ['a notification in the corner and SVG text', `<svg width="300" height="100"><text x="20" y="40" font-size="24">주문 완료</text></svg>${CORNER}`],
  ['a notification in the corner and text that scrolling brings out', `${LONG}${DONE}${CORNER}`],
  ['a notification in the corner and text on a moving background', `<style>@keyframes m{to{background-position:200px 0}}</style><div style="background:linear-gradient(90deg,#fff,#9cf,#fff) 0 0/200px;animation:m 1s linear infinite">${DONE}</div>${CORNER}`],
  ['confetti falling over the text', `${DONE}${CONFETTI('')}`],
  ['text on a moving picture', `${DONE.replace('<h1', '<h1 style="position:relative"')}${CONFETTI('g.fillStyle="hsl("+n*7%360+" 60% 80%)";g.fillRect(0,0,1280,720);').replace('fixed', 'fixed;z-index:-1')}`],
  ['text with a line through it', '<h1 style="margin:0;position:relative;display:inline-block">주문 완료<span style="position:absolute;left:0;right:0;top:48%;height:3px;background:#000"></span></h1>'],
  ['an SVG label on a bar', '<svg width="300" height="100"><rect width="200" height="60" fill="#9cf"/><text x="20" y="40" font-size="24" pointer-events="none">주문 완료</text></svg>'],
  ['SVG text under a transparent hit area', '<svg width="300" height="100"><text x="20" y="40" font-size="24">주문 완료</text><rect width="300" height="100" fill="transparent"/></svg>'],
  ['SVG text under a see-through picture', `<svg width="300" height="100"><text x="20" y="40" font-size="24">주문 완료</text></svg>${over(PICTURE(''))}`],
  ['a caption under a fixed header that scrolling brings out', `${HEADER}<div style="height:800px"></div>${CAPTION('주문 완료')}${LONG}<script>scrollTo(0,780)</script>`],
  ['text off the screen, far from a centered ::before', `<style>#w::before{content:'';position:absolute;left:50%;top:50%;width:598px;height:54px;transform:translate(-50%,-50%);${WHITE}}</style><div id="w" style="position:relative;width:600px;height:56px;margin-bottom:750px"></div>${DONE}${LONG}`],
  ['text under a box held by a link with a background', `<h1 style="margin:0">주문 완료</h1>${LINK}`],
  ['behind a dialog, text under a box held by a link with a background', `<h1 style="margin:0">주문 완료</h1>${LINK}<dialog id="d" style="margin-top:300px">창</dialog><script>d.showModal()</script>`],
  ['a cell whose order is swapped with a ::before painted in front', `<style>#w::before{content:'';position:absolute;inset:0;${WHITE}}</style><div id="w" style="position:relative;margin-top:1500px"><div style="display:grid"><div style="order:-1;contain:paint">${DONE}</div></div></div>${LONG}`],
  ['a caption lower on the page', `${LONG}${CAPTION('주문 완료')}${LONG}`],
  ['selected text under a see-through picture', `<h1 id="t">주문 완료</h1>${over(PICTURE(''))}<script>getSelection().selectAllChildren(t)</script>`],
  ['text under a see-through ::after that gets no touches', `<style>body::after{content:'';position:fixed;inset:0;background:rgba(0,0,0,.2);pointer-events:none}</style>${DONE}`],
  ['a caption on a gradient drawn with ::after', `<style>#w::after{content:'';position:absolute;inset:0;background:linear-gradient(transparent,#000);pointer-events:none}</style><div id="w" style="position:relative;height:200px;background:#9cf"><h1 style="position:absolute;bottom:0;margin:0;z-index:1;color:#fff">주문 완료</h1></div>`],
  ['partly showing', `<div style="position:relative">${DONE}<div style="position:absolute;left:0;top:0;width:60px;height:60px;${WHITE}"></div></div>`],
  ['under a fixed header until scrolled', `<div style="position:fixed;top:0;left:0;right:0;height:100px;${WHITE}">머리글</div>${LONG}<script>scrollTo(0,0)</script><h1 style="position:absolute;top:900px">주문 완료</h1><script>scrollTo(0,880)</script>`],
  ['under a sticky header inside a scroll box', `<div id="b" style="height:200px;overflow:auto;position:relative"><div style="position:sticky;top:0;height:60px;${WHITE}">머리글</div><div style="height:300px"></div>${DONE}<div style="height:600px"></div></div><script>b.scrollTop=360</script>`],
  ['text inside a popup', over(WHITE, DONE)],
  ['the background of an outer box', `<div style="${WHITE};padding:20px">${DONE}</div>`],
  ['below the screen, with a popup in the middle', `${LONG}${DONE}<div style="position:fixed;left:400px;top:300px;width:300px;height:200px;${WHITE}">쿠폰</div>`],
] as const) test(`Does not call text covered when it can be seen: ${name}`, async () => {
  const app = await web.show(html, 400);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(app.notes, []);
});

test('Also knows when a button that is only a picture is covered', async () => {
  const icon = '<button style="width:40px;height:40px;background:#06f;text-indent:-9999px;overflow:hidden">이전 광고</button>';
  await (await web.show(icon)).expect({ visible: { role: 'button', name: '이전 광고' } });
  await failsWith((await web.show(icon + over(WHITE), 300)).expect({ visible: { role: 'button', name: '이전 광고' } }), 'visible', /덮/);
  const far = `<div style="margin-left:1400px">${icon}</div>`;
  await (await web.show(far)).expect({ visible: { role: 'button', name: '이전 광고' } });
  await failsWith((await web.show(far + over(WHITE), 300)).expect({ visible: { role: 'button', name: '이전 광고' } }), 'visible', /덮/);
});

test('Passes with a note when it cannot tell whether the cover is see-through', async () => {
  const app = await web.show(`${DONE}<canvas id="c" width="10" height="10" style="position:fixed;inset:0;width:100%;height:100%"></canvas><script>const g=c.getContext('2d');(function f(){g.fillStyle='hsl('+Math.random()*360+' 50% 50%)';g.fillRect(0,0,10,10);requestAnimationFrame(f)})()</script>`);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.match(app.notes.join(), /덮였는지 확인하지 못함/);
});

test('Gives the same answer every time for text that is drawn slightly differently each time', async () => {
  const app = await web.show('<div style="position:fixed;inset:0;background:#eef;pointer-events:none;z-index:-1"></div><h1 style="background:linear-gradient(90deg,red,blue);-webkit-background-clip:text;color:transparent">주문 완료</h1>');
  for (let i = 0; i < 40; i++) await app.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(app.notes, []);
});

test('Text behind a closed shadow root is visible when scrolling brings it out', async () => {
  const bar = `<div id="h" style="position:fixed;left:0;top:0;right:0;height:120px"></div>${closed(`<div style="height:100%;${WHITE}">머리글</div>`)}`;
  const app = await web.show(`<div style="height:20px"></div>${DONE}${LONG}<div style="height:900px"></div>${bar}`, 400);
  await failsWith(app.expect({ visible: { text: '주문 완료' } }), 'visible', /덮/); // It is at the very top and cannot be scrolled down any more.
  const low = await web.show(`<div style="height:400px"></div>${LONG}${DONE}${LONG}${bar}`, 400);
  await low.expect({ visible: { text: '주문 완료' } });
  await web.inPage('scrollTo(0, document.querySelector("h1").getBoundingClientRect().top + scrollY - 40)');
  await low.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(low.notes, []);
});

test('Sends the app no events while checking for covers', async () => {
  const app = await web.show(`<style>*{transition:all .3s allow-discrete}#p{position:fixed;inset:0;pointer-events:none;background:rgba(0,0,0,.2)}</style>
    ${HEADER}<div style="height:800px"></div>${CAPTION('주문 완료')}${LONG}<div id="p"></div><script>scrollTo(0,780)</script>`);
  await web.driver['page']!.mouse.move(60, 60);
  await web.driver['page']!.waitForTimeout(500);
  await web.inPage(`(S.seen = [], ['mousemove','mouseover','mouseout','pointermove','pointerover','pointerout','scroll','scrollend','resize','focus','blur','transitionrun','transitionstart','transitionend','transitioncancel','animationstart','animationcancel']
    .forEach((t) => window.addEventListener(t, (e) => S.seen.push(t + ':' + (e.propertyName ?? '')), true)))`);
  await app.expect({ visible: { text: '주문 완료' } });
  await web.driver['page']!.waitForTimeout(500);
  assert.deepEqual(await web.inPage('[[...new Set(S.seen)], scrollY, getComputedStyle(p).pointerEvents, document.getAnimations().length]'), [[], 780, 'none', 0]);
  assert.deepEqual(app.notes, []);
});

test('Also looks at text off the screen where it is, without the app noticing', async () => {
  const page = (paint: string) => `<script>S.seen=[];addEventListener('scroll',()=>S.seen.push(scrollY),true)</script><div style="height:3000px"></div>${DONE}<div id="b" style="height:200px;overflow:auto"><div style="height:900px"></div><h2>배송 완료</h2><div style="height:900px"></div></div><div style="height:3000px"></div><div style="position:fixed;inset:0;pointer-events:none;background:linear-gradient(${paint})"></div>`;
  for (const text of ['주문 완료', '배송 완료']) {
    const app = await web.show(page('rgba(0,0,0,.2),transparent'), 400);
    await app.expect({ visible: { text } });
    assert.deepEqual(app.notes, []);
    await failsWith((await web.show(page('#fff,#eee'), 400)).expect({ visible: { text } }), 'visible', /덮/);
    await web.inPage('new Promise((r) => setTimeout(r, 100))');
    assert.deepEqual(JSON.parse(await web.inPage('JSON.stringify([S.seen, scrollY, b.scrollTop])') as string), [[], 0, 0]);
  }
});

test('Text seen through the gap between a corner notification and the edge of the screen', async () => {
  // It is at the end of the page, so it cannot be moved above the message and only fits in the gap below it.
  const page = (gap: number) => `<div style="height:3000px"></div><p style="margin:0;font:12px Arial">주문 완료</p><div style="height:140px"></div><div style="position:fixed;left:0;width:400px;height:170px;bottom:${gap}px;${WHITE}">알림</div>`;
  const app = await web.show(page(20), 400);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(app.notes, []);
  await failsWith((await web.show(page(0), 400)).expect({ visible: { text: '주문 완료' } }), 'visible', /덮/);
});

test('Also finds a cover that appeared after an earlier check', async () => {
  const later = (style: string, inside = '') => `${DONE}<div id="h" style="${style}">${inside}</div>`, inner = `<div style="position:fixed;inset:0;${WHITE}"></div>`;
  for (const [html, js] of [
    [later('position:fixed;inset:0'), `h.attachShadow({mode:'closed'}).innerHTML='${inner}'`],
    [later('position:fixed;inset:0;pointer-events:none'), `h.attachShadow({mode:'closed'}).innerHTML='${inner}'`],
    [later(''), `h.attachShadow({mode:'open'}).innerHTML='<div style="position:fixed;inset:0;${WHITE};pointer-events:none"></div>'`],
    [`<style id="s"></style>${later('position:fixed;inset:0;pointer-events:none')}`, `s.sheet.insertRule('#h{${WHITE}}')`],
  ] as const) {
    const app = await web.show(html, 400);
    await app.expect({ visible: { text: '주문 완료' } });
    assert.deepEqual(app.notes, []);
    await web.inPage(`void(${js})`);
    await failsWith(app.expect({ visible: { text: '주문 완료' } }), 'visible', /덮/);
  }
});

test('Waits until a moving cover stops when it cannot tell', async () => {
  // The colors must not repeat. If the same color came back every few pictures, a handful of pictures could not tell this from standing still.
  const noisy = `${DONE}${CONFETTI('g.fillStyle="hsl("+n*137.508%360+" 60% 50%)";g.fillRect(0,0,1280,720);')}`;
  const app = await web.show(`${noisy}<script>setTimeout(()=>S.stop(),1200)</script>`, 4_000);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(app.notes, []);
  assert.equal(await web.inPage('S.off'), 1);
  // If it keeps moving to the end, we say that we do not know.
  const never = await web.show(noisy, 600);
  await never.expect({ visible: { text: '주문 완료' } });
  assert.match(never.notes.join(), /덮였는지 확인하지 못함/);
});

test('Text made only of emoji is visible when shown and covered when covered', async () => {
  for (const html of [CAPTION('🎉'), `<h1>🎉</h1>${over(PICTURE(''))}`, `<h1>🎉</h1>${CORNER}`, `<x-button id="h">🎉</x-button>${closed('<button><slot></slot></button>')}`]) {
    const app = await web.show(html, 300);
    await app.expect({ visible: { text: '🎉' } });
    assert.deepEqual(app.notes, []);
  }
  for (const html of [CAPTION('🎉') + over(`${WHITE};pointer-events:none`), `<main inert><h1>🎉</h1></main>${over(WHITE)}`]) await failsWith((await web.show(html, 300)).expect({ visible: { text: '🎉' } }), 'visible', /덮/);
});

test('An element with a fixed opacity is also visible under a see-through picture', async () => {
  const app = await web.show(`<div id="b" style="width:100px;height:50px;background:#06f;opacity:1!important;transition:all .5s"></div>${over(PICTURE(''))}`);
  await app.expect({ visible: { id: 'b' } });
  assert.deepEqual(app.notes, []);
});

test('Leaves a note instead of calling it covered when it cannot tell whether it is hidden only at that spot', async () => {
  // Scrolling moves it out from behind the header but under a canvas. Whether the canvas is see-through is only known by taking a picture there.
  const canvas = '<canvas width="600" height="80" style="position:absolute;left:0;top:0"></canvas>', page = (over: string) => `${HEADER}<div style="height:800px"></div><div style="position:relative;height:80px">주문 완료${over}</div>${LONG}<script>scrollTo(0,780)</script>`;
  const app = await web.show(page(canvas));
  await app.expect({ visible: { text: '주문 완료' } });
  assert.match(app.notes.join(), /덮였는지 확인하지 못함/);
});

test('Knows whether the picture or the text is on top, also in an inert screen', async () => {
  const app = await web.show(`${HEADER}<main inert><div style="height:800px"></div>${CAPTION('주문 완료')}${LONG}</main><script>scrollTo(0,780)</script>`);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(app.notes, []);
});

test('A covered checkbox is not visible, even a styled one', async () => {
  const box = '<input type="checkbox" id="x" style="opacity:0;position:absolute"><label for="x">동의</label>';
  for (const html of [`<form style="position:relative;height:60px">${box}<div style="position:absolute;inset:0;${WHITE}"></div></form>`, box + over(WHITE), `<form style="position:relative;height:60px"><input type="checkbox" id="x"><div style="position:absolute;inset:0;${WHITE}"></div></form>`]) {
    await failsWith((await web.show(html, 300)).expect({ visible: { id: 'x' } }), 'visible', /덮/);
  }
});

test('When an element is checked by ID, a picture inside it that covers the text does not make it hidden', async () => {
  const app = await web.show('<button id="b" style="position:relative;width:200px;height:50px">주문하기<span style="position:absolute;inset:0;background:#06f"></span></button>', 300);
  await app.expect({ visible: { id: 'b' } });
  await failsWith(app.expect({ visible: { id: 'b' }, text: '주문하기' }), 'visible', /덮/);
});

test('Does not change the screen of the app while checking for covers', async () => {
  const app = await web.show(`<main style="pointer-events:none">${DONE}</main>${over('background:rgba(0,0,0,.4)')}<script>S.n=0;new MutationObserver(()=>S.n++).observe(document,{subtree:true,childList:true,attributes:true,characterData:true})</script>`);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(await web.inPage('[S.n, document.adoptedStyleSheets.length, CSS.highlights.size, document.getAnimations().length]'), [0, 0, 0, 0]);
});

test('Does not call a styled checkbox covered by the picture drawn on it', async () => {
  const app = await web.show(`<div style="position:relative;width:20px;height:20px"><input type="checkbox" id="a" checked style="position:absolute;inset:0;margin:0"><span style="position:absolute;inset:0;background:#06f;pointer-events:none"></span></div>
    <div style="position:relative;width:20px;height:20px"><input type="checkbox" id="b" checked style="position:absolute;inset:0;margin:0"><span onclick="b.click()" style="position:absolute;inset:0;background:#06f"></span></div>
    <label><input type="checkbox" id="c" checked style="position:absolute;opacity:0"><span style="display:inline-block;width:20px;height:20px;background:#06f"></span> 동의</label>`);
  for (const id of ['a', 'b', 'c']) await app.expect({ visible: { id }, checked: true });
  assert.deepEqual(app.notes, []);
});

test('Passes as soon as the covering screen goes away', async () => {
  const app = await web.show(`${DONE}<div id="v" style="position:fixed;inset:0;${WHITE}">불러오는 중</div><script>setTimeout(()=>v.remove(),300)</script>`, 3_000);
  const t = performance.now();
  await app.expect({ visible: { text: '주문 완료' } });
  assert.ok(performance.now() - t < 1_500);
});

test('When text is only covered, "not visible" waits until the end and leaves a note even if it passes', async () => {
  const gone = await web.show(`${DONE}<div id="v" style="position:fixed;inset:0;${WHITE}">불러오는 중</div><script>setTimeout(()=>v.remove(),200)</script>`, 700);
  await failsWith(gone.expect({ notVisible: { text: '주문 완료' } }), 'matches');
  const app = await web.show(DONE + over(WHITE), 400);
  await app.expect({ notVisible: { text: '주문 완료' } });
  assert.match(app.notes.join(), /덮여/);
});

test('Does not count covered elements', async () => {
  const slide = (n: number) => `<li style="position:absolute;inset:0;${WHITE}">${n}번 사진</li>`;
  const app = await web.show(`<ul style="position:relative;height:100px;width:300px;padding:0">${slide(1)}${slide(2)}${slide(3)}</ul>`, 400);
  await app.expect({ visible: { role: 'listitem' }, count: 1 });
});

test('Checking for covers neither moves the scroll position nor counts as a change of the screen', async () => {
  const app = await web.show(`<script>S.n=0;addEventListener('scroll',()=>S.n++)</script><div style="position:fixed;top:0;left:0;right:0;height:100px;${WHITE}">머리글</div>${LONG}<h1 style="position:absolute;top:900px">주문 완료</h1><script>scrollTo(0,880)</script>`, 400);
  await new Promise((r) => setTimeout(r, 100));
  const before = await web.inPage('S.n');
  await app.expect({ visible: { text: '주문 완료' } });
  await new Promise((r) => setTimeout(r, 100));
  assert.deepEqual(await web.inPage('[scrollY, S.n]'), [880, before]);
  // When a person scrolls after that, the app is told as usual.
  assert.equal(await web.inPage('scrollTo(0,500);new Promise(r=>setTimeout(()=>r(S.n),100))'), Number(before) + 1);
});

for (const inner of ['', 'display:contents']) test(`A ::before that covers a rotated box is not ignored when its place is unknown: ${inner || 'it has a box of its own'}`, async () => {
  const app = await web.show(`<style>.b::before{content:'';position:absolute;inset:0;background:#fff}</style><div style="height:1500px"></div><div style="position:relative;height:44px;rotate:3deg"><b>안내</b> <div class="b" style="${inner}"><b>주문 완료</b></div></div><div style="height:900px"></div>`, 300);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.match(app.notes.join(), /덮였는지 확인하지 못함/);
});

for (const how of ['auto', 'none']) test(`In an app where body scrolls, text behind a ::before fixed to the screen is visible when scrolled: touches ${how}`, async () => {
  const app = await web.show(`<style>html{height:100%;overflow:hidden}body{height:100%;margin:0;overflow:auto}.b::before{content:'';position:absolute;left:0;width:500px;top:160px;height:300px;background:#fff}</style><div style="height:250px"></div><b>주문 완료</b><div class="b" style="pointer-events:${how}">다른 글</div><div style="height:1900px"></div>`, 300);
  await app.expect({ visible: { text: '주문 완료' } });
  assert.deepEqual(app.notes, []);
});
