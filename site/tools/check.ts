// Checks the homepage in Chrome: the recorded page, which people see when they open the file, and the live one, which needs a web address. Usage: node site/tools/check.ts [address of the published page]
// Takes pictures into preview/ and exits with 1 when something is wrong.
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, type BrowserContextOptions, type Page } from 'playwright';
import { serve } from './serve.ts';

const SITE = join(import.meta.dirname, '..'), PREVIEW = join(SITE, 'preview'), HOME = process.argv[2] ? new URL(process.argv[2]).href : pathToFileURL(join(SITE, 'index.html')).href;
const local = process.argv[2] ? undefined : await serve(0), LIVE = process.argv[2] ? HOME : `${local!.url.replace(/\/$/, '')}/`, RECORDED = process.argv[2] ? '&recorded' : '';
const OURS = new RegExp(`^(${RegExp.escape(new URL('/', LIVE).href)}|data:|blob:${process.argv[2] ? '' : '|file:'})`);
const problems: string[] = [], good: string[] = [];
const check = (ok: boolean, what: string, detail = '') => void (ok ? good : problems).push(ok || !detail ? what : `${what}: ${detail}`);
await mkdir(PREVIEW, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
let requests = 0;

async function visit(name: string, options: BrowserContextOptions, work: (page: Page) => Promise<void>, url = `${HOME}?${RECORDED}`, before?: string): Promise<void> {
  const context = await browser.newContext(options), page = (context.setDefaultTimeout(8000), await context.newPage()), outside: string[] = [], errors: string[] = [];
  if (before) await page.addInitScript(before);
  page.on('request', (r) => { requests++; if (!OURS.test(r.url())) outside.push(r.url()); });
  // The window is 1 pixel wide for a moment while a picture of the full page is taken. The browser asks for the narrow picture of the report then, and cancels that itself.
  page.on('requestfailed', (r) => { const why = r.failure()?.errorText; if (!(r.url().endsWith('/report-narrow.webp') && why === 'net::ERR_ABORTED')) errors.push(`${r.url()} did not load: ${why}`); });
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.text()); });
  page.on('pageerror', (e) => { if (e.message !== 'Payment module not found') errors.push(e.message); }); // the bug "Paying crashes" of the example shop
  await page.goto(url);
  await page.evaluate(() => document.fonts.ready);
  await work(page);
  check(!outside.length, `${name}: nothing is loaded from outside`, outside.join(', '));
  check(!errors.length, `${name}: no errors in the console`, errors.join(' | '));
  await context.close();
}
const settle = (page: Page) => page.waitForFunction(() => ['pass', 'fail'].includes(document.querySelector<HTMLElement>('.field')!.dataset.state!) && document.querySelector('#summary')!.textContent).catch(async (e) => {
  throw new Error(`The run on the page did not end. ${JSON.stringify(await page.evaluate(() => ({ url: location.href, width: innerWidth, state: document.querySelector<HTMLElement>('.field')!.dataset.state, at: document.querySelector('.route li[data-state=now]')?.textContent, chosen: document.querySelector<HTMLInputElement>('[name=bug]:checked')!.value, summary: document.querySelector('#summary')!.textContent, focus: document.activeElement?.outerHTML.slice(0, 80) })))}`, { cause: e });
});
/** Ends the show on the first screen, so that the page stands still. If it has ended by itself, starts it again first, to stop at green. */
const stop = async (page: Page) => {
  const stage = page.locator('.stage'), button = page.locator('#show'); if (await stage.getAttribute('data-show') === 'over') await button.click();
  await page.locator('.stage[data-show=on] #show').click(); await page.waitForFunction(() => document.querySelector<HTMLElement>('.stage')!.dataset.show === 'over');
};
const pick = (page: Page, bug: string) => page.locator(`label:has([value=${bug}])`).click();
const loadPictures = (page: Page) => page.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode(); })));

