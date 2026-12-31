// The trend line, the pace it goes at, and the words for that pace.
import { describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

/** An app with weigh-ins given as `[days ago, kg]`. */
async function appWithWeighIns(weighIns) {
  const app = await ready();
  app.run((given) => {
    state.body = given
      .map(([daysAgo, kg], index) => ({ id: `w${index}`, date: addDays(today(), -daysAgo), kg }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }, weighIns);
  return app;
}

describe('the weight trend', () => {
  test('a new weigh-in pulls the trend part of the way, more after a gap', async () => {
    const app = await appWithWeighIns([
      [8, 80],
      [7, 81],
      [0, 81],
    ]);
    const [start, nextDay, weekLater] = app.get('trendLine().map(({ trend }) => trend)');
    expect(start).toBe(80);
    expect(nextDay).toBeCloseTo(80 + (1 - Math.exp(-1 / 7)), 9);
    expect(weekLater).toBeCloseTo(nextDay + (1 - Math.exp(-1)) * (81 - nextDay), 9);
    expect(app.get('trendKg()')).toBe(weekLater);
  });

  test('two records of one day count as half a day apart', async () => {
    const app = await appWithWeighIns([
      [0, 80],
      [0, 82],
    ]);
    expect(app.get('trendKg()')).toBeCloseTo(80 + 2 * (1 - Math.exp(-0.5 / 7)), 9);
  });

  test('without a weigh-in there is no trend', async () => {
    const app = await ready();
    expect(app.get('trendKg()')).toBe(null);
    expect(app.get('weightSlope()')).toBe(null);
  });
});

describe('saving measurements', () => {
  test('a day has one record, and a second one adds to it', async () => {
    const app = await appWithWeighIns([
      [2, 81],
      [1, 80],
    ]);
    app.get('saveBodyRecord(addDays(today(), -1), { waist: 90 })');
    app.get('saveBodyRecord(addDays(today(), -1), { kg: 79 })');
    app.get('saveBodyRecord(addDays(today(), -3), { kg: 82 })');
    const records = app.get('state.body.map(({ id, kg, waist }) => [id, kg, waist ?? null])');
    expect(records.slice(1)).toEqual([
      ['w0', 81, null],
      ['w1', 79, 90],
    ]);
    expect(records[0].slice(1)).toEqual([82, null]);
    expect(app.get('latestWeighIn().kg')).toBe(79);
  });

  test('a record moved to another day takes the place of the one there', async () => {
    const app = await appWithWeighIns([
      [2, 81],
      [1, 80],
    ]);
    app.get("saveBodyRecord(addDays(today(), -1), { kg: 81 }, 'w0')");
    expect(app.get('state.body.map(({ id, kg }) => [id, kg])')).toEqual([['w0', 81]]);
  });
});

describe('the pace', () => {
  test('is the slope through the last four weeks', async () => {
    const app = await appWithWeighIns([
      [28, 120], // a day too old to count
      [27, 82.7],
      [20, 82],
      [9, 80.9],
      [0, 80],
    ]);
    expect(app.get('weightSlope()')).toBeCloseTo(-0.1, 9);
    expect(app.get('recentWeighInsFrom()')).toBe(app.get('addDays(today(), -27)'));
  });

  test('of points that aren’t on a line is the one that fits best', async () => {
    const app = await appWithWeighIns([
      [20, 81],
      [10, 81],
      [0, 80],
    ]);
    expect(app.get('weightSlope()')).toBeCloseTo(-0.05, 9);
  });

  test('needs three weigh-ins, spread over two weeks', async () => {
    /** The pace of someone with these weigh-ins. */
    const slopeOf = async (weighIns) => (await appWithWeighIns(weighIns)).get('weightSlope()');
    const enough = [
      [14, 80],
      [7, 80],
      [0, 80],
    ];
    expect(await slopeOf(enough)).toBe(0);
    expect(await slopeOf(enough.slice(0, 2))).toBe(null);
    expect(await slopeOf([[13, 80], ...enough.slice(1)])).toBe(null);
  });

  test('is told in the person’s own unit, a week at a time', async () => {
    const app = await ready();
    app.get("state.settings.units = 'metric'");
    expect(app.get('describeSlope(-0.1)')).toBe('Down 0.7 kg a week');
    expect(app.get('describeSlope(0.05)')).toBe('Up 0.4 kg a week');
    expect(app.get('describeSlope(0)')).toBe('Holding steady');
    expect(app.get('describeSlope(-0.007)')).toBe('Holding steady');
    expect(app.get('describeSlope(null)')).toBe('');
    app.get("state.settings.units = 'us'");
    expect(app.get('describeSlope(-0.1)')).toBe('Down 1.5 lb a week');
  });
});
