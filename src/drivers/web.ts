import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import type { Socket } from 'node:net';
import { installTimers } from './timers.ts';
import { chromium, errors, type Browser, type BrowserContext, type CDPSession, type Dialog, type Page, type Request } from 'playwright';
import { EnvironmentError, OpenFailure, UsageError } from '../core/errors.ts';
import type { Drawn, AppTarget, Asks, Call, DeviceEvent, Driver, Hearing, Input, Inspection, OpenOptions, Option, Outcome, Point, Reception, Rect, Roll, Snapshot, Told } from '../core/types.ts';
import { REFUSED } from '../core/traffic.ts';
import { compareTyped } from '../core/typed.ts';
import { say } from '../i18n/index.ts';
import { differs, floods, picture, responds, type Picture } from './png.ts';
import { worded } from './told.ts';
import { installPageAgent, unpack, type Page as Read, type PageAgent, type TextPlace } from './web-page.ts';

const KEY = '__uiTestAgent';
/** Requests needed to build the screen. Images and analytics signals are not waited for. */
const NEEDED = new Set(['fetch', 'xhr', 'script', 'document']);
/** The ones among them that are done once they have arrived: files for the screen and new pages. The requests those send are counted on their own. */
const FILES = new Set(['script', 'document']);
const PARTS = new Set(['image', 'stylesheet', 'font']);
/** What an app does with a picture comes right after it has arrived. */
const LATE_MS = 100;
/** The longest wait for an element to appear after the mouse is over it. */
const APPEAR_MS = 500;
/** Errors that mean the server could not be reached. Anything else is treated as a problem of the app after the server answered. */
const UNREACHED = /REFUSED|NAME_|DISCONNECTED|UNREACHABLE|TIMED_OUT|NETWORK|PROXY|TUNNEL|CERT|SSL|ADDRESS|UNSAFE_PORT/;
/** How long to wait to see whether the page froze in the test before. */
const ALIVE_MS = 2_000;
/** When all the time went into waiting for a request that never ends, how long to look whether the screen has settled. Without it, a screen that changed once in the meantime would look like one that never stops changing. */
const LAST_LOOK_MS = 100;
/** The most elements to ask one by one whether they have a closed shadow root. */
const MANY = 100;
const KEYS = { enter: 'Enter', tab: 'Tab', escape: 'Escape' } as const;

/** An element as described by the browser. */
interface Node { backendNodeId: number; children?: Node[]; shadowRoots?: Node[]; shadowRootType?: string }

export interface WebOptions { headed?: boolean; channel?: string; viewport?: { width: number; height: number } }

/** A browser starts within a few seconds, even on a busy computer. On a Mac, one in thousands hangs while it starts, and the next one is fine. */
const START_MS = 30_000;
/** If no browser is set, uses the Chromium made for Playwright, or the installed Chrome if that is missing. again: the first one did not start. */
export async function launchBrowser({ headed, channel }: WebOptions): Promise<{ browser: Browser; name: string; again: boolean }> {
  const use = channel ?? (existsSync(chromium.executablePath()) ? undefined : 'chrome');
  const start = () => chromium.launch({ headless: !headed, channel: use, timeout: START_MS }), late = (e: unknown) => e instanceof errors.TimeoutError;
  let again = false;
  const browser = await start().catch((e) => { if (!late(e)) throw e; again = true; return start(); }).catch((e) => { throw late(e) ? new EnvironmentError(say().driver.noStart) : e; });
  // The browser works without it, too.
  await endsWithUs(browser).catch(() => undefined);
  return { browser, name: use ?? 'chromium', again };
}
/** What to do if launchBrowser() has failed. */
export const withoutBrowser = (e: unknown): string => (e instanceof EnvironmentError ? e.message : say().doctor.installBrowser);
/**
 * If this program is killed, it can no longer close its browser. On a Mac, a browser with an open page then stays for good.
 * So a small shell waits for the end of its input, which comes when this program is gone in any way, and closes the browser.
 */
async function endsWithUs(browser: Browser): Promise<void> {
  if (process.platform === 'win32') return;
  const tools = await browser.newBrowserCDPSession(), { processInfo } = await tools.send('SystemInfo.getProcessInfo'), pid = processInfo.find((p) => p.type === 'browser')?.id;
  await tools.detach();
  if (!pid) return;
  const shell = spawn('/bin/sh', ['-c', 'read line || kill "$1"', 'sh', String(pid)], { stdio: ['pipe', 'ignore', 'ignore'], detached: true }), input = shell.stdin as Socket;
  shell.on('error', () => undefined).unref();
  input.on('error', () => undefined).unref();
  // Closed in the normal way. The number of the process may belong to another program by now.
  browser.on('disconnected', () => { input.end('\n'); });
}

/** Groups the ones that are more than near pixels apart. If they are closer, a change to the text next to it shows up in the picture of this one. */
function apart<T extends { at: Rect }>(all: T[], near: number): T[][] {
  const groups: T[][] = [];
  const touches = (a: Rect, b: Rect) => a.x < b.x + b.width + near && b.x < a.x + a.width + near && a.y < b.y + b.height + near && b.y < a.y + a.height + near;
  for (const one of all) { const g = groups.find((g) => !g.some((o) => touches(o.at, one.at))); if (g) g.push(one); else groups.push([one]); }
  return groups;
}

