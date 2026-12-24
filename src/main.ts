import { readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { OUTPUT_DIR } from './brand.ts';
import { loadConfig, txtEnding, type Config } from './core/config.ts';
import { parseFlow } from './core/flow.ts';
import { runSteps } from './core/run.ts';
import { closest } from './core/similar.ts';
import type { Driver, Platform } from './core/types.ts';
import { doctor } from './doctor.ts';
import { ANDROID, AndroidDriver } from './drivers/android.ts';
import { WebDriver } from './drivers/web.ts';
import { say, setLanguage } from './i18n/index.ts';
import { takeFlows, type CodeFlow } from './index.ts';
import { openModules } from './modules.ts';

/** The copy installed from npm does not have Android yet. */
const PLATFORMS: Platform[] = ANDROID ? ['web', 'android'] : ['web'];

async function main(): Promise<number> {
  const options = { platform: { type: 'string' }, headed: { type: 'boolean' }, device: { type: 'string' }, timeout: { type: 'string' }, lang: { type: 'string' }, help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' } } as const;
  // Decide the language before reporting a wrong option.
  const given = process.argv.slice(2), spot = given.findIndex((a) => /^--lang(=|$)/.test(a));
  if (spot >= 0) setLanguage('option', given[spot]!.split('=')[1] ?? given[spot + 1] ?? '');
  const m = say().cli, help = m.help(PLATFORMS.join('|'));
  for (const a of given) {
    const name = a.match(/^--([^=]+)/)?.[1];
    if (!name || name in options) continue;
    const guess = closest(name, Object.keys(options));
    throw new Error(`${m.unknownOption(name, guess ?? '')}\n\n${help}`);
  }
  const { values, positionals } = parseArgs({ allowPositionals: true, options });
  const [command, ...files] = positionals;
  if (values.version) { console.log((JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string }).version); return 0; }
  if (values.help || !command) { console.log(help); return command || values.help ? 0 : 2; }
  const platforms = (values.platform?.split(',') ?? (command === 'doctor' ? PLATFORMS : [])) as Platform[];
  for (const p of platforms) if (!PLATFORMS.includes(p)) throw new Error(p === 'android' ? m.webOnly : m.badPlatform(PLATFORMS.join(', ')));
  if (command === 'doctor') return doctor(platforms);
  if (command !== 'test') throw new Error(`${m.unknownCommand(command)}\n\n${help}`);
  if (!files.length || !platforms.length) throw new Error(`${m.needsFiles}\n\n${help}`);

  const config = await loadConfig();
  return run(files, platforms, config, values);
}

async function run(files: string[], platforms: Platform[], config: Config, values: { timeout?: string; headed?: boolean; device?: string }): Promise<number> {
  const m = say().cli, timeoutMs = values.timeout ? Number(values.timeout) : config.timeoutMs; // The settings file may have changed the language.
  if (!(timeoutMs >= 100)) throw new Error(m.badTimeout);
  // Read every file before starting a device, so that broken files are reported first.
  const flows: CodeFlow[] = [], skipped: string[] = [];
  for (const f of files) {
    try {
      const found = await load(resolve(f));
      if (!found.length) throw new Error(m.noTests(f));
      for (const { name, app: id } of found) {
        const app = config.apps[id];
        if (!app) throw new Error(m.noApp(name, id, Object.keys(config.apps).join(', '), config.path));
        for (const p of platforms) if (!app[p]) throw new Error(m.noPlatform(id, p, config.path));
      }
      flows.push(...found);
    } catch (e) {
      // If one file is broken, still run the others.
      skipped.push(f);
      console.error(`\n${m.notRun(f)}\n  ${(e as Error).message.replace(/\n/g, '\n  ')}`);
    }
  }

  let failed = 0, blocked = 0, noted = 0;
  for (const platform of flows.length ? platforms : []) {
    const driver: Driver = platform === 'web' ? new WebDriver({ headed: values.headed }) : new AndroidDriver({ device: values.device });
    try {
      for (const f of flows) {
        console.log(`\n[${platform}] ${f.name}`);
        const r = await runSteps(f.name, f.steps, config.apps[f.app]!, driver, {
          timeoutMs, outDir: resolve(config.root, OUTPUT_DIR),
          onStep: (s) => console.log(`  ${s.error === undefined ? m.passed : m.failed}  ${s.title} (${s.ms}ms)${s.error === undefined ? '' : `\n\n${[s.error, ...(s.file && s.line ? [m.stepAt(`${relative(process.cwd(), s.file)}:${s.line}`)] : [])].join('\n').replace(/^/gm, '    ')}\n`}`),
        });
        for (const f of r.flaws) console.log(`\n  ${m.failed}  ${f.replace(/\n/g, '\n        ')}\n`);
        for (const n of r.notes) console.log(`  ${m.note}  ${n}`);
        if (r.againMs >= 1_000) console.log(`  ${m.info}  ${m.again((r.againMs / 1000).toFixed(1))}`);
        if (r.watchedMs >= 1_000) console.log(`  ${m.info}  ${m.watched((r.watchedMs / 1000).toFixed(1))}`);
        if (r.status === 'passed' && r.events.length) console.log(`  ${m.note}  ${m.passedWithErrors}`);
        for (const e of r.events.slice(-5)) console.log(`  ${m.log}  [${e.source}] ${e.message}`);
        if (r.status === 'passed' && (r.notes.length || r.events.length)) noted++;
        if (r.status !== 'passed') {
          if (r.status === 'failed') failed++; else blocked++;
          if (r.screenshot) console.log(`  ${m.screenshot} ${relative(process.cwd(), r.screenshot)}`);
        }
      }
    } finally { await driver.close(); }
  }
  const total = flows.length * platforms.length + skipped.length, passed = total - failed - blocked - skipped.length;
  console.log(`\n${m.summary({ total, passed, noted, failed, blocked, skipped })}`);
  return failed ? 1 : blocked || skipped.length ? 2 : 0;
}

async function load(file: string): Promise<CodeFlow[]> {
  const read = (path: string) => ({ file: path, source: readFileSync(path, 'utf8') });
  const kind = statSync(file, { throwIfNoEntry: false });
  if (!kind) throw new Error([say().cli.noFile(file), ...txtEnding(file)].join('\n  '));
  if (kind.isDirectory()) throw new Error(say().cli.folder(file));
  if (/\.[mc]?[jt]s$/.test(file)) { openModules(); await import(pathToFileURL(file).href); return takeFlows(); }
  return [parseFlow(read(file).source, { file, env: process.env, include: (p, from) => read(resolve(dirname(from), p)) })];
}

main().then((code) => { process.exitCode = code; }, (e: Error) => { console.error(e.message); process.exitCode = 2; });
