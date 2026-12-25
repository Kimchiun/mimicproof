// Draws the pictures in the README. Usage: node docs/readme/render.ts <font folder> <report.html>
// The folder needs PretendardVariable.woff2 and jetbrains-mono-latin-{500,700}-normal.woff2 (both OFL-1.1). Fonts are not kept in this repository.
// The terminal text is real output from the example shop. Run it again and paste it here when the output changes.
// The report is the one that the last step of "Try the example shop" in the README saves.
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const here = import.meta.dirname, fonts = process.argv[2]!, data = (f: string) => `data:font/woff2;base64,${readFileSync(join(fonts, f)).toString('base64')}`;
const FACES = `@font-face{font-family:P;src:url(${data('PretendardVariable.woff2')});font-weight:100 900}${[500, 700].map((w) => `@font-face{font-family:J;font-weight:${w};src:url(${data(`jetbrains-mono-latin-${w}-normal.woff2`)})}`).join('')}`;
const logo = readFileSync(join(here, 'logo.svg'), 'utf8');

const THEMES = {
  light: { ink: '#16324a', soft: '#5a7184', paper: '#f6f8f5', line: '#cfdad3', go: '#12a06a', stop: '#d8453b', node: '#ffffff', grid: '#e6ece7' },
  dark: { ink: '#eef4f1', soft: '#9fb3bd', paper: '#0f1d28', line: '#2c4454', go: '#35d399', stop: '#ff8a80', node: '#0f1d28', grid: '#162835' },
};
type Theme = (typeof THEMES)['light'];

/** A path that passes each step and ends at a stamp of proof */
const STOPS = [[64, 262, 'Log in'], [190, 176, 'Pick a product'], [330, 232, 'Enter the address'], [452, 122, 'Pay']] as const, END = [600, 156] as const;
const route = (t: Theme) => `<svg width="700" height="400" viewBox="0 0 700 400">
  <path d="M64 262C114 262 140 176 190 176S278 232 330 232S400 122 452 122S520 156 552 156" fill="none" stroke="${t.go}" stroke-width="4" stroke-linecap="round"/>
  ${STOPS.map(([x, y, name]) => `<circle cx="${x}" cy="${y}" r="13" fill="${t.node}" stroke="${t.go}" stroke-width="4"/><path d="M${x - 5} ${y}l4 4.5 7-8.5" fill="none" stroke="${t.go}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><text x="${x}" y="${y < 200 ? y - 28 : y + 42}" text-anchor="middle" font-size="17" font-weight="600" fill="${t.soft}">${name}</text>`).join('')}
  <circle cx="${END[0]}" cy="${END[1]}" r="48" fill="${t.go}"/><circle cx="${END[0]}" cy="${END[1]}" r="57" fill="none" stroke="${t.go}" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round"/>
  <path d="M${END[0] - 21} ${END[1] + 1}l15 16 28-33" fill="none" stroke="${t.node}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="${END[0]}" y="${END[1] + 94}" text-anchor="middle" font-size="19" font-weight="700" fill="${t.ink}">Order confirmed</text></svg>`;
const hero = (t: Theme) => `<style>${FACES}*{box-sizing:border-box;margin:0}body{width:1280px;height:400px;font-family:P;background:${t.paper} radial-gradient(${t.grid} 1.5px,transparent 1.5px) 0 0/24px 24px;color:${t.ink};display:flex;overflow:hidden}
.l{padding:70px 0 0 64px;width:600px}.n{display:flex;align-items:center;gap:18px;font-size:58px;font-weight:800;letter-spacing:-.035em}.n svg{width:68px;height:68px}p{font-size:20px;color:${t.soft};font-weight:500;margin-top:18px}h1{font-size:38px;line-height:1.36;font-weight:700;letter-spacing:-.02em;margin-top:30px}h1 b{color:${t.go};font-weight:700}h1 br~b{color:${t.stop}}</style>
<div class="l"><div class="n">${logo.replace('#16324a', t.ink).replace('#12a06a', t.go)}MimicProof</div><h1><b>Green</b> means it works.<br><b>Red</b> tells you why.</h1><p>UI testing for the web today, Android and iPhone next</p></div>${route(t)}`;

