// Weights, lengths and water in the person's own units, and back.
import { describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

/** An app that shows these units. */
async function appIn(units) {
  const app = await ready();
  app.get(`state.settings.units = '${units}'`);
  return app;
}

describe('units', () => {
  test('weights and lengths are shown with one decimal, in either system', async () => {
    const us = await appIn('us');
    expect(us.get('formatWeight(80)')).toBe('176.4 lb');
    expect(us.get('editableWeight(80)')).toBe('176.4');
    expect(us.get('formatLength(87.63)')).toBe('34.5 in');
    expect(us.get('editableLength(88)')).toBe('34.6');
    const metric = await appIn('metric');
    expect(metric.get('formatWeight(80.25)')).toBe('80.3 kg');
    expect(metric.get('editableWeight(80.04)')).toBe('80');
    expect(metric.get('formatLength(87.63)')).toBe('87.6 cm');
    expect(metric.get('editableLength(88.17)')).toBe('88.2');
  });

  test('a height is in feet and half inches, or in whole centimetres', async () => {
    const us = await appIn('us');
    expect(us.get('formatHeight(175.26)')).toBe('5′ 9″');
    expect(us.get('formatHeight(176.53)')).toBe('5′ 9.5″');
    expect(us.get('formatHeight(182.88)')).toBe('6′ 0″');
    expect(us.get('toHalfInches(176)')).toBe(69.5);
    const metric = await appIn('metric');
    expect(metric.get('formatHeight(176.4)')).toBe('176 cm');
  });

  test('nothing measured stays nothing, in every direction', async () => {
    const app = await appIn('us');
    const convert = ['toShownWeight', 'fromShownWeight', 'toShownLength', 'fromShownLength'];
    for (const name of convert) expect(app.get(`${name}(null)`), name).toBe(null);
    for (const name of ['formatWeight', 'formatLength', 'formatHeight']) {
      expect(app.get(`${name}(null)`), name).toBe('—');
    }
  });

  test('what is typed comes back the same', async () => {
    for (const units of ['us', 'metric']) {
      const app = await appIn(units);
      expect(app.get('toShownWeight(fromShownWeight(181.4))')).toBeCloseTo(181.4, 9);
      expect(app.get('toShownLength(fromShownLength(34.5))')).toBeCloseTo(34.5, 9);
      expect(app.get('toShownVolume(fromShownVolume(16.9))')).toBeCloseTo(16.9, 9);
    }
  });

  test('water comes in the sizes people know, in either system', async () => {
    const us = await appIn('us');
    expect(us.get('[245, 500].map(formatVolume)')).toEqual(['8.3 oz', '16.9 oz']);
    expect(us.get('editableVolume(245)')).toBe('8.3');
    expect(us.get('drinkSizes()')).toEqual([8, 12, 16.9, 24]);
    expect(us.get('[glassMl(), waterGoalMl()].map(formatVolume)')).toEqual(['8 oz', '64 oz']);
    const metric = await appIn('metric');
    expect(metric.get('[245.6, 500].map(formatVolume)')).toEqual(['246 ml', '500 ml']);
    expect(metric.get('drinkSizes()')).toEqual([250, 330, 500, 750]);
    expect(metric.get('[glassMl(), waterGoalMl()].map(formatVolume)')).toEqual([
      '250 ml',
      '2,000 ml',
    ]);
  });
});
