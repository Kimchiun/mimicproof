// The parts of MimicProof that a web page needs to run a test on another page inside itself. tools/live.ts puts it together with the engine.
// The engine, the test file reader and the script that looks at the page are the ones people install. Only this driver is different:
// the installed tool uses the mouse and the keyboard of Chrome and takes pictures, and a web page can do neither, so this one sends the events itself.
import { parseFlow } from '../../../src/core/flow.ts';
import { runSteps } from '../../../src/core/run.ts';
import type { AppTarget, DeviceEvent, Driver, Input, Inspection, OpenOptions, Outcome, Point, Reception, Rect, Roll, Snapshot } from '../../../src/core/types.ts';
import { worded } from '../../../src/drivers/told.ts';
import { unpack, type Page } from '../../../src/drivers/web-page.ts';
import { say, setLanguage } from '../../../src/i18n/index.ts';

/** Not the names that the installed tool uses, so that it can test the page that this runs on. */
const KEY = '__mimicproofLive', TIMERS = '__mimicproofLiveTimers';
/** Thrown when somebody starts another run or takes the shop back. */
class Stopped extends Error {}

export interface Watch {
  /** A step begins. n: its place in the list. */
  onStart?(n: number, line: number | undefined): void;
  onStep?(n: number, step: { title: string; line?: number; ms: number; error?: string }): void;
  /** Before the tool acts on a place or looks at it, so that people can follow. The run waits for the answer. */
  onLook?(what: 'tap' | 'type' | 'look', box: Rect, at: Point): void | Promise<void>;
}
export interface Order extends Watch {
  source: string; files?: Record<string, string>; env?: Record<string, string>; lang?: string; timeoutMs?: number;
  /** The page is opened in here. It has to load frame.js before its own code. Without a frame, the test runs on the page around it, which is already open. */
  frame?: HTMLIFrameElement; url: string; signal?: AbortSignal;
  /** Loads an address in the frame and waits until it is there. The page does this itself, because it loads the shop at other times, too. */
  travel?(url: string): Promise<void>;
}

const pause = (ms: number) => new Promise<void>((r) => { setTimeout(r, ms); });

class FrameDriver implements Driver {
  readonly platform = 'web';
  private readonly log: DeviceEvent[] = [];
  private readonly order: Order;
  private nodes = new Map<string, Rect>();
  constructor(order: Order) { this.order = order; }

  private get page(): any { if (this.order.signal?.aborted) throw new Stopped(); return this.order.frame ? this.order.frame.contentWindow : window; }
  private get agent(): any { return this.page[KEY]; }

  async open(app: AppTarget, { params }: OpenOptions): Promise<void> {
    const url = new URL(app.web!.url, location.href), { frame } = this.order;
    if (!frame) { scrollTo({ top: 0, behavior: 'instant' }); return; }
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    await this.order.travel!(url.href);
    const page = this.page;
    page.addEventListener('error', (e: ErrorEvent) => this.log.push({ at: Date.now(), source: 'app', level: 'error', message: say().driver.exception(e.message.replace(/^Uncaught (Error: )?/, '')) }));
  }
  async close(): Promise<void> { /* The page stays, so that people can look at it. */ }

  async snapshot(settleMs = 0, spare = 0): Promise<Snapshot> {
    const s = JSON.parse(await this.agent.read(settleMs, spare)) as Page, nodes = s.nodes.map((n) => unpack(n, s.kinds));
    this.nodes = new Map(nodes.map((n) => [n.id, n.bounds]));
    return { revision: s.revision, settled: s.settled, calm: s.calm, blank: s.blank, viewport: { x: 0, y: 0, width: s.width, height: s.height }, page: { address: s.address, born: s.born }, nodes, unseen: s.unseen };
  }
  async waitForChange(since: number, timeoutMs: number): Promise<'changed' | 'timeout'> { return await this.agent.waitForChange(since, timeoutMs) ? 'changed' : 'timeout'; }

