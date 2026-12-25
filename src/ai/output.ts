import { relative } from 'node:path';
import type { Config } from '../core/config.ts';
import type { RunResult, StepResult } from '../core/run.ts';
import type { Driver } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import type { CodeFlow } from '../index.ts';
import { isCheck } from '../mcp/draft.ts';
import { Secrets, isPassword } from '../mcp/session.ts';
import { afterAway, eventsOf, notesOf, reasonOf, type Sight } from '../mcp/share.ts';
import { allowed, startedByAi } from './scope.ts';
import { watch } from './watch.ts';

/** Prints how one test goes. */
export interface Teller {
  /** The test has to run with this one. */
  driver: Driver;
  secrets: readonly string[];
  /** An AI tool may get the reasons of the engine word for word, see App.asTold. If it is told none of them, the report for the user need not go without anything. */
  forAi: boolean;
  /** blocked: the app is not to blame, so the test has not failed but stopped. */
  step(s: StepResult, blocked?: boolean): void;
  /** times: what the test has spent its time on. Returns what there is to look at although the test has passed: something in the app, the test itself, or only a note. */
  end(r: RunResult, times: readonly string[]): 'app' | 'test' | 'note' | undefined;
}

/**
 * What "test" prints where an AI tool can read it, or may be able to: how each step ended and why in general words, but no text of the app unless the user has allowed that.
 * The tests run all the same, and the report has everything. Someone who sends the output to a file has to find out there why a test has failed.
 */
export class Guard {
  /** Something of the app was left out. */
  withheld = false;
  private readonly config: Config;
  private readonly secrets = new Secrets();
  constructor(config: Config, secrets: readonly string[]) { this.config = config; this.secrets.learn(...secrets); this.secrets.learnFrom(process.env); }

  async teller(flow: CodeFlow & { file: string }, address: string, driver: Driver): Promise<Teller> {
    const { config, secrets } = this, m = say().cli, { scope } = await allowed(config, flow.app, address), print = (s: string) => { console.log(s); }, redact = (s: string) => secrets.redact(s);
    secrets.learnAddress(address);
    const w = watch(driver, address, isPassword), sight: Sight = { scope: scope === 'text' ? 'text' : 'names', watch: w, redact, tell: redact, sure: [] }, titles = flow.steps.map((s) => redact(s.title));
    // The AI tool can read the file, so it knows what the test types.
    for (const s of flow.steps) if (s.typed && 'text' in s.typed) w.known.add(s.typed.text);
    if (scope !== 'text') this.withheld = true;
    let at = 0;
    return {
      driver: w.driver, secrets: secrets.list(), forAi: scope === 'text' || startedByAi(),
      step: (s, blocked) => {
        const step = flow.steps[at]!, title = titles[at++]!;
        print(`  ${s.error === undefined ? m.passed : blocked ? m.stopped : m.failed}  ${title} (${s.ms}ms)${(s.closed ?? []).map((c) => `\n        ${redact(c)}`).join('')}`);
        if (s.error === undefined) return;
        const why = reasonOf(s, isCheck(step), sight);
        if (why.app === undefined) this.withheld = true;
        // The code of a test may put text of the app into what it says, so only its place is told.
        const place = s.file && s.line ? `${relative(process.cwd(), s.file)}:${s.line}` : relative(process.cwd(), flow.file);
        print(`\n${[why.app ?? why.own, ...(why.app === undefined ? [m.whyInReport[blocked ? 'stopped' : 'failed']] : []), m.stepAt(place)].join('\n').replace(/^/gm, '    ')}\n`);
      },
      end: (r, times) => {
        const rest = afterAway(sight), flaws = notesOf(r.flaws, titles, rest), notes = notesOf(r.notes, titles, rest, r.tasks), errors = eventsOf(r.events, rest);
        for (const f of [...flaws.own, ...flaws.app, ...(flaws.kept ? [m.whyInReport.failed] : [])]) print(`\n  ${m.failed}  ${f.replace(/\n/g, '\n        ')}\n`);
        for (const n of [...notes.own, ...notes.app]) print(`  ${m.note}  ${n.replace(/\n/g, '\n        ')}`);
        for (const t of times) print(`  ${m.info}  ${t}`);
        const told = errors.app.appErrors as string[] | undefined, count = errors.own.appErrors as { count: number; serverAnswered?: number[] } | undefined;
        if (count) print(`  ${m.note}  ${r.status === 'passed' ? `${m.passedWithErrors}. ` : ''}${m.appErrors(count.count, (count.serverAnswered ?? []).join(', '))}`);
        for (const e of told ?? []) print(`  ${m.log}  ${e}`);
        if (flaws.kept || notes.kept || (count && !told)) this.withheld = true;
        // Without the text of the app, there may be more to tell than people are told. So only what is told here counts.
        const given = r.tasks.filter((t) => notes.own.includes(t.own!) || notes.own.includes(t.note!) || (t.for === 'app' && scope === 'text' && !rest.watch.strayed && t.note !== undefined));
        return (['app', 'test'] as const).find((f) => given.some((t) => t.for === f)) ?? (notes.own.length > 0 || notes.app.length > 0 || count !== undefined ? 'note' : undefined);
      },
    };
  }
}
