import { en, type Messages } from './en.ts';
import { ko } from './ko.ts';

const BOOKS: Record<string, Messages> = { en, ko };
/** Looks at --lang, the environment variable and the settings file, in this order. If none is set, it is English on every PC. */
let asked: string | undefined, configured: string | undefined;

export function setLanguage(from: 'option' | 'config', lang: string | undefined): void {
  if (lang !== undefined && !Object.hasOwn(BOOKS, lang)) throw new Error(say().language(String(lang), Object.keys(BOOKS).join(', ')));
  if (from === 'option') asked = lang; else configured = lang;
}

/** The messages in the chosen language. It is decided while running, so call this every time. */
export function say(): Messages {
  for (const lang of [asked, process.env.MIMICPROOF_LANG, configured]) if (lang && Object.hasOwn(BOOKS, lang)) return BOOKS[lang]!;
  return en;
}
