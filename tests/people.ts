/** The environment without what an AI tool sets for the programs that it starts, since one may be running these tests. */
export function unmarked(): Record<string, string | undefined> {
  const { AI_AGENT: _, CLAUDECODE: _1, CURSOR_AGENT: _2, GEMINI_CLI: _3, CODEX_SANDBOX: _4, CI: _5, ...rest } = process.env;
  return rest;
}
/** The environment of a build server, where people read everything that is printed. */
export const forPeople = (): Record<string, string | undefined> => ({ ...unmarked(), CI: 'true' });