export class WebDriver implements Driver {
  readonly platform = 'web';
  private readonly options: WebOptions;
  private browser?: Browser;
  private context?: BrowserContext;
  private page?: Page;
  private tools?: CDPSession;
  private readonly log: DeviceEvent[] = [];
  /** Requests that started after the last action and are not done yet. */
  private readonly pending = new Set<Request>();
  private idle?: () => void;
  /** How many answers there were that bring a new page. */
  private pages = 0;
  /** Requests sent since the app was opened, with when they were noticed and when they were answered. */
  private readonly sent = new Map<Request, { at: number; done?: number; begun?: number; /** The answer comes bit by bit. */ stream?: boolean; ended?: number }>();
  /** Pictures, styles, and the requests of other frames. The screen does not wait for them, but an app may go on only once it has them. */
  private readonly parts = new Map<Request, { at: number; ended?: number }>();

  private question?: { window: Dialog; words: string };
  private readonly hearers = new Set<(words: string) => void>();
  readonly asks: Asks = {
    open: () => this.question?.words,
    watch: (heard) => { this.hearers.add(heard); return () => this.hearers.delete(heard); },
    answer: async (yes) => {
      const window = this.question?.window;
      this.question = undefined;
      // The page may be gone by now, and the window with it.
      await (yes ? window?.accept(window.type() === 'prompt' ? window.defaultValue() : undefined) : window?.dismiss())?.catch(() => undefined);
    },
  };

  constructor(options: WebOptions = {}) { this.options = options; }

  async open(app: AppTarget, { reset, params }: OpenOptions): Promise<void> {
    if (!app.web) throw new UsageError(say().driver.noSettings('web'));
    const started = !this.browser;
    if (!this.browser) {
      const { browser, again } = await launchBrowser(this.options);
      this.browser = browser;
      if (again) this.log.push({ at: Date.now(), source: 'app', level: 'info', message: say().driver.startedAgain });
    }
    let keep: Awaited<ReturnType<BrowserContext['cookies']>> = [];
    if (!reset && this.page && !await this.alive()) {
      keep = await this.context!.cookies();
      this.log.push({ at: Date.now(), source: 'app', level: 'info', message: say().driver.reopened });
    }
    if (reset || (this.page && !this.responds)) { await this.context?.close(); this.context = this.question = undefined; }
    if (!this.context) {
      this.context = await this.browser.newContext({ viewport: this.options.viewport ?? { width: 1280, height: 800 } });
      this.responds = true;
      if (keep.length) await this.context.addCookies(keep);
      await this.context.addInitScript(`(${installPageAgent.toString()})(${JSON.stringify(KEY)}, ${compareTyped.toString()})`);
      await this.context.addInitScript(`(${installTimers.toString()})('__uiTestTimers')`);
      this.page = await this.context.newPage();
      this.tools = undefined;
      // On a busy computer, a browser that has just started may take seconds to draw its first picture. That time belongs to opening, not to the first step.
      if (started) await this.page.evaluate(() => new Promise<void>((r) => { requestAnimationFrame(() => r()); }));
      this.listen(this.page);
      const early: DeviceEvent[] = [], opened = (url: string) => { const e: DeviceEvent = { at: Date.now(), source: 'app', level: 'info', message: say().driver.newWindow(bare(url || 'about:blank')), window: 'open' }; this.log.push(e); return e; };
      // Chrome tells of a new window at once, but not if a frame of another site has opened it. Playwright tells of every window, but only after its server has answered.
      const chrome = await this.context.newCDPSession(this.page);
      chrome.on('Page.windowOpen', ({ url }) => { early.push(opened(url)); });
      await chrome.send('Page.enable');
      this.context.on('page', (p) => {
        if (p === this.page) return;
        const e = early.shift() ?? opened(p.url());
        // A link to a file may open a window that closes again as the download begins.
        p.once('close', () => { e.window = 'closed'; });
      });
    }
    this.pending.clear();
    this.sent.clear();
    this.parts.clear();
    const url = new URL(app.web.url);
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    let answered = false;
    const hear = (r: { request(): Request }) => { answered ||= r.request().isNavigationRequest(); };
    this.page!.on('response', hear);
    try { await this.page!.goto(url.href, { waitUntil: 'domcontentloaded' }); }
    catch (e) {
      const code = String(e).match(/net::(ERR_\w+)/)?.[1], m = say().driver;
      if (!code && !/Timeout/.test(String(e))) throw e;
      if (code ? !UNREACHED.test(code) : answered) throw new OpenFailure(m.notOpened(!code ? m.frozeOpening : /REDIRECT/.test(code) ? m.redirects : /EMPTY|RESET|CLOSED/.test(code) ? m.hungUp : m.noPage, bare(url.href), code ?? ''));
      throw new EnvironmentError(m.unreachable(bare(url.href), code ?? ''));
    } finally { this.page!.off('response', hear); }
  }

  /** A browser tab whose page is frozen does not answer even when it is opened again. */
  private async alive(): Promise<boolean> {
    let timer: NodeJS.Timeout;
    const late = new Promise<boolean>((r) => { timer = setTimeout(() => r(false), ALIVE_MS); });
    this.responds = await Promise.race([this.page!.evaluate(() => true).catch(() => true), late]);
    clearTimeout(timer!);
    return this.responds;
  }
  private responds = true;

