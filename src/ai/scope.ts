import { realpathSync } from 'node:fs';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { OUTPUT_DIR } from '../brand.ts';
import type { Config } from '../core/config.ts';
import type { Item, Screen } from '../look/screen.ts';
import { mayBeAllowed } from './env.ts';

/** How much of the screens of an app an AI tool may see. Off until a person turns it on. */
export type Scope = 'off' | 'names' | 'text';
/** One answer that a person gave. It only counts for the same app at the same address in the same config file. */
export interface Grant { app: string; address: string; config: string; scope: 'names' | 'text'; since: string; /** The environment variables that AI tools may type into any field. */ env?: string[] }
/** scope: what counts now. grant: what was allowed. moved: the address for which it was allowed, if the config file has another one now. */
export interface Allowed { scope: Scope; grant?: Grant; moved?: string }

/** Kept in the folder of the user, not in the project. Someone else who gets the project has to answer for themselves. */
export const grantsFile = (): string => join(homedir(), OUTPUT_DIR, 'ai.json');

/** A file that cannot be read allows nothing. */
async function grants(): Promise<Grant[]> {
  try {
    const all = (JSON.parse(await readFile(grantsFile(), 'utf8')) as { allowed?: unknown }).allowed;
    return Array.isArray(all) ? all.filter((g: Partial<Grant> | null): g is Grant => !!g && [g.app, g.address, g.config, g.since].every((v) => typeof v === 'string') && (g.scope === 'names' || g.scope === 'text')).map((g) => ({ ...g, env: Array.isArray(g.env) ? g.env.filter(mayBeAllowed) : undefined })) : [];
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

export async function allow(config: Config, app: string, address: string, scope: 'names' | 'text', env: readonly string[] = [], now = new Date()): Promise<Grant> {
  const place = placeOf(config), grant: Grant = { app, address: kept(address), config: place, scope, since: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`, ...(env.length && { env: [...new Set(env)] }) };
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
/** AI tools set one of these for the programs that they start. That is only ever a reason to show less: there are others that set nothing. */
const AI_TOOLS = ['AI_AGENT', 'CLAUDECODE', 'CURSOR_AGENT', 'GEMINI_CLI', 'CODEX_SANDBOX'];
/** Build servers that do not set CI, by a name that nothing else sets. */
const BUILD_SERVERS = ['TF_BUILD', 'TEAMCITY_VERSION', 'CODEBUILD_BUILD_ID', 'JENKINS_URL'];
type Env = Record<string, string | undefined>;
const anyOf = (names: readonly string[], env: Env): boolean => names.some((n) => env[n]?.trim());
/** Whether an AI tool has started this, or the terminal that this runs in. */
export const startedByAi = (env: Env = process.env): boolean => anyOf(AI_TOOLS, env);
/** Most build servers set CI. People read what they print. */
export const buildServer = (env: Env = process.env): boolean => !/^(|0|false)$/i.test(env.CI ?? '') || anyOf(BUILD_SERVERS, env);
/** Whether only people read what is printed. An AI tool may work on a build server, and it can read a terminal that it has opened, so that comes first. */
export const forPeople = (env: Env = process.env, io: Parameters<typeof personHere>[0] = process): boolean => !startedByAi(env) && (buildServer(env) || personHere(io));

const NAMED: ReadonlySet<Item['kind']> = new Set<Item['kind']>(['button', 'link', 'tab', 'menuitem', 'field', 'password', 'file', 'select', 'checkbox', 'radio', 'switch', 'heading']);
/** An ID is not on the screen, and may have the address of a customer in it. So it only goes out if nothing else tells the element apart, or for a text, whose words may change. */
const needed = (kind: Item['kind'], use: string | undefined, by: Item['by'], id: string | undefined): string | undefined => (kind === 'text' || use === undefined || by === 'id' ? id : undefined);
/** The part of a screen that may be shown. texts: how many other texts there are. typed: how many things were left out because somebody wrote them into the app. */
export function within(screen: Screen, scope: 'names' | 'text'): Screen & { texts?: number; typed?: number } {
  // What somebody wrote into the app is not shown, also when all other text is.
  const left = screen.items.filter((i) => !i.typed), gone = screen.items.length - left.length, typed = gone ? { typed: gone } : {};
  if (scope === 'text') return { ...screen, ...typed, items: left.map(({ use, by, wide, row, theirs, missing, id, ...i }): Item => ({ ...i, id: needed(i.kind, theirs ? undefined : use, by, id), ...(theirs ? { missing: 'withheld' } : { use, by, wide, row, missing }) })) };
  // Only what is written here goes out. Something that is added to an item later stays inside.
  const named = left.filter((i) => NAMED.has(i.kind)), open = new Set(named.flatMap((i) => (i.name === undefined || i.wide ? [] : [i.name])));
  // The text of a row is often the name of a customer. It may only go out if it is a heading or a link, too.
  const items = named.map(({ kind, name, id, use, by, wide, row, theirs, missing, place, unseen, disabled, readOnly, checked, filled }): Item => {
    const kept = wide || theirs || (row !== undefined && !open.has(row));
    return { kind, name, id: needed(kind, kept ? undefined : use, by, id), ...(kept ? { missing: 'withheld' } : { use, by, missing }), place, unseen, disabled, readOnly, checked, filled };
  });
  return { items, texts: left.length - items.length, ...typed, unreadable: screen.unreadable.map((u) => u.split(' ')[0]!), restless: screen.restless, waiting: screen.waiting };
}
