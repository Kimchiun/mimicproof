import '../ko.ts';
import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// Text slotted into a closed shadow root is cut off or hidden by a box inside it. From outside, nobody can tell that there is such a box.
const web = await lab();
after(() => web.close());

const T = '안쪽 글자', seen = { visible: { text: T } }, unseen = { notVisible: { text: T } };
const shadow = (mode: string, inside: string, light = `<p>${T}</p>`) => `<p>본문</p><div id="h">${light}</div><script>h.attachShadow({mode:'${mode}'}).innerHTML='${inside}'</script>`;
const TALL = '<div style="height:900px"></div>';

for (const [what, inside, light] of [
  ['the middle of a scroll box', `<div style="height:200px;overflow:auto">${TALL}<slot></slot>${TALL}</div>`],
  ['only text is slotted', `<div style="height:200px;overflow:auto">${TALL}<slot></slot></div>`, T],
  ['an open box', '<div style="overflow:hidden"><slot></slot></div>'],
  ['a named slot', '<div style="height:0;overflow:hidden"><slot></slot></div><slot name="body"></slot>', `<p slot="body">${T}</p>`],
] as const) for (const mode of ['open', 'closed']) test(`Slotted text that can be seen: ${what}, ${mode}`, async () => {
  const app = await web.show(shadow(mode, inside, light), 300);
  await app.expect(seen);
  await failsWith(app.expect(unseen), 'matches');
});

for (const [what, inside, light] of [
  ['a collapsed box', '<div style="height:0;overflow:hidden"><slot></slot></div>'],
  ['only text in a collapsed box', '<div style="height:0;overflow:hidden"><slot></slot></div>', T],
  ['a transparent box', '<div style="opacity:0"><slot></slot></div>'],
  ['only text in a transparent box', '<div style="opacity:0"><slot></slot></div>', T],
  ['a removed box', '<div style="display:none"><slot></slot></div>'],
  ['no slot to go into', '<p>다른 글자</p>'],
  ['a slide that is not shown yet', '<div style="width:200px;overflow:hidden"><div style="margin-left:300px;width:200px"><slot></slot></div></div>'],
  ['two nested shadow roots', '<x-b><slot></slot></x-b><script></script>'],
] as const) for (const mode of ['open', 'closed']) test(`Slotted text that cannot be seen: ${what}, ${mode}`, async () => {
  const nested = what === 'two nested shadow roots' ? `<script>customElements.define('x-b',class extends HTMLElement{constructor(){super();this.attachShadow({mode:'${mode}'}).innerHTML='<div style="height:0;overflow:hidden"><slot></slot></div>'}})</script>` : '';
  const app = await web.show(nested + shadow(mode, inside.replace('<script></script>', ''), light), 300);
  await app.expect(unseen);
  await assert.rejects(app.expect(seen), /안쪽 글자/);
});

test('Notices a closed shadow root that is attached later', async () => {
  const app = await web.show(`<button onclick="h.attachShadow({mode:'closed'}).innerHTML='<div style=&quot;height:0;overflow:hidden&quot;><slot></slot></div>'">접기</button><div id="h"><p>${T}</p></div>`, 300);
  await app.expect(seen);
  await app.tap({ text: '접기' });
  await app.expect(unseen);
});

test('Knows that text off the screen is covered even when the cover is inside a closed shadow root', async () => {
  // It is a closed shadow root with slotted text, and its cover reaches above its own box.
  const page = (mode: string) => `<div style="height:2000px"></div><p style="margin:0;height:40px">${T}</p><div id="h" style="position:relative;height:30px">다른 글자</div><script>h.attachShadow({mode:'${mode}'}).innerHTML='<slot></slot><div style="position:absolute;left:0;right:0;top:-40px;height:40px;background:#fff"></div>'</script><div style="height:2000px"></div>`;
  for (const mode of ['open', 'closed']) await failsWith((await web.show(page(mode), 300)).expect(seen), 'visible', /덮/);
});

// When the browser counts slots, it also counts those in iframes of the same site and '<slot>' written in text, comments and attributes.
const FOLD = `h.attachShadow({mode:'closed'}).innerHTML='<div style="height:0;overflow:hidden"><slot></slot></div>'`;
const INNER = `<div id=a><b>편집기</b></div><script>a.attachShadow({mode:'open'}).innerHTML='<slot></slot>'</script>`;
for (const [what, frame] of [
  ['an open shadow root', `<iframe id="f"></iframe><script>f.contentDocument.write(${JSON.stringify(INNER).replaceAll('</', '<\\/')})</script>`],
  ['srcdoc', `<iframe srcdoc="${INNER.replaceAll('"', '&quot;')}"></iframe>`],
  ['a hidden iframe', `<iframe style="display:none" srcdoc="${INNER.replaceAll('"', '&quot;')}"></iframe>`],
  ['text in a script', `<iframe srcdoc="<script>'<slot>'</script>"></iframe>`],
  ['several iframes', `<iframe srcdoc="${INNER.replaceAll('"', '&quot;')}"></iframe>`.repeat(3)],
] as const) test(`Reads the page and finds its closed shadow root even when an iframe has a slot: ${what}`, async () => {
  const app = await web.show(`${frame}<div id="h"><p>${T}</p></div><p>본문</p><button onclick="${FOLD.replaceAll('"', '&quot;')}">접기</button>`, 1_000);
  await app.expect({ visible: { text: '본문' } });
  await app.expect(seen);
  await app.tap({ text: '접기' });
  await app.expect(unseen);
  await failsWith(app.expect(seen), 'visible');
});

test('Does not miss a closed shadow root while iframes keep reloading', async () => {
  const app = await web.show(`${`<iframe srcdoc="${INNER.replaceAll('"', '&quot;')}"></iframe>`.repeat(2)}<div id="h"><p>${T}</p></div><script>${FOLD};for(const [i,f] of [...document.querySelectorAll('iframe')].entries())setInterval(()=>{f.srcdoc=f.srcdoc},17+i)</script>`, 400);
  for (let i = 0; i < 12; i++) await app.expect(unseen);
});

for (const [what, before] of [
  ['text on the screen', '<p id="x">&lt;slot&gt;</p>'], ['a comment', '<div id="x"><!-- <slot> --></div>'], ['an attribute', '<p id="x" title="<slot>">설명</p>'], ['a script', `<script id="x">'<slot>'</script>`], ['uppercase', '<p id="x">&lt;SLOT&gt;</p>'], ['several descriptions', `<div id="x">${'<p>&lt;slot&gt;</p>'.repeat(4)}</div>`],
] as const) test(`Notices a closed shadow root that appears as the text "<slot>" goes away: ${what}`, async () => {
  const app = await web.show(`${before}<div id="h"><p>${T}</p></div><button onclick="x.remove();${FOLD.replaceAll('"', '&quot;')}">접기</button>`, 400);
  await app.expect(seen);
  await app.tap({ text: '접기' });
  await app.expect(unseen);
});

test('Notices a closed shadow root after leaving a screen that had the text "<slot>"', async () => {
  const app = await web.show(`<script>if(!location.search)document.write("<p>&lt;slot&gt;</p><a href='?2'>다음</a>");else{document.write("<div id=h><p>${T}</p></div>");${FOLD}}</script>`, 400);
  await app.expect({ visible: { text: '다음' } });
  await app.tap({ text: '다음' });
  await app.expect(unseen);
});