/** Things that stick out sideways */
const tooWide = () => {
  const width = document.documentElement.clientWidth, out: string[] = [];
  if (document.documentElement.scrollWidth > width) out.push(`the page is ${document.documentElement.scrollWidth} wide`);
  for (const el of document.querySelectorAll<HTMLElement>('body *')) {
    if (el.closest('.unseen, .skip, .flood, svg, [hidden], .paper *, .over *') || !el.offsetWidth) continue;
    const r = el.getBoundingClientRect();
    if (r.right > width + 1 || r.left < -1) out.push(`${el.tagName}.${el.className} ${Math.round(r.left)}..${Math.round(r.right)}`);
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).display !== 'inline' && !el.matches('.paper, .over') && !['TABLE', 'TBODY', 'TR', 'INPUT'].includes(el.tagName)) out.push(`the content of ${el.tagName}.${el.className} is cut: ${el.scrollWidth} in ${el.clientWidth}`);
  }
  return out.slice(0, 8);
};
/** Text below the contrast WCAG AA asks for: 4.5, or 3 for large text */
const tooFaint = () => {
  type C = [number, number, number, number];
  const read = (s: string): C => { const n = s.match(/[\d.]+/g)!.map(Number); return [n[0]!, n[1]!, n[2]!, n[3] ?? 1]; };
  const over = (a: C, b: C): C => [0, 1, 2].map((i) => a[i]! * a[3] + b[i]! * (1 - a[3])).concat(1) as C;
  const light = (c: C) => { const [r, g, b] = c.slice(0, 3).map((v) => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!; };
  const field = document.querySelector<HTMLElement>('.field')!, state = field.dataset.state, flood = state === 'pass' || state === 'fail' ? read(getComputedStyle(document.querySelector(state === 'pass' ? '.flood.go' : '.flood.stop')!).backgroundColor) : read(getComputedStyle(field).backgroundColor);
  const out: string[] = []; let lowest = 99, seen = 0;
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const el = n.parentElement!, s = getComputedStyle(el);
    if (!n.textContent!.trim() || !el.getClientRects().length || el.closest('.unseen, .skip, script, style, textarea')) continue;
    let back: C | undefined, fade = 1; const layers: C[] = [];
    for (let e: Element | null = el; e; e = e.parentElement) { const c = getComputedStyle(e), b = read(c.backgroundColor); fade *= Number(c.opacity); if (e === field || e.matches('.top')) { back = flood; break; } if (b[3] === 1) { back = b; break; } if (b[3]) layers.push(b); }
    back = layers.reduceRight((under, l) => over(l, under), back ?? [255, 255, 255, 1]);
    const ink = read(s.color); ink[3] *= fade;
    const [a, b] = [light(over(ink, back)), light(back)].sort((x, y) => y - x) as [number, number], ratio = (a + 0.05) / (b + 0.05);
    const size = parseFloat(s.fontSize), large = size >= 24 || (size >= 18.66 && Number(s.fontWeight) >= 700);
    seen++; lowest = Math.min(lowest, ratio / (large ? 3 : 4.5));
    if (ratio < (large ? 3 : 4.5)) out.push(`"${n.textContent!.trim().slice(0, 30)}" ${ratio.toFixed(2)}`);
  }
  return { out, seen, margin: lowest };
};

/** The longest first, so that no one waits for a slow one at the end. */
const visits: (() => Promise<void>)[] = [];
for (const width of [320, 375, 768, 1440]) for (const colorScheme of ['light', 'dark'] as const) visits.push(() => visit(`${width} ${colorScheme}`, { viewport: { width, height: width < 400 ? 812 : width === 768 ? 1024 : 900 }, colorScheme }, async (page) => {
  const name = `${width}-${colorScheme}`;
  await settle(page); await page.waitForTimeout(900);
  await page.screenshot({ path: join(PREVIEW, `${name}-first.png`) });
  await stop(page); await loadPictures(page);
  for (const bug of ['ok', 'pay-later', 'veil-stuck', 'login-noop', 'crash']) {
    if (bug !== 'ok') { await page.evaluate(() => { document.querySelector('#summary')!.textContent = ''; }); await pick(page, bug); await settle(page); await page.waitForTimeout(900); }
    if (bug === 'pay-later') { await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await page.screenshot({ path: join(PREVIEW, `${name}-broken.png`) }); }
    const wide = await page.evaluate(tooWide), faint = await page.evaluate(tooFaint);
    check(!wide.length, `${name}, ${bug}: nothing sticks out sideways`, wide.join('; '));
    check(!faint.out.length && faint.seen > 100, `${name}, ${bug}: contrast is WCAG AA for ${faint.seen} pieces of text`, faint.out.join('; '));
  }
  await pick(page, 'ok'); await settle(page); await page.waitForTimeout(900);
  await page.screenshot({ path: join(PREVIEW, `${name}-full.png`), fullPage: true });
}));

