import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { after, before, test } from 'node:test';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type BrowserContextOptions, type Page } from 'playwright';
import { startShop } from '../../examples/shop-web/server.ts';
import { forPeople } from '../people.ts';

/** Every way in which the example shop can be broken. */
const BUGS = ['pay-later', 'login-noop', 'login-reject', 'list-empty', 'list-missing', 'price-wrong', 'order-disabled', 'pay-missing', 'veil-stuck', 'crash'];
const PASSWORD = 'shop-pass-1', cli = resolve('src/cli.ts');
let dir = '', shop: Awaited<ReturnType<typeof startShop>>, browser: Browser, many = '', shown = '';
const run = (...args: string[]) => new Promise<{ code: number; out: string }>((done) => {
  const { MIMICPROOF_LANG: _, ...env } = forPeople();
  execFile(process.execPath, [cli, 'test', ...args], { cwd: dir, encoding: 'utf8', env: { ...env, SHOP_PASSWORD: PASSWORD } }, (e, out, err) => done({ code: Number(e?.code ?? 0), out: out + err }));
});
const pathIn = (out: string) => join(dir, out.match(/^Report: (.+\.html)$/m)![1]!);

before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'mimicproof-html-'));
  shop = await startShop(0);
  await cp('examples/flows', dir, { recursive: true });
  await writeFile(join(dir, 'mimicproof.config.yaml'), `apps:\n  shop:\n    web:\n      url: ${shop.url}?token=abc123\n`);
  const order = await readFile(join(dir, 'order.yaml'), 'utf8');
  for (const bug of BUGS) await writeFile(join(dir, `${bug}.yaml`), order.replace(/^name: .*/, `name: "Order <script>alert('${bug}')</script>"`).replace('{ reset: true }', `{ reset: true, params: { bug: ${bug} } }`));
  await writeFile(join(dir, 'typo.yaml'), 'app: shop\nsteps:\n  - click: Pay\n');
  const { code, out } = await run('order.yaml', ...BUGS.map((b) => `${b}.yaml`), 'typo.yaml', '--timeout', '1500', '--junit', 'out/junit.xml');
  assert.equal(code, 1, out);
  shown = out;
  many = pathIn(out);
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => { await browser?.close(); await shop.close(); await rm(dir, { recursive: true, force: true }); });

/** Opens the file the way someone does who got it by mail: without a network. */
async function show<T>(file: string, options: BrowserContextOptions, look: (page: Page) => Promise<T>): Promise<T> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, offline: true, ...options }), page = await context.newPage(), asked: string[] = [], said: string[] = [];
  page.on('request', (r) => { if (!r.url().startsWith('data:')) asked.push(r.url()); });
  page.on('console', (m) => said.push(m.text()));
  page.on('dialog', (d) => { said.push(d.message()); void d.dismiss(); });
  try {
    await page.goto(pathToFileURL(file).href);
    const seen = await look(page);
    assert.deepEqual(asked, [pathToFileURL(file).href]);
    assert.deepEqual(said, []);
    return seen;
  } finally { await context.close(); }
}
const box = async (page: Page, css: string) => (await page.locator(css).first().boundingBox())!;

test('Shows the first conclusion and what to do next without scrolling, also with ten failures', () => show(many, {}, async (page) => {
  assert.equal(await page.locator('h1').innerText(), '12 tests: 10 failed, 1 not run, 1 passed');
  for (const css of ['#what-1', '#test-1 .next']) { const b = await box(page, css); assert.ok(b.y >= 0 && b.y + b.height <= 800 && b.x + b.width <= 1280, `${css} ${JSON.stringify(b)}`); }
  assert.equal(await page.locator('article').count(), 11);
  assert.equal(await page.locator('script').count(), 0);
  assert.match(await page.locator('#test-1 .about').innerText(), /<script>alert\('pay-later'\)<\/script>/);
}));

