import type { Drawn, Hearing, Inspection, Option, Outcome, Point, Rect, Reception, Role, Roll, Told, UiNode } from '../core/types.ts';

/** A UiNode made smaller for sending. Common values are left out. */
export interface PackedNode {
  id: string; up?: string; role: Role; testId?: string; text?: string; own?: string; written?: UiNode['written']; aside?: string; silent?: 1; float?: UiNode['float']; covers?: string[]; live?: 1; /** 1 means the same as text. */ line?: 1 | string; spot?: number; prose?: 1; rich?: 1; called?: 1; drawn?: string; hint?: 1; /** 1 means the same as text. */ name?: string | 1; value?: string;
  at: [number, number, number, number]; /** A word tells why it is not visible. */ hidden?: 1 | 'cut' | 'faint' | 'empty'; faint?: 1; dim?: number; off?: 1; editable?: 1; unsupported?: 'choose' | 'upload'; secure?: 1; search?: 1; checked?: boolean; focused?: 1; moving?: 1; row?: 1; cell?: number; /** The place in Page.kinds. */ kind: number; anchor?: 1;
}
/** Where the browser has drawn the text of a ::before or ::after. lines: from and to are places in the text. host is where the element it belongs to was at that time. */
export interface TextPlace { text: string; lines: { from: number; to: number; at: Rect }[]; box?: Rect; host?: Rect }
/** slots: how many slots can be seen from inside the page. */
export interface Page { nodes: PackedNode[]; kinds: string[]; unseen: { id: string; what: string }[]; slots: number; address: string; born: string; revision: number; settled: boolean; calm?: boolean; blank?: boolean | 'picture'; width: number; height: number }

export const unpack = (n: PackedNode, kinds: string[]): UiNode => ({
  id: n.id, parent: n.up, role: n.role, testId: n.testId, name: n.name === 1 ? n.text : n.name, text: n.text, own: n.own, written: n.written, aside: n.aside, silent: n.silent && true, float: n.float, covers: n.covers, live: n.live && true, rich: n.rich && true, called: n.called && true, line: n.line === 1 ? n.text : n.line, spot: n.spot, prose: n.prose && true, drawn: n.drawn, hint: n.hint && true, value: n.value,
  bounds: { x: n.at[0], y: n.at[1], width: n.at[2], height: n.at[3] },
  visible: !n.hidden, hiddenBy: n.hidden === 1 ? undefined : n.hidden, faint: n.faint && true, dim: n.dim, enabled: !n.off, editable: !!n.editable, unsupported: n.unsupported, secure: !!n.secure, search: n.search && true, checked: n.checked, focused: n.focused && true, moving: n.moving && true, row: n.row && true, cell: n.cell, kind: kinds[n.kind], anchor: n.anchor && true,
});

export interface PageAgent {
  /** Returns the Page as JSON text. Returning an object would take ten times as long to transfer as to read on screens with many elements. */
  /** spare: see Driver.snapshot. */
  read(settleMs: number, spare: number): Promise<string>;
  waitForChange(since: number, timeoutMs: number): Promise<boolean>;
  /** Picks the point to tap and watches whether clicks from now on land on this element. */
  aim(id: string, at: Point, exact: boolean): (Reception | Told) & { at?: Point; faint?: boolean };
  /** Where that line of its text is drawn. */
  lineAt(id: string, line: string): Point | undefined;
  offers(id: string, open: boolean): Option[] | undefined;
  choose(id: string, at: Point, index: number, words: string): Reception | Told;
  /** Waits for a transparent element to appear. */
  appears(id: string, timeoutMs: number): Promise<boolean>;
  /** Whether anything answers a tap there. listenersOf comes from the browser's developer tools. */
  hears(listenersOf: (n: EventTarget) => Record<string, { listener: unknown }[]>, id: string, at: Point): Hearing;
  /** Where the watched click landed. */
  verdict(): Promise<Reception | Told>;
  release(): void;
  write(id: string, text: string): Promise<Outcome | Told>;
  /**
   * at: places (in the document) that the rules cannot decide and that need a picture. hosts: how many elements would change the answer if they had a closed shadow root.
   * again: do not ask again about the elements we just asked about.
   */
  inspect(ids: string[], part: 'text' | 'any', again: boolean): { list: (Inspection & { at?: Rect })[]; hosts: number };
  /** How far a blur effect can spread the text. */
  haze(): number;
  /** Image files on top of elements outside the screen, where no picture can be taken. If learn is given what the browser has fetched, the next inspect knows whether the image is see-through. */
  pictures(): string[];
  learn(url: string, base64: string): Promise<void>;
  /** The answer after a picture showed that it is covered, including whether scrolling could uncover it. at is where the picture was taken. */
  settle(shots: { id: string; at: Rect }[], part: 'text' | 'any'): { hosts: number; list: Inspection[] };
  /** Elements that the last inspect or settle suspected. The page itself cannot know whether they have a closed shadow root, so the driver asks the browser. */
  suspects(): Element[];
  /** Takes in closed shadow roots so that their insides can be seen. Without it, the other suspects are recorded as having none. */
  seal(root?: ShadowRoot): void;
  /** How many slots can be seen in this document, and how many texts, comments and attributes say '<slot>'. */
  slotted(): number;
  /** If something found in the document was inside a closed shadow root, makes its inside visible to us. Returns true if a new one was learned. */
  unseal(found: Node[]): boolean;
  /** Changes the color and background of text for a moment, or hides elements for a moment. The app's own elements and attributes are not touched. */
  tint(ids: string[], part: 'text' | 'any' | '::before' | '::after'): Promise<boolean>;
  untint(): void;
  rolls(): Roll[];
  /** Collects the elements whose ::before or ::after may have those words, and returns how many there are. */
  written(words: string): number;
  /** The elements that written has collected. */
  writers(): Element[];
  /** The ones among them that people can see or scroll to. places: where the ::before and the ::after of each are. Returns null if the screen has moved since then, unless it is the last try. */
  drawn(words: string, places: (TextPlace | null)[], last: boolean): Drawn[] | null;
  /** The part of such a text that is on the screen now and not cut off, as a place in the page. */
  onScreen(text: Drawn): Rect | null;
  /** What is on top at the center of that place, if it is something other than the element or what it is in. */
  above(host: string, at: Rect): string | null;
  swallowed(): string | undefined;
  reveal(id: string): void;
  cover(ids: string[]): boolean;
  covered(): boolean;
  uncover(): void;
}

/**
 * Runs inside the page. It is turned into a string and injected, so it cannot use anything from outside.
 * Types are removed before it runs.
 */