  async close(): Promise<void> { await this.browser?.close(); this.browser = undefined; this.context = undefined; this.page = undefined; }

  async snapshot(settleMs = 0, spare = 0): Promise<Snapshot> {
    const deadline = performance.now() + settleMs;
    /** The number of the screen that was seen settled. Even if all the time went into waiting for an answer, it is still settled if it has not changed since. */
    let unfinished: string[] | undefined, still: number | undefined, last = 0;
    for (;;) {
      const { pages } = this;
      let s = JSON.parse(await this.agent('read', Math.max(last, deadline - performance.now()), spare)) as Read;
      if (await this.openSlots(s.slots)) s = { ...JSON.parse(await this.agent('read', 0, spare)) as Read, settled: s.settled, calm: s.calm };
      if (s.settled) still = s.revision;
      const left = deadline - performance.now();
      // The next page has come while this one was read. So this is the old one, although nothing is left to wait for.
      if (settleMs && !this.pending.size && this.pages !== pages && (left > 0 || !last)) { still = undefined; last = LAST_LOOK_MS; continue; }
      if (settleMs && this.pending.size && (s.settled || s.calm) && left > 0) { await this.answered(left); last = LAST_LOOK_MS; continue; }
      if (settleMs && this.pending.size) {
        unfinished = [...new Set([...this.pending].map((r) => bare(r.url())))];
        this.pending.clear();
      }
      return { revision: s.revision, settled: s.settled || still === s.revision, calm: s.calm, blank: s.blank, viewport: { x: 0, y: 0, width: s.width, height: s.height }, page: { address: s.address, born: s.born }, nodes: s.nodes.map((n) => unpack(n, s.kinds)), unseen: s.unseen, unfinished };
    }
  }

  private answered(ms: number): Promise<void> {
    return new Promise((resolve) => { const t = setTimeout(resolve, ms); this.idle = () => { clearTimeout(t); resolve(); }; });
  }

  async waitForChange(since: number, timeoutMs: number): Promise<'changed' | 'timeout'> {
    try {
      const changed = await this.live.evaluate(({ key, since, timeoutMs }) => (window as unknown as Record<string, PageAgent>)[key]!.waitForChange(since, timeoutMs), { key: KEY, since, timeoutMs });
      return changed ? 'changed' : 'timeout';
    } catch (e) {
      if (isNavigation(e)) return 'changed';
      throw e;
    }
  }

  lineAt(node: string, line: string): Promise<Point | undefined> { return this.agent('lineAt', node, line); }

  async press(node: string, at: Point, holdMs: number, exact = false): Promise<Reception> {
    this.pending.clear();
    let { at: spot, faint, ...aimed } = await this.agent('aim', node, at, exact);
    if (spot && faint) {
      // This button only appears when the mouse is over it. Point at it first, like a person, and do not tap if it does not appear.
      await this.live.mouse.move(spot.x, spot.y);
      if (!await this.agent('appears', node, APPEAR_MS)) { await this.agent('release'); return { ...worded<Reception>({ kind: 'blocked', cause: 'transparent' }), unseen: true } as Reception; }
      ({ at: spot, ...aimed } = await this.agent('aim', node, at, exact));
    }
    if (!spot) return worded<Reception>(aimed);
    // Start waiting for the answer beforehand. Even if the click leaves the page, the answer comes before that.
    const verdict = this.live.evaluate((key) => (window as unknown as Record<string, PageAgent>)[key]!.verdict(), KEY)
      .catch((e): Told => { if (isNavigation(e)) return { kind: 'unknown', cause: 'leftPage' }; throw e; }).then((r) => worded<Reception>(r));
    verdict.catch(() => undefined);
    await this.live.mouse.click(spot.x, spot.y, { delay: holdMs });
    await this.agent('release');
    return verdict;
  }

  /** Only the browser knows who listens, and it only tells its developer tools. */
  async hears(node: string, at: Point): Promise<Hearing> {
    try {
      const { result } = await (await this.devtools()).send('Runtime.evaluate', { expression: `window[${JSON.stringify(KEY)}].hears(getEventListeners, ${JSON.stringify(node)}, ${JSON.stringify(at)})`, includeCommandLineAPI: true, returnByValue: true });
      if (result.value) return result.value as Hearing;
    } catch (e) { if (!isNavigation(e)) throw e; }
    return { by: 'maybe', calm: 0, page: '', visit: '' }; // The page has just moved on.
  }

  offers(node: string, open: boolean): Promise<Option[] | undefined> { return this.agent('offers', node, open); }

  async choose(node: string, at: Point, index: number, label: string): Promise<Reception> {
    this.pending.clear();
    // Choosing may open another page at once. Trying again there would only fail.
    try { return worded<Reception>(await this.live.evaluate(({ key, args }) => (window as unknown as Record<string, PageAgent>)[key]!.choose(...args), { key: KEY, args: [node, at, index, label] as Parameters<PageAgent['choose']> })); }
    catch (e) { if (!isNavigation(e)) throw e; return worded<Reception>({ kind: 'unknown', cause: 'leftPage' }); }
  }

