import { dirname } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { RUN } from '../brand.ts';
import type { Config } from '../core/config.ts';
import type { Platform } from '../core/types.ts';
import { UsageError } from '../core/errors.ts';
import { say } from '../i18n/index.ts';
import { en } from '../i18n/en.ts';
import { placeOf } from '../look/command.ts';
import { mayBeAllowed, namesInTests, ofOthers } from './env.ts';
import { allow, allowed, forbid, grantsFile, personHere, plainAddress, startedByAi, wanted } from './scope.ts';

/** The terminal, so that tests can answer without one. */
export interface Terminal { person: boolean; /** An AI tool has opened it. It could type the answer itself. */ byAi: boolean; print(text: string): void; ask(question: string): Promise<string> }
const terminal = (): Terminal => ({
  person: personHere(), byAi: startedByAi(), print: (text) => console.log(text),
  ask: async (question) => {
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    // Closing the terminal or pressing Ctrl+C is no answer.
    const left = new Promise<undefined>((done) => lines.once('close', () => done(undefined))), said = await Promise.race([lines.question(question), left]);
    if (said === undefined) console.log(); else lines.close();
    return said ?? '';
  },
});

/** Only a clear yes counts, in the language of the question or in English. */
const yes = (said: string): boolean => [say().ai.yes, en.ai.yes].includes(said.trim().toLowerCase());

/** Asks a person how much of an app AI tools may see. Only a terminal gets the question, so an AI tool that runs the command cannot answer for the user. */
export async function ai(config: Config, app: string, o: { asked?: Platform[]; platforms: Platform[]; off?: boolean; /** Environment variables that AI tools may type into any field. */ env?: string[] }, io = terminal()): Promise<number> {
  const m = say().ai;
  // Turning it off is always fine, also for an app that is no longer in the config file.
  if (o.off) { io.print(await forbid(config, app) ? m.offAgain(app) : m.wasOff(app)); return 0; }
  const { address } = placeOf(config, app, o.asked, o.platforms), named = [...new Set(o.env ?? [])], command = [app, ...named.flatMap((n) => ['--env', n])].join(' ');
  for (const name of named) if (!mayBeAllowed(name)) throw new UsageError(ofOthers(name) ? m.envOfOthers(name) : m.envSecret(name));
  if (io.byAi) { io.print(m.byAi(m.newWindow[process.platform === 'win32' || process.platform === 'darwin' ? process.platform : 'linux'], `  cd "${dirname(config.path)}"\n  ${RUN} ai ${command}`)); return 2; }
  if (!io.person) { io.print(m.needsPerson(command)); return 2; }
  const now = await allowed(config, app, address), want = wanted(config, app), unfit = config.apps[app]!.ai === 'text' && want !== 'text' ? [m.needsTestOnly(app)] : [];
  const more = [m.howOff(app), ...(want === 'names' && !unfit.length ? [m.moreText(app, config.path)] : unfit)];
  const has = now.grant?.env ?? [], inTests = (await namesInTests(dirname(config.path), app)).filter((n) => !has.includes(n)), list = (names: string[]) => names.join(', ');
  // The user only wants to add names, so nothing else is asked.
  const added = named.filter((n) => !has.includes(n));
  if (now.grant && added.length) {
    io.print([m.envIntro, m.envLimit, '', m.askEnv(list(added), app, plainAddress(address))].join('\n'));
    if (!yes(await io.ask(m.how(m.yes)))) { io.print(m.envUnchanged(list(added))); return 0; }
    await allow(config, app, address, now.grant.scope, [...has, ...added]);
    io.print([m.envOn(list(added), app), m.keptIn(grantsFile()), m.howOff(app)].join('\n'));
    return 0;
  }
  if (now.grant && now.scope === want && now.grant.scope === want) {
    io.print([m.already[want](app, now.grant.since), ...(has.length ? [m.envHas(list(has))] : []), ...(inTests.length ? [m.envMore(list(inTests), `${RUN} ai ${[app, ...inTests.flatMap((n) => ['--env', n])].join(' ')}`)] : []), ...more].join('\n'));
    return 0;
  }
  const names = [...new Set([...has, ...named, ...inTests])];

  const all = want === 'text', rows = [[m.shown, m[all ? 'text' : 'names']], [m.hidden, m[all ? 'notText' : 'notNames']]] as const;
  io.print([
    m.intro, '', ...rows.map(([what, list]) => `  ${what}: ${list}`), ...(names.length ? [`  ${m.types}: ${m.typed(list(names))}`] : []), '',
    m[all ? 'allCustomers' : 'customers'], ...(all ? [m.editors] : []), m.company, m.limits, ...(names.length ? [m.envLimit] : []), ...(unfit.length ? ['', ...unfit] : []), ...(now.moved === undefined ? [] : ['', m.moved(plainAddress(now.moved))]), '', m.ask[want](app, plainAddress(address)),
  ].join('\n'));
  if (!yes(await io.ask(m.how(m.yes)))) { io.print(m.unchanged[now.scope === 'names' ? 'names' : 'off'](app)); return 0; }
  await allow(config, app, address, want, names);
  io.print([m.on[want](app), m.keptIn(grantsFile()), ...more].join('\n'));
  return 0;
}