// The show on the first screen: green, then red, with the reason in sight and without a jump. The sizes are what is left in a browser on common screens.
for (const [width, height] of [[1366, 633], [1440, 789], [1920, 945], [768, 1024], [375, 812], [320, 640]] as const) visits.push(() => visit(`show ${width}`, { viewport: { width, height } }, async (page) => {
  const state = (want: string) => page.waitForFunction((s) => document.querySelector<HTMLElement>('.field')!.dataset.state === s, want, { timeout: 25000 });
  const tall = () => page.evaluate(() => document.querySelector<HTMLElement>('.stage')!.offsetHeight);
  await state('pass'); const before = await tall();
  await state('fail'); await page.waitForTimeout(900); const after = await tall();
  check(before === after, `show ${width}: the page does not jump when the result changes`, `${before}, then ${after}`);
  const seen = await page.evaluate(() => {
    const box = (s: string) => document.querySelector(s)!.getBoundingClientRect(), glass = box('.glass'), halo = box('#halo');
    return { reason: document.querySelector('#caption')!.textContent, bottom: Math.round(box('.window').bottom), halo: halo.top >= glass.top && halo.bottom <= glass.bottom, inside: [...document.querySelectorAll('.window *:not(svg, svg *)')].every((e) => e.getBoundingClientRect().right <= box('.window').right + 1) };
  });
  check(seen.reason!.includes('the element is not on the screen') && seen.reason!.includes('Pay later'), `show ${width}: it ends red, with the reason`, seen.reason!);
  check(seen.halo && seen.inside, `show ${width}: the button that changed is in sight`);
  if (width > 760) check(seen.bottom <= height, `show ${width}: the reason is on the first screen`, `${seen.bottom} of ${height}`);
  if (width !== 1440) return;
  check(await page.locator('.stage').getAttribute('data-show') === 'over', 'show: it plays once and then stands still');
  await page.locator('#show').click(); await page.waitForTimeout(600); await stop(page); await page.waitForTimeout(2500);
  check(await page.evaluate(() => document.querySelector<HTMLElement>('.field')!.dataset.state === 'pass' && document.querySelector('#summary')!.textContent === '1 test: 1 passed, 0 failed'), 'show: Watch again starts it, and Stop ends it');
  await page.locator('#show').click(); await page.waitForTimeout(600); await pick(page, 'price-wrong'); await settle(page); await page.waitForTimeout(2500);
  check(await page.evaluate(() => document.querySelector<HTMLInputElement>('[name=bug]:checked')!.value === 'price-wrong' && document.querySelector('#caption')!.textContent!.includes('$45.00')), 'show: choosing a bug ends it');
}));

visits.push(() => visit('keyboard', { viewport: { width: 1440, height: 900 }, permissions: ['clipboard-read', 'clipboard-write'] }, async (page) => {
  await page.locator('#show').focus(); await page.keyboard.press('Enter'); await settle(page);
  check(await page.locator('.stage').getAttribute('data-show') === 'over', 'keyboard: Enter stops the show');
  await page.waitForLoadState('networkidle'); await page.goto('about:blank'); await page.goto(`${HOME}?${RECORDED}`); await page.waitForFunction(() => document.querySelector<HTMLElement>('.stage')?.dataset.show === 'on'); await page.evaluate(() => document.querySelector<HTMLElement>('#show')!.click()); await settle(page);
  const want = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('a, button, summary, input:checked')].filter((e) => e.checkVisibility()).map((e, i) => { e.dataset.n = String(i); return e.textContent!.trim() || (e as HTMLInputElement).value; }));
  const got: string[] = [], noRing: string[] = [], small: string[] = [];
  for (let i = 0; i < want.length + 3; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => { const e = document.activeElement as HTMLElement, shown = e.matches('input') ? e.nextElementSibling! : e, s = getComputedStyle(shown), r = shown.getBoundingClientRect(); return { n: e.dataset.n, ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2, small: r.height < 24 && !e.closest('p'), inside: r.bottom > 0 && r.top < innerHeight }; });
    if (at.n === undefined || got.includes(at.n)) continue;
    got.push(at.n); if (!at.ring || !at.inside) noRing.push(want[Number(at.n)]!); if (at.small) small.push(want[Number(at.n)]!);
  }
  check(got.length === want.length, `keyboard: Tab reaches all ${want.length} links and controls`, want.filter((_, i) => !got.includes(String(i))).join(', '));
  check(got.every((n, i) => Number(n) === i), 'keyboard: the order is the reading order', got.join(' '));
  check(!noRing.length, 'keyboard: the focused element is on the screen and has an outline', noRing.join(', '));
  check(!small.length, 'keyboard: every target is at least 24 pixels high', small.join(', '));
  await page.locator('[value=ok]').focus(); await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => document.querySelector<HTMLElement>('.field')!.dataset.state === 'fail');
  check(await page.locator('.why pre').innerText().then((t) => t.includes('Pay later')), 'keyboard: an arrow key breaks the shop and shows the reason');
  check(await page.locator('#result').innerText().then((t) => t.includes('the element is not on the screen')), 'the result is announced to screen readers');
  await page.locator('.origin summary').focus(); await page.keyboard.press('Enter');
  check(await page.locator('#terminal').isVisible(), 'keyboard: Enter opens the terminal output');
  await page.locator('#start .copyable button').first().focus(); await page.keyboard.press('Enter');
  check(await page.waitForFunction(() => document.querySelector('#start .copyable button')!.textContent === 'Copied', undefined, { timeout: 2000 }).then(() => page.evaluate(() => navigator.clipboard.readText())) === 'npm install --save-dev mimicproof@alpha', 'keyboard: Enter copies a command');
}));

