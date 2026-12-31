/**
 * Waiting for things that may never answer.
 * @module core/promises
 */

/**
 * The same promise, but it fails when it takes too long.
 * @template T
 * @param {Promise<T>} promise
 * @param {number} ms
 * @returns {Promise<T>}
 */
export function within(promise, ms) {
  const tooSlow = new Promise((_, reject) => {
    setTimeout(() => reject(new Error('Took too long')), ms);
  });
  return Promise.race([promise, tooSlow]);
}
