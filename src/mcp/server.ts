import { randomBytes } from 'node:crypto';
import { McpServer, fromJsonSchema, type CallToolResult } from '@modelcontextprotocol/server';
import { TOOL } from '../brand.ts';
import type { Platform } from '../core/types.ts';
import { say } from '../i18n/index.ts';
import type { Journal, RecordedTransport } from './record.ts';
import { saveTest } from './save.ts';
import { configOf, placeNow, type Call, type Reply, type Session } from './session.ts';
import { checkSetup, setUpApp, type Wanted } from './setup.ts';
import { runTests } from './tests.ts';
import { Refused } from '../ai/watch.ts';

/** Facts such as the path of a file. With the password "login", tests/login.yaml still has to be found. */
const FACTS: ReadonlySet<string> = new Set(['file', 'report', 'config', 'record']);
/** Changes every text, but not the facts. */
function clean(v: unknown, change: (s: string) => string): unknown {
  if (typeof v === 'string') return change(v).toWellFormed();
  if (Array.isArray(v)) return v.map((x) => clean(x, change));
  return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).flatMap(([k, x]) => (x === undefined ? [] : [[k, FACTS.has(k) ? x : clean(x, change)]]))) : v;
}

/**
 * Turns an answer into what is sent and what is written down. What came from the app is in a part of its own, between marks that the app cannot know.
 * What the AI tool has written itself goes back the way it was. If a secret value were hidden in it, trying all numbers with four digits in one step would tell which one is the password. Only what is written down has them hidden.
 */
export function pack({ on, own, app, failed }: Reply, redact: (s: string) => string): { given: CallToolResult; kept: CallToolResult } {
  const id = randomBytes(6).toString('hex');
  const made = (change: (s: string) => string): CallToolResult => {
    const content: CallToolResult['content'] = [{ type: 'text', text: JSON.stringify({ on, ...clean(own, change) as object }, null, 1) }];
    if (app && Object.keys(app).length) content.push({ type: 'text', text: `${say().mcp.fromApp}\n<app-data ${id}>\n${JSON.stringify(clean(app, change))}\n</app-data ${id}>` });
    return { content, ...(failed && { isError: true }) };
  };
  return { given: made((s) => s), kept: made(redact) };
}

/** An answer without anything of the app in it, for when something went wrong. */
function replyFor(e: unknown, redact: (s: string) => string): Reply {
  if (e instanceof Refused) return { on: null, failed: true, own: { result: say().mcp.result.refused, why: e.quotes ? redact(e.message) : e.message } };
  // The message may have something of the app in it, so it is not told.
  process.stderr.write(`${TOOL}: ${e instanceof Error ? e.name : 'error'}\n`);
  return { on: null, failed: true, own: { result: say().mcp.result.unknown, why: say().mcp.broke } };
}

/** These go on from where the last step has left the app and the draft. */
const GO_ON: ReadonlySet<string> = new Set(['do_step', 'replace_steps', 'save_test']);
/** If one of these does not work, the app or the draft is not what the AI tool thinks it is. */
const MOVES: ReadonlySet<string> = new Set(['open_app', 'do_step', 'replace_steps']);
const worked = ({ failed, own }: Reply): boolean => !failed && own.failedStep === undefined;

type Name = 'check_setup' | 'set_up_app' | 'open_app' | 'look' | 'do_step' | 'replace_steps' | 'save_test' | 'run_tests';
interface Tool { input: Record<string, object>; needs?: string[]; readOnly?: boolean; run(args: never, call: Call): Promise<Reply> }

