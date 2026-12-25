import type { App } from '../core/engine.ts';
import { plain, reads } from '../core/alike.ts';
import { parseFlow } from '../core/flow.ts';
import { chunksOf } from '../core/lines.ts';
import { FIELDS, rowWords, type Selector } from '../core/locate.ts';
import type { Rows } from '../core/rows.ts';
import type { Role, UiNode } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import type { Element, Tree } from './elements.ts';
import type { Finder, Found } from './find.ts';

/** Why there is no line. same: others have the same name. secret: the name shows a secret value. told: the name has the content of the field in it. upload, choose: tests cannot do that yet. */
export type Missing = 'same' | 'unnamed' | 'secret' | 'told' | 'upload' | 'choose' | 'none';
export type Line =
  /** node: the element that the line finds. wide: it has more of the text of a card than its name. row: the text that says in which row it is. */
  | { use: string; by: 'text' | 'name' | 'id'; node: UiNode; name?: string; wide?: boolean; row?: string }
  | { missing: Missing; node: UiNode };

type Way = 'tap' | 'type' | 'choose' | 'expect';
const SHAPES: Record<Way, (target: string) => string> = {
  tap: (t) => `- tap: ${t}`,
  type: (t) => `- type: { into: ${t}, text: "" }`,
  choose: (t) => `- choose: { from: ${t}, option: "" }`,
  expect: (t) => `- expect: { visible: ${t} }`,
};
const ROLES: ReadonlySet<Role> = new Set<Role>(['button', 'link', 'textbox', 'checkbox', 'radio', 'switch', 'combobox', 'tab', 'menuitem', 'option', 'heading', 'listitem', 'text']);
/** IDs that a library makes up while the app runs. They may be different the next time. */
const MADE_UP = /^:|:r[a-z0-9]*:|\u00ab|^_r_|^(radix|headlessui|mui|ember|react-aria|react-select|downshift)[-\d:_]|[0-9a-f]{8}-[0-9a-f]{4}-/i;
/** An ID is easier to read than a name longer than this, or one with the letters of an icon font. */
const LONG = 80;

/** What a line looks for, read by the same code that reads test files. Undefined if a test file with this line would be refused. */
export function targetOf(line: string): Selector | undefined {
  let found: Selector | undefined;
  // The step is given something that only notes what it is asked to find.
  const note = new Proxy({}, { get: () => (first: Selector & { visible?: Selector }) => { found = first.visible ?? first; return Promise.resolve(); } });
  try { for (const s of parseFlow(`app: look\nsteps:\n  ${line}\n`, { file: '', env: {}, include: () => { throw new Error(); } }).steps) void s.run(note as App); } catch { return undefined; }
  return found;
}

const same = (a: Selector, b: Selector): boolean => ([...new Set([...Object.keys(a), ...Object.keys(b)])] as (keyof Selector)[]).every((k) => a[k] === b[k]);
/** In quotes, and with characters that nobody can see or type written out. */
const quoted = (s: string): string => JSON.stringify(s).replace(/[\p{C}\p{Zl}\p{Zp}]/gu, (c) => { const code = c.codePointAt(0)!.toString(16).toUpperCase(); return code.length > 4 ? `\\U${code.padStart(8, '0')}` : `\\u${code.padStart(4, '0')}`; });

/** Writes the line for a target, without quotes if it can do without them. */
function write(way: Way, sel: Selector, read: typeof targetOf): string | undefined {
  const { text, field, role, name, id, row } = sel, value = (text ?? field ?? name ?? id)!;
  for (const put of /[\p{C}]/u.test(value + (row ?? '')) ? [quoted] : [String, quoted]) {
    const at = row === undefined ? '' : `, row: ${put(row)}`;
    const line = SHAPES[way](id !== undefined ? `{ id: ${put(id)} }` : role !== undefined ? `{ role: ${role}, name: ${put(name!)}${at} }` : row !== undefined ? `{ text: ${put(value)}${at} }` : put(value)), got = read(line);
    if (got && same(got, sel)) return line;
  }
  return undefined;
}

export interface Judge {
  tree: Tree;
  /** Hides secret values. */
  redact(s: string): string;
  find: Finder;
  rows: Rows;
  read?: typeof targetOf;
}

/** Looks for a line that finds this element and nothing else. A line is only given out after it was read as a test and looked up on the screen by the engine's rules. */
export async function lineOf(e: Element, { find, ...judge }: Judge): Promise<Line> {
  const all = search(e, judge);
  let at = all.next();
  while (!at.done) at = all.next(await find(...at.value));
  return at.value;
}
/** The same for a screen that was kept from before, where nothing can be asked any more and so nothing has to be waited for. */
export function lineNow(e: Element, { find, ...judge }: Omit<Judge, 'find'> & { find(...asked: Parameters<Finder>): Found }): Line {
  const all = search(e, judge);
  let at = all.next();
  while (!at.done) at = all.next(find(...at.value));
  return at.value;
}

