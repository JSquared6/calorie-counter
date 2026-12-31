/**
 * The calorie arc and the small rings. Both are drawn with pathLength 100, so a percentage is the length of the line;
 * `applyDataStyles()` sets it from `data-dash`.
 * @module ui/dials
 */

/**
 * A part of a whole as a percentage for `data-dash`.
 * @param {number} part
 * @param {number} whole
 */
const toPercent = (part, whole) => ((part / whole) * 100).toFixed(1);

/**
 * The big arc on Today.
 * @param {number} part
 * @param {number} whole
 */
export const arcSvg = (part, whole) =>
  '<svg class="arc" viewBox="0 0 280 146" aria-hidden="true"><path d="M10 140a130 130 0 0 1 260 0"/>' +
  `<path class="arc-value" pathLength="100" data-dash="${toPercent(part, whole)}" d="M10 140a130 130 0 0 1 260 0"/></svg>`;

/**
 * A small ring, for protein, carbs, fat and water.
 * @param {number} part
 * @param {number} whole
 */
export const ringSvg = (part, whole) =>
  '<svg class="ring" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11"/>' +
  `<circle class="arc-value" pathLength="100" data-dash="${toPercent(part, whole)}" cx="14" cy="14" r="11"/></svg>`;
