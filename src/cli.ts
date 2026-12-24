#!/usr/bin/env node
// On an old Node, loading the other modules ends in an error that tells nothing. So check the version first.
import { say } from './i18n/index.ts';
import { nodeIsNew } from './node.ts';

if (nodeIsNew()) await import('./main.ts');
else { console.error(say().cli.oldNode(process.versions.node)); process.exitCode = 2; }
