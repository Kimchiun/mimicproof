import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parse } from 'yaml';
import { CONFIG_FILE } from '../brand.ts';
import { say, setLanguage } from '../i18n/index.ts';
import { sound, type Selector } from './locate.ts';
import type { Popup } from './popups.ts';
import type { AppTarget } from './types.ts';

/** test_only: the app has nothing but test data. ai: how much of it AI tools may see once a person has allowed it. Without test_only it is never more than names. */
export interface AppSettings extends AppTarget { test_only?: boolean; ai?: 'names' | 'text' }
export interface Config { root: string; path: string; apps: Record<string, AppSettings>; timeoutMs: number }

/** Looks for the settings file from the current folder upwards. */
export async function loadConfig(from = process.cwd()): Promise<Config> {
  for (let dir = resolve(from); ; dir = dirname(dir)) {
    const path = resolve(dir, CONFIG_FILE);
    const source = await readFile(path, 'utf8').catch((e: NodeJS.ErrnoException) => { if (e.code === 'ENOENT') return undefined; throw e; });
    if (source !== undefined) return check(parse(source), dir, path);
    if (dirname(dir) === dir) throw new Error([say().config.missing(resolve(from)), ...txtEnding(resolve(from, CONFIG_FILE))].join('\n  '));
  }
}

/** Files made with Notepad get a .txt at the end, and Windows Explorer does not show it. */
export const txtEnding = (path: string): string[] => (existsSync(`${path}.txt`) ? [say().config.txtEnding(`${basename(path)}.txt`, basename(path))] : []);

/** "localhost:3000" can be parsed too, but as an address whose scheme is "localhost". */
const fullAddress = (url: unknown): boolean => typeof url === 'string' && URL.canParse(url) && /^(https?|file):$/.test(new URL(url).protocol);

/** An address for a message, without what may be a password or a token. It could not be read as an address, so it is cut by its signs. Terminals of build servers are read by many. */
const plain = (url: string): string => url.replace(/^([a-z][a-z\d+.-]*:\/\/)?.*@/i, '$1...@').replace(/([?#]).+$/s, '$1...');

/** A text, or an element named by its id, role, name or text, as in a test file. */
function selector(raw: unknown): Selector {
  const all = Object.entries(typeof raw === 'object' && raw ? raw as Record<string, unknown> : { text: raw });
  if (!all.length || all.some(([k, v]) => !['id', 'role', 'name', 'text'].includes(k) || (typeof v !== 'string' && typeof v !== 'number'))) throw new Error();
  const sel = Object.fromEntries(all.map(([k, v]) => [k, String(v)])) as Selector;
  sound(sel);
  return sel;
}
function popup(raw: unknown): Popup {
  const { visible, tap, in: box, ...rest } = (raw ?? {}) as Record<string, unknown>;
  if (Object.keys(rest).length) throw new Error();
  return { visible: selector(visible), tap: selector(tap), ...(box !== undefined && { in: selector(box) }) };
}

function check(raw: unknown, root: string, path: string): Config {
  const c = (raw ?? {}) as { apps?: Record<string, AppSettings>; timeoutMs?: number; lang?: string };
  setLanguage('config', c.lang);
  const m = say().config;
  if (!c.apps || !Object.keys(c.apps).length) throw new Error(m.noApps(path));
  for (const [name, app] of Object.entries(c.apps)) {
    // The address is often written one level too high: "shop: http://...", "web: http://..." or "url: http://..." right under the name.
    const loose = [app, app?.web, (app as { url?: unknown } | null)?.url].find((v) => typeof v === 'string') as string | undefined;
    if (loose !== undefined || !(app?.web || app?.android || app?.ios)) throw new Error(m.noAddress(path, name, plain(loose ?? 'http://localhost:3000/')));
    if (app.web && !fullAddress(app.web.url)) throw new Error(m.badUrl(path, name, plain(String(app.web.url ?? ''))));
    if (app.test_only !== undefined && typeof app.test_only !== 'boolean') throw new Error(m.badTestOnly(path, name));
    if (app.ai !== undefined && app.ai !== 'names' && app.ai !== 'text') throw new Error(m.badAi(path, name, String(app.ai)));
    if (app.popups !== undefined) try { app.popups = (app.popups as unknown[]).map(popup); } catch { throw new Error(m.badPopups(path, name)); }
    if (app.android) { if (!app.android.package) throw new Error(m.noPackage(path, name)); if (app.android.apk) app.android.apk = resolve(root, app.android.apk); }
  }
  const timeoutMs = c.timeoutMs ?? 10_000;
  if (!(timeoutMs >= 100)) throw new Error(m.badTimeout(path));
  return { root, path, apps: c.apps, timeoutMs };
}
