// Tests the homepage with MimicProof itself. Usage: node site/tests/run.ts
import { spawn } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from '../tools/serve.ts';

const here = import.meta.dirname, site = await serve(), files = readdirSync(here).filter((f) => f.endsWith('.yaml') && !f.endsWith('.config.yaml'));
const run = spawn(process.execPath, [join(here, '../../src/cli.ts'), 'test', ...files, '--platform', 'web', ...process.argv.slice(2)], { cwd: here, stdio: 'inherit' });
run.on('close', (code) => { site.close(); process.exitCode = code ?? 1; });
