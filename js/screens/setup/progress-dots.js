/**
 * The dots above setup and the walkthrough that show how far along they are.
 * @module screens/setup/progress-dots
 */

/**
 * The dots that show how far along someone is.
 * @param {string} word what one dot is: `Step` or `Page`
 * @param {number} number the present one, from 1
 * @param {number} count
 */
export function progressDots(word, number, count) {
  const dots = Array.from(
    { length: count },
    (_, index) => `<i class="${index < number ? 'on' : ''}"></i>`,
  );
  return `<div class="dots" role="img" aria-label="${word} ${number} of ${count}">${dots.join('')}</div>`;
}
