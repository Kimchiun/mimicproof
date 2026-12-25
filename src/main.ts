import { readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ai } from './ai/command.ts';
import type { Teller } from './ai/output.ts';
import { forPeople } from './ai/scope.ts';
import { OUTPUT_DIR } from './brand.ts';
import { loadConfig, txtEnding, type Config } from './core/config.ts';
import { parseFlow } from './core/flow.ts';
import { runSteps } from './core/run.ts';
import { secretsIn, secretsNamedIn } from './core/secrets.ts';
import { closest } from './core/similar.ts';
import type { Driver, Platform } from './core/types.ts';
import { doctor } from './doctor.ts';
import { ANDROID, AndroidDriver } from './drivers/android.ts';
import { WebDriver } from './drivers/web.ts';
import { say, setLanguage } from './i18n/index.ts';
import { takeFlows, type CodeFlow } from './index.ts';
import { look } from './look/command.ts';
import { openModules } from './modules.ts';
import type { Ran, Run } from './report/data.ts';
import { saveJunit, saveReport } from './report/save.ts';

/** The copy installed from npm does not have Android yet. */
const PLATFORMS: Platform[] = ANDROID ? ['web', 'android'] : ['web'];

async function main(): Promise<number> {
  const options = { platform: { type: 'string' }, headed: { type: 'boolean' }, device: { type: 'string' }, timeout: { type: 'string' }, junit: { type: 'string' }, lang: { type: 'string' }, flow: { type: 'string' }, steps: { type: 'string' }, find: { type: 'string' }, all: { type: 'boolean' }, json: { type: 'boolean' }, off: { type: 'boolean' }, env: { type: 'string', multiple: true }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } } as const;
  // Decide the language before reporting a wrong option.
  const given = process.argv.slice(2), spot = given.findIndex((a) => /^--lang(=|$)/.test(a));
  if (spot >= 0) setLanguage('option', given[spot]!.split('=')[1] ?? given[spot + 1] ?? '');
  const m = say().cli, help = `${m.help(PLATFORMS.join('|'))}\n\n${say().report.help}\n\n${say().look.help}\n\n${say().mcp.help}`;
  for (const a of given) {
    const name = a.match(/^--([^=]+)/)?.[1];
    if (!name || name in options) continue;
    const guess = closest(name, Object.keys(options));
    throw new Error(`${m.unknownOption(name, guess ?? '')}\n\n${help}`);
  }
  const { values, positionals } = parseArgs({ allowPositionals: true, options });
  const [command, ...files] = positionals;
  if (values.version) { console.log(version()); return 0; }
  if (values.help || !command) { console.log(help); return command || values.help ? 0 : 2; }
  const asked = values.platform?.split(',') as Platform[] | undefined;
  for (const p of asked ?? []) if (!PLATFORMS.includes(p)) throw new Error(p === 'android' ? m.webOnly : m.badPlatform(PLATFORMS.join(', ')));
  // An option that does nothing may be one that the user counts on, such as --steps to stop before the order is placed.
  for (const [command_, only] of [['look', ['flow', 'steps', 'find', 'all', 'json']], ['ai', ['off', 'env']]] as const) for (const o of only) if (values[o] !== undefined && command !== command_) throw new Error(say().look.onlyWith(o, command_));
  if (command === 'doctor') return doctor(asked ?? PLATFORMS);
  if (command === 'look' || command === 'ai') return screens(command, files, asked, await loadConfig(), values);
  if (command === 'mcp') {
    const timeoutMs = values.timeout === undefined ? undefined : Number(values.timeout);
    if (timeoutMs !== undefined && !(timeoutMs >= 100)) throw new Error(m.badTimeout);
    // The part that talks to AI tools is only loaded for them.
    return (await import('./mcp/command.ts')).mcp({ version: version(), platforms: asked ?? PLATFORMS, cwd: process.cwd(), timeoutMs, start: (p) => driverFor(p, values) });
  }
  if (command !== 'test') throw new Error(`${m.unknownCommand(command)}\n\n${help}`);
  if (!files.length) throw new Error(`${m.needsFiles}\n\n${help}`);

  const config = await loadConfig();
  return run(files, asked, config, values);
}