test('Every failure has a conclusion, a next step and a picture that is loaded', () => show(many, {}, async (page) => {
  const all = await page.locator('article').evaluateAll((cards) => cards.map((c) => ({ kind: c.className, said: c.querySelector('h2')!.textContent!, next: c.querySelector('.next p')!.textContent!, drawn: [...c.querySelectorAll('img')].map((i) => i.naturalWidth) })));
  for (const c of all) {
    assert.ok(c.said.length > 10 && c.next.length > 10, JSON.stringify(c));
    assert.doesNotMatch(c.said + c.next, /\w+="|undefined|\[object|\(\d+,\d+ \d+x\d+\)/, JSON.stringify(c));
    if (c.kind === 'failed') assert.deepEqual(c.drawn, [1280]);
  }
  assert.equal(new Set(all.map((c) => c.said)).size, all.length - 1, 'Only the two bugs with the same symptom may read the same');
}));

for (const colorScheme of ['light', 'dark'] as const) for (const width of [1280, 390]) test(`Everything can be read and nothing runs out of the page: ${colorScheme}, ${width}`, () => show(many, { colorScheme, viewport: { width, height: 844 } }, async (page) => {
  await page.evaluate(() => { for (const d of document.querySelectorAll('details')) d.open = true; });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
  const weak = await page.evaluate(() => {
    const parse = (c: string) => { const [r = 0, g = 0, b = 0, a = 1] = c.match(/[\d.]+/g)!.map(Number); return [r, g, b, a] as const; };
    const over = (top: readonly number[], under: readonly number[]) => [0, 1, 2].map((i) => top[i]! * top[3]! + under[i]! * (1 - top[3]!));
    const light = (c: readonly number[]) => { const [r, g, b] = c.slice(0, 3).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
    const found = new Set<string>(), words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let checked = 0;
    while (words.nextNode()) {
      const e = words.currentNode.parentElement!, style = getComputedStyle(e);
      if (!words.currentNode.textContent!.trim() || !e.checkVisibility() || style.fontSize === '0px') continue;
      const layers: (readonly number[])[] = [];
      for (let up: Element | null = e; up; up = up.parentElement) { const c = parse(getComputedStyle(up).backgroundColor); if (c[3] > 0) layers.push(c); if (c[3] === 1) break; }
      const under = layers.reverse().reduce<readonly number[]>((all, c) => over(c, all), [255, 255, 255]), [a, b] = [light(over(parse(style.color), under)), light(under)].sort((x, y) => y - x);
      checked++;
      if ((a! + 0.05) / (b! + 0.05) < 4.5) found.add(`${e.className || e.tagName} ${style.color} on ${under.map(Math.round).join()}`);
    }
    return { found: [...found], checked };
  });
  assert.ok(weak.checked > 200);
  assert.deepEqual(weak.found, []);
}));

test('Works with the keyboard: jumps to the first failure, enlarges the picture and closes it again', () => show(many, {}, async (page) => {
  const at = () => page.evaluate(() => { const e = document.activeElement!; return `${e.tagName} ${(e as HTMLElement).innerText.split('\n')[0]}`; });
  await page.keyboard.press('Tab');
  assert.match(await at(), /^A /);
  await page.keyboard.press('Enter');
  assert.match(page.url(), /#test-1$/);
  const seen: string[] = [];
  for (let i = 0; i < 8 && !(await at()).startsWith('BUTTON'); i++) { await page.keyboard.press('Tab'); seen.push(await at()); }
  assert.equal(await at(), 'BUTTON Enlarge', seen.join(' > '));
  const small = (await box(page, '#screen-1 img')).width;
  await page.keyboard.press('Enter');
  assert.ok((await box(page, '#screen-1 img')).width > small * 1.5);
  await page.keyboard.press('Escape');
  assert.equal((await box(page, '#screen-1 img')).width, small);
  assert.equal(await at(), 'BUTTON Enlarge');
  await page.keyboard.press('Tab');
  assert.equal(await at(), 'SUMMARY For developers');
  await page.keyboard.press('Enter');
  assert.ok(await page.locator('#test-1 .dev pre').first().isVisible());
}));

test('On a phone, the enlarged picture opens at the place that it is about, and can be moved from there', () => show(many, { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, async (page) => {
  await page.locator('#test-1 .zoom').click();
  // The picture is held at that place for a moment.
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#screen-1')!).scrollSnapType === 'none' && document.querySelector('#screen-1')!.scrollLeft > 0);
  const mark = await box(page, '#screen-1 rect'), middle = mark.x + mark.width / 2;
  assert.ok(middle > 130 && middle < 260 && mark.y > 0 && mark.y + mark.height < 844, JSON.stringify(mark));
  const close = await box(page, '#screen-1 button');
  assert.ok(close.x > 0 && close.x + close.width < 390 && close.y + close.height < 844, JSON.stringify(close));
  const left = () => page.locator('#screen-1').evaluate((s) => s.scrollLeft), before = await left();
  await page.locator('#screen-1').evaluate((s) => s.scrollBy({ left: -200, behavior: 'instant' }));
  assert.equal(await left(), before - 200);
  await page.locator('#screen-1 button').click();
  assert.ok((await box(page, '#screen-1 img')).width < 390);
}));

test('A screen reader finds the parts by name, and does not need the colors', () => show(many, {}, async (page) => {
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.equal(await page.getByRole('main').count(), 1);
  assert.equal(await page.getByRole('navigation', { name: 'Tests that need a look' }).getByRole('link', { name: /^(?:Failed|Not run): / }).count(), 11);
  assert.equal(await page.getByRole('article', { name: /Could not tap "Pay"\. It was not on the screen, but something similar was/ }).count(), 1);
  const card = page.locator('#test-1');
  assert.equal(await card.getByRole('img', { name: '14 steps. It stopped at step 13' }).count(), 1);
  assert.equal(await card.getByRole('img', { name: /Tap Pay/ }).count(), 1);
  assert.equal(await card.getByRole('listitem').filter({ hasText: /Stopped here:\s*Tap Pay/ }).count(), 1);
  assert.equal(await card.getByRole('listitem').filter({ hasText: /Not run:\s*Check Your order is complete/ }).count(), 1);
  const levels = await page.locator('h1,h2,h3').evaluateAll((all) => all.map((h) => Number(h.tagName[1])));
  assert.equal(levels.filter((l) => l === 1).length, 1);
  assert.ok(levels.every((l, i) => i === 0 || l <= levels[i - 1]! + 1), levels.join());
}));

test('The password, the query of the address and the home folder are not in the files', async () => {
  for (const file of [many, join(dir, 'out', 'junit.xml')]) {
    const text = await readFile(file, 'utf8');
    assert.doesNotMatch(text, /shop-pass|abc123/);
    assert.ok(!text.includes(dir) && !text.includes(dir.replaceAll('\\', '/')));
    assert.ok(text.length < 5_000_000, `${text.length} bytes`);
  }
});

test('The JUnit file is valid XML with one case for each test', async () => {
  const xml = await readFile(join(dir, 'out', 'junit.xml'), 'utf8');
  const context = await browser.newContext(), page = await context.newPage();
  try {
    const got = await page.evaluate((text) => {
      const doc = new DOMParser().parseFromString(text, 'text/xml'), root = doc.documentElement;
      return { broken: doc.querySelector('parsererror')?.textContent, root: root.tagName, counts: ['tests', 'failures', 'errors'].map((n) => Number(root.getAttribute(n))), cases: doc.querySelectorAll('testcase').length, failures: doc.querySelectorAll('testcase > failure[message][type]').length, errors: doc.querySelectorAll('testcase > error[message][type]').length, name: doc.querySelectorAll('testcase')[0]!.getAttribute('name') };
    }, xml);
    assert.deepEqual(got, { broken: undefined, root: 'testsuites', counts: [12, 10, 1], cases: 12, failures: 10, errors: 1, name: "Order <script>alert('pay-later')</script>" });
  } finally { await context.close(); }
});

test('Says where the files are, each on one line', () => {
  assert.match(shown, /^Report: mimicproof-report[\\/]\d{4}-\d{4}\.html$/m);
  assert.match(shown, /^JUnit file: out[\\/]junit\.xml$/m);
});

test('A new run keeps the earlier report', async () => {
  const folder = join(dir, 'mimicproof-report'), before = await readdir(folder), old = await readFile(many, 'utf8');
  const { code, out } = await run('order.yaml');
  assert.equal(code, 0, out);
  assert.equal((await readdir(folder)).length, before.length + 1);
  assert.equal(await readFile(many, 'utf8'), old);
  await show(pathIn(out), {}, async (page) => {
    assert.equal(await page.locator('h1').innerText(), '1 test: 1 passed');
    assert.equal(await page.locator('article').count(), 0);
  });
});

test('A report that cannot be saved does not change how the tests ended', async () => {
  await rm(join(dir, 'mimicproof-report'), { recursive: true });
  // A file stands where the folder should be.
  await writeFile(join(dir, 'mimicproof-report'), '');
  try {
    const good = await run('order.yaml', '--junit', 'mimicproof-report/junit.xml'), bad = await run('pay-later.yaml', '--timeout', '1500'), wrong = await run('typo.yaml');
    assert.deepEqual([good.code, bad.code, wrong.code], [0, 1, 2]);
    assert.match(good.out, /1 test: 1 passed, 0 failed/);
    for (const { out } of [good, bad, wrong]) assert.match(out, /^The report was not saved\. The results above still count\./m);
    assert.match(good.out, /^The JUnit file mimicproof-report\/junit\.xml was not saved\./m);
  } finally { await rm(join(dir, 'mimicproof-report')); }
});
