/**
 * Makes characters equal that people read as the same and can hardly type exactly. Text on the screen and text in a test always go through this before they are compared.
 * Upper and lower case, circled numbers, and the multiplication sign and x are different characters. NFKC goes further and treats ① and 1 as the same, so it is not used.
 */
export const plain = (s: string): string => s.normalize('NFC')
  .replace(/[\u00AD\u200B-\u200F\u2060\uFEFF]/g, '') // Characters without width that nobody can see.
  .replace(/[\u2018-\u201B\u2032\u02BC]/g, "'")
  .replace(/[\u201C-\u201F\u2033]/g, '"')
  .replace(/\u2026/g, '...')
  .replace(/[\u2010-\u2015\u2212]/g, '-')
  .replace(/\s+/g, ' ').trim();

/** Whether both exist and read as the same text. */
export const reads = (a: string | undefined, b: string | undefined): boolean => a !== undefined && b !== undefined && plain(a) === plain(b);

/** Without its numbers, a clock is always the same text. */
export const numberless = (s: string): string => s.replace(/\d[\d.,]*/g, '#');
