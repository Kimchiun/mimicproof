// Records everything the homepage shows about real runs. Usage: node site/tools/record.ts
// Writes runs.js (what the tool printed) and shots/ (what the screen showed). Never edit those by hand.
// The words come from src/cli.ts itself. The pictures come from walking through the same steps in the same browser at the same size.
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, type Locator, type Page } from 'playwright';
import { CONFIG_FILE, TOOL } from '../../src/brand.ts';
import { forPeople } from '../../tests/people.ts';

const SITE = join(import.meta.dirname, '..'), REPO = join(SITE, '..'), SHOTS = join(SITE, 'shots');
const BUGS = ['login-noop', 'login-reject', 'list-empty', 'list-missing', 'price-wrong', 'order-disabled', 'pay-missing', 'pay-later', 'veil-stuck', 'crash'];
const SLOW = 'delay: 1600, anim: 400';

/* The shop, and small pages in its style for what it has no switch for */
const SHOP = await readFile(join(REPO, 'examples/shop-web/index.html'), 'utf8'), STYLE = SHOP.match(/<style>[\s\S]*?<\/style>/)![0], PHOTO = JSON.parse(SHOP.match(/^const PHOTO = (.*);$/m)![1]!) as Record<string, string>;
const item = (id: string, inside: string) => `<div class="line"><img src="${PHOTO[id]}" alt="">${inside}</div>`;
const DONE = '<h1>Your order is complete</h1>', BANANA = item('banana', '<p><b>Banana, $4.50</b></p>'), REMOVE = '<button class="main">Remove</button>', PAGES: Record<string, string> = {
  seen: `${DONE}${BANANA}`,
  transparent: `<div style="opacity:0">${DONE}</div>${BANANA}`,
  cut: `<div style="height:0;overflow:hidden">${DONE}</div>${BANANA}`,
  covered: `${DONE}${BANANA}<div class="veil">Loading</div>`,
  cart: `<h1>Cart</h1>${item('apple', `<p><b>Apple</b></p>${REMOVE}`)}${item('banana', `<p><b>Banana</b></p>${REMOVE}`)}`,
};
const EXTRA = '<style>main{position:relative;min-height:0;height:160px}main:has(button){height:252px}.line .main{padding:8px 14px;font-size:16px}.veil{position:absolute;inset:0;background:#3a3b3e;color:#fff;display:grid;place-items:center;font-size:20px;font-weight:700}</style>';
const serve = async (body: (query: URLSearchParams) => string | undefined) => {
  const server = http.createServer((req, res) => { const at = new URL(req.url ?? '/', 'http://x'), html = at.pathname === '/' ? body(at.searchParams) : undefined; res.writeHead(html ? 200 : at.pathname === '/favicon.ico' ? 204 : 404, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(html); });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  return { url: `http://127.0.0.1:${(server.address() as { port: number }).port}/`, close: () => { server.closeAllConnections(); server.close(); } };
};
const shop = await serve(() => SHOP), extra = await serve((q) => { const body = PAGES[q.get('case') ?? '']; return body && `<!doctype html><html lang="en"><meta charset="utf-8"><title>Example</title>${STYLE}${EXTRA}<main>${body}</main></html>`; });

/** The report of the run in which the Pay button has another name */
let report = '';
/** Runs the real command line in a folder of its own, and returns what it printed. An AI tool may be recording this. The tool would leave out the text of the screen then, and this page shows what people get. */
async function run(files: Record<string, string>, ...args: string[]): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), `${TOOL}-site-`));
  try {
    await writeFile(join(dir, CONFIG_FILE), `apps:\n  shop:\n    web:\n      url: ${shop.url}\n  extra:\n    web:\n      url: ${extra.url}\n`);
    for (const [name, body] of Object.entries(files)) await writeFile(join(dir, name), body);
    const out = await new Promise<string>((ok) => execFile(process.execPath, [join(REPO, 'src/cli.ts'), ...args, '--platform', 'web', '--lang', 'en'], { cwd: dir, env: { ...forPeople(), SHOP_PASSWORD: 'shop-pass-1' } as NodeJS.ProcessEnv }, (_e, out, err) => ok((out + err).trim().replace(/\r/g, ''))));
    if (files['order.yaml']?.includes('bug: pay-later')) report = await readFile(join(dir, out.match(/^Report: (.*)$/m)![1]!), 'utf8');
    return out;
  } finally { await rm(dir, { recursive: true, force: true }); }
}