visits.push(() => visit('less motion', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  await pick(page, 'crash');
  check(await page.evaluate(() => document.querySelector<HTMLElement>('.field')!.dataset.state) === 'fail', 'less motion: the result is there at once');
  check(!await page.locator('#show').isVisible(), 'less motion: there is no show, and no button for it');
  check(await page.evaluate(() => document.getAnimations().length === 0 && getComputedStyle(document.documentElement).scrollBehavior === 'auto'), 'less motion: nothing moves');
}));

visits.push(() => visit('no script', { viewport: { width: 1440, height: 900 }, javaScriptEnabled: false }, async (page) => {
  check(await page.getByText('1 test: 1 passed, 0 failed').isVisible(), 'without JavaScript the page still shows its text');
}));

// Each translation: nothing is missing, and what must not change has not changed.
const LANGS = { ko: 'ko', ja: 'ja', zh: 'zh-Hans' };
/** The English text of each key, read from index.html */
const english = async (page: Page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-t]')].map((e) => [e.dataset.t!, e.tagName === 'META' ? (e as HTMLMetaElement).content : e.tagName === 'IMG' ? (e as HTMLImageElement).alt : e.tagName === 'IFRAME' ? (e as HTMLIFrameElement).title : e.tagName === 'TEXTAREA' ? e.ariaLabel! : e.innerHTML])));
/** Code, links, quotes from the tool and {braces}, in alphabetical order */
const fixed = (s: string) => [...s.matchAll(/<code>.*?<\/code>|href="[^"]*"|<q data-said.*?<\/q>|\{\w+\}|\$4\.50|\.yaml/g)].map((m) => m[0]).sort().join(' ');
const translated: Record<string, Record<string, string>> = {};
for (const [lang, tag] of Object.entries(LANGS)) for (const width of [320, 768, 1440]) visits.push(() => visit(`${lang} ${width}`, { viewport: { width, height: 900 }, reducedMotion: 'reduce', colorScheme: width === 768 ? 'dark' : 'light' }, async (page) => {
  await settle(page); await loadPictures(page);
  check(await page.evaluate(() => document.documentElement.lang) === tag, `${lang} ${width}: the page says which language it is in`);
  for (const bug of ['ok', 'crash']) {
    await pick(page, bug); await page.waitForFunction((want) => document.querySelector<HTMLElement>('.field')!.dataset.state === want, bug === 'ok' ? 'pass' : 'fail');
    const wide = await page.evaluate(tooWide), faint = await page.evaluate(tooFaint);
    check(!wide.length, `${lang} ${width}, ${bug}: nothing sticks out sideways`, wide.join('; '));
    check(!faint.out.length && faint.seen > 100, `${lang} ${width}, ${bug}: contrast is WCAG AA`, faint.out.join('; '));
  }
  await page.screenshot({ path: join(PREVIEW, `${lang}-${width}-full.png`), fullPage: true });
  if (width !== 1440) return;
  check(await canonical(page) === `https://mimicproof.js.org/?lang=${lang}`, `${lang}: the canonical address is the one for this language`, await canonical(page));
  const words = translated[lang] = await page.evaluate((l) => (window as unknown as { MIMICPROOF_WORDS: Record<string, Record<string, string>> }).MIMICPROOF_WORDS[l]!, lang), source = await page.context().newPage();
  await source.goto(`${HOME}?lang=en`); const from = await english(source); await source.close();
  check(Object.keys(from).every((k) => words[k]) && Object.keys(words).every((k) => from[k] !== undefined), `${lang}: every text is translated, and no key is left over`, [...Object.keys(from).filter((k) => !words[k]), ...Object.keys(words).filter((k) => from[k] === undefined)].join(', '));
  const changed = Object.keys(from).filter((k) => words[k] && fixed(from[k]!) !== fixed(words[k]!) && !(k === 's3.mac'));
  check(!changed.length, `${lang}: code, links, quotes and {braces} are the same as in English`, changed.map((k) => `${k}: ${fixed(from[k]!)} / ${fixed(words[k]!)}`).join('; '));
  const menu = page.locator('#language');
  await menu.click(); check(await page.locator('.langs a').evaluateAll((all) => all.every((a) => a.checkVisibility())) && await page.locator('.langs a').count() === Object.keys(LANGS).length + 1, `${lang}: the menu shows every language`);
  await page.keyboard.press('Escape'); check(!await page.locator('.langs a').first().evaluate((a) => a.checkVisibility()) && await page.evaluate(() => document.activeElement?.id) === 'language', `${lang}: Escape closes the menu`);
  await menu.click(); await page.locator('.langs a[lang=en]').click(); await page.waitForURL(/lang=en/); await page.waitForFunction(() => document.querySelector('#summary')?.textContent);
  check(await page.locator('h1').innerText().then((t) => t.includes('Green means it works.')), `${lang}: the menu leads back to English`);
}, `${HOME}?lang=${lang}${RECORDED}`));
/** The address that search engines should list */
const canonical = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLLinkElement>('link[rel=canonical]')].map((l) => l.href).join(' '));
visits.push(() => visit('unknown language', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  await settle(page); check(await page.evaluate(() => document.documentElement.lang === 'en' && getComputedStyle(document.body).visibility === 'visible'), 'an unknown language shows English');
  check(await canonical(page) === 'https://mimicproof.js.org/', 'the canonical address of the English page has no language in it', await canonical(page));
  const preview = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLMetaElement>('meta[property], meta[name]')].map((m) => [m.getAttribute('property') ?? m.name, m.content])));
  const heading = await page.locator('h1').innerText();
  check(preview['og:title'] === await page.title() && preview['og:description'] === preview.description && preview['og:image:alt'] === `MimicProof. ${heading.replace(/\s+/g, ' ').trim()}`, 'the link preview says the same as the page', JSON.stringify(preview));
  const size = await page.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); return `${i.naturalWidth}x${i.naturalHeight}`; }, new URL(new URL(preview['og:image']!).pathname.slice(1), HOME).href);
  check(size === `${preview['og:image:width']}x${preview['og:image:height']}` && size === '1200x630', 'the link preview picture is there, at the size it says', size);
}, `${HOME}?lang=../x${RECORDED}`));

