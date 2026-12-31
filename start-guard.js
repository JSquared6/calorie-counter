/**
 * Opens the page again when a file it needs got lost on the way.
 *
 * A browser may stop the service worker at any moment, also while it hands out the files of the app. One missing module
 * keeps every other from running, which leaves an empty page. The files themselves are fine, so a second try works.
 *
 * This is a plain script, loaded before all else: it has to work when the modules don't.
 */
(() => {
  /** After this many tries in a row something else is wrong, and trying on would only make the page flicker. */
  const MOST_TRIES = 3;
  const TRIES_KEY = 'calorie-counter-start-tries'; // begins with APP_ID (js/config.js)

  /**
   * True for a script or a stylesheet. The app starts without a lost picture.
   * @param {EventTarget | null} element
   */
  const isNeededToStart = (element) =>
    element instanceof HTMLScriptElement ||
    (element instanceof HTMLLinkElement && element.rel === 'stylesheet');

  let isComplete = true;

  /** Opens the page again, a few times at most, so a server that is down doesn't make it loop. */
  function tryAgain() {
    if (!isComplete) return; // the page is already on its way out
    isComplete = false;
    try {
      const tries = Number(sessionStorage.getItem(TRIES_KEY)) + 1;
      if (tries > MOST_TRIES) return;
      sessionStorage.setItem(TRIES_KEY, String(tries));
      location.reload();
    } catch {
      // Without session storage the tries can't be counted, so there are none.
    }
  }

  // These events don't bubble, so they are caught on their way down.
  addEventListener('error', (event) => isNeededToStart(event.target) && tryAgain(), true);

  addEventListener('load', () => {
    try {
      if (isComplete) sessionStorage.removeItem(TRIES_KEY);
    } catch {
      // Nothing was counted either.
    }
  });
})();
