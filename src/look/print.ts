import { say } from '../i18n/index.ts';
import { similar } from '../core/similar.ts';
import type { Item, Place, Screen } from './screen.ts';

/** What was looked at, and how it was asked for. */
export interface View extends Screen {
  app: string; address: string;
  /** all: a person reads this. The others: how much an AI tool may see. */
  scope: 'all' | 'names' | 'text'; since?: string;
  /** How many texts were left out for an AI tool. */
  texts?: number;
  /** How many things were left out for an AI tool because somebody wrote them into the app. */
  typed?: number;
  /** The test file whose steps were done. first: only that many of them. */
  after?: { file: string; first?: number };
  /** Where the steps stopped, if they did not reach the end. */
  stopped?: { at: string; why: string };
  /** The app was asking something in a window of the browser. The step that answers it, or nothing if an AI tool may not see the words. */
  asking?: string;
  /** Messages that the app showed in a window of the browser. */
  dialogs?: string[];
  /** The windows that were closed on the way, because the config file says so. */
  closed?: string[];
  /** The app has moved on to another site. Where that is. Only a person gets to see such a screen. */
  elsewhere?: string;
}
export interface Wish { find?: string; all?: boolean }

/** The most elements to print without being asked for more. */
export const MOST = 100;
/** A line longer than this fills the terminal with one text. */
const LONG = 160;
/** Where the remarks start at the most. */
const WIDE = 60;
const PLACES: Place[] = ['here', 'beyond', 'covered', 'unseen'];

/** Korean, Chinese and Japanese characters take the place of two. */
const width = (s: string): number => [...s].reduce((n, c) => n + (/[\u1100-\u115f\u2e80-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6]|\p{Extended_Pictographic}/u.test(c) ? 2 : 1), 0);
/** Characters that nobody can see would only confuse the terminal. */
const clean = (s: string): string => s.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '');
const short = (s: string, n = 60): string => { const all = [...clean(s)]; return all.length > n ? `${all.slice(0, n).join('')}...` : all.join(''); };
const quoted = (s: string): string => `"${short(s)}"`;

/** The option that shows only this text. Leaves out what a terminal may read as something else, such as quotes. */
const finding = (s: string): string => { const part = /[\p{L}\p{N}][\p{L}\p{N} .,/:-]{3,29}/u.exec(clean(s))?.[0].trim(); return part ? `--find "${part}"` : '--all'; };

/** Whether an item has these words in what is shown of it. */
export const has = (i: Item, words: string): boolean => [i.name, i.shows, i.id].some((t) => t !== undefined && t.toLowerCase().includes(words.trim().toLowerCase()));

/** One row: a line for the test and a remark, or only a remark. */
interface Row { use?: string; note: string }

function rowOf(i: Item, full: boolean): Row {
  const m = say().look, state: string[] = [];
  if (i.shows !== undefined) state.push(m.shows(short(i.shows)));
  if (i.disabled) state.push(m.disabled);
  if (i.readOnly && !i.disabled) state.push(m.readOnly);
  if (i.checked !== undefined) state.push(m[i.kind === 'switch' ? (i.checked ? 'on' : 'off') : i.checked ? 'checked' : 'unchecked']);
  if (i.filled) state.push(m.filled);
  if (i.options?.length) state.push(m.options(i.options.slice(0, 5).map((o) => short(o, 30)).join(', '), i.options.length > 5 ? m.more(i.options.length - 5) : ''));
  const over = i.place === 'covered' && /^"([^"]+)"/.exec(i.coveredBy ?? '')?.[0];
  if (over) state.push(m.behind(over));
  if (i.unseen === 'faint') state.push(m.hover);
  if (i.use !== undefined && i.use.length > LONG && !full) return { note: `${m.kind[i.kind]} ${m.longText(short(i.name ?? '', 50).replace(/\.\.\.$/, ''), [...i.name ?? ''].length, finding(i.name ?? ''))}` };
  return { use: i.use, note: [`${m.kind[i.kind]}${i.by === 'id' && i.name !== undefined ? ` ${quoted(i.name)}` : ''}`, ...state].join(', ') };
}
/** Elements that no line can tell apart share a row. */
function without(all: Item[]): Row {
  const m = say().look, { kind, name, missing } = all[0]!, n = all.length;
  const what = n > 1 ? m.many(n, m.kinds[kind]) : m.kind[kind], off = all.every((i) => i.disabled) ? `, ${m.disabled}` : '';
  if (name === undefined) return { note: `${what} ${m.missing[n > 1 ? 'unnamedMany' : 'unnamed']}${off}` };
  return { note: `${what} ${quoted(name)}: ${m.missing[missing ?? 'none']}${off}` };
}

/** The same button on every row of a long table would fill the screen. After this many, the rest is only counted. */
const ROWS = 3;

