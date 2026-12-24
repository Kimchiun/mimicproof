import '../ko.ts';
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { failsWith, lab } from './pages.ts';

// scrollTo still scrolls the rest when something on the screen takes the wheel, such as a map.
let web: Awaited<ReturnType<typeof lab>>;
before(async () => { web = await lab(); });
after(() => web.close());

/** A map that only changes its zoom when it gets the wheel. It is split into small tiles. */
const map = (height: number, width = '100%') => `<div id="map" style="height:${height}px;width:${width};background:#cde;overflow:hidden">${'<i style="display:inline-block;width:120px;height:100px;border:1px solid #89a;box-sizing:border-box"></i>'.repeat(80)}</div>
  <script>S.zoom=0;map.addEventListener('wheel',(e)=>{e.preventDefault();S.zoom++},{passive:false})</script>`;
/** Text that is drawn when it comes into view. */
const LATE = `<div id="late" style="height:200px"></div><script>new IntersectionObserver((a)=>{if(a.some((x)=>x.isIntersecting))late.textContent='주차 안내'}).observe(late)</script>`;
const gap = (h: number) => `<div style="height:${h}px">&nbsp;</div>`;

for (const [what, html] of [
  ['a map slightly smaller than the screen', `<h1>오시는 길</h1>${map(600)}${gap(900)}${LATE}`],
  ['a map with empty sides', `<h1>오시는 길</h1>${map(700, '60%')}${gap(900)}${LATE}`],
  ...[0, 200, 400, 600, 800, 1000, 1200, 1400].map((at) => [`height 450, ${at} pixels from the top`, `<h1>오시는 길</h1>${gap(at)}${map(450)}${gap(1_800 - at)}${LATE}`] as const),
  ['an inner box scrolls', `<div style="height:600px;overflow:auto"><h1>오시는 길</h1>${map(450)}${gap(1_500)}${LATE}</div>`],
] as const) test(`Does not get stuck on a map while searching: ${what}`, async () => {
  const app = await web.show(html, 5_000);
  await app.scrollTo({ text: '주차 안내' });
  assert.ok(await web.inPage<number>('S.zoom') <= 2, `turned the map ${await web.inPage('S.zoom')} times`);
  if (await web.inPage('S.zoom')) assert.match(app.notes.join(), /<div id="map"> 위에서도 휠을 굴렸고/); else assert.deepEqual(app.notes, []);
});

test('Says so when a map that fills the screen keeps it from scrolling', async () => {
  const app = await web.show(`<style>body{margin:0}</style>${map(1_200)}${LATE}`, 1_500);
  await failsWith(app.scrollTo({ text: '주차 안내' }), 'exists', /끝까지 스크롤하지 못함\. 이 요소가 스크롤을 대신 가져감: <div id="map">/);
});

test('A screen that takes the wheel and scrolls smoothly by itself is not blocked', async () => {
  const app = await web.show(`<h1>소개</h1>${gap(3_000)}${LATE}<script>let to=0;addEventListener('wheel',(e)=>{e.preventDefault();to=Math.max(0,Math.min(document.documentElement.scrollHeight-innerHeight,to+e.deltaY));const step=()=>{const d=to-scrollY;if(Math.abs(d)<2)return scrollTo(0,to);scrollTo(0,scrollY+d*.4);requestAnimationFrame(step)};step()},{passive:false})</script>`, 5_000);
  await app.scrollTo({ text: '주차 안내' });
  assert.deepEqual(app.notes, []);
});

test('When the document changes, the change number changes too', async () => {
  await web.show('<p>가</p>');
  const one = await web.driver.snapshot();
  await web.show('<p>가</p>');
  const two = await web.driver.snapshot();
  assert.notEqual(one.revision, two.revision);
  assert.equal(await web.driver.waitForChange(one.revision, 5_000), 'changed');
});