// The live page: the engine runs in the browser, and says what the installed tool said about the same bug.
const load = (page: Page) => page.evaluate(() => document.querySelector('#demo')!.scrollIntoView({ behavior: 'instant' })).then(() => page.waitForFunction(() => 'MIMICPROOF_ENGINE' in window && 'login' in (document.querySelector<HTMLIFrameElement>('.lab iframe')!.contentWindow ?? {})));
const ended = (page: Page) => page.waitForFunction(() => ['pass', 'fail'].includes(document.querySelector<HTMLElement>('.lab')!.dataset.state!) && !document.querySelector('.lab.running'), undefined, { timeout: 25000 });
const answer = (page: Page) => page.locator('#answer').innerText();
const looks = async (page: Page, name: string) => { await page.waitForTimeout(900); const wide = await page.evaluate(tooWide), faint = await page.evaluate(tooFaint); check(!wide.length, `${name}: nothing sticks out sideways`, wide.join('; ')); check(!faint.out.length && faint.seen > 100, `${name}: contrast is WCAG AA for ${faint.seen} pieces of text`, faint.out.join('; ')); };
const sizes: [string, number, 'light' | 'dark'][] = [['en', 320, 'dark'], ['en', 375, 'light'], ['en', 768, 'dark'], ['en', 1440, 'light'], ['ko', 320, 'light'], ['ko', 1440, 'dark'], ['ja', 320, 'light'], ['ja', 1440, 'light'], ['zh', 375, 'dark'], ['zh', 1440, 'light']];
for (const [lang, width, colorScheme] of sizes) visits.push(() => visit(`live ${lang} ${width}`, { viewport: { width, height: width < 400 ? 812 : 900 }, colorScheme }, async (page) => {
  const name = `live ${lang} ${width}`; await stop(page); await load(page); await looks(page, `${name}, ready`);
  await page.locator('.screens button').nth(3).click(); await page.locator('[data-tool=rename]').click(); await looks(page, `${name}, a tool in hand`);
  await page.locator('.spots button[aria-label=Pay]').click(); await page.keyboard.type('Buy now'); await page.keyboard.press('Enter');
  await page.locator('#run').click(); await ended(page); await looks(page, `${name}, broken`);
  check((await answer(page)).includes('text="Pay"') && (await page.locator('#reason').innerText()).includes('"Buy now"'), `${name}: a renamed button turns the test red, with the new name in the reason`, await answer(page));
  if (width < 400) check(await page.evaluate(() => { const high = innerHeight, box = (s: string) => document.querySelector(s)!.getBoundingClientRect(), run = box('#run'), why = box('#answer'), at = document.elementFromPoint(run.x + 40, run.y + run.height / 2)!; return run.top >= 0 && at.closest('#run') !== null && why.top >= run.bottom && box('#reason').bottom <= high; }), `${name}: after a run, the button and the whole reason are on the screen`);
  await page.locator('.lab').screenshot({ path: join(PREVIEW, `live-${lang}-${width}.png`) });
  await page.locator('.did button').click(); await page.locator('[data-flip=slow]').click(); await page.locator('#run').click(); await ended(page); await looks(page, `${name}, slow`);
  check(await page.locator('.lab').getAttribute('data-state') === 'pass', `${name}: a slow day stays green`, await answer(page));
}, `${LIVE}?lang=${lang}`));

