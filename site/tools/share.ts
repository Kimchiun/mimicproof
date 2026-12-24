// Draws share.png, the picture that chat apps and social sites show next to a link to the page. Usage: node site/tools/share.ts
// The words, the logo and the colors come from index.html and style.css, so run it again when those change.
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const SITE = join(import.meta.dirname, '..'), browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce', colorScheme: 'light' });
await page.goto(`${pathToFileURL(join(SITE, 'index.html')).href}?lang=en`);
await page.waitForFunction(() => document.querySelector('#summary')?.textContent);
await page.evaluate(() => {
  const html = (s: string) => document.querySelector(s)!.innerHTML, line = document.title.split(': ')[1]!;
  document.body.innerHTML = `<style>
    .card { height: 630px; color: #fff; font-weight: 800; letter-spacing: -.03em; line-height: 1 }
    .card div { position: relative; height: 315px; padding: 0 72px }
    .card .go { background: var(--field-go) } .card .stop { background: var(--field-stop) }
    .card .name { position: absolute; top: 56px; display: flex; align-items: center; gap: 16px; font-size: 42px } .card svg { width: 56px; height: 56px }
    .card .big { position: absolute; font-size: 97px; white-space: nowrap; max-width: none } .go .big { bottom: 40px } .stop .big { top: 40px }
    .card .line { position: absolute; bottom: 56px; font-size: 38px; font-weight: 600; letter-spacing: -.01em; max-width: none }
  </style><main class="card"><div class="go"><p class="name">${html('.brand')}</p><p class="big">${html('.says-go')}</p></div><div class="stop"><p class="big">${html('.says-stop')}</p><p class="line">${line[0]!.toUpperCase()}${line.slice(1)}</p></div></main>`;
});
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: join(SITE, 'share.png') });
await browser.close();
