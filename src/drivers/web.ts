import { existsSync } from 'node:fs';
import { chromium, type Browser, type BrowserContext, type CDPSession, type Page, type Request } from 'playwright';
import { EnvironmentError, OpenFailure, UsageError } from '../core/errors.ts';
import type { AppTarget, Call, DeviceEvent, Driver, Input, Inspection, OpenOptions, Outcome, Point, Reception, Rect, Roll, Snapshot, Told } from '../core/types.ts';
import { compareTyped } from '../core/typed.ts';
import { say } from '../i18n/index.ts';
import { differs, floods, picture, responds, type Picture } from './png.ts';
import { worded } from './told.ts';
import { installPageAgent, unpack, type Page as Read, type PageAgent } from './web-page.ts';

const KEY = '__uiTestAgent';
/** Requests needed to build the screen. Images and analytics signals are not waited for. */
const NEEDED = new Set(['fetch', 'xhr', 'script', 'document']);
/** The ones among them that are done once they have arrived: files for the screen and new pages. The requests those send are counted on their own. */
const FILES = new Set(['script', 'document']);
/** The longest wait for an element to appear after the mouse is over it. */
const APPEAR_MS = 500;
/** Errors that mean the server could not be reached. Anything else is treated as a problem of the app after the server answered. */
const UNREACHED = /REFUSED|NAME_|DISCONNECTED|UNREACHABLE|TIMED_OUT|NETWORK|PROXY|TUNNEL|CERT|SSL|ADDRESS|UNSAFE_PORT/;
/** How long to wait to see whether the page froze in the test before. */
const ALIVE_MS = 2_000;
/** The most elements to ask one by one whether they have a closed shadow root. */
const MANY = 100;
const KEYS = { enter: 'Enter', tab: 'Tab', escape: 'Escape' } as const;

/** An element as described by the browser. */
interface Node { backendNodeId: number; children?: Node[]; shadowRoots?: Node[]; shadowRootType?: string }

export interface WebOptions { headed?: boolean; channel?: string; viewport?: { width: number; height: number } }