  async inspect(nodes: string[], part: 'text' | 'any'): Promise<Inspection[]> {
    let found = await this.agent('inspect', nodes, part, false), learned = false;
    // An element that looks transparent may still have a cover in a closed shadow root. If it has one, let the page know and look again.
    for (;;) {
      let news = false;
      if (found.hosts) {
        const opened = await this.openClosed(found.hosts);
        if (opened === undefined) return nodes.map(() => ({ covered: 'unsure', by: say().engine.screenBusy, moving: true }));
        news = opened > 0;
      }
      // No picture can be taken outside the screen. Whether an image on top is see-through is known from the file the browser has fetched.
      if (!news && !learned && found.list.some((r) => r.far)) news = learned = await this.learnPictures();
      if (!news) break;
      found = await this.agent('inspect', nodes, part, true);
    }
    const answers: Inspection[] = found.list.map(({ at: _, ...ruled }) => ruled);
    const unsure = found.list.flatMap(({ covered, at }, i) => (covered === 'unsure' && at ? [{ i, id: nodes[i]!, at }] : [])), near = part === 'text' && unsure.length > 1 ? 4 + await this.agent('haze') : 4;
    // Texts that do not overlap share one picture. Elements that are hidden for the check may draw outside their box, as with shadows, so they are taken one at a time.
    for (const group of part === 'text' ? apart(unsure, near) : unsure.map((u) => [u])) for (const [k, r] of (await this.look(group, part)).entries()) {
      const { i } = group[k]!;
      if (r) answers[i] = r === 'moving' ? { ...answers[i]!, moving: true } : r;
    }
    return answers;
  }
  /** When the rules cannot tell, changes only the text for a moment and decides by whether the picture changes. No answer means that no picture could be taken. */
  private async look(shots: { id: string; at: Rect }[], part: 'text' | 'any' | '::before' | '::after'): Promise<(Inspection | 'moving' | undefined)[]> {
    const ids = shots.map((s) => s.id), l = Math.min(...shots.map((s) => s.at.x)), t = Math.min(...shots.map((s) => s.at.y));
    const clip = { x: l, y: t, width: Math.max(...shots.map((s) => s.at.x + s.at.width)) - l, height: Math.max(...shots.map((s) => s.at.y + s.at.height)) - t, scale: 1 };
    const shoot = async () => picture(Buffer.from((await (await this.devtools()).send('Page.captureScreenshot', { format: 'png', clip })).data, 'base64'), clip.width);
    const parts = shots.map(({ at }) => ({ ...at, x: at.x - l, y: at.y - t })), plain: Picture[] = [], tinted: Picture[] = [];
    const add = async (list: Picture[]) => { const p = await shoot(); if (p) list.push(p); return p !== undefined; };
    const tint = async () => { try { return await this.agent('tint', ids, part) && await add(tinted); } finally { await this.agent('untint'); } };
    if (!await add(plain) || !await tint() || !await add(plain)) return [];
    const verdicts: (Inspection | 'moving' | undefined)[] = [], still: number[] = [], stirred: number[] = [];
    for (const [i, at] of parts.entries()) (differs(plain[0]!, tinted[0]!, at) || differs(plain[0]!, plain[1]!, at) ? stirred : still).push(i);
    if (still.length && (part === '::before' || part === '::after')) for (const i of still) verdicts[i] = { covered: 'yes', by: await this.agent('above', shots[i]!.id, shots[i]!.at) ?? undefined };
    else if (still.length) {
      const again = () => this.agent('settle', still.map((i) => shots[i]!), part as 'text' | 'any');
      let found = await again();
      while (found.hosts && await this.openClosed(found.hosts) !== undefined) found = await again();
      for (const [k, r] of found.list.entries()) verdicts[still[k]!] = found.hosts ? 'moving' : r;
    }
    if (!stirred.length) return verdicts;
    // With a cover that changes color as a whole, two pictures may happen to be the same. If everything changed, the background too, take more.
    const moving = stirred.filter((i) => { const same = !differs(plain[0]!, plain[1]!, parts[i]!) && !floods(plain[0]!, tinted[0]!, parts[i]!); if (same) verdicts[i] = { covered: 'no' }; return !same; });
    if (!moving.length) return verdicts;
    // That place moves by itself. Take more, taking turns: if some points only differ when the text was changed, the text is visible. The order is mixed so that it does not fall in step with blinking.
    for (const next of 'TTATA') if (!await (next === 'A' ? add(plain) : tint())) return verdicts;
    for (const i of moving) verdicts[i] = responds(plain, tinted, parts[i]!) ? { covered: 'no' } : 'moving';
    return verdicts;
  }
  /** Hands over the content of images on top and tells whether anything new was handed over. It sends no request to the server and only takes out what has already arrived. */
  private async learnPictures(): Promise<boolean> {
    const urls = await this.agent('pictures'), tools = await this.devtools();
    if (!urls.length) return false;
    await tools.send('Page.enable');
    const { frameTree } = await tools.send('Page.getFrameTree');
    const got = await Promise.all(urls.map(async (url) => {
      const base64 = url.match(/^data:[^,]*;base64,(.*)$/s)?.[1] ?? '';
      // SVG files come as text. The page would have to load them again to turn them into an image, so they are not read.
      const file = url.startsWith('data:') ? base64 : await tools.send('Page.getResourceContent', { frameId: frameTree.frame.id, url }).then((r) => (r.base64Encoded && !/^(PHN2Z|PD94b)/.test(r.content) ? r.content : ''), () => '');
      if (!file && !url.startsWith('data:image/svg')) return false;
      await this.agent('learn', url, file);
      return true;
    }));
    return got.includes(true);
  }
  private async devtools(): Promise<CDPSession> {
    if (!this.tools) { this.tools = await this.context!.newCDPSession(this.live); await this.tools.send('DOM.enable'); }
    return this.tools;
  }
  /**
   * Text slotted into a closed shadow root can be cut off or hidden by a box inside it, but the page cannot know whether there is such a root. We let the browser count the slots in the whole document,
   * and if there are more than the page can see (known), we find out where they are and hand them to the agent. Counting takes less than 1ms even on a large screen. Returns true if a new one was found.
   * The text '<slot>' in scripts, and slots in iframes that run in the same process, are found too. Those of this document always come first, so after counting everything that can be seen in this document, it is enough to check whether the next one
   * belongs to this document. Those of an iframe cannot be handed to the agent.
   */
  private async openSlots(known: number): Promise<boolean> {
    // When an iframe is opened again, some of what was found disappears. On a busy computer that happens often, so count again instead of deciding that nothing was found.
    for (const end = performance.now() + RECOUNT_MS; ;) {
      let torn = false;
      const still = async <T>(asked: Promise<T>): Promise<T | undefined> => { try { return await asked; } catch (e) { if (!isNavigation(e) && !GONE.test(String(e))) throw e; torn = true; return undefined; } };
      const news = await still(this.countSlots(known, still));
      if (news || !torn || performance.now() > end) return news === true;
    }
  }
  private async countSlots(known: number, still: <T>(asked: Promise<T>) => Promise<T | undefined>): Promise<boolean> {
    const tools = await this.devtools(), search = () => tools.send('DOM.performSearch', { query: '<slot>' }), { resultCount, searchId } = await search();
    void tools.send('DOM.discardSearchResults', { searchId }).catch(() => undefined);
    if (resultCount <= known) return false;
    const seen = await this.agent('slotted');
    await tools.send('DOM.getDocument', { depth: 0 });
    const { resultCount: all, searchId: id } = await search();
    const take = async (from: number, to: number) => (await Promise.all((await tools.send('DOM.getSearchResults', { searchId: id, fromIndex: from, toIndex: to })).nodeIds.map((nodeId) => still(tools.send('DOM.resolveNode', { nodeId }))))).flatMap((r) => (r ? [{ objectId: r.object.objectId! }] : []));
    const ours = async (i: number) => { const [node] = await take(i, i + 1); return node !== undefined && (await still(tools.send('Runtime.callFunctionOn', { ...node, functionDeclaration: 'function(){return window===top}', returnByValue: true })))?.result.value === true; };
    let news = false;
    if (all > seen && await ours(seen)) {
      let low = await ours(all - 1) ? all : seen + 1;
      for (let high = all; low < high;) { const mid = (low + high) >> 1; if (await ours(mid)) low = mid + 1; else high = mid; }
      const agent = (await tools.send('Runtime.evaluate', { expression: `window[${JSON.stringify(KEY)}]` })).result.objectId!;
      news = (await tools.send('Runtime.callFunctionOn', { objectId: agent, functionDeclaration: 'function(...found){return this.unseal(found)}', arguments: await take(0, low), returnByValue: true })).result.value as boolean;
    }
    // Keep the browser from sending news every time an element that was handed over changes.
    await tools.send('DOM.disable'); await tools.send('DOM.enable');
    return news;
  }
  /**
   * If any of the suspected elements has a closed shadow root, hands it to the agent in the page so that its inside can be seen. We ask the browser directly instead of wrapping functions of the app.
   * Returns how many were handed over, or undefined if the screen changed in the meantime and we could not ask.
   */
  private async openClosed(suspects: number): Promise<number | undefined> {
    try {
      const tools = await this.devtools(), own = `window[${JSON.stringify(KEY)}]`, object = async (expression: string) => (await tools.send('Runtime.evaluate', { expression })).result.objectId!;
      const nodes: Node[] = [], walk = (n: Node) => { nodes.push(n); for (const c of [...n.children ?? [], ...n.shadowRoots ?? []]) walk(c); };
      // If there are many, getting the whole document at once is faster than asking one by one.
      if (suspects > MANY) walk((await tools.send('DOM.describeNode', { objectId: await object('document.documentElement'), depth: -1, pierce: true })).node);
      else {
        const { result: items } = await tools.send('Runtime.getProperties', { objectId: await object(`${own}.suspects()`), ownProperties: true });
        nodes.push(...await Promise.all(items.filter((p) => /^\d+$/.test(p.name)).map(async (p) => (await tools.send('DOM.describeNode', { objectId: p.value!.objectId!, depth: 0 })).node)));
      }
      const closed = nodes.flatMap((n) => n.shadowRoots ?? []).filter((s) => s.shadowRootType === 'closed');
      for (const { backendNodeId } of closed) {
        const { object: root } = await tools.send('DOM.resolveNode', { backendNodeId });
        await tools.send('Runtime.callFunctionOn', { objectId: root.objectId!, functionDeclaration: `function(){${own}.seal(this)}` });
      }
      await this.agent('seal');
      return closed.length;
    } catch (e) {
      if (isNavigation(e) || GONE.test(String(e))) return undefined;
      throw e;
    }
  }
  async rolls(): Promise<Roll[]> { return this.agent('rolls'); }
  async drawn(words: string): Promise<Drawn[]> {
    // If the screen moves while we ask where the texts are, ask again. If it keeps moving, take what we have.
    for (let tries = 1; ; tries++) {
      const count = await this.agent('written', words);
      if (!count) return [];
      const found = await this.agent('drawn', words, await this.placesOf(count), tries === 3);
      if (found) return found;
    }
  }
  /** Where the texts that the agent has just collected with written are drawn. The page itself cannot know that, but the browser does. */
  private async placesOf(count: number): Promise<(TextPlace | null)[]> {
    try {
      const tools = await this.devtools(), { result: { objectId } } = await tools.send('Runtime.evaluate', { expression: `window[${JSON.stringify(KEY)}].writers()` });
      const { result: items } = await tools.send('Runtime.getProperties', { objectId: objectId!, ownProperties: true });
      const hosts = await Promise.all(items.filter((p) => /^\d+$/.test(p.name)).map(async (p) => (await tools.send('DOM.describeNode', { objectId: p.value!.objectId!, depth: 0 })).node));
      const { documents, strings } = await tools.send('DOMSnapshot.captureSnapshot', { computedStyles: [] });
      const wanted = new Set(hosts.flatMap((h) => [h.backendNodeId, ...(h.pseudoElements ?? []).map((q) => q.backendNodeId)])), boxes = new Map<number, Rect>(), texts = new Map<number, { text: string; lines: TextPlace['lines'] }>();
      for (const { nodes, layout, textBoxes, scrollOffsetX = 0, scrollOffsetY = 0 } of documents) {
        const rect = (b: number[]): Rect => ({ x: b[0]! - scrollOffsetX, y: b[1]! - scrollOffsetY, width: b[2]!, height: b[3]! }), starts = new Map<number, { all: { lines: TextPlace['lines'] }; from: number }>();
        for (const [i, node] of layout.nodeIndex.entries()) {
          const id = nodes.backendNodeId![node]!;
          if (!wanted.has(id)) continue;
          const text = layout.text[i]! < 0 ? undefined : strings[layout.text[i]!]!;
          if (text === undefined) { if (!boxes.has(id)) boxes.set(id, rect(layout.bounds[i]!)); continue; }
          const all = texts.get(id) ?? { text: '', lines: [] };
          starts.set(i, { all, from: all.text.length });
          all.text += text;
          texts.set(id, all);
        }
        for (const [k, i] of textBoxes.layoutIndex.entries()) { const t = starts.get(i); if (t) t.all.lines.push({ from: t.from + textBoxes.start[k]!, to: t.from + textBoxes.start[k]! + textBoxes.length[k]!, at: rect(textBoxes.bounds[k]!) }); }
      }
      return hosts.flatMap((h) => ['before', 'after'].map((which): TextPlace | null => {
        const id = h.pseudoElements?.find((q) => q.pseudoType === which)?.backendNodeId, text = id === undefined ? undefined : texts.get(id), box = id === undefined ? undefined : boxes.get(id);
        return text ? { ...text, box, host: boxes.get(h.backendNodeId) } : null;
      }));
    } catch (e) { if (!isNavigation(e) && !GONE.test(String(e))) throw e; return Array.from({ length: 2 * count }, () => null); }
  }
  async inspectDrawn(text: Drawn): Promise<Inspection> {
    const unknown = { covered: 'unsure', by: say().engine.drawnLoose } as const;
    if (!text.at) return unknown;
    const at = await this.agent('onScreen', text);
    // It takes scrolling to see it, so no picture shows it. Look at the element it belongs to.
    if (!at) { const [r] = await this.inspect([text.host], text.as === 'beside' ? 'text' : 'any'); return { ...r!, host: true }; }
    const [r] = await this.look([{ id: text.host, at }], text.before ? '::before' : '::after');
    if (r === 'moving' || !r) return { ...unknown, moving: r === 'moving' || undefined };
    if (r.covered !== 'yes') return r;
    // If the text has moved in the meantime, the pictures show another place.
    const again = (await this.drawn(text.text)).find((t) => t.host === text.host && t.before === text.before)?.at;
    return again && Math.abs(again.x - text.at.x) + Math.abs(again.y - text.at.y) <= 1 ? r : { ...unknown, moving: true };
  }
  async swallowed(): Promise<string | undefined> { return await this.agent('swallowed') ?? undefined; }
  async reveal(node: string): Promise<void> { await this.agent('reveal', node); }

