import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { fileURLToPath } from 'node:url';

/** The format to use for files with import, by the format Node decided on. Without one, by how the file name ends. */
const AS_MODULE: Record<string, string> = { commonjs: 'module', 'commonjs-typescript': 'module-typescript', '.js': 'module', '.ts': 'module-typescript' };

/**
 * A folder made with "npm init -y" sets all .ts and .js files to CommonJS. A test there that uses import
 * only ends with "Cannot use import statement outside a module", so such files are opened as modules.
 * If package.json does not say which it is, Node finds out by itself but prints a warning in between the results.
 */
export function openModules(): void {
  registerHooks({
    load(url, context, next) {
      const format = AS_MODULE[context.format ?? url.slice(-3)];
      if (!format || !url.startsWith('file:') || url.includes('/node_modules/')) return next(url, context);
      const text = readFileSync(fileURLToPath(url), 'utf8');
      return next(url, /^\s*(import\s*[\w{*'"]|export\s+[\w{*])/m.test(text) ? { ...context, format } : context);
    },
  });
}
