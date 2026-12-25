import { readFile, writeFile } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { isMap, isNode, isScalar, parseDocument, stringify } from 'yaml';
import { allowed, beginning, plainAddress } from '../ai/scope.ts';
import { CONFIG_FILE, RUN } from '../brand.ts';
import { loadConfig, type AppSettings, type Config } from '../core/config.ts';
import { mayBeAllowed } from '../ai/env.ts';
import { looksSecret } from '../core/secrets.ts';
import type { Platform } from '../core/types.ts';
import { android, answers, type Finding } from '../doctor.ts';
import { launchBrowser, withoutBrowser } from '../drivers/web.ts';
import { say } from '../i18n/index.ts';
import { nodeIsNew } from '../node.ts';
import { cannotUse } from './draft.ts';
import { noProject } from './paths.ts';
import { RECORD_DIR } from './record.ts';
import { configOf, type Host, type Reply } from './session.ts';
import { Refused } from '../ai/watch.ts';

/** Whether an address is on this computer or in the network around it, going by its number. A name could belong to anybody. */
export function isNear(url: string): boolean {
  const { protocol, hostname: h } = new URL(url);
  return protocol === 'file:' || h === 'localhost' || h.endsWith('.localhost') || h === '[::1]' || /^(?:127|10)(?:\.\d+){3}$|^192\.168(?:\.\d+){2}$|^172\.(?:1[6-9]|2\d|3[01])(?:\.\d+){2}$/.test(h);
}

const good = (what: string): Finding => ({ ok: true, what }), bad = (what: string, fix: string): Finding => ({ ok: false, what, fix });

/** What is needed to run tests, and what the config file says now. Nothing of any app is in it. */
export async function checkSetup(host: Host, platform: Platform | undefined, env: readonly string[], redact: (s: string) => string): Promise<Reply> {
  const { doctor: d } = say(), checks: Finding[] = [nodeIsNew() ? good(`Node.js ${process.versions.node}`) : bad(`Node.js ${process.versions.node}`, d.installNode)];
  let config: Config | undefined;
  try { config = await configOf(host); checks.push(good(d.apps(Object.keys(config.apps).join(', ')))); } catch (e) { checks.push(bad(redact((e as Error).message), say().mcp.useSetUp)); }
  // Only what the apps need is checked. A browser is needed as long as there is no app.
  const used = config && Object.values(config.apps).some((a) => a.android) ? host.platforms.filter((p) => Object.values(config.apps).some((a) => a[p])) : ['web'], wants = (p: Platform) => host.platforms.includes(p) && (platform === undefined ? used.includes(p) : platform === p);
  if (wants('web')) {
    try { const { browser, name } = await launchBrowser({}), version = browser.version(); await browser.close(); checks.push(good(`${name} ${version}`)); } catch (e) { checks.push(bad(d.noBrowser, withoutBrowser(e))); }
  }
  if (wants('android')) checks.push(...await android());
  const apps = config && await Promise.all(Object.entries(config.apps).map(async ([name, app]) => ({ name, ...await about(config, name, app, host.platforms) })));
  // Only whether there is a value. Otherwise the AI tool gets to know that in the middle of a login.
  for (const name of new Set(env)) {
    const m = say().mcp, why = cannotUse(name), closed = (apps ?? []).filter((a) => !a.mayType?.includes(name));
    checks.push(why === undefined ? { ...good(m.envSet(name)), ...(mayBeAllowed(name) && closed.length && { note: m.envOrdinary(`${RUN} ai ${closed.length === 1 ? closed[0]!.name : '<app>'} --env ${name}`) }) } : bad(m.envNotSet(name), why));
  }
  for (const a of apps ?? []) if (a.answers === false && wants('web')) checks.push(bad(d.notConnected(a.name, a.address!), d.startApp));
  return { on: null, own: { ready: checks.every((c) => c.ok), checks: checks.map(({ ok, what, fix, note }) => ({ ok, what, ...(fix && { fix }), ...(note && { note }) })), ...(config && { config: relative(host.cwd, config.path) || CONFIG_FILE, apps, record: RECORD_DIR }) } };
}

/** Before the user has allowed an app, nothing but its first page is asked for. A path may do something, such as /restart, and an AI tool can write any into the config file. */
const onlyServer = (address: string): string => (/^https?:/i.test(address) ? new URL('/', address).href : address);

async function about(config: Config, name: string, app: AppSettings, platforms: Platform[]): Promise<{ address?: string; answers?: boolean; mayType?: string[] } & Record<string, unknown>> {
  const on = platforms.filter((p) => app[p]), address = app.web?.url ?? app.android?.package, { grant, scope } = address === undefined ? { scope: 'off' as const, grant: undefined } : await allowed(config, name, address), m = say().mcp;
  // Text on a page could make an AI tool put what it knows into an address. So one that is further away is only asked once the user has allowed the app, and wherever it sends us is not asked at all.
  const ask = app.web && (grant !== undefined || isNear(app.web.url));
  return {
    platforms: on, ...(address !== undefined && { address: grant ? plainAddress(address) : beginning(address) }), ...(app.web && (ask ? { answers: await answers(grant ? app.web.url : onlyServer(app.web.url), false) } : { notAsked: m.notAsked })), testDataOnly: app.test_only === true,
    aiMaySee: m.sees[scope], ...(grant?.env?.length && { mayType: grant.env }), ...(grant ? { since: grant.since } : { toAllow: m.toAllow(`${RUN} ai ${name}`) }),
  };
}

