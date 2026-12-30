/**
 * Names and version numbers of the app.
 * @module config
 */

/**
 * Prefix of every storage key, cache, database and channel the app makes.
 *
 * Every repository on `username.github.io` shares one origin, so localStorage, IndexedDB and Cache Storage are shared
 * with the other apps there. A unique prefix keeps them apart. It must never start with `fmf-`: the FMF Program's
 * service worker deletes every old cache whose name starts that way. It can never change either, because renaming it
 * strands everything people have saved.
 */
export const APP_ID = 'calorie-counter';

/** The name people see. */
export const APP_NAME = 'FMF Calories';

/** The released version. Change it together with `VERSION` in `sw.js`, once per release. */
export const APP_VERSION = '0.7.0';

/** Version of the saved data's shape. When the shape changes, raise it and add a step to `MIGRATIONS`. */
export const SCHEMA_VERSION = 5;

/**
 * The page to share with people who don't have the app. The app never opens it: the link is only shown, copied or sent.
 * `icons/welcome-code.png` is the same link as a QR code, so a new address needs a new picture.
 */
export const WELCOME_URL = 'https://jsquared6.github.io/calorie-counter/welcome/'; // check:allow
