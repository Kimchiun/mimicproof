import { PRODUCT } from '../brand.ts';
import { say } from '../i18n/index.ts';
import type { Report, StepEntry, TestEntry } from './data.ts';
import { explain, nameOf } from './explain.ts';
import { fact, markup, type Markup, outside, tell, Words } from './words.ts';

const seconds = (ms: number): string => (ms / 1000).toFixed(3);
/** Build servers split class names at dots, so the ending of the file would become a name of its own. */
const classOf = (t: TestEntry): string => t.file.replace(/\.\w+$/, '').replaceAll('.', '_');
/** A line break inside quotes would be read as a space. */
const inline = (w: Words): Words => new Words(w.text.replace(/\s*\n\s*/g, ' '));

/**
 * The results as JUnit XML, the format that build servers read. failure: something was not as the test expects. error: the app could not be checked.
 * A test that only passed after finding a changed element again stops the build too, so it counts as a failure of the type "healed".
 */
export function junit(report: Report): string {
  const suites = new Map<string, TestEntry[]>();
  for (const t of report.tests) { const key = t.platform ?? ''; suites.set(key, [...suites.get(key) ?? [], t]); }
  const count = (tests: TestEntry[]): Markup => markup`tests="${tests.length}" failures="${tests.filter((t) => t.status === 'failed' || t.status === 'healed').length}" errors="${tests.filter((t) => t.status === 'blocked' || t.status === 'skipped').length}" skipped="0"`;
  const sum = (tests: TestEntry[]) => new Words(seconds(tests.reduce((ms, t) => ms + t.ms, 0)));
  return markup`<?xml version="1.0" encoding="UTF-8"?>
<testsuites name="${new Words(PRODUCT)}" ${count(report.tests)} time="${new Words(seconds(report.ms))}">
${[...suites].map(([platform, tests]) => markup`  <testsuite name="${platform ? fact(platform) : new Words(PRODUCT)}" ${count(tests)} time="${sum(tests)}" timestamp="${new Words(report.started.toISOString().slice(0, 19))}">
${tests.map(testcase)}  </testsuite>
`)}</testsuites>
`.code;
}

function testcase(t: TestEntry): Markup {
  const open = markup`    <testcase name="${inline(nameOf(t))}" classname="${inline(fact(classOf(t)))}" file="${inline(fact(t.file))}" time="${new Words(seconds(t.ms))}"`, out = output(t);
  if (t.status === 'passed') return out.text ? markup`${open}>\n      <system-out>${out}</system-out>\n    </testcase>\n` : markup`${open}/>\n`;
  const { headline, ask } = explain(t), full = outside([t.error, ...t.flaws].filter(Boolean).join('\n')), kind = markup`message="${inline(headline)}"`, body = new Words(`${ask.text}\n\n${full.text}`);
  const type = t.status === 'skipped' ? 'not-run' : t.status === 'blocked' ? t.stop?.why ?? 'tool' : t.status === 'healed' ? 'healed' : t.stop?.condition ?? t.stop?.why ?? 'unproven';
  return markup`${open}>
${t.status === 'failed' || t.status === 'healed' ? markup`      <failure ${kind} type="${new Words(type)}">${body}</failure>\n` : markup`      <error ${kind} type="${new Words(type)}">${body}</error>\n`}${out.text !== '' && markup`      <system-out>${out}</system-out>\n`}    </testcase>
`;
}

/** The steps, what could not be confirmed and the errors of the app, as plain lines. */
function output(t: TestEntry): Words {
  const r = say().report, step = (s: StepEntry, i: number) => `${i + 1}. ${tell(r.step[s.status]).text}: ${outside(s.title).text}${s.ms === undefined ? '' : ` (${seconds(s.ms)}s)`}`;
  const lines = [
    ...(t.steps.length > 1 ? t.steps.map(step) : []),
    ...t.notes.map((n) => `${r.unconfirmed}: ${outside(n).text}`),
    ...t.events.map((e) => `${r.errors}: [${r.source[e.source]}] ${outside(e.message).text}${e.times > 1 ? ` (${r.times(e.times)})` : ''}`),
    ...t.refused.map((e) => `${r.refused}: ${outside(e.message).text}${e.times > 1 ? ` (${r.times(e.times)})` : ''}`),
  ];
  return new Words(lines.join('\n'));
}