  private async show(what: 'tap' | 'type' | 'look', id: string, at?: Point): Promise<void> {
    const box = this.nodes.get(id);
    if (box) await this.order.onLook?.(what, box, at ?? { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  }

  async press(node: string, at: Point, holdMs: number, exact = false): Promise<Reception> {
    await this.show('tap', node, at);
    let { at: spot, faint, ...aimed } = this.agent.aim(node, at, exact);
    if (spot && faint) {
      this.send(spot, ['pointerover', 'mouseover', 'pointermove', 'mousemove']);
      if (!await this.agent.appears(node, 500)) { this.agent.release(); return { ...worded<Reception>({ kind: 'blocked', cause: 'transparent' }), unseen: true } as Reception; }
      ({ at: spot, ...aimed } = this.agent.aim(node, at, exact));
    }
    if (!spot) return worded<Reception>(aimed);
    this.agent.release();
    this.send(spot, ['pointerover', 'mouseover', 'pointermove', 'mousemove', 'pointerdown', 'mousedown']);
    const target = this.page.document.elementFromPoint(spot.x, spot.y) as HTMLElement | null;
    (target?.closest('input,textarea,select,button,summary,a[href],[tabindex]') as HTMLElement | null)?.focus({ preventScroll: true });
    if (holdMs) await pause(holdMs);
    this.send(spot, ['pointerup', 'mouseup', 'click']);
    return { kind: 'yes' };
  }
  private send(at: Point, types: string[]): void {
    const { page } = this;
    for (const type of types) {
      const init = { bubbles: true, cancelable: true, composed: true, view: page, clientX: at.x, clientY: at.y, button: 0, buttons: /down/.test(type) ? 1 : 0, detail: 1, pointerId: 1, isPrimary: true, pointerType: 'mouse' };
      page.document.elementFromPoint(at.x, at.y)?.dispatchEvent(new (type.startsWith('pointer') ? page.PointerEvent : page.MouseEvent)(type, init));
    }
  }

  async inspect(nodes: string[], part: 'text' | 'any'): Promise<Inspection[]> {
    if (nodes.length === 1) await this.show('look', nodes[0]!);
    let found = this.agent.inspect(nodes, part, false);
    // Only the developer tools of a browser can tell whether an element has a closed shadow root. The example has none.
    if (found.hosts) { this.agent.seal(); found = this.agent.inspect(nodes, part, true); }
    return found.list.map(({ at: _, ...ruled }: { at?: Rect }) => ruled) as Inspection[];
  }
  async rolls(): Promise<Roll[]> { return this.agent.rolls(); }
  async reveal(node: string): Promise<void> { this.agent.reveal(node); }
  async lineAt(node: string, line: string): Promise<Point | undefined> { return this.agent.lineAt?.(node, line); }
  async offers(node: string, open: boolean) { return this.agent.offers?.(node, open); }
  async choose(node: string, at: Point, index: number, label: string): Promise<Reception> { return worded<Reception>(this.agent.choose(node, at, index, label)); }

  async perform(input: Input): Promise<Outcome> {
    const { page } = this;
    switch (input.kind) {
      case 'text': case 'clear':
        await this.show('type', input.node);
        return worded<Outcome>(await this.agent.write(input.node, input.kind === 'text' ? input.text : ''));
      case 'key': {
        const key = { enter: 'Enter', tab: 'Tab', escape: 'Escape', back: '' }[input.key], on = page.document.activeElement ?? page.document.body;
        if (key) for (const type of ['keydown', 'keyup']) on.dispatchEvent(new page.KeyboardEvent(type, { key, code: key, bubbles: true, cancelable: true }));
        if (key === 'Enter' && on.matches('button,a[href]')) on.click();
        break;
      }
      case 'swipe': {
        const { from, to } = input;
        let e: Element | null = page.document.elementFromPoint(from.x, from.y);
        while (e && !(e.scrollHeight > e.clientHeight && /auto|scroll/.test(page.getComputedStyle(e).overflowY))) e = e.parentElement;
        (e ?? page).scrollBy({ left: from.x - to.x, top: from.y - to.y, behavior: this.order.frame ? 'instant' : 'smooth' });
      }
    }
    return { kind: 'yes' };
  }
  /** A web page cannot take a picture of another one. The shop itself is still there to look at. */
  async screenshot(): Promise<Uint8Array> { return new Uint8Array(); }
  events(): DeviceEvent[] { return this.log; }
  async timers(since: number, heard: number): Promise<{ due: number[]; last: number; streams: number; jobs: number; loops: number }> { return this.page[TIMERS].ask(since, heard); }
}

/** Reads the test file. Throws the message of the tool when something is wrong in it. */
export function read({ source, files = {}, env = {}, lang }: Pick<Order, 'source' | 'files' | 'env' | 'lang'>) {
  setLanguage('option', lang);
  return parseFlow(source, { file: 'order.yaml', env, include: (path) => { const text = files[path]; if (text === undefined) throw new Error(path); return { file: path, source: text }; } });
}

export async function run(order: Order) {
  const flow = read(order), driver = new FrameDriver(order);
  let n = 0;
  const steps = flow.steps.map((s, i) => ({ ...s, run: async (app: Parameters<typeof s.run>[0]) => { order.onStart?.(i, s.line); await s.run(app); } }));
  const result = await runSteps(flow.name, steps, { web: { url: order.url } }, driver, { timeoutMs: order.timeoutMs ?? 10_000, outDir: '', source: order.source, onStep: (s) => order.onStep?.(n++, s) });
  return order.signal?.aborted ? undefined : { ...result, steps: result.steps, words: say().cli, total: flow.steps.length };
}