  async perform(input: Input): Promise<Outcome> {
    this.pending.clear();
    const { mouse, keyboard } = this.live;
    switch (input.kind) {
      case 'text': return worded<Outcome>(await this.agent('write', input.node, input.text));
      case 'clear': return worded<Outcome>(await this.agent('write', input.node, ''));
      case 'key':
        if (input.key === 'back') await this.live.goBack({ waitUntil: 'domcontentloaded' }); else await keyboard.press(KEYS[input.key]);
        break;
      case 'swipe':
        await mouse.move(input.from.x, input.from.y);
        await mouse.wheel(input.from.x - input.to.x, input.from.y - input.to.y);
    }
    return { kind: 'yes' };
  }

  async screenshot(mask: string[]): Promise<Uint8Array> {
    try {
      if (!await this.agent('cover', mask)) throw new Error(say().driver.notHidden);
      const png = await this.live.screenshot({ animations: 'allow', caret: 'initial' });
      if (!await this.agent('covered')) throw new Error(say().driver.exposed);
      return png;
    } finally { await this.agent('uncover'); }
  }

  events(): DeviceEvent[] { return this.log; }
  opened(): boolean { return this.reached; }
  private reached = false;
  calls(): Call[] {
    // The signal may arrive late, so use the time noted by the browser if there is one.
    return [...this.sent].map(([r, { at, done, begun }]) => ({ to: `${r.method()} ${bare(r.url())}`, at: r.timing().startTime > 0 ? r.timing().startTime : at, done, begun, file: r.method() === 'GET' && FILES.has(r.resourceType()), values: () => valuesOf(r), asks: () => onlyAsks(r.postData()) })).sort((a, b) => a.at - b.at);
  }