const login = await readFile(join(REPO, 'examples/flows/login.yaml'), 'utf8'), order = await readFile(join(REPO, 'examples/flows/order.yaml'), 'utf8');
const withParams = (p: string) => order.replace('{ reset: true }', `{ reset: true, params: { ${p} } }`);
const orderRun = (p?: string) => run({ 'login.yaml': login, 'order.yaml': p ? withParams(p) : order }, 'test', 'order.yaml');
const extraRun = (name: string, step: string) => run({ 'x.yaml': `name: ${name}\napp: extra\nsteps:\n  - open: { params: { case: ${name} } }\n  - ${step}\n` }, 'test', 'x.yaml');

async function pool<T>(size: number, items: T[], work: (item: T) => Promise<void>): Promise<void> {
  const rest = [...items];
  await Promise.all(Array.from({ length: size }, async (_, i) => { await new Promise((ok) => setTimeout(ok, i * 1200)); for (let item; (item = rest.shift()) !== undefined;) await work(item); }));
}

// The runs whose times are shown go one at a time, so they do not slow each other down.
const printed: Record<string, string> = { ok: await orderRun(), slow: await orderRun(SLOW) };
const jobs: [string, () => Promise<string>][] = [...BUGS.map((b): [string, () => Promise<string>] => [b, () => orderRun(`bug: ${b}`)]),
  ...['seen', 'transparent', 'cut', 'covered'].map((c): [string, () => Promise<string>] => [c, () => extraRun(c, 'expect: { visible: Your order is complete }')]), ['cart', () => extraRun('cart', 'tap: Remove')], ['look', () => run({}, 'look', 'shop')]];
const recording = pool(3, jobs, async ([name, go]) => { printed[name] = await go(); }); // most of this is waiting for the 10 second limit, so the pictures are taken meanwhile

/* ---- Pictures ---- */
await rm(SHOTS, { recursive: true, force: true }); await mkdir(SHOTS);
const browser = await chromium.launch({ channel: 'chrome' }), paint = await browser.newPage();
type Shot = { shot: string; ring?: number[] };
const pretty = (n: number) => Math.round(n * 1000) / 10;
/** Saves the middle column of the page, and where the element is, in percent of the picture. */
async function shoot(page: Page, height: number, at?: Locator, called?: string, clip = { x: 400, y: 0, width: 480, height }): Promise<Shot> {
  const png = await page.screenshot({ clip, caret: 'initial' });
  const name = `${called ?? createHash('sha256').update(png).digest('hex').slice(0, 10)}.webp`; // index.html uses the ones with a name of their own
  const webp = await paint.evaluate(async (src) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; c.getContext('2d')!.drawImage(i, 0, 0); return c.toDataURL('image/webp', 0.92).split(',')[1]!; }, `data:image/png;base64,${png.toString('base64')}`);
  await writeFile(join(SHOTS, name), Buffer.from(webp, 'base64'));
  const b = at && await at.count() ? await at.first().boundingBox() : null;
  return { shot: name, ...(b && { ring: [pretty((b.x - clip.x) / clip.width), pretty(b.y / height), pretty(b.width / clip.width), pretty(b.height / height)] }) };
}
const open = async (url: string) => { const p = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2 }); await p.goto(url); return p; };

/** The step of order.yaml each bug stops at, counted from 1. Checked against the real run below. */
const STOPS: Record<string, number> = { 'login-noop': 3, 'login-reject': 3, 'list-empty': 4, 'list-missing': 4, 'price-wrong': 5, 'order-disabled': 6, 'pay-missing': 11, 'pay-later': 11, 'veil-stuck': 7, crash: 12 };

