import assert from 'node:assert/strict';
import { test } from 'node:test';
import { another, linesFor, staleNotes, type Stale } from '../../src/core/advice.ts';
import { parseFlow } from '../../src/core/flow.ts';

test('Another value is of the same kind, so that an app may take it', () => {
  for (const [value, other] of [['2026-03-01', '2026-02-28'], ['kim@example.com', 'kim2@example.com'], ['010-0000-1111', '010-0000-1112'], ['31', '32'], ['20', '21'], ['9', '8'], ['Kim', 'another value']]) assert.equal(another(value!), other);
});

const steps = (source: string) => parseFlow(source, { file: 'a.yaml', env: { NAME: 'Kim' }, include: () => { throw new Error(); } }).steps;
const left = (typed: number, checked: number, more: Partial<Stale> = {}): Stale => ({ what: 'text="Now: Kim"', text: 'Kim', typed, checked, back: true, sure: true, alone: false, ...more });
const TEST = 'app: a\nsteps:\n  - open: { reset: true }\n  - type: { into: Name, text: Kim }\n  # Save it\n  - tap:\n      text: Save\n\n  - expect: { visible: "Now: Kim" }\n\n  - tap: Home\n';

test('The lines are those of the test, with another value', () => {
  const { own, ...made } = linesFor(steps(TEST), [left(1, 3)], () => TEST)!;
  assert.match(own, /^- type: \{ into: Name, text: Kim \}\n/);
  assert.deepEqual(made, { before: 4, to: 9, lines: '- type: { into: Name, text: another value }\n- tap:\n    text: Save\n- expect: { visible: "Now: another value" }' });
  // The field is not there any more after the check, so it takes the way from the start.
  assert.match(linesFor(steps(TEST), [left(1, 3, { back: false })], () => TEST)!.lines, /^- open: \{ reset: true \}\n- type/);
});
test('No lines are made up if the value is not in the file as it is', () => {
  for (const source of [TEST.replace('text: Kim', 'env: NAME'), TEST.replace('Now: Kim', 'Now: KIM')]) assert.equal(linesFor(steps(source), [left(1, 3)], () => source), undefined, source);
  assert.equal(linesFor(steps(TEST), [left(1, 3)], () => { throw new Error('gone'); }), undefined);
  assert.equal(linesFor(steps(TEST), [left(1, 3, { text: undefined })], () => TEST), undefined);
});
test('If the page was not loaded again, the lines open the app once more and check the other value there', () => {
  const stays = { stays: true, start: true }, made = (source: string, typed: number, checked: number, more: Partial<Stale> = stays) => linesFor(steps(source), [left(typed, checked, more)], () => source);
  const end = '- tap:\n    text: Save\n- expect: { visible: "Now: another value" }\n- open: { reset: true }\n- expect: { visible: "Now: another value" }';
  assert.deepEqual([made(TEST, 1, 3)!.before, made(TEST, 1, 3)!.lines], [4, `- type: { into: Name, text: another value }\n${end}`]);
  // Nothing has to be done again after a check.
  const checks = TEST.replace('  - type', '  - expect: { visible: Profile }\n  - type');
  assert.deepEqual([made(checks, 2, 4)!.before, made(checks, 2, 4)!.lines], [5, made(TEST, 1, 3)!.lines]);
  // The test has to go to the field again, so the lines come before all of that.
  const goes = TEST.replace('  - type', '  - tap: Edit\n  - type');
  assert.deepEqual([made(goes, 2, 4)!.before, made(goes, 2, 4)!.lines], [3, `- open: { reset: true }\n- tap: Edit\n- type: { into: Name, text: another value }\n${end}`]);
});
test('No lines are given that the test might fail with after opening the app again', () => {
  const lines = (source: string, typed: number, more: Partial<Stale>) => linesFor(steps(source), [left(typed, typed + 2, { stays: true, ...more })], () => source), logsIn = TEST.replace('  - type', '  - type: { into: User, text: a }\n  - tap: Log in\n  - type');
  // The first screen does not show the value, or what comes before may only work once.
  assert.equal(lines(TEST, 1, {}), undefined);
  assert.equal(lines(logsIn, 3, { start: true }), undefined);
  assert.equal(linesFor(steps(TEST), [left(1, 3, { stays: true, start: true }), left(1, 3, { stays: true })], () => TEST), undefined);
  const [note] = staleNotes(steps(TEST), [left(1, 3, { stays: true })], (s) => s, () => TEST);
  assert.match(note!.note!, /open the app again and go back to this screen before you check each value\. For example[^]*- tap: Save\n +- open\n +- expect/);
  assert.doesNotMatch(note!.note!, /Put these lines/);
});
test('An AI tool hears the same, whatever the first screen shows', () => {
  const own = (more: Partial<Stale>) => staleNotes(steps(TEST), [left(1, 3, more)], (s) => s, () => TEST)[0]!.own!;
  assert.match(own({ stays: true, start: true }), /Write lines 4 to 9 once more before line 4, with another value\. Right after saving[^\n]*open the app again[^\n]*\n/);
  assert.equal(own({ stays: true, start: true }), own({ stays: true, start: false }));
  // The check may hold a moment before the new page is there, so whether it was loaded again may change from run to run.
  assert.equal(own({ stays: true, start: true }), own({ stays: false, start: true }));
});
test('Another value is not shown if it is close to a secret, and an AI tool does not learn that it has typed one', () => {
  const source = TEST.replaceAll('Kim', '4821773091'), all = [left(1, 3, { what: 'text="Now: 4821773091"', text: '4821773091' })], told = (secret: string) => staleNotes(steps(source), all, (s) => s.replaceAll(secret, '(hidden)'), () => source)[0]!;
  assert.match(told('5555').note!, /text: "?4821773092/);
  assert.doesNotMatch(told('4821773091').note!, /482177/);
  assert.match(told('4821773091').note!, /For example, before the steps that save it/);
  assert.equal(told('4821773091').own!.replace('(hidden)', '4821773091'), told('5555').own);
});
test('People get the lines, and an AI tool gets their numbers', () => {
  const [note, ...others] = staleNotes(steps(TEST), [left(1, 3), left(1, 3, { what: 'text="Hi Kim"' })], (s) => s, () => TEST);
  assert.equal(others.length, 0);
  assert.match(note!.note!, /text="Now: Kim", text="Hi Kim" was already there[^]*before line 4[^]*another value \}/);
  assert.match(note!.own!, /Write lines 4 to 9 once more before line 4/);
  assert.doesNotMatch(note!.own!, /type:/);
  // Only one of the two may be there, and an AI tool must not know which.
  assert.match(note!.own!, /need not be changed if this note is not in it$/);
  assert.doesNotMatch(note!.note!, /report/);
  assert.match(staleNotes(steps(TEST), [left(1, 3, { sure: false })], (s) => s, () => TEST)[0]!.own!, /need not be changed if this note is not in it$/);
  assert.equal(staleNotes(steps(TEST), [left(1, 3, { sure: false })], (s) => s, () => TEST)[0]!.note, undefined);
});