export function installPageAgent(key: string, compareTyped: (typed: string, got: string) => 'same' | 'changed' | 'lost'): void {
  const w = window as unknown as Record<string, unknown>;
  if (w[key]) return;
  // The app may have wrapped these, and our own timers are not the app's.
  const { setTimeout, clearTimeout, requestAnimationFrame } = { setTimeout: window.setTimeout.bind(window), clearTimeout: window.clearTimeout.bind(window), requestAnimationFrame: window.requestAnimationFrame.bind(window) };
  const epoch = Math.random().toString(36).slice(2, 8);
  const ids = new WeakMap<Element, string>();
  const byId = new Map<string, WeakRef<Element>>();
  const watched = new WeakSet<Node>();
  // Each document starts counting from a different number. If all of them started at 1, a document that the app reopened by itself could happen to have the same number as the one before, and we would keep waiting without noticing.
  let count = 0, revision = Math.floor(Math.random() * 2 ** 31) * 2 ** 20;
  let wake: (() => void)[] = [];
  /** Counts only the changes that say something, not those of a trinket. It is kept only while waiting for the screen to settle. */
  let loud = 0, settling = false;
  /** Something thin without words, such as the bar that shows how long a message stays. It changes on every frame, and nobody waits for it. */
  const trinket = (n: EventTarget | null | undefined): boolean => {
    const e = n instanceof Element ? n : undefined, real = 'input,select,textarea,button,a,img,picture,video,iframe,canvas,[contenteditable]';
    if (!e?.isConnected || e.shadowRoot || e === document.body || e === document.documentElement || /\S/.test(e.textContent ?? '') || e.matches(real) || e.querySelector(real)) return false;
    const r = e.getBoundingClientRect(); return Math.min(r.width, r.height) <= 64;
  };
  const LOOKS = /^(style|aria-value\w+|data-value|width|height|x|y|d|transform|stroke-dash\w+)$/;
  /** Some bars also say how far they are, as in aria-label="55%". */
  const looks = (m: MutationRecord) => m.type === 'attributes' && (LOOKS.test(m.attributeName!) || (m.attributeName === 'aria-label' && (m.target as Element).hasAttribute('aria-valuenow')));
  const noticed = (all: MutationRecord[]) => { if (settling && (all.length > 50 || all.some((m) => !looks(m) || !trinket(m.target)))) loud++; bump(); };
  const felt = (ev: Event) => { if (!/^(transition|animation)end$/.test(ev.type) || !trinket(ev.target)) loud++; bump(); };
  const bump = () => { revision++; const w = wake; wake = []; for (const f of w) f(); };

  // When we scroll for a moment to see whether something is covered and then scroll back, the app is not told. This has to be registered before any code of the app.
  type Offset = readonly [left: number, top: number];
  const placeOf = (e: Element): Offset => [e.scrollLeft, e.scrollTop], alike = (a: Offset, b: Offset) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5;
  /** Where the app last got a signal, and where to block it because we put it back. If the positions differ, there was a real scroll in between, so it is not blocked. */
  const heard = new WeakMap<Element, Offset>(), quiet = new Map<Element, Offset>();
  const hush = (root: Window | ShadowRoot) => {
    for (const t of ['scroll', 'scrollend']) root.addEventListener(t, (ev) => {
      const target = ev.composedPath()[0], e = target instanceof Document ? target.scrollingElement : target instanceof Element ? target : null, kept = e && quiet.get(e);
      if (!e) return;
      if (kept && alike(kept, placeOf(e))) { ev.stopImmediatePropagation(); return; }
      quiet.delete(e);
      heard.set(e, placeOf(e));
    }, { capture: true });
  };
  hush(window);
  /** Call this before moving scrolling elements to look at them, and call the returned function when done. Everything goes back to its place and the app is not told. */
  const peek = (list: Element[]): (() => void) => {
    const from = list.map((e) => ({ e, at: placeOf(e), told: alike(heard.get(e) ?? [0, 0], placeOf(e)) }));
    return () => {
      for (const { e, at: [left, top] } of from) e.scrollTo({ left, top, behavior: 'instant' });
      // If a real scroll has not been reported to the app yet, that signal has to go through.
      const mine = from.filter((f) => f.told).map(({ e }) => [e, placeOf(e)] as const);
      for (const [e, at] of mine) quiet.set(e, at);
      requestAnimationFrame(() => requestAnimationFrame(() => { for (const [e, at] of mine) if (quiet.get(e) === at) quiet.delete(e); }));
    };
  };
  // Do not report the touch settings we change for a moment while looking either. In apps with a transition on every property, even this starts one.
  let hushed = false;
  for (const t of ['transitionrun', 'transitionstart', 'transitionend', 'transitioncancel']) window.addEventListener(t, (ev) => { if (hushed && (ev as TransitionEvent).propertyName === 'pointer-events') ev.stopImmediatePropagation(); }, { capture: true });

  /** The shadow roots met so far. */
  let shades: WeakRef<ShadowRoot>[] = [];
  const watch = (root: Node) => {
    if (watched.has(root)) return;
    watched.add(root);
    if (root instanceof ShadowRoot) { hush(root); shades.push(new WeakRef(root)); }
    new MutationObserver(noticed).observe(root, { subtree: true, childList: true, attributes: true, characterData: true });
    for (const t of ['input', 'change', 'focusin', 'focusout', 'scroll', 'transitionend', 'animationend', 'load']) root.addEventListener(t, felt, { capture: true, passive: true });
  };
  watch(document);
  window.addEventListener('resize', felt);

  const idOf = (e: Element) => {
    let id = ids.get(e);
    if (!id) { id = `${epoch}-${++count}`; ids.set(e, id); byId.set(id, new WeakRef(e)); }
    return id;
  };
  const squash = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
  const children = (e: Element) => (e.shadowRoot ? [...e.shadowRoot.children] : e instanceof HTMLSlotElement && e.assignedElements().length ? e.assignedElements() : [...e.children]);

  /** The element that names a whole SVG picture. Titles of the shapes inside are only tooltips. */
  const titled = (e: Element | null) => (e instanceof SVGSVGElement && !e.ownerSVGElement ? [...e.children].find((c) => c.tagName === 'title' && squash(c.textContent)) : undefined);
  const roleOf = (e: Element, words: boolean): Role => {
    const given = e.getAttribute('role');
    const known: Record<string, Role> = { button: 'button', link: 'link', textbox: 'textbox', searchbox: 'textbox', checkbox: 'checkbox', radio: 'radio', switch: 'switch', combobox: 'combobox', tab: 'tab', menuitem: 'menuitem', menuitemcheckbox: 'menuitem', menuitemradio: 'menuitem', option: 'option', heading: 'heading', img: 'image', list: 'list', listitem: 'listitem' };
    if (given && known[given]) return known[given];
    if (e instanceof HTMLInputElement) return e.type === 'checkbox' ? 'checkbox' : e.type === 'radio' ? 'radio' : ['button', 'submit', 'reset', 'image'].includes(e.type) ? 'button' : 'textbox';
    if (e instanceof HTMLAnchorElement) return e.href ? 'link' : 'other';
    const tags: Record<string, Role> = { BUTTON: 'button', TEXTAREA: 'textbox', SELECT: 'combobox', H1: 'heading', H2: 'heading', H3: 'heading', H4: 'heading', H5: 'heading', H6: 'heading', IMG: 'image', UL: 'list', OL: 'list', LI: 'listitem' };
    if (tags[e.tagName]) return tags[e.tagName]!;
    return words ? 'text' : titled(e) ? 'image' : 'other';
  };
  /** The words of a label. Often the field is inside its label, and an error that is not shown yet is too. */
  const spoken = (n: Node, all: boolean): string => n.nodeType === 3 ? (n as Text).data
    : !(n instanceof Element) || n.matches('select, textarea, script, style, template') || !(all || n.checkVisibility({ visibilityProperty: true })) ? '' : [...n.childNodes].map((c) => spoken(c, all)).join('');
  /** How much to send of what comes after a cut. */
  let spare = 0;
  /** Only the tool knows the secrets, so the page cannot tell whether it cuts through one. It marks the cut and sends some more. The tool hides the secrets first, and drops the rest then. */
  const cutAt = (s: string, most: number, end: string): string => {
    if (s.length <= most) return s;
    const [head, rest] = [s.slice(0, most), s.slice(most, most + spare)].map((t) => t.replace(/[\uFDD4\uFDD5]/g, ' '));
    return `${head}${rest && `\uFDD4${rest}\uFDD5`}${end}`;
  };
  const nameOf = (e: Element, role: Role, content: string): string => {
    const by = e.getAttribute('aria-labelledby');
    if (by) { const root = e.getRootNode() as Document | ShadowRoot; const t = squash(by.split(/\s+/).map((i) => root.getElementById(i)?.textContent ?? '').join(' ')); if (t) return t; }
    const own = squash(e.getAttribute('aria-label')); if (own) return own;
    const labels = (e as HTMLInputElement).labels; if (labels?.length) { const t = squash([...labels].map((l) => spoken(l, !l.checkVisibility({ visibilityProperty: true }))).join(' ')); if (t) return t; }
    if (e instanceof HTMLImageElement) return squash(e.alt);
    const title = titled(e); if (title) return squash(title.textContent);
    if (e instanceof HTMLInputElement) { if (role === 'button') return squash(e.value); }
    else if (content && ['button', 'link', 'heading', 'tab', 'menuitem', 'option', 'listitem', 'text', 'checkbox', 'radio', 'switch'].includes(role)) return cutAt(content, 300, '…');
    return squash(e.getAttribute('placeholder')) || squash(e.getAttribute('title'));
  };
  const round = (v: number) => Math.round(v * 100) / 100;
  const deepFocus = () => { let f = document.activeElement; while (f?.shadowRoot?.activeElement) f = f.shadowRoot.activeElement; return f; };
  const EDITABLE = '[contenteditable]', penned = (e: Element) => (e as HTMLElement).isContentEditable === true, pennedIn = (e: Element) => penned(e) || [...e.querySelectorAll(EDITABLE)].some(penned);
  /** What it shows, without what people write in it. A field has no text here either. */
  const ownWords = (e: Element): string => {
    if (penned(e)) return '';
    if (!pennedIn(e)) return (e as HTMLElement).innerText;
    const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), found: string[] = [];
    for (let n = walk.nextNode(); n; n = walk.nextNode()) { const by = n.parentElement!; if (!penned(by) && !by.matches('script, style, template') && by.checkVisibility({ visibilityProperty: true })) found.push((n as Text).data); }
    return found.join(' ');
  };
  const label = (e: Element) => {
    const words = cutAt(squash(ownWords(e)), 40, '');
    return `${words && `"${words}" `}<${e.tagName.toLowerCase()}${e.id ? ` id="${e.id}"` : ''}${e.classList[0] ? ` class="${e.classList[0]}"` : ''}>`;
  };

  /** What an element takes over from the elements around it. label means that it is part of the label of a disabled checkbox. */
  interface Outer {
    id?: string; hidden: boolean; off: boolean; label: boolean; moving: boolean;
    /** The opacities of all outer elements multiplied together. */ alpha: number;
    /** People write in here. A part that cannot be changed, such as the name of a person in a comment, was put there by them, too. */ rich: boolean;
    /** The range where things inside can be seen, including what scrolling can reach. */ reach: Box;
    /** What the clip-path of outer elements leaves. Unlike overflow, it also cuts floating elements. */ kept?: Box;
    /** How far things were pushed by rendering a skipped group. Taken back when reporting the current position. */ dx: number; dy: number;
    /** The place in the page as a number (UiNode.spot), and how many children of each kind have come so far. */ spot: number; kids: Map<string, number>;
    style?: CSSStyleDeclaration; up?: Outer;
  }
  interface Box { l: number; t: number; r: number; b: number }
  const FAINT = 0.05, TOP = ':modal, :popover-open';
  const meet = (a: Box, b: Box): Box => ({ l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) });
  const boxOf = (r: DOMRect): Box => ({ l: r.left, t: r.top, r: r.right, b: r.bottom });
  /** The range that can be seen in one direction. The box itself if it clips, as far as scrolling can bring things into the visible part of the box if it scrolls, or else the outer range unchanged. */
  const span = (how: string, outer: [number, number], box: [number, number], all: () => [number, number]): [number, number] => {
    if (how === 'visible') return outer;
    const from = Math.max(outer[0], box[0]), to = Math.min(outer[1], box[1]);
    if (how !== 'auto' && how !== 'scroll') return [from, to];
    if (to <= from) return [0, 0];
    const [first, last] = all();
    return [from - (box[0] - first), to + (last - box[1])];
  };
  /** Whether hardly any of it is in the range that can be seen. */
  const missed = (r: DOMRect, reach: Box, kept?: Box): boolean => { const seen = kept ? meet(reach, kept) : reach; return Math.min(r.right, seen.r) - Math.max(r.left, seen.l) < Math.min(3, r.width - 0.5) || Math.min(r.bottom, seen.b) - Math.max(r.top, seen.t) < Math.min(3, r.height - 0.5); };
  /** The range where things inside an element can be seen if it clips or scrolls them, including what scrolling can reach. undefined if it does neither. */
  const clipOf = (e: Element, s: CSSStyleDeclaration, r: DOMRect, reach: Box, source: Element): Box | undefined => {
    // A box with paint containment clips what is outside even without overflow.
    const confined = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain), how = (o: string) => (confined && o === 'visible' ? 'clip' : o);
    if (!((confined || s.overflowX !== 'visible' || s.overflowY !== 'visible') && e !== source && !(e instanceof SVGElement && e.parentElement instanceof SVGElement) && !/^(inline|contents|table-(row|header|footer|column).*)$/.test(s.display))) return undefined;
    const b = boxOf(r), side = s.overflowX !== s.overflowY && facing(e).side, [across, down] = side ? [s.overflowY, s.overflowX] : [s.overflowX, s.overflowY];
    let whole: Box | undefined;
    const all = () => (whole ??= contentOf(e, b, s));
    const [l, right] = span(how(across), [reach.l, reach.r], [b.l, b.r], () => [all().l, all().r]), [t, bottom] = span(how(down), [reach.t, reach.b], [b.t, b.b], () => [all().t, all().b]);
    return { l, t, r: right, b: bottom };
  };
  /** Whether it decides the position of floating elements (absolute, fixed) inside it. transform and contain have no effect on inline boxes. */
  const holds = (s: CSSStyleDeclaration, fixed: boolean) => s.display !== 'contents' && ((!fixed && s.position !== 'static') || s.filter !== 'none' || s.backdropFilter !== 'none' || s.contentVisibility === 'auto' || (s.display !== 'inline'
    && (s.transform !== 'none' || s.translate !== 'none' || s.rotate !== 'none' || s.scale !== 'none' || s.perspective !== 'none' || /paint|layout|strict|content/.test(s.contain) || /transform|filter|perspective/.test(s.willChange))));
  /** For an element that is fixed to the screen but tied to another element (CSS anchor) and scrolls along with it: what it is tied to. Only known when it is named in position-anchor. */
  const anchorOf = (e: Element, s: CSSStyleDeclaration): Element | undefined => {
    const name = (s as { positionAnchor?: string }).positionAnchor;
    if (!name?.startsWith('--') || s.position !== 'fixed') return undefined;
    const from = [...(e.getRootNode() as Document | ShadowRoot).querySelectorAll('*')].reverse().find((n) => n !== e && (getComputedStyle(n) as { anchorName?: string }).anchorName?.split(', ').includes(name));
    if (!from) return undefined;
    // If the name is only written and not used for the position, it stays fixed as usual. Remove the name for a moment and see whether the position changes.
    const spot = () => ['top', 'right', 'bottom', 'left'].map((side) => String(e.computedStyleMap().get(side))).join(), was = spot();
    const off = (s as { positionArea?: string }).positionArea === 'none' && e.animate({ positionAnchor: ['--none', '--none'] } as unknown as PropertyIndexedKeyframes, { duration: 1, fill: 'both' });
    if (!off) return from;
    try { return spot() !== was ? from : undefined; } finally { off.cancel(); }
  };
  /** Whether clip or clip-path has cut away all of it. */
  const erased = (s: CSSStyleDeclaration, r: DOMRect, lifted: boolean): boolean => {
    if (lifted && s.clip !== 'auto') {
      const [t, right, b, l] = s.clip.slice(5, -1).split(/[ ,]+/).map(parseFloat);
      if (right! - l! <= 1 || b! - t! <= 1) return true;
    }
    if (/^circle\(0(px|%)?[ )]/.test(s.clipPath)) return true;
    const left = trimmed(s, r, 1);
    return left !== undefined && (left.b - left.t <= 1 || left.r - left.l <= 1);
  };
  /** The box left by inset() or polygon() in clip-path. undefined if the shape is unknown. zoom is how much the element is enlarged. */
  const trimmed = (s: CSSStyleDeclaration, r: DOMRect | Box, zoom: number): Box | undefined => {
    const from = 'l' in r ? r : boxOf(r), w = from.r - from.l, h = from.b - from.t, size = (v: string, of: number) => (/^-?[\d.e-]+(px|%)$|^0$/.test(v) ? (v.endsWith('%') ? parseFloat(v) / 100 * of : parseFloat(v) * zoom) : NaN);
    const inset = s.clipPath.match(/^inset\(([^()]*?)( round .*)?\)$/)?.[1]?.split(' '), points = s.clipPath.match(/^polygon\((?:nonzero, |evenodd, )?([^()]*)\)$/)?.[1]?.split(', ').map((p) => p.split(' '));
    let kept: Box | undefined;
    if (inset) { const [t = '0', right = t, b = t, l = right] = inset; kept = { l: from.l + size(l, w), t: from.t + size(t, h), r: from.r - size(right, w), b: from.b - size(b, h) }; }
    if (points) { const xs = points.map((p) => from.l + size(p[0]!, w)), ys = points.map((p) => from.t + size(p[1]!, h)); kept = { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) }; }
    return kept && ![kept.l, kept.t, kept.r, kept.b].some(Number.isNaN) ? kept : undefined;
  };
  /** Whether the text in it cannot be seen although the element can. */
  const illegible = (s: CSSStyleDeclaration, r: DOMRect, outer: Outer): boolean => {
    if (s.fontSize === '0px') return true;
    // If a background is painted through transparent letters, the text can be seen. The background may be on an outer element.
    if (clear(s.getPropertyValue('-webkit-text-fill-color')) && s.textShadow === 'none') {
      let o: Outer | undefined = outer, at: CSSStyleDeclaration | undefined = s;
      while (at && !at.getPropertyValue('-webkit-background-clip').includes('text')) { at = o?.style; o = o?.up; }
      if (!at) return true;
    }
    if (s.textIndent === '0px') return false;
    const by = s.textIndent.endsWith('%') ? parseFloat(s.textIndent) / 100 * r.width : parseFloat(s.textIndent);
    return by <= -500 || (s.overflowX !== 'visible' && r.width > 0 && Math.abs(by) >= r.width);
  };
  /** Where the text and pictures inside an element are really drawn. */
  const inkOf = (e: Element) => { const g = document.createRange(); g.selectNodeContents(e); return [...g.getClientRects()].filter((q) => q.width > 1 && q.height > 1); };
  /** Whether it looks like a badge, with a background or border, or has another size than the text around it. Looks at inner elements on the touching side too. A <mark> that highlights found words is not a badge. */
  const badge = (n: Element, side: 'firstChild' | 'lastChild', size: number): boolean => {
    for (let at: Node | null = n; at instanceof Element; ) {
      const s = getComputedStyle(at);
      if (at.tagName !== 'MARK' && (fills(s) || Math.abs(parseFloat(s.fontSize) / size - 1) > 0.1)) return true;
      let next: Node | null = at[side];
      while (next && !(next instanceof Element) && !/\S/.test(next.nodeValue ?? '')) next = side === 'firstChild' ? next.nextSibling : next.previousSibling;
      at = next;
    }
    return false;
  };
  /**
   * Whether text split by tags still reads as one word, as in "un<b>done</b>" or "<a>Apple</a>s".
   * Even without a space it reads as separate if there is a gap or the font differs, as with close buttons and icon fonts. Links and badges right after a word, and a name and a value in elements of their own, also read as separate although they touch.
   */
  const fused = (a: Node, left: string, b: Node, right: string): boolean => {
    if (!/[\p{L}\p{N}]$/u.test(left) || !/^[\p{L}\p{N}]/u.test(right)) return false;
    const font = (n: Node) => getComputedStyle(n instanceof Element ? n : n.parentElement!).fontFamily, ink = (n: Node) => { const g = document.createRange(); g.selectNodeContents(n); return [...g.getClientRects()].filter((q) => q.width > 0); };
    if ((a instanceof Element || b instanceof Element) && a.parentElement && b.parentElement && font(a) !== font(b)) return false;
    const end = ink(a).at(-1), start = ink(b)[0];
    if (end && start && Math.abs(start.top - end.top) <= end.height / 2 && start.left - end.right >= end.height * 0.15) return false;
    // "1" and "2,000" are one number.
    if (/\p{N}$/u.test(left) && /^\p{N}/u.test(right)) return true;
    const size = parseFloat(getComputedStyle((a.parentElement ?? b.parentElement)!).fontSize), before = a instanceof Element ? a : undefined, after = b instanceof Element ? b : undefined;
    if ((before && badge(before, 'lastChild', size)) || (after && (after.matches('a[href]') || badge(after, 'firstChild', size)))) return false;
    // Headings that animate letter by letter are split into single letters.
    return !before || !after || [before, after].some((e) => e.tagName === 'MARK') || [before, after].every((e) => [...(e.textContent ?? '').trim()].length === 1);
  };
  const clear = (color: string) => /^rgba\(.*, 0\)$|\/ 0\)$/.test(color);
  const fills = (s: CSSStyleDeclaration) => s.backgroundImage !== 'none' || !clear(s.backgroundColor) || s.boxShadow !== 'none' || (s.outlineStyle !== 'none' && s.outlineWidth !== '0px') || ['Top', 'Right', 'Bottom', 'Left'].some((side) => (s as unknown as Record<string, string>)[`border${side}Width`] !== '0px');
  /** Whether an element without text draws something people can see, such as a background, border or picture. Elements we cannot look into count as drawn. */
  const paints = (e: Element, s: CSSStyleDeclaration): boolean => e instanceof SVGElement || /^(IMG|CANVAS|VIDEO|IFRAME|HR|OBJECT|EMBED|PROGRESS|METER)$/.test(e.tagName) || (e.tagName.includes('-') && !e.shadowRoot) || fills(s)
    || ['::before', '::after'].some((p) => { const q = getComputedStyle(e, p); return q.content !== 'none' && q.content !== 'normal' && q.display !== 'none' && (q.content !== '""' || fills(q)); });
  /** Whether it is inside a group with content-visibility: auto and is not drawn until it comes into view. */
  const unborn = (e: Element) => e.checkVisibility() && !e.checkVisibility({ contentVisibilityAuto: true });
  /** Whether it is a group whose inside has not been drawn yet. If it only has text, we cannot tell and assume so. Rendering a group that is already drawn changes nothing. */
  const unrolled = (e: Element, s: CSSStyleDeclaration): boolean => s.contentVisibility === 'auto' && waits(e.shadowRoot ?? e) !== false;
  /** Whether the first element inside that has a box is waiting to be drawn. For slots and display: contents, which have no box, look inside them. undefined if there is no box. */
  const waits = (from: Element | ShadowRoot): boolean | undefined => {
    const placed = from instanceof HTMLSlotElement ? from.assignedElements({ flatten: true }) : [];
    for (const c of placed.length ? placed : from.children) {
      const answer = c.checkVisibility() ? unborn(c) : getComputedStyle(c).display === 'contents' ? waits(c.shadowRoot ?? c) : undefined;
      if (answer !== undefined) return answer;
    }
    return undefined;
  };
  /** Finds groups that are not drawn yet, without going into them. Asking for positions inside is much slower than rendering them. */
  const rolled = (from: Element, visit: (e: Element) => void): Element[] => {
    const late: Element[] = [], walk = (e: Element) => {
      if (e !== from && unrolled(e, getComputedStyle(e))) { late.push(e); return; }
      visit(e);
      for (const c of e.children) walk(c);
      if (e.shadowRoot) for (const c of e.shadowRoot.children) walk(c);
    };
    walk(from);
    return late;
  };
  /**
   * Switches groups that are not drawn yet to the drawn state for a moment and looks. Before that their size is only an estimate, so we cannot know whether scrolling reaches them or whether they get cut off.
   * No attribute is changed and everything is put back before the screen is painted, so the app gets no signal.
   */
  const unfurl = <T>(late: Element[], look: () => T): T => {
    // A drawn group also clips what overflows and separates the layout inside from the outside. overflow and transform do that job instead.
    const forced = late.map((e) => [e, getComputedStyle(e)] as const).map(([e, s]) => [e, { contentVisibility: 'visible', ...(s.overflow === 'visible' ? { overflow: 'hidden' } : {}), ...(s.transform === 'none' ? { transform: 'translate(0px)' } : {}) }] as const)
      .map(([e, css]) => { const a = e.animate([css, css], { duration: 1_000, fill: 'both' }); a.pause(); return a; });
    try { const inner = late.flatMap((e) => rolled(e, () => {})); return inner.length ? unfurl(inner, look) : look(); } finally { for (const a of forced) a.cancel(); }
  };
  /** Whether overflowing content continues to the left (x) or upwards (y). The writing direction and reversed flex boxes decide this. */
  const backward = (s: CSSStyleDeclaration, flex = /flex/.test(s.display)): { x: boolean; y: boolean } => {
    const rtl = s.direction === 'rtl', row = s.flexDirection.startsWith('row'), turned = flex && s.flexDirection.endsWith('reverse'), wrapped = flex && s.flexWrap === 'wrap-reverse';
    const line = (s.writingMode === 'sideways-lr' ? !rtl : rtl) !== (row ? turned : wrapped), stack = s.writingMode.endsWith('-rl') !== (row ? wrapped : turned);
    return s.writingMode === 'horizontal-tb' ? { x: line, y: stack } : { x: stack, y: line };
  };
  /** The part of the whole document that scrolling can show. */
  const pageBox = (source: Element): Box => {
    // A writing direction set on body applies to the whole window too.
    const root = document.documentElement, s = getComputedStyle(source), back = backward(getComputedStyle(document.body ?? root), false);
    const all = document.scrollingElement ?? root, l = (back.x ? root.clientWidth - all.scrollWidth : 0) - scrollX, t = (back.y ? root.clientHeight - all.scrollHeight : 0) - scrollY, cut = (how: string) => how === 'hidden' || how === 'clip';
    return { ...(cut(s.overflowX) ? { l: 0, r: innerWidth } : { l, r: l + all.scrollWidth }), ...(cut(s.overflowY) ? { t: 0, b: innerHeight } : { t, b: t + all.scrollHeight }) };
  };
  /** The element whose scroll settings apply to the whole window. If html has none, those of body are used. If it has some, body is an ordinary box that scrolls its own content. */
  const portOf = (): Element => (/visible/.test(getComputedStyle(document.documentElement).overflow) && document.body ? document.body : document.documentElement);
  const NOTHING = { seen: '', said: '', told: '', raw: '', ink: false }, NO_BOX = new DOMRect(), ICONS = new Set<Role>(['button', 'link', 'tab', 'menuitem', 'option', 'heading']);
  /** What an element shows, joined in order. */
  interface Texts { /** The text people can see. */ seen: string; /** Also has text hidden to give a name. */ said: string; /** What a screen reader reads. */ told: string; /** The text with boundaries. */ raw: string }
  /** The text in the letters that people see. */
  const cased = (how: string, t: string): string => (how === 'uppercase' ? t.toUpperCase() : how === 'lowercase' ? t.toLowerCase() : how === 'capitalize' ? t.replace(/(?<![\p{L}\p{N}'\u2019])\p{L}/gu, (c) => c.toUpperCase()) : t);
  const DIALOG = 'dialog,[role=dialog],[role=alertdialog],[aria-modal=true]', LIVE = '[role=alert],[role=status],output,[aria-live=polite],[aria-live=assertive]';
  type Lined = { place: number; e: Element; r: DOMRect }; type Layer = { place: number; end: number; r: DOMRect; z: number; e: Element; /** Missing if it stays in place and only its order is set. It was not raised to cover the text below. */ kind: UiNode['float'] };
  /** Records which lines are covered by windows, menus and messages with text in them (UiNode.covers). If those lines are still there after it closes, only the window went away. */
  const overlaps = (nodes: PackedNode[], lined: Lined[], layers: Layer[]): void => {
    if (!layers.some((w) => w.kind)) return;
    // Tables and maps that position every item have thousands of floating things. Lines are collected by height, and only the ones nearby are compared.
    type Item = { l: Lined; box: Box; ink?: Box[] };
    const BAND = 128, boxed = (q: DOMRect): Box => ({ l: q.left, t: q.top, r: q.right, b: q.bottom }), hits = (a: Box, b: Box) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
    const items = lined.map((l): Item => ({ l, box: boxed(l.r) })).sort((a, b) => a.l.place - b.l.place), own = new Set(lined.map((l) => l.e)), bands = new Map<number, Item[]>(), tall: Item[] = [];
    for (const item of items) {
      const from = Math.floor(item.box.t / BAND), to = Math.floor(item.box.b / BAND);
      if (to - from > 8) tall.push(item);
      else for (let k = from; k <= to; k++) { const all = bands.get(k); if (all) all.push(item); else bands.set(k, [item]); }
    }
    const near = (b: Box): Iterable<Item> => {
      const from = Math.floor(b.t / BAND), to = Math.floor(b.b / BAND);
      if (to - from > bands.size) return items;
      const all = new Set(tall);
      for (let k = from; k <= to; k++) for (const item of bands.get(k) ?? []) all.add(item);
      return all;
    };
    /** Whether the group has a line with text. Lines are kept in the order they appear. */
    const spoken = (w: Layer) => { let lo = 0, hi = items.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (items[mid]!.l.place < w.place) lo = mid + 1; else hi = mid; } return lo < items.length && items[lo]!.l.place < w.end; };
    /** Where the text of this line is drawn, without the other lines inside it. */
    const ink = (item: Item): Box[] => {
      if (item.ink) return item.ink;
      const all: Box[] = item.ink = [], g = document.createRange(), walk = (e: Element) => {
        for (const c of e.shadowRoot ? e.shadowRoot.childNodes : e instanceof HTMLSlotElement && e.assignedNodes().length ? e.assignedNodes() : e.childNodes) if (c instanceof Element) { if (!own.has(c)) walk(c); } else if (c.nodeType === 3 && /\S/.test(c.nodeValue ?? '')) { g.selectNodeContents(c); for (const q of g.getClientRects()) all.push(boxed(q)); }
      };
      walk(item.l.e);
      // The text of <input type="submit"> is not inside the element. For a line with nothing but buttons, the text is looked at in the button's own line.
      if (item.l.e instanceof HTMLInputElement) all.push(item.box);
      return all;
    };
    /** For each element, the groups around it from the outside in. Inner groups are recorded first. */
    const order = [...layers].sort((a, b) => a.place - b.place), around = new Map<number, Layer[]>();
    const open: Layer[] = [], wanted = [...new Set([...items.map((q) => q.l.place), ...order.map((w) => w.place)])].sort((a, b) => a - b);
    let k = 0;
    for (const at of wanted) { while (open.length && open.at(-1)!.end <= at) open.pop(); for (; k < order.length && order[k]!.place <= at; k++) { while (open.length && open.at(-1)!.end <= order[k]!.place) open.pop(); if (order[k]!.end > at) open.push(order[k]!); } around.set(at, [...open]); }
    const peers = (a: Layer, b: Layer) => a.kind === 'placed' && b.kind === 'placed' && a.e.parentElement === b.e.parentElement && a.e.tagName === b.e.tagName && (a.e.className === b.e.className || [...a.e.classList].some((c) => b.e.classList.contains(c)));
    for (const w of layers) {
      if (!w.kind || !spoken(w)) continue;
      const box = boxed(w.r), under: Item[] = [], mine = around.get(w.place)!;
      for (const item of near(box)) {
        const at = item.l.place;
        if ((at >= w.place && at < w.end) || !hits(item.box, box)) continue;
        // Compare the order of the outermost groups that do not contain each other. A line in no group is below them.
        const theirs = around.get(at)!;
        let i = 0;
        while (mine[i] && mine[i] === theirs[i]) i++;
        const a = mine[i] ?? w, b = theirs[i];
        // Positioned items next to each other, such as calendar events or map labels, are not windows even if they overlap.
        if (b && peers(a, b)) continue;
        if ((b ? a.z > b.z || (a.z === b.z && a.place > b.place) : a.z >= 0) && ink(item).some((q) => hits(q, box))) under.push(item);
      }
      if (under.length) nodes[w.place]!.covers = under.map((q) => nodes[q.l.place]!.id);
      nodes[w.place]!.float = w.kind;
    }
  };
  const readOnce = () => {
    const source = portOf();
    if (!lazy) { const page = readThrough(source); if (page) return page; lazy = true; }
    // Whether it is visible is decided as if it were drawn. The position reported is the current one.
    return opened((places) => readThrough(source, places))!;
  };
  /** Renders every group that is not drawn yet and looks. The scroll position stays as it is. */
  const opened = <T>(look: (places: Map<Element, DOMRect>) => T): T => {
    const places = new Map<Element, DOMRect>(), scrolled: Element[] = [];
    const late = document.body ? rolled(document.body, (e) => { places.set(e, e.getBoundingClientRect()); if (e.scrollTop || e.scrollLeft) scrolled.push(e); }) : [];
    for (const e of late) places.set(e, e.getBoundingClientRect());
    if (scrollX || scrollY) scrolled.push(document.scrollingElement ?? document.documentElement);
    // If the document gets shorter meanwhile, the browser pulls the scroll back. With scroll anchoring on, it is put back when the groups are skipped again, without stopping a smooth scroll of the app.
    const kept = late.length ? scrolled.filter((e) => getComputedStyle(e).overflowAnchor === 'none').map((e) => { const a = e.animate([{ overflowAnchor: 'auto' }, { overflowAnchor: 'auto' }], { duration: 1_000, fill: 'both' }); a.pause(); return a; }) : [];
    const was = scrolled.map(placeOf), back = peek(scrolled);
    try { return unfurl(late, () => look(places)); } finally {
      const moved = late.length && scrolled.some((e, i) => !alike(placeOf(e), was[i]!));
      for (const a of kept) a.cancel();
      if (moved) back();
    }
  };
  /** Whether the page had groups that are drawn only when they come into view. */
  let lazy = false;
  /** places: positions before the groups were rendered. Without it nothing was rendered, and meeting a group that is not drawn stops the reading and returns undefined. */
  const readThrough = (source: Element, places?: Map<Element, DOMRect>) => {
    let stopped = false;
    turns = new Map();
    /** Many elements have the same classes, so each combination is sent once. */
    const kinds = new Map<string, number>(), kindOf = (tag: string, e: Element) => { const kind = `${tag} ${e.getAttribute('class') ?? ''}`.trim(), known = kinds.get(kind) ?? kinds.size; kinds.set(kind, known); return known; };
    const nodes: PackedNode[] = [], unseen: Page['unseen'] = [], focus = deepFocus(), lined: Lined[] = [], layers: Layer[] = [];
    const endless = new Set(document.getAnimations().filter((a) => a.playState === 'running' && forever(a)).map((a) => (a.effect as KeyframeEffect | null)?.target));
    const page = pageBox(source), view: Box = { l: 0, t: 0, r: innerWidth, b: innerHeight };
    /** The range and opacity passed on to what is inside an element. cut tells whether the element itself has been cut off. */
    const enter = (e: Element, s: CSSStyleDeclaration, r: DOMRect, outer: Outer): Pick<Outer, 'reach' | 'alpha' | 'kept'> & { cut: boolean } => {
      let { reach, alpha, kept: left } = outer;
      const where = s.position, fixed = where === 'fixed', lifted = fixed || where === 'absolute';
      if (lifted && e.matches(TOP)) { alpha = 1; reach = fixed && missed(r, view, undefined) && anchorOf(e, s) ? page : view; left = undefined; }
      else if (lifted) {
        let o: Outer | undefined = outer;
        while (o?.style && !holds(o.style, fixed)) o = o.up;
        reach = o?.style ? o.reach : fixed && !(missed(r, view, undefined) && anchorOf(e, s)) ? view : page;
      }
      const opacity = s.opacity;
      if (opacity !== '1') alpha *= parseFloat(opacity);
      const scale = () => ((e as HTMLElement).offsetWidth ? r.width / (e as HTMLElement).offsetWidth : 1), clip = clipOf(e, s, r, reach, source);
      if (s.clipPath !== 'none' && s.display !== 'contents') { const own = trimmed(s, r, scale()); left = own && left ? meet(own, left) : own ?? left; }
      const erases = erased(s, r, lifted) || (clip !== undefined && (r.width <= 1 || r.height <= 1)), cut = erases || (r.width > 0 && r.height > 0 && (missed(r, reach, left) || (s.display === 'inline' && !inside(r, reach, left) && [...e.getClientRects()].every((line) => missed(line, reach, left)))));
      // Even if a box is out of view, the elements inside may be visible if it does not clip, as with product rows that scroll sideways.
      if (erases) reach = { l: 0, t: 0, r: 0, b: 0 };
      else if (clip) reach = clip;
      return { reach, alpha, cut, kept: left };
    };
    const inside = (r: DOMRect, reach: Box, kept?: Box): boolean => { const seen = kept ? meet(reach, kept) : reach; return r.left >= seen.l && r.top >= seen.t && r.right <= seen.r && r.bottom <= seen.b; };
    /** Walks through the boxes of a closed shadow root and works out what each piece of slotted text and each slotted element takes over. What is missing here is not drawn. The elements of the shadow root itself are not read. */
    const threaded = (root: ShadowRoot, outer: Outer): Map<Node, Outer> => {
      const into = new Map<Node, Outer>(), walk = (e: Element, outer: Outer) => {
        const s = getComputedStyle(e);
        if (s.display === 'none' || s.contentVisibility === 'hidden') return;
        const { reach, alpha, kept } = enter(e, s, e.getBoundingClientRect(), outer), inner = { ...outer, reach, alpha, kept, style: s, up: outer };
        if (e instanceof HTMLSlotElement && e.getRootNode() === root) for (const n of e.assignedNodes()) into.set(n, inner);
        else for (const c of kids(e)) walk(c, inner);
      };
      for (const c of root.children) walk(c, outer);
      return into;
    };
    /**
     * Reads an element and everything inside it, and returns the text joined in order. seen is the text people can see, said also has text hidden to give a name, and ink tells whether anything is drawn at all.
     * told is what a screen reader reads: with the alt of pictures and without aria-hidden. raw is the text with boundaries, to be added to the line around it (UiNode.line).
     * written has the same texts as the app has written them, if CSS shows some of it in other letters.
     */
    const visit = (e: Element, outer: Outer): Texts & { ink: boolean; written?: Texts } => {
      const tag = e.tagName;
      if (stopped || tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') return NOTHING;
      // The title of an SVG picture is its name, like the alt of an image. People only see it in a tooltip.
      if (e instanceof SVGElement && /^(title|desc|metadata)$/.test(tag)) return tag === 'title' && titled(e.parentElement) === e ? { ...NOTHING, told: ` ${e.textContent} ` } : NOTHING;
      if (e.shadowRoot) watch(e.shadowRoot);
      const nth = (outer.kids.get(tag) ?? 0) + 1, spot = [...`${tag}${nth}`].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, outer.spot ^ 0x9e3779b);
      outer.kids.set(tag, nth);
      const id = idOf(e), style = outer.hidden ? null : getComputedStyle(e), hidden = !style || style.display === 'none', shown = !hidden && style!.visibility === 'visible';
      const place = nodes.push(undefined as never) - 1; // A parent comes before its children.
      const input = e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement || e instanceof HTMLSelectElement ? e : null;

      // What reacts to a tap may be a button around it. Being disabled is passed on to the inside.
      const native = e.matches(':disabled'), marked = e.getAttribute('aria-disabled') === 'true' || e.hasAttribute('inert');
      const acts = input !== null || tag === 'BUTTON' || (tag === 'A' && e.hasAttribute('href'));
      const inLabel = !acts && (outer.label || (e instanceof HTMLLabelElement && !!e.control?.matches(':disabled')));
      const moving = outer.moving || endless.has(e);
      const r = hidden ? NO_BOX : e.getBoundingClientRect(), was = hidden ? undefined : places?.get(e), dx = was ? was.x - r.x : outer.dx, dy = was ? was.y - r.y : outer.dy;
      // Whether people can see it: is it transparent, cut off, or somewhere scrolling cannot reach?
      if (!hidden && !places && unrolled(e, style!)) { stopped = true; return NOTHING; }
      const { reach, alpha, cut, kept } = hidden ? { ...outer, cut: false } : enter(e, style!, r, outer);
      const rich = outer.rich || (e as HTMLElement).isContentEditable === true;
      const inner: Outer = { id, hidden: hidden || style!.contentVisibility === 'hidden', off: outer.off || marked || (native && tag !== 'FIELDSET'), label: inLabel, moving, alpha, rich, reach, kept, dx, dy, spot, kids: new Map(), style: style ?? undefined, up: outer };
      const folded = tag === 'DETAILS' && !(e as HTMLDetailsElement).open ? { ...inner, hidden: true } : null, summary = folded && e.querySelector(':scope > summary');

      let seen = '', said = '', told = e instanceof HTMLImageElement ? ` ${e.alt} ` : '', raw = '', joined = false, prose = false, own = '', aside = '', words = false, ink = false, legible: boolean | undefined, written: (Texts & { own: string }) | undefined;
      const shade = sealed.get(e), into = shade && !inner.hidden ? threaded(shade, inner) : undefined;
      let last: Node | undefined;
      /** Adds to the line, with a boundary where it meets an inner element. */
      const add = (n: Node, t: string) => { if (last && !/[\n\u0001-\u0004]$/.test(raw) && !/^[\n\u0001-\u0004]/.test(t)) { if (!fused(last, raw, n, t)) raw += '\u0002'; } if (t !== '\n' || !raw.endsWith('\n')) raw += t; last = n; };
      if (shade) watch(shade);
      if (tag === 'BR') { seen = said = told = ' '; raw = '\n'; }
      else for (const n of e.shadowRoot ? e.shadowRoot.childNodes : e instanceof HTMLSlotElement && e.assignedNodes().length ? e.assignedNodes() : e.childNodes) {
        const place = into?.get(n), dim = place !== undefined && place.alpha < FAINT && alpha >= FAINT;
        if (n.nodeType === 1) {
          const c = visit(n as Element, into ? place ?? { ...inner, hidden: true } : folded && n !== summary ? folded : inner), silent = (n as Element).getAttribute('aria-hidden') === 'true', from = raw.length;
          if (dim) continue;
          if (c.written) written ??= { seen, said, told, raw, own };
          if (c.raw) { add(n, c.raw); joined = false; }
          if (written) {
            const w = c.written ?? c;
            written.seen += w.seen; written.said += w.said; if (!silent) written.told += w.told;
            if (raw.length > from) written.raw += raw.slice(from, raw.length - c.raw.length) + w.raw;
          }
          seen += c.seen; said += c.said; ink ||= c.ink; if (!silent) told += c.told;
        }
        else if (n.nodeType === 3 && shown && !input && (!into || (place && !dim))) {
          // Text slotted into a closed shadow root, or written in an element without a box, is judged by where the text is.
          const home = place ?? (!r.width && !r.height && style!.display === 'contents' ? inner : undefined);
          if (home) { const g = document.createRange(); g.selectNode(n); legible = home.style!.visibility === 'visible' && !missed(g.getBoundingClientRect(), home.reach, home.kept) && !illegible(home.style!, r, home.up!); }
          const t = n.nodeValue ?? '', as = cased(style!.textTransform, t);
          if (!words && /\S/.test(t)) words = true;
          if (as !== t) written ??= { seen, said, told, raw, own };
          said += as;
          told += as;
          if (written) { written.said += t; written.told += t; }
          const before = seen, from = raw.length;
          if (words && (legible ??= !cut && !illegible(style!, r, outer))) { seen += as; own += as; if (written) { written.seen += t; written.own += t; } } else if (words) aside += as; else { seen += as; if (written) written.seen += t; }
          if (seen !== before) { if (joined) { raw += as; last = n; } else add(n, as); if (written && raw.length > from) written.raw += raw.slice(from, raw.length - as.length) + t; joined = true; if (words && !prose && e.firstElementChild) prose = /^[^\p{L}\p{N}]*(\p{L}{2}|\p{L}+\s)/u.test(as); }
        }
      }
      if (input) { seen = said = told = raw = ''; written = undefined; }
      // Some buttons have their text as a value: <input type="submit" value="Save">.
      const value = e instanceof HTMLInputElement && /^(submit|button|reset)$/.test(e.type) ? squash(e.value) : '', caption = value && style ? cased(style.textTransform, value) : value;
      const role = roleOf(e, words), faint = alpha < FAINT;
      let at = { x: r.x + dx, y: r.y + dy, width: was?.width || r.width, height: was?.height || r.height }, drawn = shown && r.width > 0 && r.height > 0;
      // Text is drawn even without a box, as with display: contents. Take the place of the text as the place of the element.
      const read = squash(seen);
      if (shown && !drawn && read) {
        const marks = inkOf(e);
        if (marks.length) { const x = Math.min(...marks.map((m) => m.left)), y = Math.min(...marks.map((m) => m.top)); drawn = true; at = { x: x + dx, y: y + dy, width: Math.max(...marks.map((m) => m.right)) - x, height: Math.max(...marks.map((m) => m.bottom)) - y }; }
      }
      let visible = drawn && !cut && !faint;
      if (read || input) ink = true;
      const empty = visible && !ink && !paints(e, style!);
      if (visible && !empty) ink = true; else visible = false;
      // Checkboxes and code fields are often hidden and drawn with other elements. People tap the label or that drawing.
      if (input && drawn && !visible) {
        // Tapping its label does not open a select box, so the label cannot stand in for one that is hidden.
        const drawnLabel = input instanceof HTMLSelectElement ? undefined : [...input.labels ?? []].find((l) => { const b = l.getBoundingClientRect(); return b.width > 1 && b.height > 1 && l.checkVisibility({ opacityProperty: true, visibilityProperty: true }); });
        if (drawnLabel) { const b = drawnLabel.getBoundingClientRect(), there = places?.get(drawnLabel); visible = true; at = there ?? { x: b.x + dx, y: b.y + dy, width: b.width, height: b.height }; } else if (!cut && style!.pointerEvents !== 'none') visible = true;
      }
      const secure = e instanceof HTMLInputElement && e.type === 'password', tick = e instanceof HTMLInputElement && /^(checkbox|radio)$/.test(e.type);
      const typed = input ? !/^(checkbox|radio|button|submit|reset|image|file|hidden|select.*)$/.test(input.type) : (role === 'textbox' || role === 'combobox') && (e as HTMLElement).isContentEditable;
      const testId = e.getAttribute('data-testid') || e.id || undefined;
      const inField = input instanceof HTMLSelectElement ? !input.multiple && input.size <= 1 && input.selectedOptions[0]?.label : input?.matches(':placeholder-shown') ? (input as HTMLInputElement).placeholder : /^(text|search|email|url|tel|number|textarea)$/.test(input?.type ?? '') && input!.value;
      // Elements that start their own line, and buttons, also send the text with boundaries. If there are more lines inside, those are sent on their own.
      const control = input !== null || tag === 'BUTTON' || e.getAttribute('role') === 'button', across = !hidden && /^(inline|contents|ruby)/.test(style!.display), folds = e instanceof HTMLOptionElement && r.width === 0; // The list of a closed select box is not visible.
      const wording = (t: Texts & { own: string }, caption: string) => {
        const read = squash(t.seen), heard = (t.said === t.seen ? read : squash(t.said)) || caption || (ICONS.has(role) && visible && e instanceof HTMLElement && e.firstElementChild && !squash(t.told) ? squash(e.innerText) : ''), // A picture button whose name is hidden by making it transparent.
          plain = visible ? read || (caption && !illegible(style!, r, outer) ? caption : '') : heard, text = plain || (ICONS.has(role) ? heard : ''), listed = caption && visible ? caption : t.raw;
        return {
          plain, text: testId || words ? text : cutAt(text, 500, '…'), // Do not send all of the text again for every element that wraps the whole screen.
          name: nameOf(e, role, ICONS.has(role) || role === 'checkbox' || role === 'radio' || role === 'switch' ? squash(t.told) || heard : text) || undefined,
          own: ICONS.has(role) && role !== 'heading' && squash(t.own) !== text ? squash(t.own) || undefined : undefined,
          line: !faint && !folds && (control || !across) && /[^\s\u0001-\u0004]/.test(listed) ? listed.replace(/[^\S\n]+/g, ' ').replace(/ ?\n[ \n]*/g, '\n').replace(/^[\s\u0002]+|[\s\u0002]+$/g, '') : undefined,
        };
      };
      const { plain, text, name, line, own: direct } = wording({ seen, said, told, raw, own }, caption), code = written || caption !== value ? wording(written ?? { seen, said, told, raw, own }, value) : undefined;
      const other = code && { ...(code.name !== name && { name: code.name }), ...(code.text !== text && { text: code.text }), ...(code.own !== direct && { own: code.own }), ...(code.line !== line && { line: code.line }) };
      nodes[place] = {
        id, up: outer.id, role, secure: secure ? 1 : undefined, testId,
        name: name && name === text ? 1 : name, text: text || undefined, written: other && Object.keys(other).length ? other : undefined,
        value: input && !secure && !tick ? (input instanceof HTMLSelectElement ? [...input.selectedOptions].map((o) => squash(o.label)).join(', ') : input.value) : undefined,
        own: direct,
        aside: aside && visible ? squash(aside) : undefined,
        silent: visible && !plain && text ? 1 : undefined, line: line === undefined ? undefined : line === text ? 1 : line, spot: line === undefined ? undefined : spot, live: !hidden && text && e.matches(LIVE) ? 1 : undefined, prose: prose ? 1 : undefined, drawn: inField || undefined, hint: inField && input!.matches(':placeholder-shown') ? 1 : undefined,
        at: [round(at.x), round(at.y), round(at.width), round(at.height)],
        hidden: visible ? undefined : !drawn ? 1 : cut ? 'cut' : faint ? 'faint' : 'empty',
        faint: drawn && !cut && !visible ? 1 : undefined, dim: visible && alpha < 1 ? round(alpha * 100) / 100 : undefined,
        off: outer.off || native || marked || inLabel ? 1 : undefined,
        anchor: e instanceof HTMLAnchorElement && /^#[^/!]/.test(e.hash) && e.href.split('#')[0] === location.href.split('#')[0] ? 1 : undefined, // "#/orders" is another screen.
        unsupported: e instanceof HTMLSelectElement || e instanceof HTMLOptionElement ? 'choose' : input?.type === 'file' ? 'upload' : undefined,
        editable: typed && !(input as HTMLInputElement | null)?.readOnly ? 1 : undefined,
        rich: rich ? 1 : undefined,
        search: input && (e.matches('[type=search],[role=searchbox]') || e.closest('search,[role=search]')) ? 1 : undefined,
        called: input && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && [...input.labels ?? []].some(pennedIn) ? 1 : undefined,
        checked: tick ? (e as HTMLInputElement).checked : e.hasAttribute('aria-checked') ? e.getAttribute('aria-checked') === 'true' : undefined,
        focused: e === focus && e !== document.body ? 1 : undefined,
        moving: moving ? 1 : undefined,
        row: tag === 'TR' || tag === 'ARTICLE' || /^(row|article|treeitem)$/.test(e.getAttribute('role') ?? '') ? 1 : undefined,
        // rowSpan is 0 for a cell that goes on until the end of the table.
        cell: e instanceof HTMLTableCellElement ? e.rowSpan || 1_000 : /^((grid)?cell|(row|column)header)$/.test(e.getAttribute('role') ?? '') ? 1 : undefined,
        kind: kindOf(e.getAttribute('role') === 'columnheader' ? 'TH' : tag, e),
      };
      if (line !== undefined) lined.push({ place, e, r });
      const kind = hidden ? undefined : e.matches(DIALOG) ? 'dialog' : style!.position === 'fixed' ? 'fixed' : style!.position === 'absolute' ? 'placed' : undefined;
      if (kind || (!hidden && style!.position !== 'static' && style!.zIndex !== 'auto')) layers.push({ place, end: nodes.length, r, z: e.matches(TOP) ? Infinity : parseInt(style!.zIndex) || 0, e, kind });
      if ((tag === 'IFRAME' || tag === 'CANVAS') && shown && r.width >= 10 && r.height >= 10) unseen.push({ id, what: tag === 'IFRAME' ? `iframe ${(e as HTMLIFrameElement).src.split(/[?#]/)[0]}` : 'canvas' });
      // The text of elements that start their own line is not glued together.
      if (hidden || (alpha < FAINT && outer.alpha >= FAINT)) return NOTHING;
      // The name of a button is made of the names inside it, not only of the text inside it.
      const given = squash(e.getAttribute('aria-label'));
      const passed = (t: Texts, line: string | undefined): Texts => {
        const told = given ? ` ${given} ` : t.told, raw = control ? `\u0001${(line ?? '').replace(/[\u0001-\u0004]/g, '').replace(/\n/g, ' ')}\u0004` : across ? t.raw : '\n';
        return across ? { seen: t.seen, said: t.said, told, raw } : { seen: ` ${t.seen} `, said: ` ${t.said} `, told: ` ${told} `, raw };
      };
      return { ...passed({ seen, said, told, raw }, line), ink, written: code && passed(written ?? { seen, said, told, raw }, code.line) };
    };
    if (document.body) visit(document.body, { hidden: false, off: false, label: false, moving: false, alpha: parseFloat(getComputedStyle(document.documentElement).opacity), rich: false, reach: page, dx: 0, dy: 0, spot: 0, kids: new Map() });
    if (stopped) return undefined;
    overlaps(nodes, lined, layers);
    return { nodes, kinds: [...kinds.keys()], unseen, slots: slotsNow(), address: location.pathname + location.search, born: epoch, revision, width: innerWidth, height: innerHeight };
  };

  const frame = () => new Promise((r) => requestAnimationFrame(r));
  /** How long nothing but a trinket has to change. */
  const CALM_MS = 300;
  // There is no point in waiting for animations that never end, such as a spinning icon. Only the elements in them are marked as moving.
  const forever = (a: Animation) => a.effect?.getTiming().iterations === Infinity;
  /** The longest time that a page takes to fade into the next one. */
  const SWAP_MS = 1_000;
  /**
   * A message such as "Added" may be shown by one animation: two seconds as it is, then it fades out. Waiting for the end of it would mean to look when the message is gone.
   * So an animation that has not begun to change a visible element yet, or that takes long until something is out of sight, is no reason to wait.
   */
  const idle = (a: Animation) => {
    const { effect } = a, t = effect?.getComputedTiming(), now = Number(a.currentTime ?? 0);
    if (!(effect instanceof KeyframeEffect) || !t || !effect.target) return false;
    // An error that is about to come up is transparent until then.
    if (now < (t.delay ?? 0) - CALM_MS) return parseFloat(getComputedStyle(effect.target).opacity) >= FAINT;
    const last = effect.getKeyframes().at(-1);
    return t.direction === 'normal' && Number(t.endTime) - now > SWAP_MS && !!last && (parseFloat(String(last.opacity)) < FAINT || last.visibility === 'hidden' || /translate\w*\([^)]*[1-9]/.test(String(last.transform)));
  };
  const moving = (but?: (a: Animation) => boolean) => document.getAnimations().some((a) => a.playState === 'running' && !forever(a) && !idle(a) && !but?.(a));
  /** The bar of a message is often drawn with ::after, or runs out as an animation. */
  const bar = (a: Animation) => {
    const { target, pseudoElement: part } = (a.effect ?? {}) as Partial<KeyframeEffect>;
    if (!target || !part) return trinket(target);
    const s = getComputedStyle(target, part); return /^(""|none|normal)$/.test(s.content) && Math.min(parseFloat(s.width), parseFloat(s.height)) <= 64;
  };
  const read: PageAgent['read'] = async (settleMs, more) => {
    spare = more;
    await frame();
    let settled = false, calm = false;
    if (settleMs > 0) {
      // The screen has settled if the DOM, the field values and the animations all stay the same for one frame. Only then is everything read, once.
      const deadline = performance.now() + settleMs;
      settling = true;
      for (let since = performance.now(), last = loud; !settled && !calm && performance.now() < deadline;) {
        const at = revision, values = silent(), quiet = !moving();
        await frame();
        const same = silent() === values;
        settled = quiet && !moving() && revision === at && same;
        if (loud !== last || !same || moving(bar)) { last = loud; since = performance.now(); } else calm = !settled && performance.now() - since >= CALM_MS;
      }
      settling = false;
    }
    const page = readOnce(), bare = !page.unseen.length && !page.nodes.some((n) => n.line !== undefined && !n.hidden) && document.body && !draws(document.body);
    return JSON.stringify({ ...page, settled, calm: calm || undefined, blank: bare ? (papered() ? 'picture' : true) : undefined });
  };

  /** Whether there is a picture behind the whole page. A color or a gradient is no picture, and an app that has crashed leaves it, too. */
  const papered = (): boolean => [document.documentElement, document.body].some((e) => [undefined, ...DRAWN].some((which) => {
    const s = getComputedStyle(e, which);
    return (!which || !/^(none|normal)$/.test(s.content)) && s.display !== 'none' && s.visibility === 'visible' && s.opacity !== '0' && s.backgroundImage.includes('url(');
  }));
  /** Whether anything inside is drawn that is not text. The background of a box as large as the screen does not count, since an app that has crashed may leave that. */
  const draws = (box: Element): boolean => [...kids(box)].some((e) => {
    const s = getComputedStyle(e), r = e.getBoundingClientRect(), seen = (color: string) => !/^transparent$|, 0\)$|\/ 0\)$/.test(color);
    if (s.display === 'none' || s.opacity === '0' || e.matches('script, style, template, noscript')) return false;
    const paints = s.visibility === 'visible' && r.width > 0 && r.height > 0 && (e.matches('img, svg, canvas, video, iframe, object, embed, input, textarea, select, button, progress, meter, hr, audio, [contenteditable]')
      || s.backgroundImage !== 'none' || ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width` as 'borderTopWidth']) > 0 && seen(s[`border${side}Color` as 'borderTopColor']))
      || (seen(s.backgroundColor) && r.width * r.height < (innerWidth * innerHeight) / 2) || DRAWN.some((which) => !/^(none|normal)$/.test(getComputedStyle(e, which).content)));
    return paints || draws(e);
  });

  // Finds changes that cause no event, such as a field value set by code.
  const silent = () => [...document.querySelectorAll('input,textarea,select')].map((e) => { const i = e as HTMLInputElement; return `${i.value.length}:${i.type === 'password' ? '' : i.value}:${i.checked}`; }).join('|');

  // This has to be registered before any code of the page to be able to block clicks that go to another element.
  let armed: { target: Element; at: Point; seen?: Reception | Told; tell?: (r: Reception | Told) => void } | undefined;
  const decide = (r: Reception | Told) => { if (armed && !armed.seen) { armed.seen = r; armed.tell?.(r); } };
  const guard = (ev: Event) => {
    if (!armed || !ev.isTrusted) return;
    const hit = ev.composedPath()[0] as Element;
    decide(belongs(hit, armed.target) ? { kind: 'yes' } : { kind: 'blocked', by: label(hit) });
    if (armed.seen!.kind === 'blocked') { ev.preventDefault(); ev.stopImmediatePropagation(); }
  };
  for (const t of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click', 'auxclick', 'dblclick', 'contextmenu']) window.addEventListener(t, guard, { capture: true });
  /** The last time the page loaded, or got or ran a piece of code that takes long. */
  let ran = 0;
  for (const type of ['resource', 'longtask']) try {
    new PerformanceObserver((list) => { for (const e of list.getEntries()) if (type === 'longtask' || (e as PerformanceResourceTiming).initiatorType === 'script') ran = Math.max(ran, e.startTime + e.duration); }).observe({ type, buffered: true });
  } catch { /* An old browser does not report long tasks. */ }
  const PRESSABLE = 'button, a[href], input, select, textarea, summary, label, [role=button], [role=link], [role=tab], [role^=menuitem], [role=option], [role=switch], [role=checkbox], [role=radio], [role=combobox]';
  const belongs = (hit: Element, target: Element) => {
    for (let e: Node | null = hit; e; e = (e as Element).assignedSlot ?? e.parentNode ?? (e as ShadowRoot).host ?? null) if (e === target) return true;
    // The ::before of a link often lies over its own text to make the whole row a link. Tapping it is tapping the link.
    let around = target.matches(PRESSABLE) ? null : outward(target);
    while (around && !around.matches(PRESSABLE)) around = outward(around);
    if (around === hit) return true;
    // The same is done with an empty layer inside the link. Something that people tap by itself or that covers only a part, such as a heart on a card, is not looked past.
    if (around && around.contains(hit) && hit.closest(PRESSABLE) === around && !hit.childElementCount && !/\S/.test(hit.textContent ?? '') && !hit.matches('img, svg, svg *, canvas, video, iframe')) {
      const over = hit.getBoundingClientRect(), under = target.getBoundingClientRect();
      if (over.left <= under.left + 1 && over.top <= under.top + 1 && over.right >= under.right - 1 && over.bottom >= under.bottom - 1) return true;
    }
    // The text of many buttons takes no touches itself, and the button around it does. Something that people tap by itself, such as a button that is off, is not looked past.
    for (let e: Element | null = target; e && getComputedStyle(e).pointerEvents === 'none' && !e.matches(PRESSABLE); e = outward(e)) if (outward(e) === hit) return !!hit.closest(PRESSABLE) || getComputedStyle(hit).cursor === 'pointer';
    // Tapping a link inside a label activates the link, not the checkbox.
    return hit.closest?.('label, a[href], button')?.matches('label') === true && hit.closest('label')!.control === target;
  };
  /** Elements confirmed to have a closed shadow root, and its inside. Once attached it never comes off. Knowing the inside, we can look at it just like an open one. */
  const sealed = new WeakMap<Element, ShadowRoot>();
  const rootOf = (e: Element): ShadowRoot | null => e.shadowRoot ?? sealed.get(e) ?? null;
  /** How many slots we can see. If the browser counts more in the whole document, the rest are in closed shadow roots. */
  const slotsNow = (): number => { shades = shades.filter((s) => s.deref()); return document.getElementsByTagName('slot').length + shades.reduce((n, s) => { const root = s.deref()!; return root.isConnected ? n + root.querySelectorAll('slot').length : n; }, 0); };
  /** The slot an element went into. assignedSlot does not report slots of closed shadow roots. */
  const slotOf = (n: Element): Element | null => { const root = n.assignedSlot ? undefined : n.parentElement && sealed.get(n.parentElement); return root ? [...root.querySelectorAll('slot')].find((s) => s.assignedElements().includes(n)) ?? null : n.assignedSlot; };
  /** The inner elements, joined the way they are drawn. */
  const kids = (e: Element): Iterable<Element> => rootOf(e)?.children ?? (e instanceof HTMLSlotElement && e.assignedElements().length ? e.assignedElements() : e.children);
  /** The element right around it. From inside a shadow root it leads to the outer document. */
  const outward = (n: Element): Element | null => slotOf(n) ?? n.parentElement ?? (n.getRootNode() as ShadowRoot).host ?? null;
  const within = (e: Element | null, box: Element | null) => { for (; e; e = outward(e)) if (e === box) return true; return false; };
  const faint = (e: Element) => {
    let alpha = 1;
    for (let n: Element | null = e; n; n = outward(n)) { alpha *= parseFloat(getComputedStyle(n).opacity); if (n.matches(TOP)) break; }
    return alpha < FAINT;
  };
  const hitAt = (at: Point) => {
    let hit = document.elementFromPoint(at.x, at.y);
    while (hit?.shadowRoot) { const inner = hit.shadowRoot.elementFromPoint(at.x, at.y); if (!inner || inner === hit) break; hit = inner; }
    return hit;
  };

  /** Returns all elements at that point from top to bottom, looking inside shadow roots too. */
  const pile = (root: Document | ShadowRoot, at: Point, all = new Set<Element>(), entered = new Set<ShadowRoot>()): Set<Element> => {
    for (const h of root.elementsFromPoint(at.x, at.y)) if (!all.has(h)) {
      // When asked from outside, everything in a shadow root is reported under the name of its host. The host's own place in the order is only right when asked from inside.
      const inner = rootOf(h);
      if (!inner || inner === root) all.add(h);
      else if (!entered.has(inner)) { entered.add(inner); pile(inner, at, all, entered); }
    }
    return all;
  };
  const alphaOf = (color: string): number => { const m = color.match(/^rgba\(.*, ([\d.e-]+)\)$/) ?? color.match(/\/ ([\d.e-]+)\)$/); return m ? parseFloat(m[1]!) : color === 'none' ? 0 : 1; };
  /** Opaque enough that people cannot see what is behind. */
  const OPAQUE = 0.99;
  /** A list split at the commas outside brackets. */
  const split = (list: string): string[] => {
    const all: string[] = [];
    let depth = 0, from = 0;
    for (let i = 0; i < list.length; i++) if (list[i] === '(') depth++; else if (list[i] === ')') depth--; else if (list[i] === ',' && !depth) { all.push(list.slice(from, i).trim()); from = i + 1; }
    return [...all, list.slice(from).trim()];
  };
  const COLORS = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/g;
  /** Whether this is a place where no picture can be taken. Where one can, it is more accurate than calculating or reading files. */
  let afar = false;
  /** The opacity of the faintest and strongest points of an image file, and the files not known yet. */
  const files = new Map<string, [thin: number, thick: number]>(), wanted = new Set<string>();
  /** The opacity of the faintest and strongest parts of a background. A gradient is never fainter or stronger than its colors. Not known if there is an image file. */
  const washOf = (s: CSSStyleDeclaration): [thin: number, thick: number] | undefined => {
    const base = alphaOf(s.backgroundColor), layers = split(s.backgroundImage), nth = (list: string, i: number) => { const all = list.split(', '); return all[i % all.length]!; };
    /** Whether a layer covers the background area without gaps. If it repeats, it does so wherever it starts. If one tile has size 0, it draws nothing. */
    const whole = (i: number, file = false) => {
      if (/^(repeat|round)$/.test(nth(s.backgroundRepeat, i))) return nth(s.backgroundOrigin, i) !== 'content-box' && !/(^| )0(px|%)?( |$)|calc/.test(nth(s.backgroundSize, i));
      const from = nth(s.backgroundOrigin, i), to = nth(s.backgroundClip, i), rim = ['Top', 'Right', 'Bottom', 'Left'] as const;
      // Image files have a size of their own, so without a set size they may be smaller than the area.
      return (file ? /^(cover|100% 100%)$/ : /^(auto|cover|100%|auto auto|100% 100%|100% auto)$/).test(nth(s.backgroundSize, i)) && /^[\d.]+% [\d.]+%$/.test(nth(s.backgroundPosition, i))
        && (from === to || (rim.every((side) => !parseFloat(s[`border${side}Width`])) && (from !== 'content-box' || rim.every((side) => !parseFloat(s[`padding${side}`])))));
    };
    if (s.backgroundImage === 'none') return [base, base];
    let thin = 1 - base, thick = 1 - base; // How much of what is behind shows through.
    for (const [i, layer] of layers.entries()) {
      const file = layer.match(/^url\("(.*)"\)$/)?.[1], known = file === undefined || !afar ? undefined : files.get(file);
      if (file !== undefined && afar && !known) wanted.add(file);
      if (known) { thin *= whole(i, true) ? 1 - known[0] : 1; thick *= 1 - known[1]; continue; }
      const colors = layer.match(COLORS);
      if (!/^(repeating-)?(linear|radial|conic)-gradient\(/.test(layer) || !colors || /currentcolor|color-mix|light-dark|none/i.test(layer)) return undefined;
      const alphas = colors.map(alphaOf);
      thin *= whole(i) ? 1 - Math.min(...alphas) : 1; thick *= 1 - Math.max(...alphas);
    }
    return [1 - thin, 1 - thick];
  };
  /** true if the background hides what is behind, false if it shows through, undefined if it is an image and cannot be known. alpha is the opacity with the outer elements multiplied in. */
  const solid = (s: CSSStyleDeclaration, alpha = parseFloat(s.opacity)): boolean | undefined => (alpha < OPAQUE || s.getPropertyValue('-webkit-background-clip').includes('text') ? false : ((wash) => alphaOf(s.backgroundColor) * alpha >= OPAQUE || (wash && (wash[0] * alpha >= OPAQUE || (wash[1] * alpha < OPAQUE ? false : undefined))))(washOf(s)));
  const MEDIA = /^(IMG|VIDEO|CANVAS|IFRAME|OBJECT|EMBED)$/i;
  /** Whether what the element draws hides what is behind it. The position is not considered. */
  const blocks = (e: Element, s: CSSStyleDeclaration, alpha = parseFloat(s.opacity)): boolean | undefined => {
    if (alpha < OPAQUE) return false;
    if (e instanceof SVGTextContentElement) return false;
    if (e instanceof SVGGeometryElement) return Math.max(alphaOf(s.fill) * parseFloat(s.fillOpacity), alphaOf(s.stroke) * parseFloat(s.strokeOpacity)) * alpha < OPAQUE ? false : undefined;
    if (afar && e instanceof HTMLImageElement && e.currentSrc) {
      const known = files.get(e.currentSrc);
      if (!known) wanted.add(e.currentSrc);
      else if (known[1] * alpha < OPAQUE) return solid(s, alpha);
      else if (known[0] * alpha >= OPAQUE && /^(fill|cover)$/.test(s.objectFit) && s.objectPosition.split(' ').every((p) => p === '0px' || (p.endsWith('%') && parseFloat(p) >= 0 && parseFloat(p) <= 100)) && /^(none|)$/.test(s.getPropertyValue('object-view-box')) && ![s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft, s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].some(parseFloat)) return true;
    }
    return MEDIA.test(e.tagName) || (e instanceof SVGElement && !(e instanceof SVGSVGElement)) ? undefined : solid(s, alpha);
  };
  const spans = (b: Box | undefined, at: Point) => !b || (at.x >= b.l - 1 && at.x <= b.r + 1 && at.y >= b.t - 1 && at.y <= b.b + 1);

  let suspected: Element[] = [];
  /** Elements that this time were confirmed to have no closed shadow root. One may be attached later without any way to notice, so they are asked about again at the next check. */
  let cleared = new WeakSet<Element>();
  /** Elements that may have a closed shadow root. From outside they look just like ordinary elements. */
  const mayHide = (e: Element) => !rootOf(e) && !cleared.has(e) && (e.tagName.includes('-') || /^(ARTICLE|ASIDE|BLOCKQUOTE|BODY|DIV|FOOTER|H[1-6]|HEADER|MAIN|NAV|P|SECTION|SPAN)$/.test(e.tagName));

  const DRAWN = ['::before', '::after'];
  /** What decides the position of floating elements inside: e itself or something around it, or the screen if there is none. */
  const baseOf = (e: Element, fixed: boolean): Element | null => {
    const known = area?.bases[fixed ? 1 : 0].get(e);
    if (known !== undefined) return known;
    const up = outward(e), base = holds(getComputedStyle(e), fixed) ? e : up && baseOf(up, fixed);
    area?.bases[fixed ? 1 : 0].set(e, base);
    return base;
  };
  /** Where ::before and ::after are. undefined if it cannot be calculated, and then they may be anywhere. If rotated or skewed, it is loose, and the box that holds all of it is given. */
  const drawnBox = (e: Element, q: CSSStyleDeclaration): Box & { loose?: boolean } | undefined => {
    const turn = q.transform === 'none' ? undefined : new DOMMatrixReadOnly(q.transform);
    if (!/absolute|fixed/.test(q.position) || (turn && !turn.is2D) || q.translate !== 'none' || q.scale !== 'none' || q.rotate !== 'none') return undefined;
    const fixed = q.position === 'fixed', base = baseOf(e, fixed);
    const px = (v: string) => parseFloat(v), wide = q.boxSizing === 'border-box' ? 0 : 1;
    const w = px(q.width) + wide * (px(q.paddingLeft) + px(q.paddingRight) + px(q.borderLeftWidth) + px(q.borderRightWidth)), h = px(q.height) + wide * (px(q.paddingTop) + px(q.paddingBottom) + px(q.borderTopWidth) + px(q.borderBottomWidth));
    if (base && !upright(base)) return undefined;
    const r = base?.getBoundingClientRect(), k = r && base instanceof HTMLElement && base.offsetWidth ? r.width / base.offsetWidth : 1, n = r && base instanceof HTMLElement && base.offsetHeight ? r.height / base.offsetHeight : 1;
    // Moving something by half of its own size to center it is common.
    const [ox, oy] = turn ? q.transformOrigin.split(' ').map(px) as [number, number] : [0, 0], corners = [[0, 0], [w, 0], [0, h], [w, h]].map(([x, y]) => (turn ? [ox + turn.a * (x! - ox) + turn.c * (y! - oy) + turn.e, oy + turn.b * (x! - ox) + turn.d * (y! - oy) + turn.f] : [x!, y!]));
    const xs = corners.map(([x]) => x!), ys = corners.map(([, y]) => y!);
    const x = (r && base ? r.left + (base.clientLeft - base.scrollLeft) * k : fixed ? 0 : -scrollX) + (px(q.left) + px(q.marginLeft)) * k, y = (r && base ? r.top + (base.clientTop - base.scrollTop) * n : fixed ? 0 : -scrollY) + (px(q.top) + px(q.marginTop)) * n;
    return [x, y, ...xs, ...ys].some(Number.isNaN) ? undefined : { l: x + Math.min(...xs) * k, t: y + Math.min(...ys) * n, r: x + Math.max(...xs) * k, b: y + Math.max(...ys) * n, loose: turn && (turn.b !== 0 || turn.c !== 0) };
  };
  /** Whether ::before or ::after is shaped so that it can overlap other content. If it is placed in the normal flow, it cannot. */
  const floats = (e: Element, q: CSSStyleDeclaration) => q.content !== 'none' && q.content !== 'normal' && q.display !== 'none' && (q.position !== 'static' || /grid/.test(getComputedStyle(e).display) || q.transform !== 'none' || q.translate !== 'none' || [q.marginTop, q.marginBottom, q.marginLeft, q.marginRight].some((m) => parseFloat(m) < 0));
  /** Whether a ::before or ::after that can overlap may have hidden the text at that point. */
  const paintsAt = (e: Element, q: CSSStyleDeclaration, at: Point) => q.visibility === 'visible' && !(parseInt(q.zIndex) < 0) && solid(q) !== false && spans(drawnBox(e, q), at);
  const drawsAt = (e: Element, at: Point) => DRAWN.some((which) => { const q = getComputedStyle(e, which); return floats(e, q) && paintsAt(e, q, at); });

  /** How far an opaque box shadow spreads outside the box. 0 if it is not large enough to hide the screen. */
  const spread = (shadow: string): number => (shadow === 'none' ? 0 : Math.max(0, ...[...shadow.matchAll(/([a-z]+\([^)]*\)) \S+px \S+px \S+px (\S+)px(?! inset)/g)].map((m) => (alphaOf(m[1]!) >= OPAQUE && parseFloat(m[2]!) >= 50 ? parseFloat(m[2]!) : 0))));
  /** Things that cannot be found by position. ghosts are elements that take no touches, drawn are ::before and ::after that take no touches, and glows are elements with a box shadow that spreads far. */
  interface Unseen { ghosts: Element[]; drawn: { e: Element; which: string }[]; glows: Element[]; roots: (Document | ShadowRoot)[] }
  let unseen: Unseen | undefined;
  /** How far a blur effect spreads text. A blur reaches up to three times its value, and two on top of each other reach about 1.5 times farther. */
  const hazeOf = (e: Element, which?: string): number => {
    const s = getComputedStyle(e, which);
    const all = `${s.filter} ${s.backdropFilter}`;
    if (all === 'none none') return 0;
    if (all.includes('url(')) return Infinity;
    const zoom = e instanceof HTMLElement && e.offsetWidth ? e.getBoundingClientRect().width / e.offsetWidth : 1;
    const reach = [...all.matchAll(/blur\(([\d.e+-]+)px\)/g)].map((m) => parseFloat(m[1]!) * 3), cast = [...all.matchAll(/drop-shadow\(.*?([\d.e+-]+)px ([\d.e+-]+)px ([\d.e+-]+)px\)/g)].map((m) => Math.max(Math.abs(parseFloat(m[1]!)), Math.abs(parseFloat(m[2]!))) + parseFloat(m[3]!) * 3);
    return [...reach, ...cast].reduce((a, b) => a + b, 0) * 1.5 * Math.max(1, zoom);
  };
  /** The farthest spread on the screen. */
  const hazeNow = (): number => Math.max(0, ...unseenNow().roots.flatMap((root) => [...root.querySelectorAll('*')]).flatMap((e) => [undefined, ...DRAWN.filter((which) => getComputedStyle(e, which).content !== 'none'), ...(e.matches(TOP) ? ['::backdrop'] : [])].map((which) => hazeOf(e, which))));
  /** Goes through the whole screen. Style rules and shadow roots can change without notice, so the result is only reused within one check. */
  const unseenNow = (): Unseen => {
    if (unseen) return unseen;
    const found: Unseen = { ghosts: [], drawn: [], glows: [], roots: [document] };
    const walk = (e: Element) => {
      const s = getComputedStyle(e);
      if (s.display === 'none') return;
      if (s.pointerEvents === 'none') found.ghosts.push(e);
      if (spread(s.boxShadow)) found.glows.push(e);
      if (!(e instanceof SVGElement)) for (const which of DRAWN) { const q = getComputedStyle(e, which); if (q.pointerEvents === 'none' && floats(e, q)) found.drawn.push({ e, which }); }
      const inner = rootOf(e);
      if (inner) { watch(inner); found.roots.push(inner); for (const c of inner.children) walk(c); }
      for (const c of e.children) walk(c);
    };
    walk(document.documentElement);
    return unseen = found;
  };
  const light = new CSSStyleSheet();
  // Adds an ID that belongs to no element to raise the priority above what the app wrote with !important.
  light.replaceSync(['', '::before', '::after'].map((which) => `:is(*,#q#q#q#q#q)${which}`).join() + '{pointer-events:auto!important}');
  let lit = false;
  /** Makes elements that take no touches findable by position, only while looking. It is undone within the same task, so nothing is painted and the app is not told. */
  const inLight = <T>(look: () => T): T => {
    const { roots } = unseenNow(), turns = () => document.getAnimations().filter((a) => a instanceof CSSTransition && a.transitionProperty === 'pointer-events'), theirs = new Set(turns());
    const still = () => { for (const a of turns()) if (!theirs.has(a)) { hushed = true; a.cancel(); } };
    for (const root of roots) root.adoptedStyleSheets = [...root.adoptedStyleSheets, light];
    lit = true;
    try { still(); return look(); } finally {
      lit = false;
      for (const root of roots) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((x) => x !== light);
      still();
      if (hushed) requestAnimationFrame(() => requestAnimationFrame(() => { hushed = false; }));
    }
  };

  /** Whether z-index has put target behind the background of the outer element h. */
  const sunk = (target: Element, h: Element) => { for (let n: Element | null = target; n && n !== h; n = outward(n)) if (parseInt(getComputedStyle(n).zIndex) < 0) return true; return false; };
  /** Which way the directions inside the element point on the screen, and the scale. All outer transforms are multiplied in; moves are left out. */
  let turns = new Map<Element, DOMMatrix>();
  const PLAIN = new DOMMatrix(), ASKEW = new DOMMatrix('rotate(1deg)');
  const turnOf = (e: Element): DOMMatrix => {
    let turn = turns.get(e);
    if (turn) return turn;
    const s = getComputedStyle(e), up = outward(e), outer = up ? turnOf(up) : PLAIN, own = s.offsetPath === 'none' ? twist(s, 0, 0) : ASKEW; // We do not know how far something placed along a path is turned.
    turn = own ? outer.multiply(own) : outer;
    turns.set(e, turn);
    return turn;
  };
  /** Whether it is neither rotated nor mirrored, so that its top left is also its top left on the screen. True for rows mirrored back inside a mirrored list. */
  const upright = (h: Element): boolean => { const m = turnOf(h); const deep = !m.is2D && [m.m13, m.m14, m.m23, m.m24, m.m31, m.m32, m.m34].some((v) => Math.abs(v) > 1e-9); return m === PLAIN || (!deep && Math.abs(m.b) < 1e-6 && Math.abs(m.c) < 1e-6 && m.a > 0 && m.d > 0); };
  /** -1 if the element's right (x) or bottom (y) is reversed on the screen. side means it is turned on its side, with width and height swapped. kx and ky are the scale. */
  const facing = (e: Element) => {
    const m = turnOf(e), side = Math.abs(m.b) > Math.abs(m.a), zoom = (e as { currentCSSZoom?: number }).currentCSSZoom ?? 1;
    return { side, x: (side ? m.b : m.a) < 0 ? -1 : 1, y: (side ? m.c : m.d) < 0 ? -1 : 1, kx: Math.hypot(m.a, m.b) * zoom, ky: Math.hypot(m.c, m.d) * zoom };
  };
  /** Where the whole content of a scroll box is on the screen when the box is at b. */
  const contentOf = (e: Element, b: Box, s: CSSStyleDeclaration): Box => {
    const { side, x, y, kx, ky } = facing(e), back = backward(s);
    const along = (sign: number, k: number, lo: number, hi: number, all: number, now: number, turned: boolean): [number, number] => {
      const size = Math.max(all * k, hi - lo), from = (turned ? hi - lo - size : 0) - now * k;
      return sign > 0 ? [lo + from, lo + from + size] : [hi - from - size, hi - from];
    };
    const wide = along(x, kx, side ? b.t : b.l, side ? b.b : b.r, e.scrollWidth, e.scrollLeft, back.x), tall = along(y, ky, side ? b.l : b.t, side ? b.r : b.b, e.scrollHeight, e.scrollTop, back.y), [[l, r], [t, bottom]] = side ? [tall, wide] : [wide, tall];
    return { l, t, r, b: bottom };
  };
  /** Whether a background that fades in one direction hides that point. spot is the place of the text. undefined if the shape cannot be calculated, or if only corners that may have no strokes differ. */
  const fades = (h: Element, s: CSSStyleDeclaration, at: Point, alpha: number, spot: DOMRect): boolean | undefined => {
    const args = s.backgroundImage.match(/^linear-gradient\((.*)\)$/)?.[1], r = h.getBoundingClientRect(), size = [(h as HTMLElement).offsetWidth, (h as HTMLElement).offsetHeight] as const;
    if (!args || !size[0] || !size[1] || h.getClientRects().length !== 1 || s.backgroundSize !== 'auto' || s.backgroundPosition !== '0% 0%' || s.backgroundAttachment !== 'scroll' || /content-box|text/.test(`${s.backgroundOrigin} ${s.backgroundClip}`)
      || ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat((s as unknown as Record<string, string>)[`border${side}Width`]!)) || !upright(h)) return undefined;
    const list = split(args), way = list[0]!.match(COLORS) ? '' : list.shift()!, turn = way.match(/^([\d.e+-]+)deg/)?.[1] ?? ({ 'to top': '0', 'to right': '90', 'to bottom': '180', 'to left': '270' } as Record<string, string>)[way.replace(/ ?in .*$/, '')] ?? (/^(in .*)?$/.test(way) ? '180' : undefined);
    if (turn === undefined) return undefined;
    const rad = parseFloat(turn) * Math.PI / 180, [dx, dy] = [Math.sin(rad), -Math.cos(rad)], long = Math.abs(size[0] * dx) + Math.abs(size[1] * dy);
    const stops: { a: number; p?: number }[] = [];
    for (const one of list) {
      const color = one.match(COLORS)?.[0], places = one.replace(COLORS, '').trim().split(/ +/).filter(Boolean).map((p) => (/^-?[\d.e-]+%$/.test(p) ? parseFloat(p) / 100 : /^-?[\d.e-]+px$/.test(p) ? parseFloat(p) / long : NaN));
      if (!color || color.includes('none') || places.some(Number.isNaN)) return undefined;
      for (const p of places.length ? places : [undefined]) stops.push({ a: alphaOf(color), p });
    }
    // Colors without a position are spread evenly between their neighbors, and never come before an earlier color.
    stops[0]!.p ??= 0; stops.at(-1)!.p ??= 1;
    let last = -Infinity;
    for (const stop of stops) if (stop.p !== undefined) last = stop.p = Math.max(last, stop.p);
    for (let i = 1; i < stops.length; i++) if (stops[i]!.p === undefined) { let j = i; while (stops[j]!.p === undefined) j++; const from = stops[i - 1]!.p!; for (let k = i; k < j; k++) stops[k]!.p = from + (stops[j]!.p! - from) * (k - i + 1) / (j - i + 1); }
    const total = (v: number) => (1 - (1 - v) * (1 - alphaOf(s.backgroundColor))) * alpha, dense = (v: number) => total(v) >= OPAQUE;
    const there = (q: Point): number => {
      const x = (q.x - r.left) / r.width * size[0] - size[0] / 2, y = (q.y - r.top) / r.height * size[1] - size[1] / 2, t = (x * dx + y * dy) / long + 0.5;
      const next = stops.findIndex((stop) => stop.p! > t), b = stops[next === -1 ? stops.length - 1 : next]!, a = next > 0 ? stops[next - 1]! : b;
      return a === b ? a.a : a.a + (b.a - a.a) * (t - a.p!) / (b.p! - a.p!);
    };
    const mid = { x: spot.left + spot.width / 2, y: spot.top + spot.height / 2 }, seen = [at, { x: mid.x + (at.x - mid.x) * 0.6, y: mid.y + (at.y - mid.y) * 0.6 }].map(there);
    if (seen.every((v) => total(v) < 0.95)) return false;
    if (!seen.every(dense)) return undefined;
    // With two or more solid bands, the text may show between them even if every sampled point is hidden.
    return stops.filter((stop, i) => dense(stop.a) && (!i || !dense(stops[i - 1]!.a))).length > 1 ? undefined : true;
  };
  /** Whether there is background at that point when it is not painted under the border or padding. undefined if the area is unknown. */
  const washed = (h: Element, s: CSSStyleDeclaration, at: Point): boolean | undefined => {
    const clips = s.backgroundClip.split(', ');
    if (clips.every((c) => c === 'border-box')) return true;
    const px = (v: string) => parseFloat(v) || 0, deep = clips.includes('content-box') ? 1 : 0, r = h.getBoundingClientRect();
    const edge = { l: px(s.borderLeftWidth), t: px(s.borderTopWidth), r: px(s.borderRightWidth), b: px(s.borderBottomWidth) }, gap = { l: edge.l + deep * px(s.paddingLeft), t: edge.t + deep * px(s.paddingTop), r: edge.r + deep * px(s.paddingRight), b: edge.b + deep * px(s.paddingBottom) };
    if (!(gap.l + gap.t + gap.r + gap.b)) return true;
    if (!(h instanceof HTMLElement) || !h.offsetWidth || !h.offsetHeight || h.getClientRects().length !== 1) return undefined;
    const x = r.width / h.offsetWidth, y = r.height / h.offsetHeight, inside = (d: typeof gap) => at.x >= r.left + d.l * x && at.x < r.right - d.r * x && at.y >= r.top + d.t * y && at.y < r.bottom - d.b * y;
    if (!upright(h)) return undefined;
    if (inside(gap)) return true;
    return inside(edge) || [s.borderLeftColor, s.borderTopColor, s.borderRightColor, s.borderBottomColor].every((c) => alphaOf(c) < OPAQUE) ? false : undefined;
  };
  /**
   * Where an element paints its own background. An inline element with a box inside (a div inside a link with a background) also claims the area of that box, but does not paint there.
   * The first and last pieces are always lines of text, and those all have the same height, so a piece with another height, or with the same top and bottom as the inner box, is such an area.
   */
  const paintedOf = (h: Element): DOMRect[] => {
    const all = [...h.getClientRects()];
    if (all.length < 3 || getComputedStyle(h).display !== 'inline') return all;
    const held: DOMRect[] = [], line = all.at(-1)!.height || all[0]!.height, near = (a: number, b: number) => Math.abs(a - b) < 0.5;
    const look = (e: Element) => { for (const c of kids(e)) { const s = getComputedStyle(c); if (/^(inline|contents)$/.test(s.display)) look(c); else if (!/^(none|inline-|ruby)/.test(s.display) && s.float === 'none' && !/absolute|fixed/.test(s.position)) held.push(c.getBoundingClientRect()); } };
    look(h);
    return held.length ? all.filter((r) => near(r.height, line) && !held.some((b) => near(b.top, r.top) && near(b.bottom, r.bottom))) : all;
  };
  /** Whether the element hides target at that point. undefined if the rules cannot tell. */
  const hides = (h: Element, at: Point, target: Element, spot: DOMRect): boolean | undefined => {
    const drawn = () => (!mapped && drawsAt(h, at) ? undefined : false);
    if (!mapped && within(target, h)) return sunk(target, h) && solid(getComputedStyle(h)) !== false ? undefined : drawn();
    let odd = false, alpha = 1;
    for (let n: Element | null = h; n && !within(target, n); n = outward(n)) {
      const s = getComputedStyle(n);
      alpha *= parseFloat(s.opacity);
      odd ||= s.mixBlendMode !== 'normal' || s.maskImage !== 'none' || s.filter !== 'none';
      if (n.matches(TOP)) break;
    }
    if (alpha < OPAQUE) return false;
    if (h.matches(TOP) && solid(getComputedStyle(h, '::backdrop'))) return true;
    // A hit outside the box is overflowing text, ::before or something in a closed shadow root.
    if (!paintedOf(h).some((r) => spans({ l: r.left, t: r.top, r: r.right, b: r.bottom }, at))) return drawn();
    const s = getComputedStyle(h), own = blocks(h, s, alpha) ?? (afar && h instanceof HTMLElement && !MEDIA.test(h.tagName) ? fades(h, s, at, alpha, spot) : undefined), here = own ? washed(h, s, at) : own;
    return here === false ? drawn() : here && odd ? undefined : here;
  };
  /** The least that a see-through cover hides at that point. Several on top of each other end up hiding what is behind. If an outer element is see-through, layers inside it still let that much through, so they are not counted. */
  const veil = (h: Element, at: Point, target: Element): number => {
    const s = getComputedStyle(h), wash = (s.backgroundImage !== 'none' || alphaOf(s.backgroundColor)) && h instanceof HTMLElement && !within(target, h) ? washOf(s) : undefined;
    if (!wash?.[0] || s.getPropertyValue('-webkit-background-clip').includes('text')) return 0;
    for (let n: Element | null = h; n && !within(target, n); n = outward(n)) {
      const q = getComputedStyle(n);
      if (q.mixBlendMode !== 'normal' || q.maskImage !== 'none' || q.filter !== 'none' || (n !== h && parseFloat(q.opacity) < 1)) return 0;
      if (n.matches(TOP)) break;
    }
    const inside = paintedOf(h).some((r) => spans({ l: r.left, t: r.top, r: r.right, b: r.bottom }, at));
    return inside && washed(h, s, at) ? wash[0] * parseFloat(s.opacity) : 0;
  };

  const pen = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true });
  /** Keeps only the height where the strokes of the text are. A bar that hides all of the strokes may leave empty parts of the line above and below. */
  const strokesOf = (text: string, owner: Element): (r: DOMRect) => DOMRect => {
    const s = getComputedStyle(owner);
    if (!pen || owner instanceof SVGElement || s.writingMode !== 'horizontal-tb') return (r) => r;
    // In a paragraph where only the first letter or line has another size, we cannot know the size at each place. Use the line's area as it is.
    let block: Element = owner;
    while (/^(inline|contents|ruby)$/.test(getComputedStyle(block).display) && block.parentElement) block = block.parentElement;
    if (['::first-letter', '::first-line'].some((which) => getComputedStyle(block, which).fontSize !== getComputedStyle(block).fontSize)) return (r) => r;
    // Letter spacing is added after each letter and leaves a gap at the end of the line. The gap is on the side where writing ends, not where the box ends, and with mixed directions it cannot be known.
    const back = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/, turned = back.test(text), mixed = s.unicodeBidi.includes('override') || (turned && /\p{L}/u.test(text.replace(new RegExp(back, 'g'), '')));
    const gap = mixed ? 0 : Math.max(0, parseFloat(s.letterSpacing) || 0);
    pen.font = `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    // When missing characters are drawn with another font, the line height changes. The baseline is taken as a share of the line height, and the stroke height is used as measured.
    const m = pen.measureText(text.trim().slice(0, 200)), base = m.fontBoundingBoxAscent / (m.fontBoundingBoxAscent + m.fontBoundingBoxDescent);
    const zoom = owner instanceof HTMLElement && owner.offsetHeight ? owner.getBoundingClientRect().height / owner.offsetHeight : 1;
    return (r) => {
      const line = r.top + r.height * base, top = Math.max(r.top, line - m.actualBoundingBoxAscent * zoom), bottom = Math.min(r.bottom, line + m.actualBoundingBoxDescent * zoom);
      const tail = r.width > gap * zoom + 2 ? gap * zoom : 0;
      return bottom - top > 2 ? new DOMRect(r.left + (turned ? tail : 0), top, r.width - tail, bottom - top) : r;
    };
  };
  /** The color farthest from the original one. Magenta if it is transparent. */
  const farFrom = (color: string): string => {
    if (!pen) return '#f0f';
    pen.clearRect(0, 0, 1, 1); pen.fillStyle = color; pen.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
    return a! < 128 ? '#f0f' : `#${[r!, g!, b!].map((v) => (v < 128 ? 'f' : '0')).join('')}`;
  };
  /** The places to look at to see whether an element is visible, and the elements that hold the text there. */
  interface Spot { r: DOMRect; owner: Element; ink?: Node }
  /** If there is text, looks at where it is drawn first. If that does not tell, as with the hidden text of a picture button, looks at the box. */
  const spotsOf = (e: Element): [words: Spot[], boxes: Spot[]] => {
    const big = (r: DOMRect) => r.width > 1 && r.height > 1, spots: Spot[] = [];
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), g = document.createRange();
    for (let n = walker.nextNode(); n && spots.length < 40; n = walker.nextNode()) if (/\S/.test(n.nodeValue ?? '')) { g.selectNodeContents(n); const owner = n.parentElement ?? e, ink = strokesOf(n.nodeValue!, owner); for (const r of g.getClientRects()) if (big(r)) spots.push({ r: ink(r), owner, ink: n }); }
    return [spots, [e, ...labelsOf(e)].flatMap((x) => [...x.getClientRects()]).filter(big).map((r) => ({ r, owner: e }))];
  };
  /** A field that is drawn with another element, such as a styled checkbox or a code field. */
  const posed = (e: Element): e is HTMLInputElement => e instanceof HTMLInputElement && (e.type === 'checkbox' || e.type === 'radio' || faint(e));
  const labelsOf = (e: Element): Element[] => (posed(e) ? [...e.labels ?? []] : []);
  const inView = (r: DOMRect) => r.right > 0 && r.bottom > 0 && r.left < innerWidth && r.top < innerHeight;
  /** Whether it is inside the element or is its drawing. A picture on top of the real field is its look, not a cover. If it is much larger than the field or its label, it is not the look. */
  const looksOf = (e: Element): (h: Element) => boolean => {
    const labels = labelsOf(e), near = posed(e) ? [e, ...labels].map((x) => x.getBoundingClientRect()) : [], pad = 40;
    const l = Math.min(...near.map((n) => n.left)) - pad, r = Math.max(...near.map((n) => n.right)) + pad, t = Math.min(...near.map((n) => n.top)) - pad, b = Math.max(...near.map((n) => n.bottom)) + pad;
    return (h) => {
      if (within(h, e) || labels.some((x) => within(h, x))) return true;
      if (!near.length || h === e.parentElement || !within(h, e.parentElement)) return false;
      const box = h.getBoundingClientRect();
      return box.left >= l && box.right <= r && box.top >= t && box.bottom <= b;
    };
  };
  const inert = (e: Element) => { for (let n: Element | null = e; n; n = outward(n)) if (n.hasAttribute('inert')) return true; return false; };

  // For text that is outside the screen or behind something floating, whether scrolling would show it is calculated without scrolling. Moving for a moment and coming back would stop a smooth scroll of the app, and screens that snap would end up somewhere else.
  /** Whether we are calculating. Then the calculated order is used, not what was found by position. */
  let mapped = false;
  /** A group that moves together or is cut together: the inside of a box that scrolls or clips, or a sticky element. up is the group that e is in. Without one, it is fixed to the screen. */
  interface Frame { e: Element; up?: Frame; cuts: boolean; moves: boolean; stick?: Stick }
  /** Turns a place on the screen into the place with the outer transforms undone: (scale, offset) for each direction. */
  type Level = readonly [x: Offset, y: Offset];
  /**
   * Where a sticky element is now and where it would be if it did not stick. It moves only within hold and sticks to the visible part of port.
   * Where it sticks is decided by the layout, which knows nothing about elements that are moved or scaled. So the positions have every transform inside port undone, and level turns a place on the screen into them.
   */
  interface Stick { now: Box; rest: Box; hold: Element | null; port?: Frame; level: Level }
  /** Something that can overlap, and where it is. With which it is ::before or ::after, and with 'glow' a box shadow. loose means that the place cannot be calculated and a generous one is used. */
  interface Item extends Box { e: Element; which?: string; frame?: Frame; loose?: boolean }
  /** own is the group of the element's box and inner is the group of the text in it. shapes are the elements, itself included, that cut a shape with clip-path. */
  interface Home { own?: Frame; inner?: Frame; shapes: Element[] }
  /** The result of going through the whole screen once. items are grouped by what scrolls together. strangers are elements we have to ask about closed shadow roots, stirred are the properties changed by animations, and reaches and bases are the answers of reachOf and baseOf. */
  interface Area { root: Frame; source: Element; items: Map<Frame | undefined, Item[]>; homes: Map<Element, Home>; sticky: Frame[]; strangers: Element[]; stirred: Map<Element, Set<string>>; steps: Map<Element, Step>; paths: Map<Element, Step[]>; reaches: Map<Frame | undefined, Box>; bases: [Map<Element, Element | null>, Map<Element, Element | null>] }
  let area: Area | undefined;
  const mover = (f: Frame | undefined): Frame | undefined => { while (f && !f.moves) f = f.up; return f; };
  /** The group a floating element is placed in. */
  const lifted = (e: Element, fixed: boolean): Frame | undefined => { const up = outward(e); return up ? raised(up, fixed) : fixed ? undefined : areaNow().root; };
  /** The group that things floating right inside e are placed in. */
  const raised = (e: Element, fixed: boolean): Frame | undefined => { const base = baseOf(e, fixed); return base ? homeOf(base).inner : fixed ? undefined : areaNow().root; };
  const homeOf = (e: Element): Home => {
    const { homes, root, source, sticky } = areaNow(), known = homes.get(e);
    if (known) return known;
    const s = getComputedStyle(e), up = outward(e), outer: Home = up ? homeOf(up) : { inner: root, shapes: [] }, where = s.position, floating = where === 'fixed' || where === 'absolute', top = floating && e.matches(TOP);
    let own = top ? (where === 'fixed' ? undefined : root) : floating ? lifted(e, where === 'fixed') : outer.inner;
    if (!own && where === 'fixed') { const from = anchorOf(e, s); if (from) own = homeOf(from).own; }
    if (where === 'sticky') {
      let hold = up, port = own;
      while (hold && /^(inline|contents|table-row.*|table-header-group|table-footer-group)$/.test(getComputedStyle(hold).display)) hold = outward(hold);
      while (port && port !== root && !(port.cuts && /auto|scroll|hidden/.test(getComputedStyle(port.e).overflow))) port = port.up;
      const now = boxOf(e.getBoundingClientRect());
      sticky.push(own = { e, up: own, cuts: false, moves: true, stick: { now, rest: now, hold, port, level: [[1, 0], [1, 0]] } });
    }
    const kept = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain), clips = (kept || s.overflowX !== 'visible' || s.overflowY !== 'visible') && e !== source && !/^(inline|contents|table-(row|header|footer|column).*)$/.test(s.display);
    const home: Home = { own, inner: clips ? { e, up: own, cuts: true, moves: /auto|scroll/.test(s.overflow) } : own, shapes: top ? [] : s.clipPath === 'none' || s.display === 'contents' ? outer.shapes : [...outer.shapes, e] };
    homes.set(e, home);
    return home;
  };
  const areaNow = (): Area => {
    if (area) return area;
    const root: Frame = { e: document.scrollingElement ?? document.documentElement, cuts: false, moves: true }, source = portOf();
    const { items, sticky, strangers, stirred } = area = { root, source, items: new Map(), homes: new Map(), sticky: [], strangers: [], stirred: new Map(), steps: new Map(), paths: new Map(), reaches: new Map(), bases: [new Map(), new Map()] } as Area;
    const add = (group: Frame | undefined, item: Item) => { const all = items.get(group); if (all) all.push(item); else items.set(group, [item]); };
    /** Whether it is drawn. display: contents draws its inside although it has no box. */
    const drawn = (e: Element) => e.checkVisibility() || getComputedStyle(e).display === 'contents';
    // Asking more about every element slows down large screens. Only elements that change the group are looked at closely; the rest is checked when it overlaps.
    const walk = (e: Element, flow: Frame | undefined) => {
      const s = getComputedStyle(e);
      if (s.display === 'none') return;
      const where = s.position, r = e.getBoundingClientRect(), box = boxOf(r), sized = r.width > 0 && r.height > 0;
      const group = where === 'static' || where === 'relative' ? flow : mover(homeOf(e).own);
      if ((where === 'fixed' || where === 'absolute') && e.matches(TOP)) add(group, { e, l: -Infinity, t: -Infinity, r: Infinity, b: Infinity }); else if (sized) add(group, { e, ...box });
      if (e instanceof SVGElement) return; // Shapes inside are only looked at when they overlap.
      const more = sized ? spread(s.boxShadow) : 0;
      if (more) add(group, { e, which: 'glow', l: box.l - more, t: box.t - more, r: box.r + more, b: box.b + more });
      for (const which of DRAWN) {
        const q = getComputedStyle(e, which);
        if (!floats(e, q) || !drawn(e)) continue;
        const fixed = q.position === 'fixed', frame = /absolute|fixed/.test(q.position) ? raised(e, fixed) : homeOf(e).inner, at = drawnBox(e, q);
        add(mover(frame), { e, which, frame, loose: true, ...(at ? { ...at, loose: at.loose } : around(e, q)) });
      }
      // Closed shadow roots that draw slotted content were found while reading. One without slotted content has no children, or children that are not drawn.
      if ((!e.hasChildNodes() || e.tagName.includes('-')) && mayHide(e) && drawn(e)) strangers.push(e);
      const parent = r.width || r.height ? null : e.parentElement;
      if (parent && parent.firstElementChild === e && !parent.tagName.includes('-') && !e.getClientRects().length && !/none|contents/.test(s.display) && mayHide(parent) && drawn(parent)) strangers.push(parent);
      const shade = rootOf(e), inner = /auto|scroll/.test(s.overflow) ? mover(homeOf(e).inner) : group;
      if (shade) watch(shade);
      if (!lazy || !unrolled(e, s)) for (const c of kids(e)) walk(c, inner); // Inside a group that is not drawn yet, there is nothing that could hide anything.
    };
    walk(document.documentElement, root);
    for (const a of [document, ...shades.flatMap((s) => s.deref() ?? [])].flatMap((r) => r.getAnimations())) if (a.effect instanceof KeyframeEffect && a.effect.target && !a.effect.pseudoElement) {
      const { target } = a.effect, all = stirred.get(target) ?? new Set();
      stirred.set(target, all);
      for (const k of a.effect.getKeyframes()) for (const p in k) all.add(p);
    }
    if (sticky.length) {
      // Let go of the sticky position for a moment to measure the original place. No attribute is changed and it is undone before painting.
      // The sticky position is decided by the box before the element is scaled or moved. Undoing that too would shorten the scrollable length and make the browser pull the scroll back, so it is calculated.
      const free = { top: 'auto', right: 'auto', bottom: 'auto', left: 'auto' }, held: Animation[] = [];
      /** Its place with transforms undone, and the place of the box around it. */
      const place = ({ e, stick }: Frame) => { const level = levelOf(e, stick!.port?.e), { hold } = stick!; return { level, own: flat(level, untwisted(e, e.getBoundingClientRect())), hold: hold && flat(level, boxOf(hold.getBoundingClientRect())) }; };
      const now = sticky.map(place);
      try {
        for (const { e } of sticky) { const a = e.animate([free, free], { duration: 1_000, fill: 'both' }); a.pause(); held.push(a); }
        for (const [i, f] of sticky.entries()) {
          // If the box around it is sticky too, it is let go and moves as well. Subtract that much.
          const { level, own, hold } = now[i]!, freed = place(f);
          Object.assign(f.stick!, { level, now: own, rest: hold && freed.hold ? nudge(freed.own, hold.l - freed.hold.l, hold.t - freed.hold.t) : freed.own });
        }
      } finally { for (const a of held) a.cancel(); }
    }
    return area;
  };
  /** How the element is moved, scaled or rotated, as a matrix measured from the top left of its own box. undefined if it is not. */
  const twist = (s: CSSStyleDeclaration, w: number, h: number): DOMMatrix | undefined => {
    if (/^(inline|contents)$/.test(s.display) || (s.transform === 'none' && s.translate === 'none' && s.rotate === 'none' && s.scale === 'none')) return undefined;
    const size = (v: string, of: number) => [...v.matchAll(/([+-] )?(-?[\d.]+(?:e[+-]?\d+)?)(px|%)/g)].reduce((sum, [, sign, n, unit]) => sum + (sign === '- ' ? -1 : 1) * parseFloat(n!) * (unit === '%' ? of / 100 : 1), 0);
    const [ox = 0, oy = 0] = s.transformOrigin.split(' ').map(parseFloat), [x = '0px', y = '0px'] = s.translate === 'none' ? [] : s.translate.match(/calc\(.*?\)(?= |$)|\S+/g)!;
    const turn = s.rotate === 'none' ? [] : s.rotate.split(' '), axis = turn.length === 1 ? 'rotate(' : turn.length === 2 ? `rotate${turn[0]!.toUpperCase()}(` : `rotate3d(${turn.slice(0, 3).join()},`, scale = s.scale === 'none' ? '' : `scale3d(${[...s.scale.split(' '), ...(s.scale.includes(' ') ? [] : [s.scale]), '1'].slice(0, 3).join()})`;
    return new DOMMatrix(`translate(${ox + size(x, w)}px,${oy + size(y, h)}px) ${turn.length ? `${axis}${turn.at(-1)})` : ''} ${scale} ${s.transform === 'none' ? '' : s.transform} translate(${-ox}px,${-oy}px)`);
  };
  /** Where it would be if it were not moved, scaled or rotated. */
  const untwisted = (e: Element, r: DOMRect): Box => {
    const s = getComputedStyle(e), px = (v: string) => parseFloat(v) || 0, { offsetWidth, offsetHeight } = e as HTMLElement, edges = s.boxSizing === 'border-box' ? 0 : 1;
    // offsetWidth is a whole number. If something knows the fraction, use that.
    const exact = (whole: number, v: string, ...more: string[]) => { const n = px(v) + edges * more.reduce((sum, m) => sum + px(m), 0); return Math.abs(n - whole) <= 0.5 ? n : whole; };
    const w = exact(offsetWidth, s.width, s.paddingLeft, s.paddingRight, s.borderLeftWidth, s.borderRightWidth), h = exact(offsetHeight, s.height, s.paddingTop, s.paddingBottom, s.borderTopWidth, s.borderBottomWidth), own = twist(s, w, h);
    if (!own) return boxOf(r);
    // Keep the outer transforms and undo only its own. The center of the box stays the center after the transform.
    let outer = new DOMMatrix();
    for (let n = outward(e); n; n = outward(n)) { const m = twist(getComputedStyle(n), 0, 0); if (m) outer = m.multiply(outer); }
    const zoom = (e as { currentCSSZoom?: number }).currentCSSZoom ?? 1, mid = own.transformPoint(new DOMPoint(w / 2, h / 2)), x = (w / 2 - mid.x / mid.w) * zoom, y = (h / 2 - mid.y / mid.w) * zoom;
    const cx = r.left + r.width / 2 + outer.a * x + outer.c * y, cy = r.top + r.height / 2 + outer.b * x + outer.d * y, dx = zoom * (Math.abs(outer.a) * w + Math.abs(outer.c) * h) / 2, dy = zoom * (Math.abs(outer.b) * w + Math.abs(outer.d) * h) / 2;
    return { l: cx - dx, t: cy - dy, r: cx + dx, b: cy + dy };
  };
  /** Undoes every transform around the element inside port. */
  const levelOf = (e: Element, port: Element | undefined): Level => {
    let [[kx, x], [ky, y]] = [[1, 0], [1, 0]];
    for (let n = outward(e); n && n !== port; n = outward(n)) {
      const own = twist(getComputedStyle(n), 0, 0);
      if (!own) continue;
      const r = n.getBoundingClientRect(), u = untwisted(n, r), mx = r.width ? (u.r - u.l) / r.width : 1, my = r.height ? (u.b - u.t) / r.height : 1;
      // Something mirrored is measured from the opposite end once it is undone.
      [kx, x] = own.a < 0 ? [-kx * mx, u.r - (x - r.left) * mx] : [kx * mx, u.l + (x - r.left) * mx];
      [ky, y] = own.d < 0 ? [-ky * my, u.b - (y - r.top) * my] : [ky * my, u.t + (y - r.top) * my];
    }
    return [[kx, x], [ky, y]];
  };
  const flat = ([[kx, x], [ky, y]]: Level, b: Box): Box => { const xs = [b.l * kx + x, b.r * kx + x] as const, ys = [b.t * ky + y, b.b * ky + y] as const; return { l: Math.min(...xs), t: Math.min(...ys), r: Math.max(...xs), b: Math.max(...ys) }; };
  const nudge = (b: Box, x: number, y: number): Box => ({ l: b.l + x, t: b.t + y, r: b.r + x, b: b.b + y });
  /** The inside without the border. With pad, without the padding too. */
  const innerOf = (e: Element, pad = false): Box => {
    const b = boxOf(e.getBoundingClientRect()), s = getComputedStyle(e) as unknown as Record<string, string>, { side, x, y, kx, ky } = facing(e);
    const edge = (name: string, k: number) => k * (parseFloat(s[`border${name}Width`]!) + (pad ? parseFloat(s[`padding${name}`]!) : 0)), wide = [edge('Left', kx), edge('Right', kx)] as const, tall = [edge('Top', ky), edge('Bottom', ky)] as const;
    const [l, r] = x > 0 ? wide : [wide[1], wide[0]], [t, bottom] = y > 0 ? tall : [tall[1], tall[0]];
    return side ? { l: b.l + t, t: b.t + l, r: b.r - bottom, b: b.b - r } : { l: b.l + l, t: b.t + t, r: b.r - r, b: b.b - bottom };
  };
  /** For each scroll box, how much farther to pretend that it is scrolled. */
  type Drift = Map<Element, Offset>;
  /** How far the group moves on the screen when scrolled by that much. */
  const shifts = (drift: Drift): ((f: Frame | undefined) => Offset) => {
    const known = new Map<Frame, Offset>(), at = (f: Frame | undefined): Offset => {
      if (!f) return [0, 0];
      let v = known.get(f);
      if (!v) { const up = at(f.up), d = f.stick ? undefined : drift.get(f.e); known.set(f, v = f.stick ? stuck(f, up) : d ? [up[0] - d[0], up[1] - d[1]] : up); }
      return v;
    };
    /** How far it moves with transforms undone. It only differs from the screen inside elements that stick to the same port. */
    const levels = new Map<Frame, Offset>(), leveled = (f: Frame | undefined, port: Frame | undefined): Offset => { while (f && f !== port && !f.stick) f = f.up; const screen = at(f); return f && f !== port ? levels.get(f)! : screen; };
    const stuck = (f: Frame, up: Offset): Offset => {
      const { now, rest, hold, port, level } = f.stick!, s = getComputedStyle(f.e), away = port?.up ? at(port.up) : [0, 0] as const, zoomed = (e: Element) => (e as { currentCSSZoom?: number }).currentCSSZoom ?? 1;
      const view = port?.cuts ? nudge(innerOf(port.e, true), away[0], away[1]) : { l: 0, t: 0, r: innerWidth, b: innerHeight }, home = hold ? homeOf(hold) : undefined;
      // The side it sticks to follows the direction of the scroll box. In a mirrored box, top is at the bottom of the screen.
      const face = port?.cuts ? facing(port.e) : undefined, scale = zoomed(f.e) / (port?.cuts ? zoomed(port.e) : 1), ends = (sign: number | undefined, k: number | undefined, low: string, high: string) => ({ low: sign === -1 ? high : low, high: sign === -1 ? low : high, k: scale * (k ?? 1) });
      const rows = ends(face?.x, face?.kx, s.left, s.right), columns = ends(face?.y, face?.ky, s.top, s.bottom), [across, down] = face?.side ? [columns, rows] : [rows, columns];
      const room = !home ? { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity } : hold === port?.e ? nudge(contentOf(hold!, innerOf(hold!, true), getComputedStyle(hold!)), ...at(home.inner)) /* Something directly in the scroll box moves within the whole scrolled content. */ : nudge(flat(level, innerOf(hold!, true)), ...leveled(home.own, port)), from = leveled(f.up, port);
      const one = (from: number, size: number, { low, high, k }: { low: string; high: string; k: number }, sees: [number, number], fits: [number, number]) => {
        const gap = (v: string) => parseFloat(v) * (v.endsWith('%') ? (sees[1] - sees[0]) / 100 : k);
        let to = from;
        if (high !== 'auto') to = Math.min(to, Math.max(sees[1] - gap(high) - size, Math.min(from, fits[0])));
        if (low !== 'auto') to = Math.max(to, Math.min(sees[0] + gap(low), Math.max(from, fits[1] - size)));
        return to;
      };
      const to: Offset = [one(rest.l + from[0], rest.r - rest.l, across, [view.l, view.r], [room.l, room.r]) - now.l, one(rest.t + from[1], rest.b - rest.t, down, [view.t, view.b], [room.t, room.b]) - now.t];
      levels.set(f, to);
      return [up[0] + (to[0] - from[0]) / level[0][0], up[1] + (to[1] - from[1]) / level[1][0]];
    };
    return at;
  };
  /** Whether the point is not outside a rounded corner. The place is that of the element before rotation. */
  const inCorner = (e: Element, s: CSSStyleDeclaration, b: Box, at: Point): boolean => {
    const k = e instanceof HTMLElement && e.offsetWidth ? (b.r - b.l) / e.offsetWidth : 1, w = b.r - b.l, h = b.b - b.t;
    const radius = (v: string): [number, number] => { const [x = '0', y = x] = v.split(' '), size = (v: string, of: number) => (v.endsWith('%') ? parseFloat(v) / 100 * of : parseFloat(v) * k); return [size(x, w), size(y, h)]; };
    const all = [radius(s.borderTopLeftRadius), radius(s.borderTopRightRadius), radius(s.borderBottomRightRadius), radius(s.borderBottomLeftRadius)] as const;
    if (!all.some(([x]) => x)) return true;
    const fit = Math.min(1, w / (all[0][0] + all[1][0] || 1), w / (all[2][0] + all[3][0] || 1), h / (all[0][1] + all[3][1] || 1), h / (all[1][1] + all[2][1] || 1));
    return all.every(([rx, ry], i) => {
      const x = (i === 0 || i === 3 ? at.x - b.l : b.r - at.x) / (rx * fit || 1), y = (i < 2 ? at.y - b.t : b.b - at.y) / (ry * fit || 1);
      return !rx || !ry || x >= 1 || y >= 1 || (1 - x) ** 2 + (1 - y) ** 2 <= 1;
    });
  };
  const hits = (b: Box, at: Point) => at.x >= b.l && at.x < b.r && at.y >= b.t && at.y < b.b;
  /** Whether clip-path keeps that point of the screen. undefined if the shape is unknown. */
  const shaped = (shapes: Element[], q: Point, at: (f: Frame | undefined) => Offset): boolean | undefined => {
    let sure = true;
    for (const e of shapes) {
      const [x, y] = at(homeOf(e).own), r = e.getBoundingClientRect(), s = getComputedStyle(e), b = trimmed(s, r, e instanceof HTMLElement && e.offsetWidth ? r.width / e.offsetWidth : 1);
      if (b && !hits(b, { x: q.x - x, y: q.y - y })) return false;
      sure &&= b !== undefined && /^inset\([^()]*\)$/.test(s.clipPath) && !s.clipPath.includes('round') && upright(e);
    }
    return sure || undefined;
  };
  /** Whether the place is completely outside the visible part of the scroll box. */
  const rolledOut = (f: Frame | undefined, q: Box, at: (f: Frame | undefined) => Offset): boolean => {
    for (; f; f = f.up) if (f.cuts && f.moves) { const b = nudge(innerOf(f.e), ...at(f.up)); if (q.r <= b.l || q.l >= b.r || q.b <= b.t || q.t >= b.b) return true; }
    return false;
  };
  /** Whether the boxes that cut the group keep that point of the screen. With fixed, scroll boxes are ignored. */
  const uncut = (f: Frame | undefined, q: Point, at: (f: Frame | undefined) => Offset, fixed = false): boolean => {
    for (; f; f = f.up) if (f.cuts && !(fixed && f.moves)) {
      const [x, y] = at(f.up), p = { x: q.x - x, y: q.y - y }, s = getComputedStyle(f.e), b = innerOf(f.e), kept = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain);
      if ((kept || s.overflowX !== 'visible') && (p.x < b.l || p.x >= b.r)) return false;
      if ((kept || s.overflowY !== 'visible') && (p.y < b.t || p.y >= b.b)) return false;
      if (!inCorner(f.e, s, b, p)) return false;
    }
    return true;
  };
  /** Whether the element is really at that point. undefined if it is rotated and we cannot tell. */
  const onto = (h: Element, at: Point): boolean | undefined => {
    if (h instanceof SVGGeometryElement) {
      const m = h.getScreenCTM(), p = m && new DOMPoint(at.x, at.y).matrixTransform(m.inverse());
      return p ? h.isPointInFill(p) || (getComputedStyle(h).stroke !== 'none' && h.isPointInStroke(p)) : undefined;
    }
    const r = paintedOf(h).map(boxOf).find((b) => hits(b, at));
    if (!r) return false;
    return !upright(h) ? undefined : inCorner(h, getComputedStyle(h), r, at);
  };

  // Which of two overlapping things is on top follows the painting order in CSS 2.1 Appendix E. The browser cannot be asked about places outside the screen.
  /** stacks: whether its inside is painted as one layer. lifted: whether it is painted above the flow. atom: when its whole inside is painted at once (1 is float, 2 is together with the text). phase: when its own background is painted. plain: whether it is placed like text. bare: whether it has no box. */
  interface Step { e: Element; which?: string; top: boolean; stacks: boolean; lifted: boolean; z: number; atom: number; phase: number; order: number; plain: boolean; bare: boolean }
  const STACKS = /\b(opacity|filter|clip-path|mask|isolation|mix-blend-mode|position|view-transition-name)\b/, BOXED = /\b(transform|translate|scale|rotate|perspective|contain|offset-path)\b/;
  const boxed = (e: Element | null): Element | null => { while (e && getComputedStyle(e).display === 'contents') e = outward(e); return e; };
  const stepOf = (e: Element, which?: string): Step => {
    const { steps } = areaNow(), known = which ? undefined : steps.get(e);
    if (known) return known;
    const s = getComputedStyle(e, which), outer = boxed(which ? e : outward(e)), item = !!outer && /flex|grid/.test(getComputedStyle(outer).display) && !/absolute|fixed/.test(s.position), lifted = s.position !== 'static', plain = s.display === 'inline' && !MEDIA.test(e.tagName) && !(e instanceof SVGElement);
    const top = !which && e.matches(TOP), z = (lifted || item) && s.zIndex !== 'auto' ? parseInt(s.zIndex) : 0;
    // An animation that stays after its end makes a layer even if its value is back to normal.
    const stirs = which ? undefined : areaNow().stirred.get(e), turned = stirs !== undefined && ['opacity', 'filter', 'backdropFilter', ...(plain ? [] : ['transform', 'translate', 'scale', 'rotate', 'perspective'])].some((p) => stirs.has(p));
    const stacks = s.display !== 'contents' && (outer === null || top || ((lifted || item) && s.zIndex !== 'auto') || /fixed|sticky/.test(s.position) || s.opacity !== '1' || s.mixBlendMode !== 'normal' || s.filter !== 'none' || s.backdropFilter !== 'none' || s.clipPath !== 'none' || s.maskImage !== 'none' || s.isolation === 'isolate' || STACKS.test(s.willChange) || turned
      || (!plain && (s.transform !== 'none' || s.translate !== 'none' || s.scale !== 'none' || s.rotate !== 'none' || s.perspective !== 'none' || s.offsetPath !== 'none' || s.transformStyle === 'preserve-3d' || BOXED.test(s.willChange) || /paint|layout|strict|content/.test(s.contain) || s.contentVisibility !== 'visible')) || (s as unknown as Record<string, string>).viewTransitionName !== 'none');
    const inline = /^(inline|ruby)/.test(s.display) || MEDIA.test(e.tagName) || e instanceof SVGElement;
    const step: Step = { e, which, top, stacks, lifted: lifted && s.display !== 'contents', z, atom: s.display === 'contents' ? 0 : item || (inline && !plain) ? 2 : s.float !== 'none' && !/absolute|fixed/.test(s.position) ? 1 : 0, phase: inline ? 2 : 0, order: item ? parseInt(s.order) || 0 : 0, plain, bare: s.display === 'contents' };
    if (!which) steps.set(e, step);
    return step;
  };
  const drawing = (e: Element): SVGElement | null => { let svg = e instanceof SVGElement ? e.ownerSVGElement ?? e : null; while (svg?.ownerSVGElement) svg = svg.ownerSVGElement; return svg; };
  /** The order from the outside in. What is in the top layer is on top wherever it comes from. */
  const pathOf = (e: Element): Step[] => {
    const { paths } = areaNow(), known = paths.get(e);
    if (known) return known;
    const path: Step[] = [];
    for (let n: Element | null = drawing(e) ?? e; n; n = outward(n)) { const step = stepOf(n); path.unshift(step); if (step.top) { path.unshift(stepOf(document.documentElement)); break; } }
    paths.set(e, path);
    return path;
  };
  /** Whether a comes after b and is painted later. ink is text inside b. order is only compared between the items where the two part, and to compare layers with it, the outermost layer has to be that item or right inside it. */
  const follows = (a: Step[], b: Step[], layers: boolean, ink?: Node): boolean => {
    let k = 0;
    while (k < a.length && k < b.length && a[k] === b[k]) k++;
    const rank = (p: Step[]) => { if (!layers) return p[k]?.order ?? 0; const own = p.slice(k).filter((step) => !step.bare), m = own.findIndex((step) => step.lifted || step.stacks); return m === 0 || m === 1 ? own[0]!.order : 0; };
    if (k === a.length) return false;
    const x = a[k]!, later = (n: Node) => (x.which ? x.which === '::after' : (n.compareDocumentPosition(x.e) & Node.DOCUMENT_POSITION_FOLLOWING) > 0);
    if (k === b.length) return ink ? later(ink) : true;
    const y = b[k]!;
    if (rank(a) !== rank(b)) return rank(a) > rank(b);
    return y.which ? y.which === '::before' && x.which !== '::before' : later(y.e);
  };
  /** Whether the background of a is painted above the background of b (or its text, with ink). undefined if it cannot be known, such as the order within the top layer. */
  const above = (a: Step[], b: Step[], ink?: Node): boolean | undefined => {
    let base = 0;
    while (base < a.length && base < b.length && a[base] === b[base]) base++;
    for (base--; base > 0 && !a[base]!.stacks;) base--;
    const layer = (p: Step[]) => { for (let i = base + 1; i < p.length; i++) if (p[i]!.stacks) return i; for (let i = p.length - 1; i > base; i--) if (p[i]!.lifted) return i; return -1; };
    const i = layer(a), j = layer(b), x = a[i], y = b[j];
    // The base of a layer is at the very bottom. But the background of an inline box is painted together with the text, so it is above things with a negative z-index.
    if (base === a.length - 1) return a[base]!.plain && y !== undefined && y.z < 0;
    if (base === b.length - 1 && !ink) return !(b[base]!.plain && x !== undefined && x.z < 0);
    if (x?.top || y?.top) { if (!(x?.top && y?.top)) return x?.top ?? false; const last = [...document.querySelectorAll(':modal')].at(-1); return x.e === last ? true : y.e === last ? false : undefined; }
    const za = x ? x.z : -0.5, zb = y ? y.z : -0.5;
    if (za !== zb) return za > zb;
    if (x !== y) return follows(a.slice(0, i + 1), b.slice(0, j + 1), true);
    for (let from = x ? i : base; ;) {
      if (from === a.length - 1) return false;
      if (from === b.length - 1 && !ink) return true;
      const whole = (p: Step[]) => p.findIndex((step, n) => n > from && step.atom > 0), m = whole(a), n = whole(b);
      if (m >= 0 && m === n && a[m] === b[n]) { from = m; continue; }
      const pa = m >= 0 ? a[m]!.atom : a.at(-1)!.phase, pb = n >= 0 ? b[n]!.atom : ink ? 2 : b.at(-1)!.phase;
      return pa !== pb ? pa > pb : follows(m >= 0 ? a.slice(0, m + 1) : a, n >= 0 ? b.slice(0, n + 1) : b, false, n >= 0 ? undefined : ink);
    }
  };
  /** Whether the element or its ::before is painted above the target. */
  const over = (h: Element, target: Element, ink?: Node, which?: string): boolean | undefined => {
    const svg = drawing(h);
    if (svg && svg === drawing(target)) return (target.compareDocumentPosition(h) & Node.DOCUMENT_POSITION_FOLLOWING) > 0;
    return above(which ? [...pathOf(h), stepOf(h, which)] : pathOf(h), pathOf(target), drawing(target) ? target : ink);
  };

  /** covers: elements that hide that place or may do so. hosts: elements that would change the answer if they had a closed shadow root. dark: something takes no touches, so look again with inLight. vague: what we do not know is where it is, as with a rotated cover, not whether it is see-through. */
  type Ruling = Inspection & { covers: Set<Element>; hosts: Set<Element>; dark?: boolean; rafts?: Box[]; vague?: boolean };
  type Mine = (h: Element, owner: Element, words: boolean) => boolean;
  const mineOf = (e: Element, part: 'text' | 'any'): Mine => { const looks = looksOf(e); return (h, owner, words) => (words && part === 'text' ? h === owner || (rootOf(owner) !== null && within(h, owner)) : looks(h)); };
  /** The points to look at in a place: the middle and the edges of the part inside the screen. */
  const probes = (r: DOMRect): Point[] => {
    const l = Math.max(r.left, 0), t = Math.max(r.top, 0), right = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight);
    return right <= l || b <= t ? [] : [l + 1, (l + right) / 2, right - 1].flatMap((x) => [t + 1, (t + b) / 2, b - 1].map((y) => ({ x, y }))).filter(({ x, y }) => x < innerWidth && y < innerHeight);
  };
  /** The text of the element that is drawn inside its box. The hidden text of a picture button may be far outside. */
  const inscribed = (e: Element): Spot[] => { const [words, boxes] = spotsOf(e); return words.filter(({ r }) => !boxes.length || boxes.some(({ r: b }) => r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom)); };
  /** Whether the text has run out of the screen or the scroll box. If so, the empty part of the box being on the screen does not mean that the text is visible. Text that the app cuts off on purpose has not run out. */
  const outside = (e: Element, at: (f: Frame | undefined) => Offset): boolean => inscribed(e).some(({ r, owner }) => {
    const { inner, shapes } = homeOf(owner), box = nudge(boxOf(r), ...at(inner)), mid = { x: (box.l + box.r) / 2, y: (box.t + box.b) / 2 };
    return (box.r <= 0 || box.b <= 0 || box.l >= innerWidth || box.t >= innerHeight || rolledOut(inner, box, at)) && uncut(inner, mid, at, true) && shaped(shapes, mid, at) !== false;
  });
  /** Whether it is covered at the current scroll position. undefined if no place to look at is inside the screen. */
  const coveredNow = (e: Element, part: 'text' | 'any'): Ruling | undefined => {
    const mine = mineOf(e, part);
    const covers = new Set<Element>(), hosts = new Set<Element>(), boxes = new Map<Element, Box>();
    const boxOf = (h: Element): Box => { let b = boxes.get(h); if (!b) { const r = h.getBoundingClientRect(); boxes.set(h, b = { l: r.left, t: r.top, r: r.right, b: r.bottom }); } return b; };
    let by: Element | undefined, doubt: Element | undefined, dark = false;
    for (const [i, spots] of spotsOf(e).entries()) if (!by && !doubt && !hosts.size && !dark && !(i && part === 'text' && outside(e, () => [0, 0]))) for (const { r, owner } of spots) {
      const own = (h: Element) => mine(h, owner, i === 0), blind = getComputedStyle(owner).pointerEvents === 'none';
      for (const at of probes(r)) {
        const all = [...pile(document, at)];
        if (!blind && !all.some(own)) continue; // This place has been cut off.
        let maybe: Element | undefined, over: Element | undefined;
        let left = 1;
        const odd: Element[] = [], veils: Element[] = [], doubted = (h: Element) => { maybe ??= h; covers.add(h); };
        for (const h of all) {
          if (own(h)) {
            // An element that holds the text can also cover it with its own ::before or something in a closed shadow root. Only components with a hyphen in their name are suspected of having one.
            if (part === 'text' && h === owner) { if (drawsAt(h, at)) doubted(h); else if (h.tagName.includes('-') && mayHide(h)) odd.push(h); }
            break;
          }
          const hidden = hides(h, at, owner, r);
          if (hidden && !blind) { over = h; covers.add(h); break; }
          if (hidden !== false) doubted(h); else {
            if (mayHide(h)) odd.push(h);
            const more = blind ? 0 : veil(h, at, owner);
            if (more) { left *= 1 - more; veils.push(h); if (1 - left >= OPAQUE) { over = h; for (const v of veils) covers.add(v); break; } }
          }
        }
        if (over) { by ??= over; continue; }
        const { ghosts, drawn, glows } = unseenNow();
        for (const g of glows) if (!within(e, g)) { const more = spread(getComputedStyle(g).boxShadow), b = boxOf(g); if (more && spans({ l: b.l - more, t: b.t - more, r: b.r + more, b: b.b + more }, at)) doubted(g); }
        if (!maybe) for (const g of ghosts) if (!own(g) && !within(owner, g)) {
          const here = spans(boxOf(g), at), s = here ? getComputedStyle(g) : undefined;
          if (s && s.visibility === 'visible' && blocks(g, s) !== false) { if (!lit) dark = true; else if (s.pointerEvents === 'none') doubted(g); }
          // See-through covers on top of each other can hide it. Their order has to be known to count them.
          else if (!lit && s?.visibility === 'visible' && (washOf(s)?.[0] ?? 0) * parseFloat(s.opacity) >= 0.5) dark = true;
          else if (!lit && (here || !g.hasChildNodes()) && mayHide(g)) odd.push(g);
        }
        if (!maybe && !dark) for (const d of drawn) { const q = getComputedStyle(d.e, d.which); if ((!lit || q.pointerEvents === 'none') && paintsAt(d.e, q, at)) { if (!lit) dark = true; else doubted(d.e); break; } }
        if (maybe) doubt ??= maybe; else if (odd.length) for (const h of odd) hosts.add(h); else if (!dark) return { covered: 'no', covers, hosts: new Set() };
      }
    }
    if (dark) return { covered: 'no', covers, hosts, dark };
    if (hosts.size) return { covered: 'no', covers, hosts };
    return doubt ? { covered: 'unsure', by: label(doubt), covers, hosts } : by && { covered: 'yes', by: label(by), covers, hosts };
  };
  /** Whether it would be covered if scrolled by that much. undefined if no place to look at is inside the screen. rafts are the places of covers that do not move along. */
  const coveredThere = (e: Element, part: 'text' | 'any', drift: Drift): Ruling | undefined => {
    const { items, strangers } = areaNow(), covers = new Set<Element>(), hosts = new Set<Element>();
    const mine = mineOf(e, part), at = shifts(drift), rafts: Box[] = [];
    // What is in a closed shadow root can be drawn outside the box. If even one has it, the answer may change.
    const strange = () => new Set(strangers.filter(mayHide));
    let by: Element | undefined, doubt: Element | undefined, corner = false, vague = false;
    for (const [i, spots] of spotsOf(e).entries()) if (!by && !doubt && !hosts.size && !(i && part === 'text' && outside(e, at))) for (const { r, owner, ink } of spots) {
      const own = (h: Element) => mine(h, owner, i === 0), house = homeOf(owner), home = ink ? house.inner : house.own, [dx, dy] = at(home), box = nudge(boxOf(r), dx, dy);
      if (box.r <= 0 || box.b <= 0 || box.l >= innerWidth || box.t >= innerHeight) continue;
      const near: { h: Element; m: Item; q?: CSSStyleDeclaration; frame?: Frame; x: number; y: number }[] = [];
      for (const [group, all] of items) {
        const [x, y] = at(group), l = box.l - x, t = box.t - y, right = box.r - x, b = box.b - y;
        for (const m of all) if (m.l < right && m.r > l && m.t < b && m.b > t) for (const h of m.e instanceof SVGSVGElement ? [m.e, ...m.e.querySelectorAll('*')] : [m.e]) near.push({ h, m, q: m.which?.startsWith('::') ? getComputedStyle(h, m.which) : undefined, frame: m.frame ?? homeOf(m.e).own, x, y });
      }
      const ours = part === 'any' ? near.filter(({ h, m }) => !m.which && own(h) && h !== owner).map(({ h }) => h) : [];
      const tops = near.filter(({ h, m, q }) => (q ? solid(q) !== false : m.which ? !within(e, h) : !own(h)) && (q ?? getComputedStyle(h)).visibility === 'visible' && over(h, owner, ink, q && m.which) !== false);
      // Rotated text is not at the corners of the rectangle around it. Only trust the center.
      const points = probes(new DOMRect(r.x + dx, r.y + dy, r.width, r.height)), tilted = !upright(owner);
      for (const [k, p] of points.entries()) {
        if (!uncut(home, p, at) || shaped(house.shapes, p, at) === false) continue;
        let left = 1, cover: Element | undefined, maybe: Element | undefined;
        const odd: Element[] = [], veils: Element[] = [], kept = ours.filter((o) => { const [x, y] = at(homeOf(o).own); return onto(o, { x: p.x - x, y: p.y - y }) !== false; });
        for (const { h, m, q, frame, x, y } of tops) {
          const there = { x: p.x - x, y: p.y - y };
          let hidden: boolean | undefined, placed = true;
          if (q) { if (!spans(m, there)) continue; placed = !m.loose; hidden = !m.loose && hits(m, there) && plainly(h, q, owner) ? true : undefined; }
          else if (m.which) { if (!hits(m, there) || hits(boxOf(h.getBoundingClientRect()), there)) continue; } else {
            const here = h.matches(TOP) || onto(h, there);
            if (here === false) continue;
            placed = here !== undefined;
            const spot = new DOMRect(r.left + dx - x, r.top + dy - y, r.width, r.height);
            hidden = hides(h, there, owner, spot);
            if (hidden && here === undefined) hidden = undefined;
            if (hidden === false) { if (mayHide(h)) odd.push(h); const more = here ? veil(h, there, owner) : 0; if (!more) continue; if (!uncut(frame, p, at)) continue; left *= 1 - more; veils.push(h); if (1 - left < OPAQUE) continue; hidden = true; for (const v of veils) covers.add(v); }
          }
          // Shapes in an SVG are cut together with the picture around them. What is cut together with the target needs no look, but a ::before floating outside of it does.
          const cutters = homeOf(drawing(h) ?? h).shapes, shape = shaped(q ? cutters : cutters.filter((n) => !house.shapes.includes(n)), p, at);
          if (!uncut(frame, p, at) || shape === false) continue;
          if (hidden && !shape) hidden = undefined;
          const order = over(h, owner, ink, q && m.which), sure = order && kept.every((o) => { const up = over(h, o, undefined, q && m.which); return up; });
          if (order && !sure && kept.some((o) => over(h, o, undefined, q && m.which) === false)) continue; // It is below the inside of the element.
          covers.add(h);
          if (mover(frame) !== mover(home)) rafts.push(nudge(boxOf(h.getBoundingClientRect()), x, y));
          if (hidden && sure) { cover = h; break; }
          vague ||= !placed || !shape || order === undefined;
          maybe ??= h;
        }
        if (cover) by ??= cover; else if (maybe) doubt ??= maybe; else if (tilted && k !== points.length >> 1) corner = true; else if (odd.length) for (const h of odd) hosts.add(h); else return { covered: 'no', covers, hosts: strange() };
      }
    }
    // Some points would be uncovered if there were no closed shadow root. If asking shows that there is none, this is the answer.
    if (hosts.size || (corner && !by && !doubt)) return { covered: 'no', covers, hosts: new Set([...hosts, ...strange()]) };
    if (corner) doubt ??= by;
    return doubt ? { covered: 'unsure', by: label(doubt), covers, hosts: strange(), rafts, vague } : by && { covered: 'yes', by: label(by), covers, hosts, rafts };
  };
  const counted: typeof coveredThere = (...all) => { mapped = true; try { return coveredThere(...all); } finally { mapped = false; } };
  /** The range where a ::before or ::after can be when its place cannot be calculated: as far from the element as its own size and offset. */
  const around = (e: Element, q: CSSStyleDeclaration): Box => {
    // An element with display: contents has no box of its own. Measure from the box that holds it.
    const far = (...all: string[]) => all.reduce((sum, v) => sum + Math.abs(parseFloat(v) || 0), 0), b = boxOf((boxed(e) ?? document.documentElement).getBoundingClientRect()), size = far(q.width, q.height, q.top, q.left, q.right, q.bottom, q.marginTop, q.marginBottom, q.marginLeft, q.marginRight);
    return { l: b.l - size, t: b.t - size, r: b.r + size, b: b.b + size };
  };
  /** Whether ::before or ::after paints its place without gaps. */
  const plainly = (e: Element, q: CSSStyleDeclaration, target: Element): boolean => {
    let alpha = parseFloat(q.opacity);
    for (let n: Element | null = e; n && !within(target, n); n = outward(n)) { const s = getComputedStyle(n); if (s.mixBlendMode !== 'normal' || s.maskImage !== 'none' || s.filter !== 'none') return false; alpha *= parseFloat(s.opacity); }
    return solid(q, alpha) === true && q.mixBlendMode === 'normal' && q.maskImage === 'none' && q.filter === 'none' && q.clipPath === 'none' && q.backgroundClip === 'border-box' && [q.borderTopLeftRadius, q.borderTopRightRadius, q.borderBottomLeftRadius, q.borderBottomRightRadius].every((v) => v === '0px') && upright(e);
  };
  /** The place to scroll to. The hidden text of a picture button may be far outside the box. */
  const anchorsOf = (e: Element): Spot[] => {
    const words = inscribed(e), last = words.length - 1;
    // In a long text, another line may be reachable even if the first one is not.
    return last < 0 ? spotsOf(e)[1].slice(0, 1) : [...new Set([0, last, last >> 1, last >> 2, last - (last >> 2)])].map((i) => words[i]!);
  };
  /** Whether it stays floating in place when scrolled. */
  const steady = (h: Element, target: Element): Element | undefined => { for (let n: Element | null = h; n && !within(target, n); n = outward(n)) { const s = getComputedStyle(n); if (n.matches(TOP) || (s.position === 'fixed' && !(parseInt(s.zIndex) < 0))) return n; } return undefined; };
  /** A place to look at by scrolling: how high and how far across the middle of the element is put in the scroll box. Without x, it only moves sideways if it is outside the left or right edge. With inside, it is a scroll box within the screen, not the screen. */
  interface Place { y: (box: DOMRect, inside: boolean) => number; x?: (box: DOMRect) => number }
  const PARTS = [0.5, 0.05, 0.95, 0.25, 0.75], PLACES = PARTS.map((k): Place => ({ y: (b) => b.top + k * b.height }));
  /** Right before and right after a floating cover. Some text only shows through the narrow gap between a message in the corner and the edge of the screen. */
  const besides = (edges: Offset[], half: number, end: number): number[] => [...new Set(edges.flatMap(([from, to]) => [from - half, to + half]).filter((n) => n > 0 && n < end).map(Math.round))];
  const measure = (s: Element): readonly [a: number, b: number, c: number, d: number] => { if (s === document.scrollingElement) return [1, 0, 0, 1]; const { a, b, c, d } = turnOf(s), k = (s as { currentCSSZoom?: number }).currentCSSZoom ?? 1; return [a * k, b * k, c * k, d * k]; };
  /** How far the content moves on the screen when the box is scrolled by that much. In a mirrored box it goes the other way. */
  const pushed = (s: Element, x: number, y: number): Offset => { const [a, b, c, d] = measure(s); return [a * x + c * y, b * x + d * y]; };
  /** How much more to scroll to move the content that far on the screen. */
  const unpushed = (s: Element, x: number, y: number): Offset => { const [a, b, c, d] = measure(s), size = a * d - b * c; return size ? [(d * x - c * y) / size, (a * y - b * x) / size] : [0, 0]; };
  /** Where the scroll box can be seen, and how much farther it can scroll back and forth from here. */
  const roomOf = (s: Element): { whole: boolean; b: DOMRect; x: Offset; y: Offset } => {
    const whole = s === document.scrollingElement, back = whole ? backward(getComputedStyle(document.body ?? s), false) : backward(getComputedStyle(s));
    const room = (now: number, all: number, seen: number, turned: boolean): Offset => { const size = Math.max(0, all - seen); return [(turned ? -size : 0) - now, (turned ? 0 : size) - now]; };
    return { whole, b: whole ? new DOMRect(0, 0, innerWidth, innerHeight) : s.getBoundingClientRect(), x: room(s.scrollLeft, s.scrollWidth, s.clientWidth, back.x), y: room(s.scrollTop, s.scrollHeight, s.clientHeight, back.y) };
  };
  /** How much to scroll to bring the element to that place on the screen. It never goes past the ends. */
  const slide = (spot: Spot, moves: Element[], place: Place, drift: Drift = new Map()): Drift => {
    const home = homeOf(spot.owner), frame = spot.ink ? home.inner : home.own, mid = { x: spot.r.left + spot.r.width / 2, y: spot.r.top + spot.r.height / 2 };
    for (const s of moves) {
      const { whole, b, x: wide, y: tall } = roomOf(s), within = (n: number, [from, to]: Offset) => Math.min(Math.max(n, from), to);
      let rolled: Offset = [0, 0];
      // Text in a sticky box moves less than the scroll. Go farther by what is missing, and double the step if it is stuck and does not move at all.
      for (let n = 0, push = 1, last = NaN, was: Offset = [0, 0]; n < 24; n++) {
        const [dx, dy] = shifts(drift)(frame), x = mid.x + dx, y = mid.y + dy;
        push = Math.abs(y - last) < 0.5 ? push * 2 : 1; last = y;
        const [px, py] = unpushed(s, place.x ? x - place.x(b) : x < b.left || x > b.right ? x - (b.left + b.width / 2) : 0, (y - place.y(b, !whole)) * push);
        rolled = [within(rolled[0] + px, wide), within(rolled[1] + py, tall)];
        const next = pushed(s, ...rolled);
        drift.set(s, next);
        if (alike(was, next)) break;
        was = next;
      }
    }
    return drift;
  };
  /**
   * Sticky text inside a scaled or mirrored box does not move as far as the scroll. It may go twice as far, or come out for a moment and go back.
   * So before calling it out of reach, go through the whole range and find where it comes closest to the middle of the box. It moves in straight lines in between, so look at a few places and narrow down.
   */
  const sweep = (spot: Spot, moves: Element[]): Drift[] => {
    const home = homeOf(spot.owner), frame = spot.ink ? home.inner : home.own, y = spot.r.top + spot.r.height / 2, ports = new Set<Element | undefined>(), found: Drift[] = [], STEPS = 64;
    for (let f = frame; f; f = f.up) if (f.stick) ports.add(f.stick.port?.e);
    for (const s of moves) if (ports.has(s)) {
      const { b, y: [from, to] } = roomOf(s), rolled = (n: number): Drift => new Map([[s, pushed(s, 0, n)]]), off = (n: number) => y + shifts(rolled(n))(frame)[1] - (b.top + b.height / 2), place = (i: number) => from + (to - from) * i / STEPS;
      const seen = Array.from({ length: STEPS + 1 }, (_, i) => off(place(i))), near = seen.reduce((best, v, i) => (Math.abs(v) < Math.abs(seen[best]!) ? i : best), 0), spots: number[] = [];
      for (let i = 0; i < STEPS && spots.length < 4; i++) if (seen[i]! < 0 !== seen[i + 1]! < 0) { let [l, r] = [place(i), place(i + 1)]; for (let n = 0; n < 16; n++) { const mid = (l + r) / 2; if (off(mid) < 0 === seen[i]! < 0) l = mid; else r = mid; } spots.push(l); }
      let [l, r] = [place(Math.max(near - 1, 0)), place(Math.min(near + 1, STEPS))];
      for (let n = 0; n < 24; n++) { const p = l + (r - l) / 3, q = r - (r - l) / 3; if (Math.abs(off(p)) < Math.abs(off(q))) r = q; else l = p; }
      for (const n of [...spots, (l + r) / 2]) found.push(slide(spot, moves.filter((m) => m !== s), PLACES[0]!, rolled(n)));
    }
    return found;
  };
  /** Whether a dialog is open, so that what is behind it cannot be tapped. */
  let modal: boolean | undefined;
  /** Throws away what was collected from the screen. The screen can change without notice, so it is only reused within one check. */
  const renew = () => { unseen = area = modal = undefined; turns = new Map(); };
  /** Whether the whole element is on the screen now and everything that covers it moves together with it. Then it stays covered however far we scroll. */
  const together = (e: Element, covers: Set<Element>): boolean => {
    const still = (): Offset => [0, 0], spots = spotsOf(e).flat(), group = spots[0] && mover(homeOf(spots[0].owner).inner);
    return covers.size > 0 && spots.every(({ r, owner, ink }) => {
      const home = homeOf(owner), frame = ink ? home.inner : home.own;
      return mover(frame) === group && [r.left, r.right - 0.01].every((x) => [r.top, r.bottom - 0.01].every((y) => x >= 0 && y >= 0 && x < innerWidth && y < innerHeight && uncut(frame, { x, y }, still)));
    }) && [...covers].every((h) => mover(homeOf(h).own) === group && !h.matches(TOP) && !DRAWN.some((which) => { const q = getComputedStyle(h, which); return floats(h, q) && (q.position === 'fixed' || (q.position === 'absolute' && mover(raised(h, false)) !== group)); }));
  };
  /** here: a picture at the current scroll position can decide. elsewhere: scrolling may move away what hides it. */
  const inspected = (e: Element, part: 'text' | 'any', deep = false): (Ruling & { here: boolean; elsewhere: boolean }) | undefined => {
    // A screen behind a dialog or one that is made inert cannot be found by position, so its order is calculated.
    const now = (modal ??= document.querySelector(':modal') !== null) || inert(e) ? counted(e, part, new Map()) : coveredNow(e, part), here = now?.covered === 'unsure';
    // If a picture can decide, look at the picture first. If it is visible there, no scrolling is needed.
    if (now && (now.covered === 'no' || (here && !deep))) return { ...now, here, elsewhere: false };
    if (now && together(e, now.covers)) return { ...now, here, elsewhere: false };
    // It is behind a fixed header or outside the screen. Pretend to scroll and look.
    const near = afar;
    let worst = now, elsewhere = false;
    // If a picture has already shown that it is hidden, do not let a calculation overrule the same cover.
    afar = !deep;
    try {
      const tried = new Set<string>();
      for (const spot of anchorsOf(e)) {
        // Some text only shows when scrolled right to the top or bottom.
        const tall = spot.r.height / 2 + 2, wide = spot.r.width / 2 + 2, moves = scrollersOf(spot.owner, !!spot.ink), places: Place[] = moves.length ? [...PLACES, { y: (b) => b.top + tall }, { y: (b) => b.bottom - tall }] : PLACES.slice(0, 1);
        for (let i = 0, mixed = moves.length < 2, across = false; ; i++) {
          // Some text only shows in the middle of an inner box, or at the edge of the screen.
          if (i === places.length && !mixed) { mixed = true; places.push(...places.map(({ y }): Place => ({ y: (b, inside) => (inside ? b.top + b.height / 2 : y(b, inside)) }))); }
          // Text behind the arrow of a card slider or the sticky first column of a table only comes out by moving sideways. Keep it in the middle vertically first, then try moving up and down too.
          if (i === places.length && !across && moves.some((s) => { const { x: [from, to] } = roomOf(s); return to - from > 0.5; })) {
            across = true;
            const middle = PLACES[0]!.y, x = (b: DOMRect) => b.left + b.width / 2;
            places.push(...PARTS.map((k): Place => ({ y: middle, x: (b) => b.left + k * b.width })), { y: middle, x: (b) => b.left + wide }, { y: middle, x: (b) => b.right - wide }, ...PLACES.slice(1).map(({ y }): Place => ({ y, x })));
          }
          if (i >= places.length) break;
          const drift = slide(spot, moves, places[i]!), key = [...drift.values()].join();
          if (tried.has(key) || (now && ![...drift.values()].some(([x, y]) => Math.abs(x) + Math.abs(y) > 0.5))) continue;
          tried.add(key);
          const then = counted(e, part, drift);
          if (!across) { for (const y of besides((then?.rafts ?? []).map((b) => [b.t, b.b]), tall, innerHeight)) if (places.length < 15) places.push({ y: () => y }); }
          else for (const x of besides((then?.rafts ?? []).map((b) => [b.l, b.r]), wide, innerWidth)) if (places.length < 40) places.push({ y: PLACES[0]!.y, x: () => x });
          if (then?.covered === 'no') return { ...then, here: false, elsewhere };
          if (then && now) elsewhere ||= [...now.covers].some((h) => !then.covers.has(h)) && ![...now.covers].some((h) => then.covers.has(h) && steady(h, e));
          // We could not decide because we do not know whether what hides it now is there too.
          if (then?.vague) elsewhere = true;
          if (then && (!worst || then.covered === 'unsure')) worst = then;
        }
        if (worst) break;
      }
      if (!worst) for (const spot of anchorsOf(e)) for (const drift of sweep(spot, scrollersOf(spot.owner, !!spot.ink))) {
        const then = counted(e, part, drift);
        if (then?.covered === 'no') return { ...then, here: false, elsewhere };
        worst ??= then;
      }
      // No scrolling brings it onto the screen, like the lower part of a sticky box.
      worst ??= tried.size ? { covered: 'unsure', unreached: true, covers: new Set(), hosts: new Set() } : undefined;
      return worst && { ...worst, here, elsewhere };
    } finally { afar = near; }
  };
  /** What to look at in the picture: where the text is drawn, or else the box. One pixel along the edges is left out. */
  const stageOf = (e: Element, part: 'text' | 'any'): { words: boolean; at?: Rect } => {
    const [words, boxes] = spotsOf(e).map((spots) => spots.map((s) => s.r).filter(inView)) as [DOMRect[], DOMRect[]];
    const chosen = words.length && (part === 'text' || !boxes.length) ? words : boxes, cut = (n: number, max: number) => Math.min(Math.max(n, 0), max);
    if (!chosen.length) return { words: false };
    const x = Math.ceil(cut(Math.min(...chosen.map((r) => r.left)) + 1, innerWidth - 1)), y = Math.ceil(cut(Math.min(...chosen.map((r) => r.top)) + 1, innerHeight - 1));
    const right = Math.floor(cut(Math.max(...chosen.map((r) => r.right)) - 1, innerWidth)), bottom = Math.floor(cut(Math.max(...chosen.map((r) => r.bottom)) - 1, innerHeight));
    return { words: chosen === words, at: { x: x + scrollX, y: y + scrollY, width: Math.max(1, right - x), height: Math.max(1, bottom - y) } };
  };
  /** The boxes that people can scroll to move this element, from the inside out. */
  /** With inside, e itself is included for its own scrolling text. */
  const scrollersOf = (e: Element, inside = false): Element[] => {
    const list: Element[] = [], root = document.scrollingElement ?? document.documentElement, port = portOf(), moves = (how: string) => how === 'auto' || how === 'scroll';
    for (let n = inside ? e : outward(e); n; n = outward(n)) {
      if (n === port || n === document.documentElement) continue;
      const s = getComputedStyle(n);
      if ((moves(s.overflowY) && n.scrollHeight > n.clientHeight) || (moves(s.overflowX) && n.scrollWidth > n.clientWidth)) list.push(n);
    }
    return /hidden|clip/.test(getComputedStyle(port).overflowY) ? list : [...list, root];
  };

  // Fields whose value is set rather than typed, and their formats.
  const FORMATS: Record<string, string> = { date: '2026-12-23', time: '09:30', 'datetime-local': '2026-12-23T09:30', month: '2026-12', week: '2026-W52', color: '#1a2b3c', range: '50' };
  const LONG = 100;
  /** What a link can hold besides text. */
  const FILLED = 'button, [role=button], input, img, svg, picture, video';
  const full = (e: Element) => e instanceof HTMLInputElement && e.maxLength > 0 && e.value.length >= e.maxLength;
  /** Whether these fields share one value. If their lengths differ, as in the 3-3-4 of a phone number, only short number fields count. */
  const twin = (a: Element, b: Element) => a instanceof HTMLInputElement && b instanceof HTMLInputElement && a.type === b.type && !b.value && (a.maxLength === b.maxLength || (a.maxLength > 0 && b.maxLength > 0 && Math.max(a.maxLength, b.maxLength) <= 6 && /^\d+$/.test(a.value)));
  const HIDE = { color: 'transparent', '-webkit-text-fill-color': 'transparent', '-webkit-text-stroke': '0', 'text-shadow': 'none', 'text-decoration': 'none', fill: 'transparent', background: '#000', transition: 'none', animation: 'none' };
  /** The last turn of the wheel and the elements it went through. Whether something took it is only known after the app has received all of it. */
  let wheel: { e: WheelEvent; path: EventTarget[] } | undefined, listening = false;
  /** The element that took the wheel and the ones around it. */
  const takers: EventTarget[][] = [];
  let tints: (() => void)[] = [];
  /** Emoji and icon fonts, which have their own colors. */
  const PICTORIAL = /^([\p{Extended_Pictographic}\p{Emoji_Modifier}\p{Regional_Indicator}\p{Co}\u200d\ufe0e\ufe0f\s]|[0-9#*]\ufe0f?\u20e3)+$/u;
  let covers: { e: HTMLElement; before: string | null }[] = [];

  /** The lines that a select box offers. Some apps hide the first one, which only says what to do. */
  const offered = (e: HTMLSelectElement) => [...e.options].filter((o) => !o.hidden && getComputedStyle(o).display !== 'none' && !(o.parentElement as HTMLElement).hidden);
  const locked = (o: HTMLOptionElement) => o.disabled || (o.parentElement instanceof HTMLOptGroupElement && o.parentElement.disabled);

  // Texts that CSS draws with ::before and ::after. The page knows what they say, but only the browser knows where they are (TextPlace).
  let writers: Element[] = [];
  const tidy = (t: string) => t.replace(/[\u200b-\u200d\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();
  /** The texts in the content of a ::before or ::after. null is a counter, whose number only the browser knows. What follows the / is only read by screen readers. */
  const textsIn = (content: string): (string | null)[] => [...content.replace(/ \/ "(?:[^"\\]|\\.)*"$/, '').matchAll(/(counters?)\([^)]*\)|[\w-]+\((?:[^"()]|"(?:[^"\\]|\\.)*"|\([^()]*\))*\)|"((?:[^"\\]|\\.)*)"/g)]
    .flatMap(([, counter, t]) => (counter ? [null] : t === undefined ? [] : [t.replace(/\\([0-9a-f]{1,6}) ?|\\(.)/gi, (_, code?: string, c?: string) => (code ? String.fromCodePoint(parseInt(code, 16)) : c!))]));
  const mayWrite = (content: string, want: string): boolean => {
    if (content === 'none' || content === 'normal' || !/"|counter/.test(content)) return false;
    const all = textsIn(content);
    if (!all.includes(null)) return tidy(all.join('')).toLowerCase().includes(want);
    return /^\W{0,2}[\da-z.]{1,6}\W{0,2}$/.test(want) || all.some((t) => { const w = tidy(t ?? '').toLowerCase(); return w !== '' && (want.includes(w) || w.includes(want)); });
  };
  let brush: OffscreenCanvasRenderingContext2D | null | undefined;
  const wide = (font: string, t: string) => { brush ??= new OffscreenCanvas(1, 1).getContext('2d'); if (!brush) return NaN; brush.font = font; return brush.measureText(t).width; };
  /** Whether people could read it, wherever it is. Tooltips that are not shown yet and icon fonts that turn a word into a picture do not count. */
  const legibly = (e: Element, q: CSSStyleDeclaration, t: string): boolean => {
    let boxed: Element | null = e, alpha = parseFloat(q.opacity);
    while (boxed && getComputedStyle(boxed).display === 'contents') boxed = outward(boxed);
    if (!boxed?.checkVisibility() || q.display === 'none' || q.visibility !== 'visible' || parseFloat(q.fontSize) < 2 || q.maskImage !== 'none' || /opacity\(0/.test(q.filter)) return false;
    if (alphaOf((q as { webkitTextFillColor?: string }).webkitTextFillColor || q.color) < FAINT && q.textShadow === 'none' && !q.getPropertyValue('-webkit-background-clip').includes('text')) return false;
    for (let n: Element | null = e; n; n = outward(n)) {
      const s = getComputedStyle(n);
      alpha *= parseFloat(s.opacity);
      if (erased(s, n.getBoundingClientRect(), /absolute|fixed/.test(s.position))) return false;
      if (n.matches(TOP)) break;
    }
    return alpha >= FAINT && !/icon|symbol|glyph|awesome/i.test(q.fontFamily) && !(/^[a-z][a-z0-9_]{2,}$/.test(t) && wide(`${q.fontSize} ${q.fontFamily}`, t) < 0.55 * wide(`${q.fontSize} sans-serif`, t));
  };
  /** The group that a ::before or ::after moves with, and the elements that cut a shape out of it. */
  const pinned = (e: Element, q: CSSStyleDeclaration): Pick<Home, 'inner' | 'shapes'> => { const { inner, shapes } = homeOf(e); return { inner: /absolute|fixed/.test(q.position) ? raised(e, q.position === 'fixed') : inner, shapes }; };
  /** What clip-path leaves of an element, as far as we can tell. */
  const shapeOf = (e: Element) => { const r = e.getBoundingClientRect(); return trimmed(getComputedStyle(e), r, e instanceof HTMLElement && e.offsetWidth ? r.width / e.offsetWidth : 1); };
  /** The range where things in that group can be seen, including what scrolling can reach. */
  const reachOf = (f: Frame | undefined): Box => {
    const { root, source, reaches } = areaNow(), known = reaches.get(f);
    if (known) return known;
    const outer = f && f !== root ? reachOf(f.up) : undefined, reach = !f ? { l: 0, t: 0, r: innerWidth, b: innerHeight } : !outer ? pageBox(source) : f.cuts ? clipOf(f.e, getComputedStyle(f.e), f.e.getBoundingClientRect(), outer, source) ?? outer : outer;
    reaches.set(f, reach);
    return reach;
  };
  /** The lines in which those words are. */
  const linesAt = ({ text, lines }: TextPlace, want: string): DOMRect[] => {
    // The same text as tidy makes, with the place of every character.
    let t = '';
    const from: number[] = [], found = new Set<TextPlace['lines'][number]>();
    for (let i = 0; i < text.length; i++) for (const c of /[\u200b-\u200d\u2060\ufeff]/.test(text[i]!) || (/\s/.test(text[i]!) && t.endsWith(' ')) ? '' : /\s/.test(text[i]!) ? ' ' : text[i]!.toLowerCase()) { t += c; from.push(i); }
    for (let i = t.indexOf(want); i >= 0; i = t.indexOf(want, i + 1)) for (const l of lines) if (l.from <= from[i + want.length - 1]! && l.to > from[i]!) found.add(l);
    return [...found].map(({ at }) => new DOMRect(at.x, at.y, at.width, at.height));
  };
  /** The place of those words, as far as people can see them or scroll to them. */
  const shownOf = (e: Element, q: CSSStyleDeclaration, place: TextPlace, want: string): Rect | undefined => {
    const { inner, shapes } = pinned(e, q), own = place.box && new DOMRect(place.box.x, place.box.y, place.box.width, place.box.height);
    if (own && erased(q, own, /absolute|fixed/.test(q.position))) return undefined;
    let reach = reachOf(inner);
    for (const left of [...shapes.map(shapeOf), own && trimmed(q, own, 1), own && q.display !== 'inline' && { l: q.overflowX === 'visible' ? -Infinity : own.left, t: q.overflowY === 'visible' ? -Infinity : own.top, r: q.overflowX === 'visible' ? Infinity : own.right, b: q.overflowY === 'visible' ? Infinity : own.bottom }]) if (left) reach = meet(reach, left);
    const seen = linesAt(place, want).filter((r) => r.width >= 1 && r.height >= 1 && !missed(r, reach));
    if (!seen.length) return undefined;
    const x = Math.min(...seen.map((r) => r.left)), y = Math.min(...seen.map((r) => r.top));
    return { x, y, width: Math.max(...seen.map((r) => r.right)) - x, height: Math.max(...seen.map((r) => r.bottom)) - y };
  };

  const agent: PageAgent = {
    read,
    waitForChange: (since, timeoutMs) => new Promise((resolve) => {
      if (revision !== since) return resolve(true);
      const before = silent();
      let over = false;
      const finish = (changed: boolean) => { if (over) return; over = true; clearTimeout(limit); resolve(changed); };
      const limit = setTimeout(() => finish(false), timeoutMs);
      wake.push(() => finish(true));
      const tick = () => {
        if (over) return;
        if (moving() || silent() !== before) return finish(true);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }),
    lineAt: (id, line) => {
      const target = byId.get(id)?.deref(), want = squash(line);
      if (!target || !want) return undefined;
      const texts = document.createTreeWalker(target, NodeFilter.SHOW_TEXT), g = document.createRange();
      for (let n = texts.nextNode(); n; n = texts.nextNode()) {
        const all = n.nodeValue!;
        for (const [from, to] of [[0, all.length], ...[...all.matchAll(/[^\n]+/g)].map((m) => [m.index, m.index + m[0].length])] as [number, number][]) {
          if (squash(all.slice(from, to)) !== want) continue;
          g.setStart(n, from); g.setEnd(n, to);
          const r = [...g.getClientRects()].find((q) => q.width > 0 && q.height > 0);
          if (r) return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        }
      }
      return undefined;
    },
    aim: (id, at, exact) => {
      const target = byId.get(id)?.deref();
      if (!target?.isConnected) return { kind: 'blocked', cause: 'gone' };
      // For a link broken into two lines, the center of the whole rectangle may be outside the text. Look at the center of each line.
      const boxes = [...target.getClientRects()], none = !boxes.some((b) => b.width > 0 && b.height > 0);
      const lines = (none ? inkOf(target) : boxes).map((r) => ({ x: r.x + r.width / 2, y: r.y + r.height / 2 }));
      const spot = [at, ...(exact || !(none || lines.length > 1) ? [] : lines)].find((p) => { const hit = hitAt(p); return hit && belongs(hit, target); });
      if (!spot) { const hit = hitAt(at); return hit ? { kind: 'blocked', by: label(hit) } : { kind: 'blocked', cause: 'nothingThere' }; }
      armed = { target, at: spot };
      return { kind: 'yes', at: spot, faint: faint(target) && !(target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement) };
    },
    offers: (id, open) => {
      const e = byId.get(id)?.deref();
      if (!(e instanceof HTMLSelectElement)) return undefined;
      if (open) e.focus({ preventScroll: true });
      return offered(e).map((o) => ({ label: squash(o.label), group: o.parentElement instanceof HTMLOptGroupElement ? squash(o.parentElement.label) : undefined, off: locked(o) || undefined, chosen: o.selected || undefined }));
    },
    choose: (id, at, index, words) => {
      const e = byId.get(id)?.deref(), hit = hitAt(at);
      if (!(e instanceof HTMLSelectElement) || !e.isConnected) return { kind: 'blocked', cause: 'gone' };
      if (!hit) return { kind: 'blocked', cause: 'nothingThere' };
      if (!belongs(hit, e)) return { kind: 'blocked', by: label(hit) };
      const o = offered(e)[index];
      if (!o || squash(o.label) !== words || locked(o) || e.matches(':disabled')) return { kind: 'blocked', cause: 'changed' };
      if (e.multiple) o.selected = true; else e.selectedIndex = o.index;
      // The browser draws the list outside of the page, so no tap can reach it. These are the events that the browser sends when a person has chosen.
      e.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      e.dispatchEvent(new Event('change', { bubbles: true }));
      return { kind: 'yes' };
    },
    hears: (listenersOf, id, at) => {
      const load = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.loadEventEnd, calm = load ? performance.now() - Math.max(load, ran) : 0, where = { page: `${location.origin}${location.pathname}?${[...new Set(new URLSearchParams(location.search).keys())].sort().join('&')}`, visit: `${epoch}` };
      const target = byId.get(id)?.deref(), hit = hitAt(at), from = target && within(hit, target) ? hit! : target;
      if (!from) return { by: 'maybe', calm, ...where };
      const sends = (e: Element): e is HTMLButtonElement | HTMLInputElement => e.matches('button, input') && /^(submit|image)$/.test((e as HTMLButtonElement).type) && !!(e as HTMLButtonElement).form;
      const listens = (n: EventTarget, submit = false) => Object.entries(listenersOf(n)).some(([type, all]) => (/^(click|dblclick|auxclick|contextmenu|mouse(down|up)|pointer(down|up)|touch(start|end)|focus(in)?)$/.test(type) || (submit && type === 'submit')) && all.some((l) => l.listener !== guard && l.listener !== felt));
      const address = (to: string | null) => !/^(#|javascript:\s*(void\b.*|;)?)?$/i.test((to ?? '').trim());
      /** The browser itself does something, and that is what the app means it to do. */
      const works = (e: Element) => {
        if (e.matches('a, area')) return (!pressed || alone(e, pressed)) && address(e.getAttribute('href') ?? e.getAttribute('xlink:href'));
        if (sends(e)) return e.matches('[formaction], [formmethod]') || listens(e.form!, true) || (e.form!.method === 'get' ? address(e.form!.getAttribute('action')) : !/^\s*javascript:/i.test(e.form!.getAttribute('action') ?? ''));
        return e.matches('input:not([type=button]), select, textarea, summary, label, option, video[controls], audio[controls], [type=reset], [popovertarget], [commandfor], [contenteditable]');
      };
      // Plain text is often tapped only to leave a field or to close a menu, and nothing listens to that.
      let looks = getComputedStyle(from).cursor === 'pointer', submits = false;
      /** A button was found on the way out. If a link is around it, as on a product card, the browser would follow the link, but the button is usually waiting for its code. */
      let pressed: Element | undefined;
      /** The link holds nothing but that button, so following the link is what the button is for. */
      const alone = (link: Element, button: Element) => link.textContent!.trim() === button.textContent!.trim() && link.querySelectorAll(FILLED).length === button.querySelectorAll(FILLED).length + 1;
      /** Nothing listens, but the browser does something: it follows the link around the button, or sends a form without an address to the same page. That may be what the app wants. */
      let own = false;
      /**
       * React listens on the box it draws in, or on the whole document, from the start. It marks each element (__reactFiber$...) once it has taken it over.
       * A part whose code has not arrived yet stands between the comments $ and /$ (& and /& for a hidden one) and has no mark. Elements that the app wrote as HTML never get one either, but have no comments around them.
       */
      const mark = (e: Node, name: string) => Object.keys(e).find((k) => k.startsWith(name));
      const dry = (box: Node) => {
        if (!mark(box, '__reactContainer$')) return false;
        let e: Element | null = from, inner: Node | null = null;
        for (; e && e !== box && !mark(e, '__reactFiber$'); e = outward(e)) inner = e;
        if (!e || e === box) return true;
        let depth = 0;
        for (let n = inner?.previousSibling; n; n = n.previousSibling) if (n instanceof Comment) { if (/^\/[$&]$/.test(n.data)) depth++; else if (/^(\$[?!~]?|&)$/.test(n.data) && --depth < 0) return true; }
        return false;
      };
      const roots = new Set<Node>();
      for (let e: Element | null = from; e && e !== document.body && e !== document.documentElement; e = outward(e)) {
        const root = e.getRootNode();
        if (root instanceof ShadowRoot && !roots.has(root)) { roots.add(root); if (listens(root)) return { by: 'yes', calm, ...where }; }
        if (works(e)) return { by: 'yes', calm, ...where };
        if (listens(e)) {
          if (looks && e !== from && dry(e)) return { by: 'no', calm: 0, ...where, ...(own && { own }) };
          // The box around a button may listen for something else, such as a tap outside a menu.
          const meant = e === from || !pressed || e.matches('button, a, [role=button]') || !!mark(from, '__reactFiber$');
          return { by: meant ? 'yes' : 'maybe', calm, ...where, ...(!meant && !mark(e, '__reactContainer$') && { outer: true }) };
        }
        own ||= (sends(e) && e.form!.method === 'get' && !/^\s*javascript:/i.test(e.form!.getAttribute('action') ?? '')) || (e.matches('a, area') && address(e.getAttribute('href')));
        if (e.matches('button, [role=button], input[type=button]')) pressed ??= e;
        looks ||= e.matches('button, a, [role=button], [role=link], [role=tab], [role^=menuitem], [role=option], [role=switch], [role=checkbox], [role=radio], input');
        submits ||= sends(e);
      }
      const page = [document.body, document.documentElement, document, window].filter((n) => n && listens(n, submits));
      if (looks && page.some((n) => n instanceof Node && dry(n))) return { by: 'no', calm: 0, ...where, ...(own && { own }) };
      const taken = !!mark(from, '__reactFiber$') || page.some((n) => n instanceof Node && mark(n, '__reactContainer$'));
      return { by: !looks || page.length ? 'maybe' : 'no', calm, ...where, ...(own && { own }), ...(looks && page.length && !taken && { outer: true }) };
    },
    appears: async (id, timeoutMs) => {
      const e = byId.get(id)?.deref(), until = performance.now() + timeoutMs;
      while (e?.isConnected && faint(e) && performance.now() < until) await frame();
      return !!e?.isConnected && !faint(e);
    },
    verdict: () => new Promise((resolve) => { if (!armed) resolve({ kind: 'unknown', cause: 'leftPage' }); else if (armed.seen) resolve(armed.seen); else armed.tell = resolve; }),
    release: () => {
      // A click caught by an iframe never reaches this document. If one covers the place now, that is where it went.
      const over = armed && !armed.seen && hitAt(armed.at);
      if (over && over.tagName === 'IFRAME' && !belongs(over, armed!.target)) decide({ kind: 'blocked', by: label(over) });
      decide({ kind: 'unknown', cause: 'unheard' });
      armed = undefined;
    },
    inspect: (ids, part, again) => {
      renew();
      wanted.clear();
      if (!again) { cleared = new WeakSet(); files.clear(); }
      const nodes = ids.map((id) => byId.get(id)?.deref()).map((e) => (e?.isConnected ? e : undefined));
      // If the text takes no touches, or something at that place does not, find out the order and look again.
      const found: { r?: ReturnType<typeof inspected> }[] = nodes.map(() => ({})), asleep = nodes.map((e) => lazy && e !== undefined && unborn(e));
      const look = (chosen: (i: number) => boolean) => {
        // Outside the screen the order is calculated, so whether it takes touches does not matter.
        const free = nodes.map((e, i) => e && chosen(i) && (!spotsOf(e).flat().some(({ r }) => inView(r)) || ![e, ...spotsOf(e)[0].map((s) => s.owner)].some((x) => getComputedStyle(x).pointerEvents === 'none')));
        for (const [i, e] of nodes.entries()) if (e && free[i]) found[i] = { r: inspected(e, part) };
        const dark = nodes.map((e, i) => e && chosen(i) && (!free[i] || found[i]!.r?.dark));
        if (dark.some(Boolean)) inLight(() => nodes.forEach((e, i) => { if (e && dark[i]) found[i] = { r: inspected(e, part) }; }));
      };
      if (asleep.includes(false)) look((i) => !asleep[i]);
      // Groups that are only drawn once they are on the screen are rendered to look inside.
      if (asleep.includes(true)) { renew(); afar = true; try { opened(() => look((i) => asleep[i]!)); } finally { afar = false; } renew(); }
      // To take one picture of several texts, we need to know how far blur effects spread. They can be inside closed shadow roots too.
      const several = found.filter((f) => f.r?.covered === 'unsure').length > 1;
      suspected = [...new Set(found.flatMap((f) => [...f.r?.hosts ?? []]).concat(several ? areaNow().strangers.filter(mayHide) : []))];
      return { hosts: suspected.length, list: nodes.map((e, i) => {
        const r = found[i]!.r, unsure = r?.covered === 'unsure', here = unsure && r.here && !asleep[i];
        return { covered: r?.covered ?? 'no', by: r?.by, unreached: r?.unreached, at: e && here ? stageOf(e, part).at : undefined, far: unsure && !here ? true : undefined };
      }) };
    },
    haze: hazeNow,
    settle: (shots, part) => {
      renew();
      const nodes = shots.map(({ id }) => byId.get(id)?.deref()).map((e) => (e?.isConnected ? e : undefined));
      const hosts = new Set<Element>(), list = inLight(() => nodes.map((e, i): Inspection => {
        if (!e) return { covered: 'no' };
        // If the text moved while the picture was taken, the picture shows another place.
        const { at } = stageOf(e, part), shot = shots[i]!.at, r = inspected(e, part, true);
        for (const h of r?.hosts ?? []) hosts.add(h);
        if (!at || Math.abs(at.x - shot.x) + Math.abs(at.y - shot.y) > 1) return { covered: 'unsure', by: r?.by, moving: true };
        const covered = r?.covered === 'unsure' && !r.elsewhere ? 'yes' : r?.covered ?? 'no';
        return { covered, by: r?.by, far: covered === 'unsure' || undefined };
      }));
      suspected = [...hosts];
      return { hosts: suspected.length, list };
    },
    pictures: () => [...wanted],
    learn: async (url, base64) => {
      let seen: [number, number] = [0, 1];
      try {
        const raw = atob(base64);
        let image: ImageBitmap | HTMLImageElement | undefined;
        if (raw.startsWith('\xff\xd8')) seen = [1, 1]; // JPEG has no see-through points.
        else if (url.startsWith('data:image/svg')) {
          // The page already uses this data: address, so there is no request and no breach of its security policy.
          if (!/%3canimate|%3cset|<animate|<set|keyframes/i.test(url) && !/<animate|<set|keyframes/i.test(raw)) { image = document.createElement('img'); image.src = url; await image.decode(); }
        // The first frame is not enough to judge a moving image.
        } else if (!/ANIM|acTL/.test(raw) && !(raw.startsWith('GIF') && raw.split('\x21\xf9\x04').length > 2)) image = await createImageBitmap(new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))]));
        const small = image && image.width * image.height <= 4e6 ? new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true }) : undefined;
        if (image && small) {
          small.drawImage(image, 0, 0);
          const { data } = small.getImageData(0, 0, image.width, image.height);
          let low = 255, high = 0;
          for (let i = 3; i < data.length; i += 4) { low = Math.min(low, data[i]!); high = Math.max(high, data[i]!); }
          seen = [low / 255, high / 255];
        }
      } catch { /* Images that cannot be decoded stay unknown. */ }
      files.set(url, seen);
    },
    suspects: () => suspected,
    seal: (root) => { if (root) sealed.set(root.host, root); else for (const e of suspected) cleared.add(e); },
    slotted: () => {
      const named = /<slot>/i;
      let count = slotsNow();
      for (const root of [document, ...shades.flatMap((s) => s.deref() ?? []).filter((r) => r.isConnected)]) {
        for (const words = document.createTreeWalker(root === document ? document.documentElement : root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_CDATA_SECTION | NodeFilter.SHOW_COMMENT); words.nextNode();) if (named.test(words.currentNode.nodeValue!)) count++;
        for (const e of root.querySelectorAll('*')) if (e.localName !== 'slot') for (let i = 0; i < e.attributes.length; i++) if (named.test(e.attributes[i]!.value)) { count++; break; }
      }
      return count;
    },
    unseal: (found) => {
      let news = false;
      for (const root of new Set(found.map((n) => n.getRootNode()))) if (root instanceof ShadowRoot) {
        if (root.mode === 'closed' && !sealed.has(root.host)) { sealed.set(root.host, root); news = true; }
        watch(root);
      }
      return news;
    },
    tint: async (ids, part) => {
      const nodes = ids.map((id) => byId.get(id)?.deref()), worded: Element[] = [];
      if (nodes.some((e) => !e?.isConnected)) return false;
      if (part === '::before' || part === '::after') {
        for (const e of nodes as Element[]) {
          const q = getComputedStyle(e, part) as CSSStyleDeclaration & { webkitTextFillColor: string }, was = q.webkitTextFillColor, far = PICTORIAL.test(textsIn(q.content).join('')) ? 'transparent' : farFrom(was);
          const change = (to: PropertyIndexedKeyframes) => { const a = e.animate(to, { duration: 1_000, fill: 'both', pseudoElement: part }); a.pause(); tints.push(() => a.cancel()); };
          change({ color: [far, far] });
          // The color stays the same if it is marked as important or has another one painted over it, which cannot be animated. Then hide all of it.
          if (q.webkitTextFillColor === was) change({ opacity: [0, 0], clipPath: ['inset(100%)', 'inset(100%)'] });
          if (q.webkitTextFillColor === was && q.opacity !== '0') return false;
        }
        await frame();
        return true;
      }
      for (const e of nodes as Element[]) if (stageOf(e, part).words) worded.push(e);
      else for (const x of [e, ...labelsOf(e)]) { const a = x.animate({ opacity: [0, 0], clipPath: ['inset(100%)', 'inset(100%)'] }, { duration: 1_000, fill: 'both' }); a.pause(); tints.push(() => a.cancel()); }
      if (worded.length) {
        const marks = new Map<string, Highlight>(), roots = new Set<Document | ShadowRoot>(), sheet = new CSSStyleSheet(), picked = getSelection();
        for (const e of worded) for (let walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), n = walker.nextNode(); n; n = walker.nextNode()) {
          const g = new Range(), owner = n.parentElement ?? e;
          g.selectNodeContents(n);
          // The color of SVG text and selected text does not change, so their background is painted. Emoji and icon fonts with their own colors are made transparent.
          const css = owner instanceof SVGElement || (picked && !picked.isCollapsed && picked.containsNode(n, true)) ? 'background-color:#0f0'
            : PICTORIAL.test(n.nodeValue ?? '') ? 'color:transparent;-webkit-text-fill-color:transparent'
            : ((far) => `color:${far};-webkit-text-fill-color:${far}`)(farFrom(getComputedStyle(owner).webkitTextFillColor));
          if (!marks.has(css)) { const mark = new Highlight(); mark.priority = 1e6; marks.set(css, mark); }
          marks.get(css)!.add(g);
          roots.add(n.getRootNode() as Document | ShadowRoot);
        }
        const names = [...marks].map(([css, mark], i) => ({ name: `${key}-${i}`, css, mark }));
        sheet.replaceSync(names.map(({ name, css }) => `::highlight(${name}){${css}}`).join(''));
        for (const root of roots) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        for (const { name, mark } of names) CSS.highlights.set(name, mark);
        tints.push(() => { for (const { name } of names) CSS.highlights.delete(name); for (const root of roots) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((x) => x !== sheet); });
      }
      await frame();
      return true;
    },
    untint: () => { for (const undo of tints.splice(0)) undo(); },
    written: (words) => {
      const want = tidy(words).toLowerCase();
      writers = [];
      const all = (root: ParentNode) => {
        for (const e of root.querySelectorAll('*')) {
          // Fields and pictures have no ::before or ::after, even if a style says so.
          if (!/^(TEXTAREA|SELECT|IMG|VIDEO|AUDIO|CANVAS|IFRAME|EMBED|OBJECT|BR|WBR|SCRIPT|STYLE)$/.test(e.tagName) && !e.matches('input:not([type=checkbox], [type=radio])') && DRAWN.some((which) => mayWrite(getComputedStyle(e, which).content, want))) writers.push(e);
          const shade = rootOf(e);
          if (shade) all(shade);
        }
      };
      if (want) all(document);
      return writers.length;
    },
    writers: () => writers,
    drawn: (words, places, last) => {
      renew();
      const want = tidy(words).toLowerCase(), found: Drawn[] = [];
      for (const [i, e] of writers.entries()) for (const [k, which] of DRAWN.entries()) {
        const q = getComputedStyle(e, which), place = places[2 * i + k], r = e.getBoundingClientRect();
        if (!mayWrite(q.content, want)) continue;
        const source = tidy(textsIn(q.content).join('')), text = tidy(place?.text ?? source);
        if (!text.toLowerCase().includes(want) || !legibly(e, q, text)) continue;
        // In a group that is only drawn once it comes into view, the text has no place yet.
        if (!last && (place ? place.host && Math.abs(place.host.x - r.x) + Math.abs(place.host.y - r.y) > 1 : !unborn(e))) return null;
        const at = place ? shownOf(e, q, place, want) : undefined, floating = /absolute|fixed/.test(q.position), own = [...e.childNodes].some((n) => n.nodeType === 3 && /\S/.test(n.nodeValue!));
        if (place && !at) continue;
        found.push({ host: idOf(e), text, ...(source !== text && source.toLowerCase() === text.toLowerCase() && { written: source }), before: which === '::before', as: own && !floating ? 'beside' : own || e.firstElementChild || rootOf(e) ? 'inside' : 'bare', at });
      }
      return found;
    },
    onScreen: ({ host, before, at }) => {
      renew();
      const e = byId.get(host)?.deref();
      if (!e?.isConnected || !at) return null;
      const { inner, shapes } = pinned(e, getComputedStyle(e, before ? '::before' : '::after'));
      let box = meet({ l: at.x, t: at.y, r: at.x + at.width, b: at.y + at.height }, { l: 0, t: 0, r: innerWidth, b: innerHeight });
      for (let f = inner; f; f = f.up) if (f.cuts) {
        const s = getComputedStyle(f.e), b = innerOf(f.e), all = s.contentVisibility === 'auto' || /paint|content|strict/.test(s.contain), across = all || s.overflowX !== 'visible', down = all || s.overflowY !== 'visible';
        box = meet(box, { l: across ? b.l : -Infinity, t: down ? b.t : -Infinity, r: across ? b.r : Infinity, b: down ? b.b : Infinity });
      }
      for (const left of shapes.map(shapeOf)) if (left) box = meet(box, left);
      // One pixel along the edges is left out.
      const l = Math.ceil(box.l + 1), t = Math.ceil(box.t + 1), width = Math.floor(box.r - 1) - l, height = Math.floor(box.b - 1) - t;
      return width < 1 || height < 1 ? null : { x: l + scrollX, y: t + scrollY, width, height };
    },
    above: (host, at) => {
      const e = byId.get(host)?.deref() ?? null, [hit] = inLight(() => pile(document, { x: at.x - scrollX + at.width / 2, y: at.y - scrollY + at.height / 2 }));
      return hit && !within(e, hit) ? label(hit) : null;
    },
    rolls: () => {
      if (!listening) { listening = true; addEventListener('wheel', (e) => { if (e.isTrusted) wheel = { e, path: e.composedPath() }; }, { capture: true, passive: true }); }
      const port = portOf(), root = scrollersOf(document.documentElement)[0], boxes: Element[] = root ? [root] : [];
      // The text in fields and select boxes has already been read.
      const walk = (e: Element) => { if (e.scrollHeight > e.clientHeight + 1 && e.clientHeight > 0 && e !== port && e !== root && !e.matches('textarea, select') && /auto|scroll/.test(getComputedStyle(e).overflowY)) boxes.push(e); for (const c of e.children) walk(c); for (const c of rootOf(e)?.children ?? []) walk(c); };
      walk(document.documentElement);
      const spare = new Map(boxes.map((e) => { const { y: [from, to] } = roomOf(e); return [e, { up: -from, down: to }]; }));
      /** The box that moves when the wheel is turned at that place. If an inner box has reached its end on that side, the outer one moves. */
      const moves = (at: Point, way: 'up' | 'down'): Element | undefined => {
        const hit = hitAt(at);
        // An iframe takes the wheel, and a focused number field changes its value.
        if (!hit || /^(IFRAME|EMBED|OBJECT)$/.test(hit.tagName) || (hit === deepFocus() && hit.matches('input[type=number]'))) return undefined;
        for (let e: Element | null = hit; e; e = getComputedStyle(e).position === 'fixed' ? null : outward(e)) if (e !== root && (spare.get(e)?.[way] ?? 0) > 0.5) return e;
        return root && spare.get(root)![way] > 0.5 ? root : undefined;
      };
      const SPOTS = [0.5, 0.25, 0.75, 0.05, 0.95];
      /** How close it is to the element that took the wheel: infinite for the same element, and smaller the farther out they meet. Maps consist of many small tiles, so avoiding just one of them would turn the wheel on the next one. */
      const near = (p: Point): number => Math.max(0, ...takers.map((path) => { for (let e = hitAt(p); e; e = outward(e)) { const i = path.indexOf(e); if (i >= 0) return i ? path.length - i : Infinity; } return 0; }));
      return boxes.flatMap((e): Roll[] => {
        const b = e === root ? new DOMRect(0, 0, innerWidth, innerHeight) : e.getBoundingClientRect(), x = Math.max(b.left, 0), y = Math.max(b.top, 0), width = Math.min(b.right, innerWidth) - x, height = Math.min(b.bottom, innerHeight) - y, { up, down } = spare.get(e)!;
        if (width < 20 || height < 20 || up + down < 1) return [];
        const spots = SPOTS.flatMap((v) => SPOTS.map((h) => ({ x: x + width * h, y: y + height * v }))), at = (way: 'up' | 'down') => (takers.length ? spots.map((p) => [p, near(p)] as const).filter(([, n]) => n < Infinity).sort((a, b) => a[1] - b[1]).map(([p]) => p) : spots).find((p) => moves(p, way) === e);
        const reach = { up: up > 0.5 ? at('up') : undefined, down: down > 0.5 ? at('down') : undefined };
        return reach.up || reach.down ? [{ id: idOf(e), box: { x, y, width, height }, up, down, at: reach }] : [];
      }).sort((a, b) => b.box.width * b.box.height - a.box.width * a.box.height);
    },
    swallowed: () => {
      const taken = wheel;
      wheel = undefined;
      if (!taken?.e.defaultPrevented) return undefined;
      takers.push(taken.path);
      // Map tiles have no name. Report the closest outer element that has one.
      const all = taken.path.filter((e) => e instanceof Element) as Element[], named = all.find((e) => e.id || e.classList[0]) ?? all[0];
      return named && `<${named.tagName.toLowerCase()}${named.id ? ` id="${named.id}"` : ''}${named.classList[0] ? ` class="${named.classList[0]}"` : ''}>`;
    },
    reveal: (id) => byId.get(id)?.deref()?.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' }),
    write: async (id, text) => {
      const e = byId.get(id)?.deref() as HTMLElement | undefined, focus = deepFocus();
      if (!e?.isConnected) return { kind: 'blocked', cause: 'gone' };
      if (e.matches(':disabled') || (e as HTMLInputElement).readOnly) return { kind: 'blocked', cause: 'locked' };
      // Checking and typing happen at once, so the focus cannot move in between.
      if (focus !== e) return { kind: 'blocked', cause: 'elsewhere', what: focus ? label(focus) : undefined };
      if (e instanceof HTMLInputElement && FORMATS[e.type]) {
        const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!, before = e.value;
        set.call(e, text);
        if (e.value !== text) { set.call(e, before); return { kind: 'refused', cause: 'format', what: FORMATS[e.type] }; }
        for (const t of ['input', 'change']) e.dispatchEvent(new Event(t, { bubbles: true, composed: true }));
        return { kind: 'yes' };
      }
      if (e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement) e.select(); else getSelection()?.selectAllChildren(e);
      if (!text) { document.execCommand('delete'); return { kind: 'yes' }; }
      // Sends key events for every character, as if a person typed. Long text goes in at once, as if pasted, and only the last character is typed.
      const chars = [...text], first = chars.length > LONG ? [chars.slice(0, -1).join(''), chars.at(-1)!] : chars, used: HTMLElement[] = [e], value = () => used.map((u) => (u as HTMLInputElement).value).join('');
      /** The text that should still be in the field. A tag field takes what was written at every comma and empties itself. */
      let held = '', left: string[] = [];
      /** The text the app has taken. The engine looks for it on the screen. */
      const tags: string[] = [];
      for (const [i, c] of first.entries()) {
        let to = used.at(-1)!;
        // Some apps move on to the next field when one is full, as with codes. Go on in the field they moved to.
        if (i && full(to)) { for (let n = 0; n < 10 && deepFocus() === to; n++) await frame(); const next = deepFocus(); if (next && next !== to && twin(to, next)) used.push(to = next as HTMLElement); }
        // If the focus goes somewhere else while typing, do not type there.
        const now = deepFocus();
        if (now !== to) return { kind: 'blocked', cause: 'wandered', what: now ? label(now) : undefined };
        const key = (type: string) => to.dispatchEvent(new KeyboardEvent(type, { key: c, keyCode: /^[a-z0-9]$/i.test(c) ? c.toUpperCase().charCodeAt(0) : 229, bubbles: true, cancelable: true, composed: true } as KeyboardEventInit));
        const keyed = [...c].length === 1 && c !== '\n';
        held = value();
        if (!keyed || key('keydown')) document.execCommand('insertText', false, c);
        if (keyed) key('keyup');
        await null; // Give the app a chance to update the screen before the next character.
        if (/^[\s,;]$/.test(c) && held && !value() && compareTyped(left.join(''), held) !== 'lost') { tags.push(held.trim()); left = []; } else left.push(c);
      }
      if (!(e instanceof HTMLInputElement || e instanceof HTMLTextAreaElement)) return { kind: 'yes' };
      const got = value(), one = used.length === 1 && e.type !== 'password' && { has: got }, before = left.join('').slice(0, -chars.at(-1)!.length);
      let how = compareTyped(left.join(''), got);
      if (how === 'same' && tags.length) return { kind: 'yes', got, taken: tags, ...one };
      if (how === 'same') return { kind: 'yes', ...one };
      // After the last digit of a code or a comma, the app may take the text and empty the field. If it was fine up to that point, nothing is missing.
      if (!got && before && compareTyped(before, held) !== 'lost') how = 'changed';
      return { kind: 'yes', got: (e as HTMLInputElement).type === 'password' ? '•'.repeat([...got].length) : got, lost: how === 'lost', ...one };
    },
    cover: (ids) => {
      const add = (e: Element) => {
        const h = e as HTMLElement;
        if (h.style) { covers.push({ e: h, before: h.getAttribute('style') }); for (const [k, v] of Object.entries(HIDE)) h.style.setProperty(k, v, 'important'); if (/^(IFRAME|CANVAS)$/.test(e.tagName)) h.style.setProperty('filter', 'brightness(0)', 'important'); }
        for (const c of children(e)) add(c);
      };
      for (const id of ids) { const e = byId.get(id)?.deref(); if (e) add(e); }
      return agent.covered();
    },
    covered: () => covers.every(({ e }) => !e.isConnected || (getComputedStyle(e) as unknown as Record<string, string>).webkitTextFillColor === 'rgba(0, 0, 0, 0)'),
    uncover: () => {
      const restore = () => { for (const { e, before } of covers) if (before === null) e.removeAttribute('style'); else e.setAttribute('style', before); };
      // Undoing it right away would start the app's transitions. Undo it with transitions off, then turn them back on.
      covers.reverse();
      restore();
      for (const { e } of covers) e.style.setProperty('transition', 'none', 'important');
      for (const { e } of covers) getComputedStyle(e).color;
      restore();
      covers = [];
    },
  };
  w[key] = agent;
}
