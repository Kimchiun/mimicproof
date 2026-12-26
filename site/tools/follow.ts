// Does what the page tells people to do, in an empty folder: installs the package, looks at the page, runs the first test, then the TypeScript example on the example shop.
// Usage: node site/tools/follow.ts [package]   The package is what the page says (from npm), or a file made with "npm pack". Another Node.js version: run this with it.
import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join, resolve } from 'node:path';
import { startShop } from '../../examples/shop-web/server.ts';
import { CONFIG_FILE, TOOL } from '../../src/brand.ts';
import { forPeople } from '../../tests/people.ts';

const page = await readFile(join(import.meta.dirname, '../index.html'), 'utf8'), dir = await mkdtemp(join(tmpdir(), `${TOOL}-follow-`));
const codes = (from: string, to: string) => [...page.split(from)[1]!.split(to)[0]!.matchAll(/<pre[^>]*><code>([\s\S]*?)<\/code><\/pre>/g)].map((m) => m[1]!.replace(/<[^>]*>/g, '').replaceAll('&gt;', '>').replaceAll('&lt;', '<').replaceAll('&amp;', '&'));
const [install, config, doctor, look, first, run] = codes('data-t="start.own"', 'data-t="start.ai"') as [string, string, string, string, string, string], [typed, runTyped] = codes('id="typescript"', '</section>') as [string, string];
// An AI tool may be running this. The tool would leave out the text of the screen then.
const env = { ...forPeople(), SHOP_PASSWORD: 'shop-pass-1' } as NodeJS.ProcessEnv, path = Object.keys(env).find((k) => k.toLowerCase() === 'path')!;
env[path] = dirname(process.execPath) + delimiter + env[path];
let failed = 0;
const sh = (command: string, expected: RegExp) => new Promise<void>((ok) => {
  const p = spawn(command, { cwd: dir, env, shell: true }); let out = '';
  for (const s of [p.stdout, p.stderr]) s.setEncoding('utf8').on('data', (d: string) => { out += d; });
  p.on('close', (code) => { const good = code === 0 && expected.test(out); if (!good) failed++; console.log(`${good ? 'ok  ' : 'FAIL'}  ${command}\n${out.trim().replace(/^/gm, '        ')}\n`); ok(); });
});
const site = http.createServer((_q, r) => r.writeHead(200, { 'content-type': 'text/html' }).end('<!doctype html><title>Home</title><h1>Welcome</h1>')), shop = await startShop(0);
await new Promise<void>((ok) => site.listen(0, '127.0.0.1', ok));
try {
  const from = process.argv[2] && resolve(process.argv[2]);
  await sh('npm init -y', /package\.json/); // the page says so for an empty folder
  await sh(from ? install.replace(/\S+$/, `"${from}"`) : install, /added \d+ package/);
  await writeFile(join(dir, CONFIG_FILE), `${config.replace('http://localhost:3000/', `http://127.0.0.1:${(site.address() as { port: number }).port}/`)}\n  shop:\n    web:\n      url: ${shop.url}\n`);
  await writeFile(join(dir, 'first.yaml'), first); await writeFile(join(dir, 'prices.ts'), typed);
  await sh(doctor, /ready to test/); await sh(look, new RegExp(RegExp.escape(first.split('\n').at(-1)!.trim()))); await sh(run, /1 test: 1 passed, 0 failed\s+Report: /); await sh(runTyped, /3 tests: 3 passed/);
} finally { site.closeAllConnections(); site.close(); await shop.close(); await rm(dir, { recursive: true, force: true, maxRetries: 5 }); }
console.log(`${failed ? `${failed} did not work` : 'Everything on the page works'} with Node.js ${process.versions.node}`);
process.exitCode = failed ? 1 : 0;
