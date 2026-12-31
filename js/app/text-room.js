/**
 * Fits the layout to the text size. How much fits on a line depends on the width measured in letters: a small phone, a
 * zoomed page and large text all leave little room. A media query can't see the text size an iPhone uses, so this sets the
 * classes `.narrow` and `.tiny`, and css/small-screens.css says what they change.
 * @module app/text-room
 */

/** The widest page that gets each class, in rem: 360 and 300 px at the usual text size. */
const WIDEST_REM = { narrow: 22.5, tiny: 18.75 };

/** Marks the page as narrow when few letters fit across it: a small phone, or large text on any phone. */
function fitToTextSize() {
  const page = document.documentElement;
  const widthInRem = page.clientWidth / parseFloat(getComputedStyle(page).fontSize);
  for (const [name, widest] of Object.entries(WIDEST_REM)) {
    page.classList.toggle(name, widthInRem > 0 && widthInRem <= widest);
  }
}

/** Fits the layout now, and again when the window changes or the person comes back from the phone's settings. */
export function followTextSize() {
  fitToTextSize();
  addEventListener('resize', fitToTextSize);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) fitToTextSize();
  });
}
