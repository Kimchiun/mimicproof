import { createInterface } from 'node:readline/promises';
import type { Config } from '../core/config.ts';
import type { Platform } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import { en } from '../i18n/en.ts';
import { placeOf } from '../look/command.ts';
import { allow, allowed, forbid, grantsFile, personHere, plainAddress, wanted } from './scope.ts';

/** The terminal, so that tests can answer without one. */
export interface Terminal { person: boolean; print(text: string): void; ask(question: string): Promise<string> }
const terminal = (): Terminal => ({
  person: personHere(), print: (text) => console.log(text),
  ask: async (question) => {
    const lines = createInterface({ input: process.stdin, output: process.stdout });
    // Closing the terminal or pressing Ctrl+C is no answer.
    const left = new Promise<undefined>((done) => lines.once('close', () => done(undefined))), said = await Promise.race([lines.question(question), left]);
    if (said === undefined) console.log(); else lines.close();
    return said ?? '';
  },
});

/** Asks a person how much of an app AI tools may see. Only a terminal gets the question, so an AI tool that runs the command cannot answer for the user. */
export async function ai(config: Config, app: string, o: { asked?: Platform[]; platforms: Platform[]; off?: boolean }, io = terminal()): Promise<number> {
  const m = say().ai;
  // Turning it off is always fine, also for an app that is no longer in the config file.
  if (o.off) { io.print(await forbid(config, app) ? m.offAgain(app) : m.wasOff(app)); return 0; }
  const { address } = placeOf(config, app, o.asked, o.platforms);
  if (!io.person) { io.print(m.needsPerson(app)); return 2; }
  const now = await allowed(config, app, address), want = wanted(config, app), unfit = config.apps[app]!.ai === 'text' && want !== 'text' ? [m.needsTestOnly(app)] : [];
  const more = [m.howOff(app), ...(want === 'names' && !unfit.length ? [m.moreText(app, config.path)] : unfit)];
  if (now.grant && now.scope === want && now.grant.scope === want) { io.print([m.already[want](app, now.grant.since), ...more].join('\n')); return 0; }

  const all = want === 'text', rows = [[m.shown, m[all ? 'text' : 'names']], [m.hidden, m[all ? 'notText' : 'notNames']]] as const;
  io.print([
    m.intro, '', ...rows.map(([what, list]) => `  ${what}: ${list}`), '',
    m[all ? 'allCustomers' : 'customers'], ...(all ? [m.editors] : []), m.company, m.limits, ...(unfit.length ? ['', ...unfit] : []), ...(now.moved === undefined ? [] : ['', m.moved(plainAddress(now.moved))]), '', m.ask[want](app, plainAddress(address)),
  ].join('\n'));
  const said = (await io.ask(m.how(m.yes))).trim().toLowerCase();
  if (said !== m.yes && said !== en.ai.yes) { io.print(m.unchanged[now.scope === 'names' ? 'names' : 'off'](app)); return 0; }
  await allow(config, app, address, want);
  io.print([m.on[want](app), m.keptIn(grantsFile()), ...more].join('\n'));
  return 0;
}