/** Hands out what to look up on the screen, and goes on with what was found. */
type Search<T> = Generator<Parameters<Finder>, T, Found>;
function* search(e: Element, { tree, redact, rows, read = targetOf }: Omit<Judge, 'find'>): Search<Line> {
  const { kind, node, names } = e, way = wayOf(e), toPress = way !== 'expect';
  if (kind === 'file') return { missing: 'upload', node };
  let target = node, tried = 0, several = false;
  /** Whether what was found is this element, or a part of it that is no button of its own. */
  const ours = (n: UiNode) => n === node || (tree.inside(n, node) && (!toPress || tree.control(n) === node));
  const attempt = function* (sel: Selector, by: 'text' | 'name' | 'id', mine = ours): Search<Line | undefined> {
    const value = (sel.text ?? sel.field ?? sel.name ?? sel.id)!;
    // A long name was cut off where a secret was, so the name has "(hidden value)" in it already.
    if (value.includes(say().hidden) || redact(value) !== value || (sel.row !== undefined && redact(sel.row) !== sel.row)) { tried++; return undefined; }
    const found = yield [sel, toPress], { hits } = found, hit = hits.find(mine);
    several ||= found.several;
    if (hit && by === 'text' && !toPress) target = hit;
    if (hits.length !== 1 || !hit) return undefined;
    // Two lines of the same element may have the same text: "Apple<br>Pear<br>Apple".
    if (!toPress && sel.text !== undefined && !reads(hit.text, value) && chunksOf(hit.line ?? '').filter((t) => reads(t, value)).length > 1) { several = true; return undefined; }
    const use = write(way, sel, read);
    return use === undefined ? undefined : { use, by, node: toPress ? node : hit, name: by === 'id' ? undefined : value, ...(sel.row !== undefined && { row: sel.row }), ...(e.card && by !== 'id' && value === names.at(-1) && names.length > 1 && { wide: true }) };
  };
  const texts = function* (): Search<Line | undefined> {
    // The text in a field is not its name. Only type and choose look for the label.
    if (FIELDS.has(node.role) && way === 'tap') return undefined;
    for (const t of names) { const line = yield* attempt(FIELDS.has(node.role) ? { field: t } : { text: t }, 'text'); if (line) return line; }
    return undefined;
  };
  const role = function* (): Search<Line | undefined> {
    const name = way === 'expect' || e.told ? names[0] : node.name;
    return name === undefined || !ROLES.has(target.role) ? undefined : yield* attempt({ role: target.role, name: plain(name) }, 'name', (n) => n === target);
  };
  const id = function* (): Search<Line | undefined> {
    // The ID is often on the box around the text.
    for (let n: UiNode | undefined = target; n && (n === target || (!toPress && kind === 'text' && names.some((t) => reads(t, n!.text)))); n = tree.parent(n)) {
      const own = n;
      if (own.testId && !MADE_UP.test(own.testId)) { const line = yield* attempt({ id: own.testId }, 'id', (h) => h === own); if (line) return line; }
    }
    return undefined;
  };
  /** Others have the same name. A text of its own row tells which one it is. */
  const inRow = function* (): Search<Line | undefined> {
    const name = way === 'expect' || e.told ? names[0] : node.name, base: Selector[] = [...(FIELDS.has(node.role) || names[0] === undefined ? [] : [{ text: names[0] }]), ...(name !== undefined && ROLES.has(target.role) ? [{ role: target.role, name: plain(name) }] : [])];
    if (!several || !base.length) return undefined;
    for (const row of rowWords(rows, target).filter((w) => !names.includes(w))) for (const sel of base) { const line = yield* attempt({ ...sel, row }, sel.text === undefined ? 'name' : 'text'); if (line) return line; }
    return undefined;
  };
  const awkward = (names[0]?.length ?? 0) > LONG || /\p{Co}/u.test(names[0] ?? '');
  for (const way of awkward ? [id, texts, role, inRow] : [texts, role, id, inRow]) { const line = yield* way(); if (line) return line; }
  if (way === 'choose' && read(SHAPES.choose('x')) === undefined) return { missing: 'choose', node };
  return { missing: !names.length ? 'unnamed' : several ? 'same' : tried ? 'secret' : e.told ? 'told' : 'none', node: target };
}

function wayOf({ kind, node }: Element): Way {
  if (kind === 'heading' || kind === 'text') return 'expect';
  if (kind === 'field' || kind === 'password') return node.editable ? 'type' : 'tap';
  return kind === 'select' && node.unsupported === 'choose' ? 'choose' : 'tap';
}