visits.push(() => visit('live keyboard', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  await load(page); await page.locator('[data-tool=hide]').focus(); await page.keyboard.press('Enter');
  const got: string[] = [], bad: string[] = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(() => { const e = document.activeElement as HTMLElement, s = getComputedStyle(e), r = e.getBoundingClientRect(); return { name: e.ariaLabel ?? e.id ?? '', text: e.textContent!.trim(), lab: !!e.closest('.lab'), frame: e.tagName === 'IFRAME', spot: !!e.closest('.spots'), ring: e.id === 'test' || (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2), small: r.height < 24 && !e.closest('p') }; });
    if (!at.lab) break; if (at.frame) continue;
    got.push(at.spot ? `spot ${at.name}` : at.name || at.text); if (!at.ring || at.small) bad.push(at.name || at.text);
  }
  check(['spot Log in', 'The test', 'Paying crashes'].every((w) => got.includes(w)) && got.includes('run'), 'live keyboard: Tab reaches the tools, the shop, the test and the bugs', got.join(', '));
  check(!bad.length, 'live keyboard: the focused element has an outline and is at least 24 pixels high', bad.join(', '));
  await page.locator('.spots button[aria-label="Log in"]').focus(); await page.keyboard.press('Enter'); await page.locator('#run').focus(); await page.keyboard.press('Enter'); await ended(page);
  check(/^Tap text="Log in": the element is not visible\. .* - transparent$/.test((await answer(page)).trim()), 'live keyboard: Enter breaks the shop and runs the test', await answer(page));
  await page.locator('[data-tool=cover]').focus(); await page.keyboard.press('Enter'); await page.keyboard.press('Escape');
  check(await page.evaluate(() => document.activeElement?.getAttribute('data-tool') === 'cover' && document.querySelector<HTMLElement>('.lab')!.dataset.tool === ''), 'live keyboard: Escape puts the tool down');
}, LIVE));

