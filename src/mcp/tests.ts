import { readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import { plainAddress } from '../ai/scope.ts';
import { OUTPUT_DIR } from '../brand.ts';
import { parseFlow, type Flow } from '../core/flow.ts';
import { runSteps } from '../core/run.ts';
import type { Platform } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import type { Ran } from '../report/data.ts';
import { saveReport } from '../report/save.ts';
import { gate, isCheck, isTest, wrongWith } from './draft.ts';
import { inside, seenFrom } from './paths.ts';
import { configOf, isPassword, placeNow, type Call, type On, type Place, type Reply, type Session } from './session.ts';
import { resultOf } from './share.ts';
import { Refused, watch } from '../ai/watch.ts';

/** Runs saved tests from the start, as the command in the terminal does. All of their apps have to be allowed before the first one runs. */
export async function runTests(session: Session, files: string[], platform: Platform | undefined, call: Call): Promise<Reply> {
  const { host, secrets } = session, config = await configOf(host), { root } = config, m = say().mcp, started = new Date();
  /** Nobody knows who wrote the words of a file. */
  const hidden = (s: string) => secrets.redact(s);
  if (!files.length) throw new Refused(say().cli.needsFiles);
  const ready: { file: string; flow: Flow; place: Place }[] = [];
  for (const given of new Set(files)) {
    const path = resolve(root, given), file = seenFrom(root, path).replaceAll('\\', '/');
    if (!/\.ya?ml$/i.test(path)) throw new Refused(m.onlyYaml(given));
    if (!inside(root, path) || isAbsolute(file)) throw new Refused(m.outside(given));
    let source: string, flow: Flow;
    try { source = readFileSync(path, 'utf8'); } catch { throw new Refused(say().cli.noFile(file)); }
    // Nothing is quoted from a file that is something else, such as one with settings.
    if (!isTest(source)) throw new Refused(m.noTest(file));
    const g = gate(root);
    try { flow = parseFlow(source, { file: path, env: g.env, include: g.include }); } catch (e) { throw new Refused(m.wrongFile(file, hidden(wrongWith(e, path, root, g).message))); }
    // The name of an app is only a name if the config file has it. Otherwise it is one more word of the test.
    const place = await placeNow(host, config, flow.app, platform).catch((e: Error) => { throw Object.hasOwn(config.apps, flow.app) ? e : new Refused(hidden(e.message)); });
    ready.push({ file, flow, place });
  }
  for (const { place, flow } of ready) { secrets.learnAddress(place.address); secrets.learn(...flow.steps.map((s) => s.secret)); }

  const ran: Ran[] = [], tests: Record<string, unknown>[] = [], seen: Record<string, unknown>[] = [], ons: On[] = [], total = ready.reduce((n, r) => n + r.flow.steps.length, 0), timeoutMs = host.timeoutMs ?? config.timeoutMs;
  let count = 0, notRun = 0;
  // One browser for each app, one after the other.
  for (const [, group] of Map.groupBy(ready, (r) => r.place.name)) {
    const { place } = group[0]!, driver = host.start(place.platform), w = watch(driver, place.address, isPassword), sight = session.sight(place, w), stop = () => { void driver.close().catch(() => undefined); };
    session.others.add(driver);
    call.signal.addEventListener('abort', stop);
    try {
      for (const { file, flow } of group) {
        if (call.signal.aborted) { notRun++; continue; }
        w.strayed = false;
        w.passed = !w.home();
        for (const s of flow.steps) if (s.file === flow.file && s.typed && 'text' in s.typed) w.known.add(s.typed.text);
        const result = await runSteps(flow.name, flow.steps, place.settings, w.driver, { timeoutMs, outDir: resolve(root, OUTPUT_DIR), secrets: secrets.list(), forAi: true, onStep: () => call.progress(++count, total, m.running(file)) });
        ran.push({ name: flow.name, file: flow.file, app: flow.app, address: place.address, platform: place.platform, steps: flow.steps, result });
        const own = flow.steps.flatMap((s) => (s.file === flow.file ? [hidden(s.title)] : [])), told = resultOf(result, own, sight, (i) => isCheck(flow.steps[i]!)), failed = result.steps.at(-1)?.error === undefined ? undefined : flow.steps[result.steps.length - 1];
        const on: On = { app: place.name, address: plainAddress(place.address), device: w.device() ?? place.platform };
        ons.push(on);
        tests.push({ file, on, ...told.own, ...(failed?.file && failed.line !== undefined && { at: m.inFile(relative(root, failed.file).replaceAll('\\', '/'), failed.line), ...(failed.file === flow.file && { step: hidden(failed.title) }) }) });
        if (Object.keys(told.app).length) seen.push({ file, ...told.app });
      }
    } finally {
      call.signal.removeEventListener('abort', stop);
      session.others.delete(driver);
      await driver.close().catch(() => undefined);
    }
  }
  const of = (status: string) => ran.filter((r) => r.result.status === status).length, places = [...new Map(ready.map((r) => [r.place.name, r.place])).values()];
  const report = await saveReport({ started, ms: Date.now() - started.getTime(), version: host.version, ran, skipped: [], cwd: root, root, options: [] }).then((p) => relative(root, p).replaceAll('\\', '/'), () => undefined);
  return {
    on: [...new Map(ons.map((o) => [JSON.stringify(o), o])).values()], places,
    own: { count: { total: ready.length, passed: of('passed'), failed: of('failed'), notChecked: of('blocked'), ...(notRun && { notRun }) }, tests, ...(places.some((p) => p.scope === 'names') && { tellUser: m.tellNotes }), report, reportNote: m.forUser[places.every((p) => p.scope === 'text') ? 'text' : 'names'] },
    ...(seen.length && { app: { tests: seen } }),
  };
}
