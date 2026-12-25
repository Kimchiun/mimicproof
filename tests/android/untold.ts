/**
 * Screens of which Android tells nothing, before the tap or after it. On these the tool may be wrong without a word, and the introduction of the product says so.
 * Everything else has to be right. A screen is only added here after it is written down what has been tried, and the plan agrees.
 */
export const UNTOLD = {
  composeGlass: 'Compose tells nothing about a cover that takes taps without saying so, and its buttons do not say when they are clicked',
  deafThenOn: 'A button that does not listen yet looks like one that does',
  seenComposePicture: 'Compose tells nothing about what is drawn by hand',
} as const;
export type Untold = keyof typeof UNTOLD;
