/**
 * The credit that Open Food Facts asks for wherever its data is shown.
 * @module screens/log/credit
 */

/** The credit, to put inside a line of text. The license of the product list asks for it. */
export const OPEN_FOOD_FACTS_CREDIT =
  'Product data from <a href="https://world.openfoodfacts.org" target="_blank" rel="noopener noreferrer">' + // check:allow (a plain link)
  'Open Food Facts</a>, under the Open Database License.';

/** The credit as a line of its own. */
export const CREDIT_LINE = `<p class="muted center">${OPEN_FOOD_FACTS_CREDIT}</p>`;
