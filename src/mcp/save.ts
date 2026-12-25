import { randomUUID } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { CONFIG_FILE, OUTPUT_DIR, RUN, TOOL } from '../brand.ts';
import { parseFlow, type Step } from '../core/flow.ts';
import { runSteps, type RunResult } from '../core/run.ts';
import { say } from '../i18n/index.ts';
import { saveReport } from '../report/save.ts';
import { entryOf, fileOf, gate, isCheck, isTest, madeWrong, moved, opensFresh, proves, wrongWith, type Entry } from './draft.ts';
import { inside, isLink, plainPath, seenFrom } from './paths.ts';
import { isPassword, ruleFor, type Call, type On, type Reply, type Session } from './session.ts';
import { resultOf } from './share.ts';
import { Refused, watch } from '../ai/watch.ts';

/** Where a test may be written. Returns the path seen from the folder of the project. */
export function placeFor(root: string, given: string): string {
  const m = say().mcp, way = isAbsolute(given) && inside(root, given) ? seenFrom(root, given) : given.replace(/^(?:\.[\\/]+)+/, ''), path = resolve(root, way);
  if (!/\.yaml$/i.test(way)) throw new Refused(m.needsYaml);
  if (!plainPath(way) || !inside(root, path) || isLink(path)) throw new Refused(m.badPlace);
  if (basename(way).toLowerCase() === CONFIG_FILE.toLowerCase()) throw new Refused(m.notConfig);
  return way.replaceAll('\\', '/');
}
async function present(path: string): Promise<string | undefined> {
  try { return await readFile(path, 'utf8'); } catch (e) { if ((e as NodeJS.ErrnoException).code === 'ENOENT') return undefined; throw new Refused(say().mcp.badPlace); }
}