/** If no browser is set, uses the Chromium made for Playwright, or the installed Chrome if that is missing. */
export async function launchBrowser({ headed, channel }: WebOptions): Promise<{ browser: Browser; name: string }> {
  const use = channel ?? (existsSync(chromium.executablePath()) ? undefined : 'chrome');
  return { browser: await chromium.launch({ headless: !headed, channel: use }), name: use ?? 'chromium' };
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
  /** Requests sent since the app was opened, with when they were noticed and when they were answered. */
  private readonly sent = new Map<Request, { at: number; done?: number; begun?: boolean }>();

  constructor(options: WebOptions = {}) { this.options = options; }

  async open(app: AppTarget, { reset, params }: OpenOptions): Promise<void> {
    if (!app.web) throw new UsageError(say().driver.noSettings('web'));
    this.browser ??= (await launchBrowser(this.options)).browser;
    let keep: Awaited<ReturnType<BrowserContext['cookies']>> = [];
    if (!reset && this.page && !await this.alive()) {
      keep = await this.context!.cookies();
      this.log.push({ at: Date.now(), source: 'app', level: 'info', message: say().driver.reopened });
    }
    if (reset || (this.page && !this.responds)) { await this.context?.close(); this.context = undefined; }
    if (!this.context) {
      this.context = await this.browser.newContext({ viewport: this.options.viewport ?? { width: 1280, height: 800 } });
      this.responds = true;
      if (keep.length) await this.context.addCookies(keep);
      await this.context.addInitScript(`(${installPageAgent.toString()})(${JSON.stringify(KEY)}, ${compareTyped.toString()})`);
      this.page = await this.context.newPage();
      this.tools = undefined;
      this.listen(this.page);
      this.context.on('page', (p) => { if (p !== this.page) this.log.push({ at: Date.now(), source: 'app', level: 'info', message: say().driver.newWindow(bare(p.url())) }); });
    }
    this.pending.clear();
    this.sent.clear();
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

  async snapshot(settleMs = 0): Promise<Snapshot> {
    const deadline = performance.now() + settleMs;
    /** The number of the screen that was seen settled. Even if all the time went into waiting for an answer, it is still settled if it has not changed since. */
    let unfinished: string[] | undefined, still: number | undefined;
    for (;;) {
      let s = JSON.parse(await this.agent('read', Math.max(0, deadline - performance.now()))) as Read;
      if (await this.openSlots(s.slots)) s = { ...JSON.parse(await this.agent('read', 0)) as Read, settled: s.settled };
      if (s.settled) still = s.revision;
      const left = deadline - performance.now();
      if (settleMs && this.pending.size && s.settled && left > 0) { await this.answered(left); continue; }
      if (settleMs && this.pending.size) {
        unfinished = [...new Set([...this.pending].map((r) => bare(r.url())))];
        this.pending.clear();
      }
      return { revision: s.revision, settled: s.settled || still === s.revision, viewport: { x: 0, y: 0, width: s.width, height: s.height }, nodes: s.nodes.map(unpack), unseen: s.unseen, unfinished };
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

  async press(node: string, at: Point, holdMs: number): Promise<Reception> {
    this.pending.clear();
    let { at: spot, faint, ...aimed } = await this.agent('aim', node, at);
    if (spot && faint) {
      // This button only appears when the mouse is over it. Point at it first, like a person, and do not tap if it does not appear.
      await this.live.mouse.move(spot.x, spot.y);
      if (!await this.agent('appears', node, APPEAR_MS)) { await this.agent('release'); return worded<Reception>({ kind: 'blocked', cause: 'transparent' }); }
      ({ at: spot, ...aimed } = await this.agent('aim', node, at));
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
  private async look(shots: { id: string; at: Rect }[], part: 'text' | 'any'): Promise<(Inspection | 'moving' | undefined)[]> {
    const ids = shots.map((s) => s.id), l = Math.min(...shots.map((s) => s.at.x)), t = Math.min(...shots.map((s) => s.at.y));
    const clip = { x: l, y: t, width: Math.max(...shots.map((s) => s.at.x + s.at.width)) - l, height: Math.max(...shots.map((s) => s.at.y + s.at.height)) - t, scale: 1 };
    const shoot = async () => picture(Buffer.from((await (await this.devtools()).send('Page.captureScreenshot', { format: 'png', clip })).data, 'base64'), clip.width);
    const parts = shots.map(({ at }) => ({ ...at, x: at.x - l, y: at.y - t })), plain: Picture[] = [], tinted: Picture[] = [];
    const add = async (list: Picture[]) => { const p = await shoot(); if (p) list.push(p); return p !== undefined; };
    const tint = async () => { try { return await this.agent('tint', ids, part) && await add(tinted); } finally { await this.agent('untint'); } };
    if (!await add(plain) || !await tint() || !await add(plain)) return [];
    const verdicts: (Inspection | 'moving' | undefined)[] = [], still: number[] = [], stirred: number[] = [];
    for (const [i, at] of parts.entries()) (differs(plain[0]!, tinted[0]!, at) || differs(plain[0]!, plain[1]!, at) ? stirred : still).push(i);
    if (still.length) {
      const again = () => this.agent('settle', still.map((i) => shots[i]!), part);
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
  calls(): Call[] {
    // The signal may arrive late, so use the time noted by the browser if there is one.
    return [...this.sent].map(([r, { at, done, begun }]) => ({ to: `${r.method()} ${bare(r.url())}`, at: r.timing().startTime > 0 ? r.timing().startTime : at, done, begun, file: r.method() === 'GET' && FILES.has(r.resourceType()) })).sort((a, b) => a.at - b.at);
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
    const add = (source: DeviceEvent['source'], level: DeviceEvent['level'], message: string, dialog?: string) => this.log.push({ at: Date.now(), source, level, message, dialog });
    page.on('pageerror', (e) => add('app', 'error', say().driver.exception(e.message)));
    // A file that failed to load is recorded with its address in the responses below. Leave out the browser's own message about it.
    page.on('console', (m) => { if (m.type() === 'error' && !/^Failed to load resource/.test(m.text())) add('app', 'error', m.text().replace(/(https?:\/\/[^\s'"?#]+)[?#][^\s'"]*/g, '$1')); });
    page.on('crash', () => add('app', 'error', say().driver.pageCrashed));
    const done = (r: Request) => { const one = this.sent.get(r); if (one) one.done ??= Date.now(); if (this.pending.delete(r) && !this.pending.size) this.idle?.(); };
    page.on('request', (r) => { if (NEEDED.has(r.resourceType()) && mine(r, page)) { this.pending.add(r); this.sent.set(r, { at: Date.now() }); } });
    page.on('requestfinished', done);
    page.on('dialog', (d) => {
      const yes = d.type() === 'alert' || d.type() === 'beforeunload';
      add('app', 'info', say().driver.dialog(d.type(), yes, d.message()), d.message());
      void (yes ? d.accept() : d.dismiss()).catch(() => undefined);
    });
    page.on('requestfailed', (r) => { done(r); add('network', 'error', `${r.method()} ${bare(r.url())}: ${r.failure()?.errorText ?? say().driver.requestFailed}`); });
    page.on('response', (r) => {
      // An answer that is sent bit by bit never ends. Once it has started, treat it as answered.
      if (/^(text\/event-stream|application\/(x-)?(nd|json-?l|stream\+)|multipart\/x-mixed-replace)/i.test(r.headers()['content-type'] ?? '')) done(r.request());
      const one = this.sent.get(r.request());
      if (one) one.begun = true;
      if (r.status() >= 400) add('network', 'error', `${r.request().method()} ${bare(r.url())}: HTTP ${r.status()}`);
    });
  }
}

/** The query string may hold tokens or personal data, so it is not recorded. */
const bare = (url: string) => url.split(/[?#]/)[0]!;
/** Requests sent by another document, such as an ad, have nothing to do with this screen. */
const mine = (r: Request, page: Page) => { try { return r.frame() === page.mainFrame(); } catch { return false; } };
/** An error that means the screen changed while we were asking the browser and what we asked about is gone. */
/** How long to keep counting again when part of the screen goes away while looking for closed shadow roots. Holding on any longer would look as if the app had frozen. */
const RECOUNT_MS = 1_000;
const GONE = /Could not find|Cannot find|No node|No search session|does not belong|Target closed|Session closed/i;
const isNavigation = (e: unknown) => /Execution context was destroyed|Cannot find context|navigating|frame was detached/i.test(String(e));