const version = (): string => (JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version;

async function screens(command: 'look' | 'ai', apps: string[], asked: Platform[] | undefined, config: Config, values: { timeout?: string; headed?: boolean; device?: string; flow?: string; steps?: string; find?: string; all?: boolean; json?: boolean; off?: boolean; env?: string[] }): Promise<number> {
  const m = say(), all = Object.keys(config.apps), { flow, find } = values, steps = values.steps === undefined ? undefined : Number(values.steps), timeoutMs = values.timeout ? Number(values.timeout) : config.timeoutMs;
  if (!apps.length) throw new Error(m.look.needsApp(command, all.join(', '), all[0]!));
  if (apps.length > 1) throw new Error(m.look.oneApp(command));
  if (values.off && values.env) throw new Error(say().ai.offOrEnv);
  if (command === 'ai') return ai(config, apps[0]!, { asked, platforms: PLATFORMS, off: values.off, env: values.env });
  if (!(timeoutMs >= 100)) throw new Error(m.cli.badTimeout);
  if (steps !== undefined && flow === undefined) throw new Error(m.look.needsFlow);
  if (steps !== undefined && !(Number.isInteger(steps) && steps >= 1)) throw new Error(m.look.badSteps);
  if (find !== undefined && !find.trim()) throw new Error(m.look.emptyFind);
  return look(config, apps[0]!, { asked, platforms: PLATFORMS, timeoutMs, flow, steps, find, all: values.all, json: values.json, load: (file, part) => load(resolve(file), part), start: (p) => driverFor(p, values) });
}

const driverFor = (platform: Platform, values: { headed?: boolean; device?: string }): Driver => (platform === 'web' ? new WebDriver({ headed: values.headed }) : new AndroidDriver({ device: values.device }));

async function run(files: string[], asked: Platform[] | undefined, config: Config, values: { timeout?: string; headed?: boolean; device?: string; junit?: string; lang?: string }): Promise<number> {
  const started = new Date(), m = say().cli, timeoutMs = values.timeout ? Number(values.timeout) : config.timeoutMs; // The settings file may have changed the language.
  if (!(timeoutMs >= 100)) throw new Error(m.badTimeout);
  // Read every file before starting a device, so that broken files are reported first.
  const flows: (CodeFlow & { file: string; on: Platform[] })[] = [], skipped: string[] = [], ran: Ran[] = [], broken: Run['skipped'] = [];
  for (const f of files) {
    try {
      const found = await load(resolve(f));
      if (!found.length) throw new Error(m.noTests(f));
      const ready = found.map((flow) => {
        const { name, app: id } = flow;
        const app = config.apps[id];
        if (!app) throw new Error(m.noApp(name, id, Object.keys(config.apps).join(', '), config.path));
        // Without --platform, a test runs where its app has settings. If there is more than one such place, the user has to choose.
        const on = asked ?? PLATFORMS.filter((p) => app[p]);
        if (!asked && on.length > 1) throw new Error(m.choosePlatform(id, on.join(', '), on[0]!, config.path));
        for (const p of on.length ? on : PLATFORMS) if (!app[p]) throw new Error(m.noPlatform(id, p, config.path));
        return { ...flow, file: resolve(f), on };
      });
      flows.push(...ready);
    } catch (e) {
      // If one file is broken, still run the others.
      skipped.push(f);
      broken.push({ file: resolve(f), error: (e as Error).message });
      console.error(`\n${m.notRun(f)}\n  ${(e as Error).message.replace(/\n/g, '\n  ')}`);
    }
  }

  // The first test may already show what only the last one types, so hide all of it from the start.
  const secrets = [...new Set(flows.flatMap((f) => [...f.steps.flatMap((s) => s.secret ?? []), ...secretsIn(config.apps[f.app]!.web?.url), ...(f.steps.some((s) => s.code) ? secretsNamedIn(f.file) : [])]))];
  // The part that decides what an AI tool may read is only loaded for one.
  const guard = forPeople() ? undefined : new (await import('./ai/output.ts')).Guard(config, secrets);
  let failed = 0, blocked = 0, noted = 0;
  const todo = { app: 0, test: 0 };
  for (const platform of PLATFORMS) {
    const here = flows.filter((f) => f.on.includes(platform));
    if (!here.length) continue;
    const driver = driverFor(platform, values);
    try {
      for (const f of here) {
        console.log(`\n[${platform}] ${f.name}`);
        const address = platform === 'web' ? config.apps[f.app]!.web?.url : config.apps[f.app]!.android?.package, tell = guard ? await guard.teller(f, address ?? '', driver) : forAPerson(driver, secrets);
        const r = await runSteps(f.name, f.steps, config.apps[f.app]!, tell.driver, { timeoutMs, outDir: resolve(config.root, OUTPUT_DIR), secrets: tell.secrets, forAi: tell.forAi, onStep: (s, blocked) => { tell.step(s, blocked); } });
        ran.push({ name: f.name, file: f.file, app: f.app, address, platform, steps: f.steps, result: r });
        const remarks = tell.end(r, [...(r.againMs >= 1_000 ? [m.again((r.againMs / 1000).toFixed(1))] : []), ...(r.watchedMs >= 1_000 ? [m.watched((r.watchedMs / 1000).toFixed(1))] : [])]);
        if (r.status === 'passed' && remarks) if (remarks === 'note') noted++; else todo[remarks]++;
        if (r.status !== 'passed') {
          if (r.status === 'failed') failed++; else blocked++;
          if (r.screenshot) console.log(`  ${m.screenshot} ${relative(process.cwd(), r.screenshot)}`);
        }
      }
    } finally { await driver.close(); }
  }
  const total = flows.reduce((n, f) => n + f.on.length, 0) + skipped.length, passed = total - failed - blocked - skipped.length;
  console.log(`\n${m.summary({ total, passed, noted, todo, failed, blocked, skipped })}`);
  const options = [...(asked ? ['--platform', asked.join(',')] : []), ...(['timeout', 'device', 'lang'] as const).flatMap((k) => (values[k] === undefined ? [] : [`--${k}`, values[k]])), ...(values.headed ? ['--headed'] : [])];
  await save({ started, ms: Date.now() - started.getTime(), version: version(), ran, skipped: broken, cwd: process.cwd(), root: config.root, options }, values.junit, guard?.withheld);
  return failed ? 1 : blocked || skipped.length ? 2 : 0;
}

/** Prints everything about a test. */
function forAPerson(driver: Driver, secrets: readonly string[]): Teller {
  const m = say().cli;
  return {
    driver, secrets, forAi: false,
    step: (s, blocked) => { console.log(`  ${s.error === undefined ? m.passed : blocked ? m.stopped : m.failed}  ${s.title} (${s.ms}ms)${(s.closed ?? []).map((c) => `\n        ${c}`).join('')}${s.error === undefined ? '' : `\n\n${[s.error, ...(s.file && s.line ? [m.stepAt(`${relative(process.cwd(), s.file)}:${s.line}`)] : [])].join('\n').replace(/^/gm, '    ')}\n`}`); },
    end: (r, times) => {
      for (const f of r.flaws) console.log(`\n  ${m.failed}  ${f.replace(/\n/g, '\n        ')}\n`);
      for (const n of r.notes) console.log(`  ${m.note}  ${n.replace(/\n/g, '\n        ')}`);
      for (const t of times) console.log(`  ${m.info}  ${t}`);
      if (r.status === 'passed' && r.events.length) console.log(`  ${m.note}  ${m.passedWithErrors}`);
      for (const e of r.events.slice(-5)) console.log(`  ${m.log}  [${e.source}] ${e.message}`);
      return (['app', 'test'] as const).find((f) => r.tasks.some((t) => t.for === f && t.note !== undefined)) ?? (r.notes.length > 0 || r.events.length > 0 ? 'note' : undefined);
    },
  };
}

/** Saves the results as files. The tests have run by now, so nothing that goes wrong here changes how they ended. */
async function save(all: Run, junit: string | undefined, withheld = false): Promise<void> {
  let saved = true;
  const m = say().report, why = (e: unknown) => (e instanceof Error ? e.message : String(e)).split('\n')[0]!, near = (path: string) => relative(process.cwd(), path);
  try { console.log(m.saved(near(await saveReport(all)))); } catch (e) { saved = false; console.error(m.notSaved(why(e))); }
  if (junit !== undefined) try { await saveJunit(all, resolve(junit)); console.log(m.savedJunit(near(resolve(junit)))); } catch (e) { console.error(m.notSavedJunit(junit, why(e))); }
  if (withheld) console.log(say().cli.withheld[saved ? 'saved' : 'notSaved']);
}

/** part: takes the steps to do out of a test file. Such a file may be one that others use, without an app of its own. */
async function load(file: string, part?: (source: string) => string): Promise<CodeFlow[]> {
  const read = (path: string) => ({ file: path, source: readFileSync(path, 'utf8') });
  const kind = statSync(file, { throwIfNoEntry: false });
  if (!kind) throw new Error([say().cli.noFile(file), ...txtEnding(file)].join('\n  '));
  if (kind.isDirectory()) throw new Error(say().cli.folder(file));
  if (/\.[mc]?[jt]s$/.test(file)) { openModules(); await import(pathToFileURL(file).href); return takeFlows(); }
  const { source } = read(file);
  return [parseFlow(part ? part(source) : source, { file, env: process.env, include: (p, from) => read(resolve(dirname(from), p)) }, part && ['look'])];
}

/** The program ends by itself once nothing is left to do. A browser that has hung while it started would keep it alive for 30 seconds more. */
const END_MS = 2_000;
main().then((code) => { process.exitCode = code; }, (e: Error) => { console.error(e.message); process.exitCode = 2; }).finally(() => {
  // Whoever reads the output may be slow, such as a person with a pager.
  setInterval(() => { if (!process.stdout.writableLength && !process.stderr.writableLength) process.exit(); }, END_MS).unref();
});