const G = '#4ade9f', R = '#ff8a80', D = '#8ba3b1', W = '#e8f0f2';
/** Colors real output. `strong`: the words to point at. Paste the output as it is; do not shorten a line. */
const paint = (raw: string, ...strong: string[]) => strong.reduce((t, w) => t.replace(w, `<b>${w}</b>`), raw.replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/^  (PASS|FAIL)/gm, (_, w) => `  <i style="color:${w === 'PASS' ? G : R}">${w}</i>`).replace(/\(\d+ms\)$/gm, '<u>$&</u>').replace(/^\$ .*/m, '<s>$&</s>'));
const PASS = paint(String.raw`$ node src/cli.ts test examples/flows/order.yaml --platform web

[web] A customer can order a banana
  PASS  Open the app (772ms)
  PASS  Type into Email ← test@example.com (115ms)
  PASS  Type into Password ← (hidden value) (118ms)
  PASS  Tap Log in (50ms)
  PASS  Check Products: visible (8ms)
  PASS  Tap Banana (85ms)
  PASS  Check price: text "$4.50" (2ms)
  PASS  Tap Order (17ms)
  PASS  Type into Recipient ← Alex Kim (21ms)
  PASS  Type into Address ← 1 Main Street (20ms)
  PASS  Tap Leave at the door (21ms)
  PASS  Check checkbox Leave at the door: checked (495ms)
  PASS  Tap Pay (33ms)
  PASS  Check Your order is complete: visible (2ms)

1 test: 1 passed, 0 failed
Report: mimicproof-report\1225-1654.html`);
// The two failures start at the step that failed. The README says so.
const FAIL = paint(String.raw`  FAIL  Tap Pay (10016ms)

    Tap text="Pay": the element is not on the screen. Looking for: text="Pay"
      Similar elements:
        - button name="Pay later" (420,410 440x51)
      Waited 10.0s (the element is not on the screen 10.0s)
    This step is in examples\flows\order.yaml:14

  Screenshot: .mimicproof\A-customer-can-order-a-banana-web.png

1 test: 0 passed, 1 failed
Report: mimicproof-report\1225-1654-2.html`, 'the element is not on the screen.', 'name="Pay later"');
const VEIL = paint(String.raw`  FAIL  Type into Recipient (10008ms)

    Type into field "Recipient": another element is in the way. textbox id="recipient" name="Recipient" (420,83 440x44)
      In the way: "Loading" <div id="veil">
      Waited 10.0s (another element is in the way 10.0s)
    This step is in examples\flows\order.yaml:10

  Screenshot: .mimicproof\A-customer-can-order-a-banana-web.png

1 test: 0 passed, 1 failed
Report: mimicproof-report\1225-1654-3.html`, 'another element is in the way.', '"Loading"');
const term = (title: string, color: string, text: string) => `<section><header><em style="background:${color}"></em>${title}</header><pre>${text}</pre></section>`;
const runs = `<style>${FACES}*{box-sizing:border-box;margin:0}html{background:transparent}body{width:1280px;font-family:P;display:flex;gap:20px;align-items:stretch}div{flex:1;display:flex;flex-direction:column;gap:20px}section{flex:1;background:#0f1d28;border-radius:14px;overflow:hidden;color:${W};border:1px solid #294152}body>section{flex:0 0 600px}div section{flex:1 0 auto}header{display:flex;align-items:center;gap:10px;padding:14px 20px;font-size:17px;font-weight:700;border-bottom:1px solid #20364a}em{width:12px;height:12px;border-radius:50%}pre{font:500 14.5px/1.72 J,P;padding:16px 20px 20px;white-space:pre-wrap}i{font-style:normal;font-weight:700}u,s{text-decoration:none;color:${D}}b{color:#ffd48a;font-weight:700}</style>${term('The app works', G, PASS)}<div>${term('The Pay button turned into "Pay later"', R, FAIL)}${term('The loading screen never goes away', R, VEIL)}</div>`;

const browser = await chromium.launch({ channel: 'chrome' });
const shoot = async (name: string, html: string, height: number) => {
  const page = await browser.newPage({ viewport: { width: 1280, height }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><meta charset="utf-8"><body>${html}</body>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: join(here, name), omitBackground: true, fullPage: true });
  await page.close();
};
await shoot('hero-light.png', hero(THEMES.light), 400);
await shoot('hero-dark.png', hero(THEMES.dark), 400);
await shoot('runs.png', runs, 200);
const report = await browser.newPage({ viewport: { width: 1100, height: 776 }, deviceScaleFactor: 2, colorScheme: 'light' });
await report.goto(pathToFileURL(resolve(process.argv[3]!)).href);
await report.screenshot({ path: join(here, 'report.png') });
await browser.close();
