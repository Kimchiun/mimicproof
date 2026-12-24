import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import { parse } from 'yaml';
import { CONFIG_FILE } from '../brand.ts';
import { say, setLanguage } from '../i18n/index.ts';
import type { AppTarget } from './types.ts';

export interface Config { root: string; path: string; apps: Record<string, AppTarget>; timeoutMs: number }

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

function check(raw: unknown, root: string, path: string): Config {
  const c = (raw ?? {}) as { apps?: Record<string, AppTarget>; timeoutMs?: number; lang?: string };
  setLanguage('config', c.lang);
  const m = say().config;
  if (!c.apps || !Object.keys(c.apps).length) throw new Error(m.noApps(path));
  for (const [name, app] of Object.entries(c.apps)) {
    if (app.web && !URL.canParse(app.web.url)) throw new Error(m.badUrl(path, name));
    if (app.android) { if (!app.android.package) throw new Error(m.noPackage(path, name)); if (app.android.apk) app.android.apk = resolve(root, app.android.apk); }
  }
  const timeoutMs = c.timeoutMs ?? 10_000;
  if (!(timeoutMs >= 100)) throw new Error(m.badTimeout(path));
  return { root, path, apps: c.apps, timeoutMs };
}