visits.push(() => visit('live, changing your mind', { viewport: { width: 1440, height: 900 } }, async (page) => {
  await load(page); const run = page.locator('#run'), bug = (v: string) => page.locator(`.made button[value=${v}]`);
  await run.click(); await page.waitForTimeout(500); await run.click();
  check(await page.locator('.lab').getAttribute('data-state') === 'idle', 'live: Stop stops it');
  await run.click(); await page.waitForTimeout(400); await bug('crash').click(); await page.waitForTimeout(700); await bug('login-reject').click(); await page.waitForTimeout(300); await bug('price-wrong').click(); await ended(page); const at = await answer(page); await page.waitForTimeout(2500);
  check(at.includes('$45.00') && await answer(page) === at, 'live: only the last thing that was pressed counts', at);
  const test = page.locator('#test'), was = await test.inputValue(); await bug('ok').click(); await ended(page); await test.fill(was.replace('- tap: Banana', '- click: Banana')); await page.waitForFunction(() => document.querySelector('#answer')!.textContent!.includes('click'));
  check((await page.locator('#reason').innerText()).includes('order.yaml:9'), 'live: a mistake in the test is shown with its line', await answer(page));
}, LIVE));

visits.push(() => visit('live phone', { viewport: { width: 390, height: 740 }, isMobile: true, hasTouch: true }, async (page) => {
  await load(page); await page.locator('.screens button').nth(3).tap(); await page.locator('[data-tool=cover]').tap(); await page.waitForTimeout(900); await page.locator('.spots button[aria-label=Pay]').tap(); await page.locator('#run').tap(); await page.waitForTimeout(900);
  const before = await page.evaluate(() => scrollY); await ended(page); await page.waitForTimeout(600); const after = await page.evaluate(() => scrollY);
  check(before === after && (await answer(page)).includes('another element is in the way'), 'live phone: the page does not move while the engine works in the shop', `${before}, then ${after}. ${await answer(page)}`);
}, LIVE));

visits.push(() => visit('live, a tool and then Run', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  await page.route('**/live/shop.html*', async (r) => { await new Promise((ok) => setTimeout(ok, 500)); await r.continue(); });
  await load(page); await page.locator('[data-flip=layout]').click(); await page.locator('[data-tool=hide]').click(); await page.locator('#run').click(); await page.waitForTimeout(100); await ended(page);
  check(await answer(page) === 'All 14 steps passed.' && await page.locator('.lab').getAttribute('data-tool') === '', 'live: a tool that was picked before Run does not stop the run', await answer(page));
}, LIVE));
// Over the internet the shop takes a while to arrive, and people do not wait for it before they press the next button.
for (const [late, gap] of [[100, 60], [300, 0], [300, 280], [700, 350]] as const) visits.push(() => visit(`live, ${late} ms away, ${gap} ms between`, { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  await page.route('**/live/shop.html*', async (r) => { await new Promise((ok) => setTimeout(ok, late)); await r.continue(); });
  await load(page); await page.locator('.made button[value=pay-later]').click(); await page.waitForTimeout(gap); await page.locator('.made button[value=ok]').click(); await page.waitForTimeout(gap);
  await page.locator('[data-flip=layout]').click(); await page.waitForTimeout(gap); await page.locator('.did button').click(); await page.waitForTimeout(gap); await page.locator('.screens button').nth(3).click(); await page.waitForTimeout(gap);
  await page.locator('#run').click(); await page.waitForTimeout(100); await ended(page); const at = await answer(page); await page.waitForTimeout(late * 2);
  check(at === 'All 14 steps passed.' && await answer(page) === at && await page.locator('.screens [aria-current]').innerText() === 'Done', `live, ${late} ms away: pressing ahead of the shop does not spoil the run`, `${at}, then ${await answer(page)}`);
}, LIVE));

visits.push(() => visit('live itself', { viewport: { width: 1440, height: 900 } }, async (page) => {
  await page.locator('#itself-run').click(); await page.waitForFunction(() => document.querySelector<HTMLElement>('#itself-said')!.dataset.state, undefined, { timeout: 25000 });
  check(await page.locator('#itself-said').innerText() === 'All 10 steps passed.', 'live: the page passes its own test', await page.locator('#itself-said').innerText());
}, LIVE));