/** One entry for each step of order.yaml: what to do, and the element it is about */
async function walk(bug: string): Promise<Shot[]> {
  const p = await open(`${shop.url}${bug ? `?bug=${bug}` : ''}`), H = 560, out: Shot[] = [];
  const id = (s: string) => p.locator(`#${s}`), said = (s: string) => p.getByText(s, { exact: true });
  const steps: [(() => Promise<unknown>) | undefined, (Locator | undefined)?][] = [
    [undefined],
    [async () => { await id('email').fill('test@example.com'); await id('password').fill('shop-pass-1'); }, id('login')],
    [() => id('login').click(), bug === 'login-reject' ? id('login_error') : said('Products')],
    [undefined, id('product_banana')],
    [() => id('product_banana').click(), id('price')],
    [undefined, id('order')],
    [async () => { await id('order').click(); if (bug !== 'veil-stuck') await id('recipient').fill('Alex Kim'); }, id('recipient')],
    [() => id('address').fill('1 Main Street'), id('address')],
    [() => id('leave_at_door').check(), said('Leave at the door')],
    [undefined, id('leave_at_door')],
    [undefined, bug === 'pay-later' ? said('Pay later') : id('pay')],
    [() => id('pay').click(), id('done')],
  ];
  for (const [act, at] of steps.slice(0, STOPS[bug] ?? steps.length)) { await act?.(); out.push(await shoot(p, H, at, !bug && out.length === steps.length - 1 ? 'done' : undefined)); }
  await p.close();
  return out;
}

/* ---- Put together ---- */
// login.yaml is one line of order.yaml and three lines of output.
const lines = (out: string) => { const all = [...out.matchAll(/^ {2}(PASS|FAIL) {2}(.*) \((\d+)ms\)$/gm)].map((m) => ({ ok: m[1] === 'PASS', title: m[2]!, ms: Number(m[3]) })); return all; };
const stopsOf = (out: string) => { const all = lines(out), [first, a, b, c, ...rest] = all; return [first!, { ok: true, title: 'Log in', ms: a!.ms + b!.ms + c!.ms }, ...rest]; };
const walked: Record<string, Shot[]> = {}, pictures: Record<string, string> = {};
await pool(3, ['ok', ...BUGS], async (name) => { walked[name] = await walk(name === 'ok' ? '' : name); });
for (const c of ['seen', 'transparent', 'cut', 'covered', 'cart']) { const p = await open(`${extra.url}?case=${c}`); pictures[c] = (await shoot(p, c === 'cart' ? 252 : 160, undefined, c)).shot; await p.close(); }
await recording;
// The report as people open it, on a computer and on a phone. The page cuts it where the list of steps begins.
for (const [name, width] of [['report', 1100], ['report-narrow', 430]] as const) {
  const p = await browser.newPage({ viewport: { width, height: 1400 }, deviceScaleFactor: 2 }); await p.setContent(report);
  const height = Math.round((await p.getByRole('heading', { name: 'Steps', exact: true }).first().boundingBox())!.y) - 16;
  await shoot(p, height, undefined, name, { x: 0, y: 0, width, height }); await p.close(); console.log(`${name}.webp is ${width}x${height}`);
}
const runs: Record<string, unknown> = {};
for (const name of ['ok', ...BUGS]) {
  const out = printed[name]!, stops = stopsOf(out), shots = walked[name]!;
  if (shots.length !== stops.length) throw new Error(`${name}: stopped at step ${stops.length}, but the pictures end at ${shots.length}. Fix STOPS`);
  const why = out.match(/ms\)\n\n([\s\S]*?)\n\n/)?.[1]!.replace(/^ {4}/gm, '');
  runs[name] = { out, ...(why && { why }), stops: stops.map((s, i) => ({ ms: s.ms, title: s.title, ...shots[i] })) };
}
const chrome = browser.version().split('.')[0];
await browser.close(); shop.close(); extra.close();
const others = Object.fromEntries(Object.entries(printed).filter(([k]) => !(k in runs)).map(([k, out]) => [k, { out, ...(pictures[k] && { shot: pictures[k] }) }]));
await writeFile(join(SITE, 'runs.js'), `// Written by tools/record.ts from real runs. Do not edit.\nwindow.MIMICPROOF_RUNS = ${JSON.stringify({ recorded: new Date().toLocaleDateString('sv'), chrome, runs, others }, null, 1)};\n`);
console.log(`Recorded ${Object.keys(printed).length} runs and ${(await readdir(SHOTS)).length} pictures with Chrome ${chrome}`);
for (const [k, out] of Object.entries(printed)) console.log(k.padEnd(16), out.match(/^\d+ tests?: .*$/m)?.[0] ?? `${out.split('\n').length} lines`);
