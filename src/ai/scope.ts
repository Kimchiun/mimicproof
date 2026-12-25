import { realpathSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { OUTPUT_DIR } from '../brand.ts';
import type { Config } from '../core/config.ts';
import type { Item, Screen } from '../look/screen.ts';

/** How much of the screens of an app an AI tool may see. Off until a person turns it on. */
export type Scope = 'off' | 'names' | 'text';
/** One answer that a person gave. It only counts for the same app at the same address in the same config file. */
export interface Grant { app: string; address: string; config: string; scope: 'names' | 'text'; since: string }
/** scope: what counts now. grant: what was allowed. moved: the address for which it was allowed, if the config file has another one now. */
export interface Allowed { scope: Scope; grant?: Grant; moved?: string }

/** Kept in the folder of the user, not in the project. Someone else who gets the project has to answer for themselves. */
export const grantsFile = (): string => join(homedir(), OUTPUT_DIR, 'ai.json');

/** A file that cannot be read allows nothing. */
async function grants(): Promise<Grant[]> {
  try {
    const all = (JSON.parse(await readFile(grantsFile(), 'utf8')) as { allowed?: unknown }).allowed;
    return Array.isArray(all) ? all.filter((g: Partial<Grant> | null): g is Grant => !!g && [g.app, g.address, g.config, g.since].every((v) => typeof v === 'string') && (g.scope === 'names' || g.scope === 'text')) : [];
  } catch { return []; }
}
async function keep(all: Grant[]): Promise<void> {
  const file = grantsFile(), next = `${file}.${process.pid}`;
  await mkdir(dirname(file), { recursive: true });
  await writeFile(next, `${JSON.stringify({ allowed: all }, null, 2)}\n`);
  await rename(next, file);
}

/** Without the parts of an address that may hold a password or a token. For messages. */
export const plainAddress = (address: string): string => { try { const u = new URL(address); return `${u.protocol}//${u.host}${u.pathname}`; } catch { return address; } };
/** Without the path, too, for an app that is not allowed. There may be something in it that nobody else should know. */
export const beginning = (address: string): string => { if (!URL.canParse(address)) return address; const u = new URL(address); return `${u.protocol}//${u.host}${/^\/?$/.test(u.pathname) ? u.pathname : '/...'}`; };
/** Without a password. For the record. */
const kept = (address: string): string => { try { const u = new URL(address); u.username = u.password = ''; return u.href; } catch { return address; } };
/** The same file may be written with other capital letters on Windows. */
const placeOf = (config: Config): string => { try { return realpathSync.native(config.path); } catch { return config.path; } };

/** The scope that counts now. The config file can only make it smaller than what a person has allowed. */
export async function allowed(config: Config, app: string, address: string): Promise<Allowed> {
  const place = placeOf(config), mine = (await grants()).filter((g) => g.app === app && g.config === place), grant = mine.find((g) => g.address === kept(address));
  if (!grant) return { scope: 'off', ...(mine.length && { moved: mine.at(-1)!.address }) };
  return { scope: grant.scope === 'text' && wanted(config, app) === 'text' ? 'text' : 'names', grant };
}
/** What the config file asks for. All the text is only for apps without real data. */
export function wanted(config: Config, app: string): 'names' | 'text' { const { ai, test_only } = config.apps[app]!; return ai === 'text' && test_only === true ? 'text' : 'names'; }

export async function allow(config: Config, app: string, address: string, scope: 'names' | 'text', now = new Date()): Promise<Grant> {
  const place = placeOf(config), grant: Grant = { app, address: kept(address), config: place, scope, since: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}` };
  // There is one answer for each app, so an old address does not stay allowed.
  await keep([...(await grants()).filter((g) => g.app !== app || g.config !== place), grant]);
  return grant;
}
/** Returns whether there was anything to turn off. */
export async function forbid(config: Config, app: string): Promise<boolean> {
  const place = placeOf(config), all = await grants(), left = all.filter((g) => g.app !== app || g.config !== place);
  if (left.length < all.length) await keep(left);
  return left.length < all.length;
}

/** Whether a person sits in front of this terminal. If the output goes to another program, that may be an AI tool. */
export const personHere = (io: { stdin: { isTTY?: boolean }; stdout: { isTTY?: boolean } } = process): boolean => io.stdin.isTTY === true && io.stdout.isTTY === true;
/** Build servers set CI. People read what they print. */
export const buildServer = (env: Record<string, string | undefined> = process.env): boolean => !/^(|0|false)$/i.test(env.CI ?? '');

const NAMED: ReadonlySet<Item['kind']> = new Set<Item['kind']>(['button', 'link', 'tab', 'menuitem', 'field', 'password', 'file', 'select', 'checkbox', 'radio', 'switch', 'heading']);
/** The part of a screen that may be shown. texts: how many other texts there are. typed: how many things were left out because somebody wrote them into the app. */
export function within(screen: Screen, scope: 'names' | 'text'): Screen & { texts?: number; typed?: number } {
  // What somebody wrote into the app is not shown, also when all other text is.
  const left = screen.items.filter((i) => !i.typed), gone = screen.items.length - left.length, typed = gone ? { typed: gone } : {};
  if (scope === 'text') return { ...screen, ...typed, items: left.map(({ use, by, wide, row, theirs, missing, ...i }): Item => ({ ...i, ...(theirs ? { missing: 'withheld' } : { use, by, wide, row, missing }) })) };
  // Only what is written here goes out. Something that is added to an item later stays inside.
  const named = left.filter((i) => NAMED.has(i.kind)), open = new Set(named.flatMap((i) => (i.name === undefined || i.wide ? [] : [i.name])));
  // The text of a row is often the name of a customer. It may only go out if it is a heading or a link, too.
  const items = named.map(({ kind, name, id, use, by, wide, row, theirs, missing, place, unseen, disabled, readOnly, checked, filled }): Item =>
    ({ kind, name, id, ...(wide || theirs || (row !== undefined && !open.has(row)) ? { missing: 'withheld' } : { use, by, missing }), place, unseen, disabled, readOnly, checked, filled }));
  return { items, texts: left.length - items.length, ...typed, unreadable: screen.unreadable.map((u) => u.split(' ')[0]!), restless: screen.restless, waiting: screen.waiting };
}