  async timers(since: number, heard: number): Promise<{ due: number[]; last: number; streams: number; jobs: number; loops: number }> {
    const all = await Promise.all(this.live.frames().map((f) => f.evaluate(([a, b]) => (window as any).__uiTestTimers?.ask(a, b) ?? null, [since, heard]).catch(() => null)));
    // A frame that does not answer may be moving on, and one that runs no scripts sets no timers. Ask again until the time is up.
    if (all.includes(null)) return { due: [], last: Date.now(), streams: 0, jobs: 0, loops: 0 };
    const streams = [...this.sent.values()].filter((c) => c.stream), now = Date.now();
    return {
      due: all.flatMap((a) => a.due), last: Math.max(...all.map((a) => a.last), ...streams.map((c) => c.ended ?? 0)), streams: all.reduce((n, a) => n + a.streams, 0) + streams.filter((c) => c.ended === undefined).length,
      jobs: all.reduce((n, a) => n + a.jobs, 0) + [...this.parts.values()].filter((p) => p.at >= since && !(p.ended !== undefined && now - p.ended >= LATE_MS)).length,
      loops: all.reduce((n, a) => n + a.loops, 0),
    };
  }

  private get live(): Page { if (!this.page) throw new UsageError(say().driver.openFirst); return this.page; }