/** Puts an entry into a YAML text. The comments and the way everything else is written stay as they are. */
export function withEntry(source: string, path: string[], key: string, value: unknown): string {
  const doc = parseDocument(source), map = doc.getIn(path, true), old = isMap(map) ? map.get(key, true) : undefined;
  if (isScalar(old) && old.range) return `${source.slice(0, old.range[0])}${String(value)}${source.slice(old.range[1])}`;
  const first = isMap(map) && !map.flow ? map.items[0]?.key : undefined, last = isMap(map) ? map.items.at(-1) : undefined;
  if (isNode(first) && first.range && last) {
    // Goes right after the last line of what is there already.
    const start = first.range[0], indent = ' '.repeat(start - source.lastIndexOf('\n', start - 1) - 1), end = Math.max(...[last.key, last.value].map((n) => (isNode(n) && n.range ? n.range[1] : 0))), used = source.slice(0, end).trimEnd().length, line = source.indexOf('\n', used), at = line < 0 ? source.length : line + 1;
    return `${source.slice(0, at)}${line < 0 ? '\n' : ''}${stringify({ [key]: value }, { lineWidth: 0 }).replace(/^(?=.)/gm, indent)}${source.slice(at)}`;
  }
  doc.setIn([...path, key], doc.createNode(value));
  return doc.toString({ lineWidth: 0 });
}

export interface Wanted { name: string; web?: string; android?: string; test_only?: boolean }
/** Writes an app into the config file. What is there already is not changed, apart from what is said here. */
export async function setUpApp(host: Host, given: Wanted): Promise<Reply> {
  const { mcp: m, config: c } = say(), { name, web, android: pkg, test_only: testOnly } = given;
  // The user is going to type this name in a terminal.
  if (!/^[\p{L}\p{N}_][\p{L}\p{N}_.-]{0,63}$/u.test(name) || name === '__proto__') throw new Refused(m.badName);
  if (web === undefined && pkg === undefined && testOnly === undefined) throw new Refused(m.needsAddress);
  if (web !== undefined) {
    const u = URL.canParse(web) ? new URL(web) : undefined;
    if (!u || !/^https?:$/.test(u.protocol)) throw new Refused(m.badAddress);
    if (u.username || u.password || [...u.searchParams.keys()].some(looksSecret) || looksSecret(u.hash)) throw new Refused(m.secretInAddress);
  }
  if (pkg !== undefined && (!host.platforms.includes('android') || !/^[a-z]\w*(?:\.[a-z]\w*)+$/i.test(pkg))) throw new Refused(host.platforms.includes('android') ? m.badPackage : say().cli.webOnly);

  const config = await configOf(host).catch((e: Error) => { if (e.message.startsWith(c.missing(host.cwd))) return undefined; throw e; });
  if (!config && noProject(host.cwd)) throw new Refused(m.noProject);
  const path = config?.path ?? join(host.cwd, CONFIG_FILE), source = config ? await readFile(path, 'utf8') : '', old = config && Object.hasOwn(config.apps, name) ? config.apps[name] : undefined;
  if (old?.web && web !== undefined && old.web.url !== web) throw new Refused(m.otherAddress(name));
  if (old?.android && pkg !== undefined && old.android.package !== pkg) throw new Refused(m.otherAddress(name));
  // With this, all text of the app may be shown. So the user has to write it, once there is something to show.
  if (old && testOnly === true && old.test_only !== true) throw new Refused(m.notTestOnly(name));
  if (!old && web === undefined && pkg === undefined) throw new Refused(m.needsAddress);

  let text = source;
  const settings = { ...(web !== undefined && !old?.web && { web: { url: web } }), ...(pkg !== undefined && !old?.android && { android: { package: pkg } }), ...(testOnly !== undefined && old?.test_only !== testOnly && { test_only: testOnly }) };
  if (old) for (const [key, value] of Object.entries(settings)) text = withEntry(text, ['apps', name], key, value); else text = source ? withEntry(text, ['apps'], name, settings) : stringify({ apps: { [name]: settings } }, { lineWidth: 0 });
  const next = source.includes('\r\n') ? text.replace(/\r?\n/g, '\r\n') : text, changed = next !== source;
  if (changed) {
    try { await writeFile(path, next, source ? {} : { flag: 'wx' }); } catch { throw new Refused(m.cannotWrite); }
    // If the file cannot be read any more, it goes back to what it was.
    try { await loadConfig(host.cwd); } catch { if (source) await writeFile(path, source); throw new Refused(m.badConfig(CONFIG_FILE)); }
  }
  const now = await configOf(host);
  return { on: null, own: {
    result: changed ? m.result.written : m.result.unchanged, config: relative(host.cwd, path) || CONFIG_FILE, app: { name, ...await about(now, name, now.apps[name]!, host.platforms) },
    ...(testOnly === undefined && !old && { askUser: m.askTestOnly }), next: m.afterSetUp(`${RUN} ai ${name}`),
  } };
}