/** all: also counts those that are not shown, so that "3 buttons" is never too few. */
function rowsOf(items: Item[], all: Item[], full: boolean): Row[] {
  const alike = Map.groupBy(all.filter((i) => i.use === undefined), (i) => `${i.kind} ${i.missing} ${i.name}`), m = say().look;
  const rows = Map.groupBy(all.filter((i) => i.use !== undefined && i.row !== undefined), (i) => `${i.kind} ${i.name}`);
  return items.flatMap((i) => {
    if (i.use !== undefined) {
      const same = i.row === undefined || full ? undefined : rows.get(`${i.kind} ${i.name}`)!, at = same?.indexOf(i) ?? 0;
      if (!same || same.length <= ROWS + 1 || at < ROWS) return [rowOf(i, full)];
      return at === ROWS ? [{ note: m.moreRows(same.length - ROWS, m.kinds[i.kind], quoted(i.name!)) }] : [];
    }
    const all = alike.get(`${i.kind} ${i.missing} ${i.name}`)!; return all[0] === i ? [without(all)] : [];
  });
}
/** What people cannot see is told in a few rows, by the reason. */
function hiddenRows(items: Item[], full: boolean): Row[] {
  const m = say().look;
  return [...Map.groupBy(items, (i) => i.unseen ?? 'cut')].flatMap(([why, all]): Row[] => {
    const names = [...Map.groupBy(all, (i) => `${m.kind[i.kind]}${i.name === undefined ? '' : ` ${quoted(i.name)}`}`)].map(([what, same]) => (same.length > 1 ? `${what} x${same.length}` : what)), some = full ? names : names.slice(0, 6);
    return [{ note: `${m.why[why]}: ${some.join(', ')}${names.length > some.length ? m.more(names.length - some.length) : ''}` }];
  });
}

/** The screen as text for a terminal. Everything between the first and the last row can be pasted into a test as it is. */
export function print(view: View, wish: Wish = {}): string {
  const m = say().look, { items, scope } = view, words = wish.find, chosen = words === undefined ? items : items.filter((i) => has(i, words)), full = wish.all === true || words !== undefined;
  const head = [`${view.app}  ${view.address}`, view.stopped ? `${m.stopped(view.stopped.at)}\n  ${view.stopped.why.replace(/\n/g, '\n  ')}` : view.after ? (view.after.first === undefined ? m.after(view.after.file) : m.afterFirst(view.after.first, view.after.file)) : m.opened];
  if (scope !== 'all') head.push(`${m.forAi[scope](view.since ?? '')} ${m.data}`);

  const drawn = PLACES.flatMap((place) => chosen.filter((i) => i.place === place && (place !== 'unseen' || i.use !== undefined))), shown = full ? drawn : drawn.slice(0, MOST), rest = chosen.filter((i) => i.place === 'unseen' && i.use === undefined);
  const blocks: string[] = [], rows = PLACES.map((place) => ({ place, part: [...rowsOf(shown.filter((i) => i.place === place), drawn.filter((i) => i.place === place), full), ...(place === 'unseen' ? hiddenRows(rest, full) : [])] }));
  const column = Math.min(WIDE, Math.max(0, ...rows.flatMap((r) => r.part).map((r) => width(r.use ?? '')).filter((w) => w <= WIDE)));
  for (const { place, part } of rows) {
    if (!part.length) continue;
    const title = place === 'here' ? [] : [`  # ${m[place]}`];
    blocks.push([...title, ...part.map((r) => (r.use === undefined ? `  # ${r.note}` : `  ${r.use}${' '.repeat(Math.max(0, column - width(r.use)))}  # ${r.note}`))].join('\n'));
  }

  const lines = shown.filter((i) => i.use !== undefined), notes: string[] = [];
  const count = words === undefined ? m.found(items.length) : chosen.length ? m.matching(chosen.length, items.length, words) : m.noMatch(words, items.length);
  if (!items.length && !view.texts && !view.typed) head.push(m.nothing);
  else head.push(lines.length ? `${count}\n${m.copy}` : count);
  if (words !== undefined && !chosen.length) { const near = [...new Set(items.flatMap((i) => (i.name !== undefined && similar(words, i.name) ? [quoted(i.name)] : [])))].slice(0, 5); if (near.length) head.push(m.near(near.join(', '))); }

  if (shown.length < drawn.length) notes.push(m.cut(shown.length, drawn.length));
  if (lines.some((i) => i.use!.startsWith('- type:') && i.kind === 'field')) notes.push(m.typeHere);
  if (lines.some((i) => i.use!.startsWith('- type:') && i.kind === 'password')) notes.push(m.password);
  if (lines.some((i) => i.use!.startsWith('- choose:'))) notes.push(lines.some((i) => i.options?.some((o) => o.includes(' > '))) ? `${m.pick} ${m.pickUnder}` : m.pick);
  if (chosen.some((i) => i.kind !== 'text' && i.kind !== 'heading' && /^(same|unnamed|told)$/.test(i.missing ?? ''))) notes.push(m.askIds);
  if (view.texts) notes.push(m.otherTexts(view.texts));
  if (view.typed) notes.push(m.typed(view.typed));
  if (view.unreadable.length) notes.push(m.unreadable([...new Set(view.unreadable)].join(', ')));
  if (view.elsewhere !== undefined) notes.push(m.otherSite(view.elsewhere));
  if (view.asking !== undefined) notes.push(m.asks(view.asking));
  notes.push(...(view.dialogs ?? []), ...(view.closed ?? []));
  if (view.restless) notes.push(m.restless);
  if (view.waiting) notes.push(m.waiting(view.waiting));
  if (!view.after && words === undefined) notes.push(m.later(view.app));
  return [head.join('\n'), ...blocks, notes.map((n) => `* ${n}`).join('\n')].filter(Boolean).join('\n\n');
}