/** Saves the draft as a test. It has to pass from the start without an AI tool, and it has to fail when its last check expects something wrong. */
export async function saveTest(session: Session, given: { file: string; name: string; overwrite?: boolean }, call: Call): Promise<Reply> {
  const { live, config, place } = await session.ready(), m = say().mcp, { host, secrets } = session, { root } = config, name = given.name.trim(), started = new Date();
  if (!name || name.length > 200 || /[\p{Cc}\p{Zl}\p{Zp}]/u.test(name)) throw new Refused(m.needsName);
  const file = placeFor(root, given.file), path = resolve(root, file), last = live.draft.findLastIndex(proves);
  if (live.owing) throw new Refused(m.typedPart);
  if (live.engine.driver.asks?.open() !== undefined) throw new Refused(m.answerFirst);
  if (last < 0) throw new Refused(m.needsCheck);
  if (!opensFresh(live.draft[0])) throw new Refused(m.startsWithOpen);
  const old = await present(path);
  if (old !== undefined && !given.overwrite) throw new Refused(m.exists(file));
  if (old !== undefined && !isTest(old)) throw new Refused(m.notATest(file));

  const entries = live.draft.map((e) => moved(e, root, dirname(path))), source = fileOf(name, place.name, entries);
  // Written into the project, a secret value would be there for everybody who gets it.
  if (secrets.redact(source) !== source) throw new Refused(m.secretInFile);
  const g = gate(root);
  let steps: Step[];
  try { steps = parseFlow(source, { file: path, env: g.env, include: g.include }).steps; } catch (e) { throw wrongWith(e, path, root, g); }
  const wrong = [...entries.slice(0, last), entryOf(madeWrong(entries[last]!.source), root, path)], ownersOf = (all: Entry[]) => all.flatMap((e) => e.steps.map(() => e)), owners = ownersOf(entries), titles = owners.flatMap((e, i) => (e.uses === undefined ? [steps[i]!.title] : []));

  const driver = host.start(place.platform), w = watch(driver, place.address, isPassword), said = new Set<string>(), sight = session.sight(place, w, said), on: On = { ...live.on }, spare = await mkdtemp(join(tmpdir(), `${TOOL}-`));
  const stop = () => { void driver.close().catch(() => undefined); };
  /** Keeps to the same rules for typing as before, since a field may be another one this time. */
  const kept = (all: Step[], from: Entry[]): Step[] => all.map((s, i) => ({ ...s, run: async (a) => { const own = from[i]!.uses === undefined; if (own) for (const word of from[i]!.words) { said.add(word); a.said.add(word); } if (own && s.typed && 'text' in s.typed) w.known.add(s.typed.text); w.rule = own ? ruleFor(s, place) : undefined; try { await s.run(a); } finally { w.rule = undefined; } } }));
  const timeoutMs = host.timeoutMs ?? config.timeoutMs, total = steps.length + wrong.reduce((n, e) => n + e.steps.length, 0);
  let count = 0, first: RunResult, second: RunResult, report: string | undefined;
  session.others.add(driver);
  call.signal.addEventListener('abort', stop);
  try {
    const run = (all: Step[], from: Entry[], outDir: string, what: string) => runSteps(name, kept(all, from), place.settings, w.driver, { timeoutMs, outDir, secrets: secrets.list(), forAi: true, source, onStep: () => call.progress(++count, total, what) });
    first = await run(steps, owners, resolve(root, OUTPUT_DIR), m.trying);
    on.device = w.device() ?? on.device;
    report = await saveReport({ started, ms: Date.now() - started.getTime(), version: host.version, ran: [{ name, file: path, app: place.name, address: place.address, platform: place.platform, steps, result: first }], skipped: [], cwd: root, root, options: [] })
      .then((p) => relative(root, p).replaceAll('\\', '/'), () => undefined);
    const told = resultOf(first, titles, sight, (i) => (owners[i]?.uses === undefined ? owners[i]?.command === 'expect' : isCheck(steps[i]!)));
    if (first.status !== 'passed') {
      // The answer of the server may show at the end that a check before the last step was wrong.
      const owner = owners[first.steps.findIndex((s) => s.error !== undefined)];
      return { on, places: [place], failed: true, own: { ...told.own, saved: false, note: m.notPassed, ...(owner && { failedStep: `- ${owner.source}` }), report, reportNote: m.forUser[place.scope] }, app: told.app };
    }
    if (call.signal.aborted) throw new Refused(m.canceledCall);
    second = await run(wrong.flatMap((e) => e.steps), ownersOf(wrong), spare, m.tryingWrong);
    const end = second.steps.at(-1), fails = second.status === 'failed' && second.steps.length === total - steps.length && end?.stop?.why === 'app' && end.stop.condition !== 'responding';
    if (!fails) return { on, places: [place], failed: true, own: { result: m.result.notSaved, saved: false, why: second.status === 'passed' ? m.provesNothing(`- ${entries[last]!.source}`) : m.secondStopped, report, reportNote: m.forUser[place.scope] } };

    if (call.signal.aborted) throw new Refused(m.canceledCall);
    await write(root, path, source, old !== undefined);
    const checks = entries.flatMap((e, i) => (proves(e) ? [{ number: i + 1, check: `- ${e.source}` }] : []));
    return { on, places: [place], own: {
      ...told.own, result: m.result.saved, saved: true, file, run: `${RUN} test ${/\s/.test(file) ? `"${file}"` : file}`, runNote: m.runNote, checks, ...((last < entries.length - 1 || live.draft[last]!.remark !== undefined) && { warning: [...(last < entries.length - 1 ? [m.actsAfter(entries.length - 1 - last)] : []), ...(live.draft[last]!.remark !== undefined ? [m.onlyCalm] : [])].join(' ') }),
      proof: m.proof, ...(first.tasks.some((t) => t.for === 'test' && t.own !== undefined) && { toFix: m.askToFix }), tellUser: place.scope === 'names' ? `${m.tellUser} ${m.tellNotes}` : m.tellUser, report, reportNote: m.forUser[place.scope],
    }, app: told.app };
  } finally {
    call.signal.removeEventListener('abort', stop);
    session.others.delete(driver);
    await driver.close().catch(() => undefined);
    await rm(spare, { recursive: true, force: true }).catch(() => undefined);
  }
}

async function write(root: string, path: string, source: string, replace: boolean): Promise<void> {
  const m = say().mcp;
  await mkdir(dirname(path), { recursive: true });
  // The folders may have changed while the test was running.
  if (!inside(root, path) || isLink(path)) throw new Refused(m.badPlace);
  if (!replace) {
    try { await writeFile(path, source, { flag: 'wx' }); } catch (e) { throw new Refused((e as NodeJS.ErrnoException).code === 'EEXIST' ? m.exists(relative(root, path).replaceAll('\\', '/')) : m.cannotWrite); }
    return;
  }
  const next = `${path}.${randomUUID()}`;
  try { await writeFile(next, source, { flag: 'wx' }); await rename(next, path); } catch { await rm(next, { force: true }).catch(() => undefined); throw new Refused(m.cannotWrite); }
}
