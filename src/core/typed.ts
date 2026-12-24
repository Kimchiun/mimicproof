/**
 * Compares the written text with the text that went into the field. It also runs inside the page, so it must not use anything from outside.
 * - same: it is unchanged, or only marks that make it easier to read were added or dropped, as with phone numbers and amounts.
 * - changed: all of the text went in, but the app added something, or a mark that may have a meaning was dropped. Changes that keep the meaning, such as a country code, masking stars or an emoji, belong here too.
 * - lost: some of the text is missing, or a decimal point or minus sign that changes the value.
 */
export function compareTyped(typed: string, got: string): 'same' | 'changed' | 'lost' {
  const even = (s: string) => s.replace(/[\u2018-\u201B\u2032\u02BC]/g, "'").replace(/[\u201C-\u201F\u2033]/g, '"').normalize('NFKC').replace(/[\u2010-\u2015\u2212]/g, '-').toLowerCase().trim();
  /** Whether all of the text is there in order and the app added nothing but marks that make it easier to read. Case and spaces do not matter. */
  const kept = (want: string): boolean => {
    const all = [...want].filter((c) => /\S/.test(c));
    let i = 0;
    for (const c of even(got)) {
      if (c === all[i]) i++;
      // A decimal point and a leading minus sign change the value. "1000" turning into "10.00" is not the same text.
      else if (!/[\s,()\/·:\p{Sc}]/u.test(c) && !(c === '-' && i > 0)) return false;
    }
    return i === all.length;
  };
  const want = even(typed);
  /** Also treats it as the same when marks that make it easier to read were dropped. */
  const as = (want: string): boolean => {
    // Commas between thousands, and marks that split a number of eight digits or more into three or more groups of at least two digits. Splits that may have a meaning are kept, as in "3-5", "1.5", "192.168.0.1" and "12-3-4".
    const thousands = /^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(want), split = want.replace(/\D/g, '').length >= 8 && /^\d{2,}([- ]\d{2,}){2,}$|^\d{2,}(\.\d{2,}){2}$/.test(want);
    return kept(want) || (thousands && kept(want.replace(/,/g, ''))) || (split && kept(want.replace(/[-. ]/g, '')));
  };
  if (as(want)) return 'same';
  const numeric = !/\p{L}/u.test(want), held = even(got), digits = (s: string) => s.replace(/\D/g, '');
  // The app dropped the "https://" or "$" that is already printed in front of the field.
  const bare = want.replace(/^(https?:\/\/|\p{Sc}\s*)/u, '');
  if (bare && bare !== want && as(bare)) return 'changed';
  // A field that writes "1.50" as "1.5". Without a decimal point, a leading 0 may have a meaning.
  const plain = /^-?[\d,]*\.\d+$/.test(want) && /^-?[\d,]*\.?\d+$/.test(held);
  if (plain && Number(want.replace(/,/g, '')) === Number(held.replace(/,/g, ''))) return 'changed';
  // A phone number that lost its leading 0 when the country code was added.
  const local = digits(want).slice(1), dialed = digits(held), code = dialed.length - local.length;
  if (/^0[\d\s-]{7,}$/.test(want) && held.startsWith('+') && dialed.endsWith(local) && code >= 1 && code <= 3) return 'changed';
  // A field that masks the last digits with stars. Every place must hold the written character or a star.
  const cells = (s: string) => [...s].filter((c) => !/[\s-]/.test(c)), shown = cells(held), meant = cells(want);
  if (/[*•●]/.test(held) && !/[*•●]/.test(want) && shown.length === meant.length && shown.every((c, i) => c === meant[i] || /[*•●]/.test(c))) return 'changed';
  // A field that turns ":)" into an emoji.
  const face = /[:;=]-?[()dpo|\/\\*]|<3/g, picture = /[\p{Extended_Pictographic}\ufe0f]/gu, solid = (s: string) => s.replace(/\s/g, '');
  if (picture.test(held) && !/\p{Extended_Pictographic}/u.test(want) && face.test(want) && solid(want.replace(face, '')) === solid(held.replace(picture, ''))) return 'changed';
  // Some apps show negative numbers as "△5,000" or "(5,000)".
  if (/^-\s*[\d.]/.test(want) && !/^[^\d]*[-△▲(]/.test(held)) return 'lost';
  const point = want.split('.').length === 2 ? /^[^\d.]*[\d,]*\.(\d+)/.exec(want) : null;
  if (point && !held.includes(`.${point[1]}`)) return 'lost';
  const divider = numeric ? /[\s\-,()/:.]/ : /[\s-]/, left = [...held];
  for (const c of want) if (!divider.test(c)) { const at = left.indexOf(c); if (at < 0) return 'lost'; left.splice(0, at + 1); }
  return 'changed';
}