export function serverFor(session: Session, journal: Journal, desk: Pick<RecordedTransport, 'begun' | 'keep'>): McpServer {
  const { host, secrets } = session, redact = (s: string) => secrets.redact(s), words = say().mcp, p = words.inputs, platform = { type: 'string', enum: host.platforms, description: p.platform }, text = (description: string) => ({ type: 'string', description }), failure = text(p.failure);
  const tools: Record<Name, Tool> = {
    check_setup: { input: { platform, env: { type: 'array', items: { type: 'string', minLength: 1 }, maxItems: 20, description: p.env } }, readOnly: true, run: ({ platform, env }: { platform?: Platform; env?: string[] }) => checkSetup(host, platform, env ?? [], redact) },
    set_up_app: { input: { name: text(p.name), web: text(p.web), ...(host.platforms.includes('android') && { android: text(p.android) }), test_only: { type: 'boolean', description: p.testOnly } }, needs: ['name'], run: (a: Wanted) => setUpApp(host, a) },
    open_app: { input: { app: text(p.app), platform, failure }, needs: ['app'], run: (a: { app: string; platform?: Platform }, call) => session.open(a.app, a.platform, call) },
    look: { input: { find: text(p.find) }, readOnly: true, run: ({ find }: { find?: string }) => session.look(find) },
    do_step: { input: { step: text(p.step), failure }, needs: ['step'], run: ({ step }: { step: string }, call) => session.doStep(step, call) },
    replace_steps: { input: { from: { type: 'integer', minimum: 1, description: p.from }, steps: text(p.steps), failure }, needs: ['from', 'steps'], run: (a: { from: number; steps: string }, call) => session.replace(a.from, a.steps, call) },
    save_test: { input: { file: text(p.file), name: text(p.title), overwrite: { type: 'boolean', description: p.overwrite }, failure }, needs: ['file', 'name'], run: (a: { file: string; name: string; overwrite?: boolean }, call) => saveTest(session, a, call) },
    run_tests: { input: { files: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 50, description: p.files }, platform }, needs: ['files'], run: (a: { files: string[]; platform?: Platform }, call) => runTests(session, a.files, a.platform, call) },
  };
  const server = new McpServer({ name: TOOL, version: host.version }, { instructions: words.instructions });

  /** What was allowed may have changed while a tool was working. Then nothing of the app goes out. */
  const stillAllowed = async (reply: Reply): Promise<Reply> => {
    if (!reply.app) return reply;
    try {
      const config = await configOf(host);
      for (const was of reply.places ?? []) { const now = await placeNow(host, config, was.name, was.platform); if (now.address !== was.address || (was.scope === 'text' && now.scope !== 'text')) throw new Refused(''); }
      if (reply.places?.length) return reply;
    } catch { /* The part of the app is left out below. */ }
    return { ...reply, app: undefined, own: { ...reply.own, withheld: say().mcp.turnedOff } };
  };
  // An AI tool may ask for several things at once. In an app, one thing happens after the other.
  let last: Promise<unknown> = Promise.resolve();
  /**
   * An AI tool often sends "type the password" and "press Pay" one right after the other, before it has read that the first one did not work. Some send the second one only when the answer to the first is there, but have written both before.
   * So an answer that something did not work has a value that nobody can know before reading it, and nothing goes on in the app without it.
   */
  let unread: string | undefined;
  // It begins with a letter, since an AI tool may write 1234 without quotes.
  const didNotWork = () => { unread = session.isOpen ? `f${randomBytes(3).toString('hex')}` : undefined; };
  for (const [name, tool] of Object.entries(tools) as [Name, Tool][]) {
    const about = words.tools[name], schema = { type: 'object' as const, properties: tool.input, ...(tool.needs && { required: tool.needs }), additionalProperties: false };
    const input = fromJsonSchema<Record<string, unknown>>(schema), standard = input['~standard'], validate: typeof standard.validate = async (value) => {
      const result = await standard.validate(value);
      // Such a call is turned down before it gets to the part below.
      if (result.issues && MOVES.has(name)) last = last.then(didNotWork);
      return result;
    };
    server.registerTool(name, { title: about.title, description: about.what, inputSchema: { ...input, '~standard': { ...standard, validate } }, annotations: { readOnlyHint: tool.readOnly === true, destructiveHint: tool.readOnly !== true, openWorldHint: name !== 'set_up_app' } }, async (args, ctx) => {
      const { id, signal, _meta } = ctx.mcpReq, token = _meta?.progressToken;
      desk.begun(id, name);
      const progress: Call['progress'] = (done, all, what) => { if (token !== undefined) void ctx.mcpReq.notify({ method: 'notifications/progress', params: { progressToken: token, progress: done, total: all, message: what } }).catch(() => undefined); };
      const work = last.then(async () => {
        if (signal.aborted) {
          if (MOVES.has(name)) didNotWork();
          return replyFor(new Refused(say().mcp.canceledCall), redact);
        }
        const hasRead = unread === undefined || args.failure === unread;
        if (!hasRead && session.isOpen && GO_ON.has(name)) {
          // A new value, so that a call that was sent together with this one does not go on without it.
          didNotWork();
          return { on: null, failed: true, own: { result: say().mcp.result.notDone, why: say().mcp.unread, failure: unread } };
        }
        if (GO_ON.has(name)) unread = undefined;
        const answer = await act();
        if (name === 'open_app' && hasRead) unread = undefined;
        // If the call was canceled, nobody has read which of its steps were done.
        if (MOVES.has(name) && (!worked(answer) || signal.aborted)) didNotWork();
        // It stays in every answer until the AI tool goes on, since it may have stopped waiting for the one that said so.
        if (unread !== undefined && session.isOpen) Object.assign(answer.own, { failure: unread, next: answer.own.next ?? say().mcp.goOn });
        return answer;
      }), act = async (): Promise<Reply> => {
        try {
          secrets.learnFrom(process.env);
          journal.root = await configOf(host).then((c) => c.root, () => undefined);
          const reply = session.settle(await tool.run(args as never, { signal, progress }), !signal.aborted);
          journal.root ??= await configOf(host).then((c) => c.root, () => undefined);
          return await stillAllowed(reply);
        } catch (e) { return replyFor(e, redact); }
      };
      last = work.catch(() => undefined);
      const { given, kept } = pack(await work, redact);
      desk.keep(id, kept);
      return given;
    });
  }
  return server;
}
