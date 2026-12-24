import type { App } from './core/engine.ts';
import type { Step } from './core/flow.ts';

export { App, StepFailure, type Expectation } from './core/engine.ts';
export type { Selector } from './core/locate.ts';
export type { AppTarget, Driver, Platform, Snapshot, UiNode } from './core/types.ts';

export interface CodeFlow { name: string; app: string; steps: Step[] }
const registry: CodeFlow[] = ((globalThis as Record<symbol, unknown>)[Symbol.for('ui-test-flows')] ??= []) as CodeFlow[];

/** Tests written in TypeScript. The same commands as in YAML are called as functions of app. */
export function flow(name: string, app: string, body: (app: App) => Promise<void>): void {
  registry.push({ name, app, steps: [{ title: name, code: true, run: async (app) => { await body(app); app.detail = undefined; } }] });
}
export const takeFlows = (): CodeFlow[] => registry.splice(0);
