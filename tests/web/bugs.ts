import assert from 'node:assert/strict';
import { test } from 'node:test';
import { StepFailure, type Condition } from '../../src/core/engine.ts';
import { order } from './order.ts';

export const bugs: [string, Condition][] = [
  ['login-noop', 'exists'], ['login-reject', 'exists'], ['list-empty', 'exists'], ['list-missing', 'exists'], ['price-wrong', 'matches'],
  ['order-disabled', 'enabled'], ['pay-missing', 'exists'], ['pay-later', 'exists'], ['veil-stuck', 'receives-touch'], ['crash', 'exists'],
];

/** Two files share the work so that it does not take long. */
export function check(part: 0 | 1): void {
  for (const [bug, condition] of bugs.filter((_, i) => i % 2 === part)) test(`Each bug fails with its reason: ${bug}`, () => assert.rejects(order({ bug }, 1_500), (e) => e instanceof StepFailure && e.condition === condition));
}
