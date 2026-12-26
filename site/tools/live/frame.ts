// Runs inside the example shop, before the code of the shop: the script with which MimicProof looks at a page.
import { compareTyped } from '../../../src/core/typed.ts';
import { installPageAgent } from '../../../src/drivers/web-page.ts';
import { installTimers } from '../../../src/drivers/timers.ts';

installPageAgent('__mimicproofLive', compareTyped);
installTimers('__mimicproofLiveTimers');
// The page around the shop breaks it, and has to be there before the shop is.
if (parent !== window) {
  // Bringing something in the shop into sight would also scroll the page around it, away from what people are reading.
  const { scrollIntoView } = Element.prototype, { focus } = HTMLElement.prototype;
  Element.prototype.scrollIntoView = function (how) { const { scrollX: left, scrollY: top } = parent; scrollIntoView.call(this, how); if (parent.scrollX !== left || parent.scrollY !== top) parent.scrollTo({ left, top, behavior: 'instant' }); };
  HTMLElement.prototype.focus = function (how) { focus.call(this, { ...how, preventScroll: true }); if (!how?.preventScroll) this.scrollIntoView({ block: 'nearest', behavior: 'instant' }); };
  (parent as unknown as { MIMICPROOF_FRAME?(w: Window): void }).MIMICPROOF_FRAME?.(window);
}