  /** If the page moves on and its context is gone, runs it again in the new document. */
  private async agent<K extends keyof PageAgent>(method: K, ...args: Parameters<PageAgent[K]>): Promise<Awaited<ReturnType<PageAgent[K]>>> {
    for (;;) {
      try { return await this.live.evaluate(({ key, method, args }) => (window as unknown as Record<string, Record<string, (...a: unknown[]) => unknown>>)[key]![method]!(...args), { key: KEY, method: method as string, args: args as unknown[] }) as Awaited<ReturnType<PageAgent[K]>>; }
      catch (e) { if (!isNavigation(e)) throw e; await this.live.waitForLoadState('domcontentloaded'); }
    }
  }

  private listen(page: Page): void {
    const add = (source: DeviceEvent['source'], level: DeviceEvent['level'], message: string, more: Partial<DeviceEvent> = {}) => this.log.push({ at: Date.now(), source, level, message, ...more });
    page.on('pageerror', (e) => add('app', 'error', say().driver.exception(e.message), { thrown: true }));
    // A file that failed to load is recorded with its address in the responses below. Leave out the browser's own message about it.
    // Chrome also complains by itself about every page that still uses the unload event, and nothing is wrong with the app then.
    page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text()) && !(m.args().length === 0 && /Permissions policy violation: unload\b/.test(m.text()))) add('app', 'error', m.text().replace(/https?:\/\/[^\s'"]+/g, bare), m.args().some((a) => SHORTENED.test(String(a))) ? { cut: true } : {}); });
    page.on('crash', () => add('app', 'error', say().driver.pageCrashed));
    const done = (r: Request) => { const one = this.sent.get(r); if (one) one.done ??= Date.now(); if (this.pending.delete(r) && !this.pending.size) this.idle?.(); };
    const ended = (r: Request) => { const one = this.sent.get(r) ?? this.parts.get(r); if (one) one.ended = Date.now(); done(r); };
    page.on('request', (r) => { if (!NEEDED.has(r.resourceType()) ? PARTS.has(r.resourceType()) : !mine(r, page)) this.parts.set(r, { at: Date.now() }); else if (NEEDED.has(r.resourceType())) { this.pending.add(r); this.sent.set(r, { at: Date.now() }); } });
    page.on('requestfinished', ended);
    page.on('dialog', (d) => {
      const words = d.message();
      if (d.type() === 'alert' || d.type() === 'beforeunload') {
        // Whichever way an alert is answered, the same thing happens. A test that goes to another page means to leave this one, also if something on it is not saved.
        add('app', 'info', say().driver.dialog(d.type(), words), { dialog: words, ...(d.type() === 'beforeunload' && { usual: true, leaving: true }) });
        void d.accept().catch(() => undefined);
        return;
      }
      add('app', 'info', say().driver.question(words), { dialog: words, usual: true });
      this.question = { window: d, words };
      for (const heard of [...this.hearers]) heard(words);
    });
    // Apps stop their own questions all the time, for example when someone types on in a search field. A save that was cut off may be lost.
    page.on('requestfailed', (r) => { ended(r); const why = r.failure()?.errorText; add('network', 'error', `${r.method()} ${bare(r.url())}: ${why ?? say().driver.requestFailed}`, why === 'net::ERR_ABORTED' ? { ...(/^(GET|HEAD|OPTIONS)$/.test(r.method()) && { usual: true }) } : { ...(/^(fetch|xhr)$/.test(r.resourceType()) && { unanswered: true }) }); });
    page.on('response', (r) => {
      const one = this.sent.get(r.request());
      // An answer that is sent bit by bit may never end. Once it has started, treat it as answered.
      if (/^(text\/event-stream|application\/(x-)?(nd|json-?l|stream\+)|multipart\/x-mixed-replace)/i.test(r.headers()['content-type'] ?? '')) { done(r.request()); if (one) one.stream = true; }
      if (one) one.begun = Date.now();
      const itself = r.request().isNavigationRequest() && mine(r.request(), page), status = r.status();
      if (itself && r.ok()) this.reached = true;
      // With 204 and 205, the page stays. With 3xx, another answer comes.
      if (itself && status !== 204 && status !== 205 && !(status >= 300 && status < 400)) this.pages++;
      if (status >= 400) add('network', 'error', `${r.request().method()} ${bare(r.url())}: HTTP ${status}`, { ...(REFUSED.has(status) && { usual: true }), ...(/^(document|fetch|xhr)$/.test(r.request().resourceType()) && { status, page: itself }) });
    });
  }
}

/** The query string may hold tokens or personal data, and there may be a password in front of the host, so they are not recorded. */
/** An object in the console with a text of more than 100 characters in it. Chrome leaves out the middle of it, or the end if it is of an error. After a space or a comma, it has left out whole entries. */
const SHORTENED = /^[[{][^]{49,}(?:[^\s,]\u2026|\u2026[^\s,}\])])/;
/** Some apps send an object as a text within another one. */
const objectIn = (text: string): unknown => { try { return JSON.parse(text); } catch { return undefined; } };
/** What a request has sent, field by field. Put together, a "2" and a "12000" would read as one number. undefined if it cannot be read, such as a file or something packed. */
export const valuesIn = (type: string, body: Buffer): string[] | undefined => {
  const text = body.toString('utf8');
  if (text.includes('\ufffd') || text.includes('\0')) return undefined;
  const parts = /^multipart\/form-data\b.*?\bboundary="?([^";]+)/i.exec(type)?.[1];
  if (parts !== undefined) return text.split(`--${parts}`).slice(1, -1).map((p) => p.slice(p.indexOf('\r\n\r\n') + 4).replace(/\r\n$/, ''));
  if (/^application\/x-www-form-urlencoded\b/i.test(type)) return [...new URLSearchParams(text).values()];
  const all: string[] = [], walk = (v: unknown): void => { if (typeof v === 'object' && v !== null) Object.values(v).forEach(walk); else if (typeof v === 'string' || typeof v === 'number') { const one = String(v), inner = /^\s*[[{]/.test(one) ? objectIn(one) : undefined; if (inner) walk(inner); else all.push(one); } };
  try { walk(JSON.parse(text)); return all; } catch { return [text]; }
};
/** Whether a request only has GraphQL queries in it. Those are sent with POST, too, but they save nothing. If only the name of a stored query is sent, nobody can tell. */
export const onlyAsks = (body: string | null): boolean => {
  if (!body?.includes('"query"')) return false;
  let all: unknown;
  try { all = JSON.parse(body); } catch { return false; }
  const each = Array.isArray(all) ? all : [all];
  return each.length > 0 && each.every((one) => {
    const query: unknown = one?.query;
    if (typeof query !== 'string') return false;
    const bare = query.replace(/"""[^]*?"""|"(?:\\.|[^"\\\n])*"|#[^\n]*/g, ' ');
    return /^\s*(?:(?:query|fragment)\b[^{]*)?\{[^]*\}\s*$/.test(bare) && !/(?:^|\})\s*mutation\b/.test(bare);
  });
};
const valuesOf = (r: Request): string[] | undefined => {
  const body = r.postDataBuffer(), sent = r.headers();
  if (sent['content-encoding']) return undefined;
  // The browser gives no body both when there is none and when it cannot be read.
  return body ? valuesIn(sent['content-type'] ?? '', body) : sent['content-length'] === '0' ? [] : undefined;
};
const bare = (url: string) => url.split(/[?#]/)[0]!.replace(/^(\w+:\/\/)[^/]*@/, '$1');
/** Requests sent by another document, such as an ad, have nothing to do with this screen. */
const mine = (r: Request, page: Page) => { try { return r.frame() === page.mainFrame(); } catch { return false; } };
/** An error that means the screen changed while we were asking the browser and what we asked about is gone. */
/** How long to keep counting again when part of the screen goes away while looking for closed shadow roots. Holding on any longer would look as if the app had frozen. */
const RECOUNT_MS = 1_000;
const GONE = /Could not find|Cannot find|No node|No search session|does not belong|Target closed|Session closed/i;
const isNavigation = (e: unknown) => /Execution context was destroyed|Cannot find context|navigating|frame was detached/i.test(String(e));
