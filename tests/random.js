// Random numbers that come out the same for the same seed, so a run that fails can be run again.

/**
 * The mulberry32 generator. It uses nothing from outside itself, so its text can also be sent into a page.
 * @param {number} seed
 * @returns {() => number} gives the next number, from 0 up to 1
 */
export function seededRandom(seed) {
  let state = seed | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
  };
}