/** The first line of the reason. Where things are on the screen depends on its size. */
const heart = (s: string) => s.replace(/\(-?\d+,-?\d+ \d+x\d+\)/g, '(place)');
const same: Record<string, string> = {};
for (const bug of ['pay-later', 'veil-stuck', 'price-wrong', 'login-noop', 'list-missing', 'order-disabled', 'crash']) visits.push(() => visit(`live ${bug}`, { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  await load(page); await page.locator(`.made button[value=${bug}]`).click(); await page.waitForFunction(() => document.querySelector('.lab.running')); await ended(page); same[bug] = heart(await answer(page));
}, LIVE));

// Another language: replace every keyed text with a marker, and look for English that is left.
const html = await readFile(join(SITE, 'index.html'), 'utf8');
if (process.argv[2]) check(await fetch(HOME).then((r) => r.text()) === html, 'the published page is the same as index.html here');
const keys = [...new Set([...html.matchAll(/data-t="([^"]+)"/g)].map((m) => m[1]!))];
const fake = Object.fromEntries(keys.map((k) => [k, `@@ ${html.match(new RegExp(`data-t="${k.replaceAll('.', '\\.')}"[^>]*>([^\\n]*)`))?.[1]!.match(/\{\w+\}/g)?.join('') ?? ''}`]));
visits.push(() => visit('another language', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, async (page) => {
  const left = await page.evaluate(() => { const out: string[] = [], walk = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_TEXT); for (let n; (n = walk.nextNode());) if (/[A-Za-z]{2}/.test(n.textContent!) && !n.parentElement!.closest('script, style, [translate=no], code, .brand') && !n.textContent!.includes('@@')) out.push(n.textContent!.trim()); return out; });
  check(!left.length, `another language: all ${keys.length} texts can be replaced`, left.join(' | '));
}, `${HOME}?lang=zz${RECORDED}`, `window.MIMICPROOF_WORDS = { zz: ${JSON.stringify(fake)} }`));

await Promise.all(Array.from({ length: 12 }, async () => { for (let go; (go = visits.shift());) await go(); })); // twelve pages at a time
await browser.close(); local?.close();

// What the page quotes must be what the tool printed, and what the engine says in the browser must be what the installed tool said.
const recorded = JSON.parse((await readFile(join(SITE, 'runs.js'), 'utf8')).replace(/^[\s\S]*?= /, '').replace(/;\s*$/, '')) as Record<'runs' | 'others', Record<string, { out: string }>>;
for (const [bug, said] of Object.entries(same)) check(heart(recorded.runs[bug]!.out).includes(said), `live ${bug}: the engine in the browser says what the installed tool said`, said);
const text = (s: string) => s.replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim(), quotes = [...html.matchAll(/<(\w+) (?:class="[^"]*" )?data-said="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)];
for (const [lang, words] of Object.entries(translated)) for (const m of Object.values(words).join('\n').matchAll(/data-said="([^"]+)"[^>]*>([^<]*)</g)) check(({ ...recorded.runs, ...recorded.others })[m[1]!]!.out.includes(m[2]!), `${lang}: "${m[2]}" is quoted from the run "${m[1]}"`);
const hangul = new Set(await readFile(join(SITE, 'fonts/korean-letters.txt'), 'utf8')), without = [...new Set(Object.values(translated.ko!).join('').match(/[\uac00-\ud7a3]/g))].filter((c) => !hangul.has(c));
check(!without.length, 'the Korean font has every letter the page uses', `run letters.py again for ${without.join('')}`);
for (const [, , run, said] of quotes) { const out = ({ ...recorded.runs, ...recorded.others })[run!]!.out; for (const line of text(said!).split('\n')) check(out.includes(line.trim()), `quoted from the run "${run}": ${line.trim().slice(0, 40)}`, 'the tool did not print this'); }
check(quotes.length === html.match(/data-said=/g)!.length, 'every quote was checked', `${quotes.length} of ${html.match(/data-said=/g)!.length}`);

console.log(`${good.length} checks passed, ${problems.length} failed. ${requests} files loaded, all from ${HOME.startsWith('file:') ? 'this folder and a server for it' : HOME} unless listed below. Pictures: ${PREVIEW}`);
for (const p of problems) console.log(`  FAIL  ${p}`);
process.exitCode = problems.length ? 1 : 0;
