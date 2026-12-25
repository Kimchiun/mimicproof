import { setTimeout } from 'node:timers/promises';
import { UsageError } from '../core/errors.ts';
import { FIELDS } from '../core/locate.ts';
import { plain } from '../core/alike.ts';
import type { Driver, Snapshot, UiNode } from '../core/types.ts';
import { writings } from '../core/written.ts';
import { WebDriver } from '../drivers/web.ts';

/** Something that is not done for an AI tool. The message is our own and has nothing of the app in it, so it may always be shown. quotes: it has words of a file in it, and nobody knows who wrote those. */
export class Refused extends UsageError {
  override name = 'Refused';
  readonly quotes: boolean;
  constructor(message: string, quotes = false) { super(message); this.quotes = quotes; }
}

/** Notes what an AI tool must not get, while a driver works. */
export interface Watch {
  /** Works like the one it was made from. */
  readonly driver: Driver;
  /** Everything that fields have held so far, and what people have written into the app itself. */
  readonly values: ReadonlySet<string>;
  /** What the AI tool typed itself. It may read that again. */
  readonly known: Set<string>;
  /** Called right before something is typed, with the label of the field. Throws if it must not go in there. */
  rule?: (password: boolean, label: string) => void;
  /** A page that does not belong to the app was read since this was last set to false. */
  strayed: boolean;
  /** A page that does not belong to the app was open since this was last set to false, if only for a moment. Whatever was said in the meantime may come from there. */
  passed: boolean;
  /** Whether the page that is open now belongs to the app. */
  home(): boolean;
  /** Where the page that is open now comes from, without its path. Undefined if that is not known. */
  origin(): string | undefined;
  /** What the app runs in. */
  device(): string | undefined;
  /** The browser is not there any more. While a page asks something it answers nothing, so nobody could tell otherwise. */
  gone(): boolean;
  /** The same, but asks the browser itself. On a busy computer, this program hears of the end of the browser only a moment later. A window of a page does not keep the browser from answering. */
  answers(): Promise<boolean>;
}

/** How long to wait for the browser itself. */
const ANSWER_MS = 3_000;
const LOCAL = /^(?:localhost|127\.0\.0\.1|\[::1\])$/, host = (u: URL) => (LOCAL.test(u.hostname) ? 'localhost' : u.hostname);
/** Whether a page belongs to the app at this address. An app may move people from http to https, but another host or port is another app, and the user was not asked about that one. */
export function belongs(address: string, page: string): boolean {
  if (page === '' || page === 'about:blank') return true; // There is nothing on it.
  if (!URL.canParse(address) || !URL.canParse(page)) return false;
  const a = new URL(address), b = new URL(page);
  if (a.protocol === 'file:' || b.protocol === 'file:') return a.protocol === b.protocol;
  return /^https?:$/.test(b.protocol) && host(a) === host(b) && a.port === b.port;
}

/** How often to look for the new page while an app opens. */
const FOLLOW_MS = 5;
const label = (n: UiNode): string => plain(n.name ?? '').replace(/^[*:\s]+|[*:\s]+$/g, '').toLowerCase();

/** isPassword: whether the label of a field says that it takes a password. Not every app marks such a field. */
export function watch(driver: Driver, address: string, isPassword: (label: string) => boolean): Watch {
  const values = new Set<string>(), known = new Set<string>(), hidden = new Set<string>();
  let last: Snapshot | undefined;
  const add = (v: string | undefined) => { if (v?.trim() && !known.has(v)) values.add(v); };
  const page = () => (driver instanceof WebDriver ? driver['page']?.url() : undefined);
  const w: Watch = {
    driver: new Proxy(driver, { get: (d, k) => { if (k === 'open') return open; if (k === 'snapshot') return snapshot; if (k === 'perform') return perform; const v: unknown = Reflect.get(d, k, d); return typeof v === 'function' ? v.bind(d) : v; } }),
    values, known, strayed: false, passed: false,
    home: () => { const at = page(); return at === undefined || belongs(address, at); },
    origin: () => { const at = page(); return at !== undefined && URL.canParse(at) ? new URL(at).origin : undefined; },
    device: () => { if (!(driver instanceof WebDriver)) return driver.platform; const b = driver['browser']; return b && `${b.browserType().name()} ${b.version()}`; },
    gone: () => driver instanceof WebDriver && (!driver['browser']?.isConnected() || driver['page']?.isClosed() !== false),
    answers: async () => {
      if (!(driver instanceof WebDriver)) return true;
      const asked = driver['context']?.cookies('http://localhost').then(() => true, () => false);
      // One that hangs is still there.
      return asked ? Promise.race([asked, setTimeout(ANSWER_MS, true, { ref: false })]) : false;
    },
  };
  const followed = new WeakSet<object>();
  /** An app can go to another site and be back before the screen is read. */
  const follow = () => {
    const now = driver instanceof WebDriver ? driver['page'] : undefined;
    if (!now || followed.has(now)) return;
    followed.add(now);
    now.on('framenavigated', (f) => { if (f === now.mainFrame() && !belongs(address, f.url())) w.passed = true; });
  };
  const look = () => { follow(); if (!w.home()) w.strayed = w.passed = true; };
  const open: Driver['open'] = async (app, o) => {
    // The page comes into being while the app opens, and may go on to another site right away.
    const timer = setInterval(follow, FOLLOW_MS);
    try { await driver.open(app, o); } finally { clearInterval(timer); follow(); if (!w.home()) w.passed = true; }
  };
  async function snapshot(settleMs?: number, spare?: number): Promise<Snapshot> {
    look();
    last = await driver.snapshot(settleMs, spare);
    look();
    for (const n of last.nodes) {
      if (n.editable || n.role === 'textbox') add(n.value);
      // Some apps show the password when asked. Then the field is an ordinary one, but what is in it is still a password.
      if (n.secure) { hidden.add(n.id); if (n.testId) hidden.add(`#${n.testId}`); if (label(n)) hidden.add(`"${label(n)}`); }
    }
    writings(last).forEach(add);
    return last;
  }
  const perform: Driver['perform'] = async (input) => {
    if (input.kind === 'text') {
      const n = last?.nodes.find((n) => n.id === input.node);
      w.rule?.(!n || n.secure || hidden.has(n.id) || hidden.has(`#${n.testId}`) || (FIELDS.has(n.role) && (hidden.has(`"${label(n)}`) || isPassword(label(n)))), n ? label(n) : '');
    }
    const out = await driver.perform(input);
    if (out.kind === 'yes') add(out.got);
    return out;
  };
  return w;
}
