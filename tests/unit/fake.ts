import type { Driver, Input, Inspection, Outcome, Reception, Snapshot, UiNode } from '../../src/core/types.ts';

export const node = (over: Partial<UiNode>): UiNode => ({ id: 'n1', role: 'button', bounds: { x: 0, y: 0, width: 100, height: 40 }, visible: true, enabled: true, editable: false, secure: false, ...over });

/** A driver that shows the given screens one after another. The last one stays. */
export class FakeDriver implements Driver {
  readonly platform = 'web';
  readonly screens: UiNode[][];
  readonly pressed: string[] = [];
  readonly inputs: Input[] = [];
  readonly revealed: string[] = [];
  masked = 0;
  reads = 0;
  settled = true;
  reception: Reception[] = [];
  reply: Outcome = { kind: 'yes' };
  private at = 0;
  constructor(...screens: UiNode[][]) { this.screens = screens; }
  async open(): Promise<void> {}
  async close(): Promise<void> {}
  async snapshot(settleMs = 0): Promise<Snapshot> {
    this.reads++;
    return { revision: this.at, settled: settleMs > 0 && this.settled, viewport: { x: 0, y: 0, width: 400, height: 800 }, nodes: this.screens[this.at] ?? [] };
  }
  async waitForChange(_since: number, timeoutMs: number): Promise<'changed' | 'timeout'> {
    if (this.at < this.screens.length - 1) { this.at++; return 'changed'; }
    await new Promise((r) => setTimeout(r, timeoutMs));
    return 'timeout';
  }
  async press(id: string): Promise<Reception> {
    const r = this.reception.shift() ?? { kind: 'yes' };
    if (r.kind !== 'blocked') this.pressed.push(id);
    return r;
  }
  async inspect(nodes: string[]): Promise<Inspection[]> { return nodes.map(() => ({ covered: 'no' })); }
  async reveal(id: string): Promise<void> { this.revealed.push(id); }
  async perform(i: Input): Promise<Outcome> { this.inputs.push(i); return this.reply; }
  async screenshot(mask: unknown[]): Promise<Uint8Array> { this.masked = mask.length; return new Uint8Array(); }
  events() { return []; }
}
