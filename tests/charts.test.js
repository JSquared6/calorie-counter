// The charts on Progress: which days a bar stands for, and where lines and bars are drawn.
import { describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

/** An app that shows so many days on Progress. */
async function appShowing(days) {
  const app = await ready();
  app.run((count) => setDaysShown(count), days);
  return app;
}
/** The SVG elements of a chart, each as its attributes in numbers. */
const shapes = (app, svg, selector) =>
  app.run(
    (html, wanted) => {
      const box = document.createElement('div');
      box.innerHTML = html;
      return [...box.querySelectorAll(wanted)].map((element) =>
        Object.fromEntries(
          [...element.attributes].map(({ name, value }) => [
            name,
            isNaN(value) ? value : Number(value),
          ]),
        ),
      );
    },
    svg,
    selector,
  );

describe('the days shown', () => {
  test('four weeks have a bar a day, longer times a bar a week, and the last one ends today', async () => {
    for (const [days, bars] of [
      [28, 28],
      [84, 12],
      [365, 52],
    ]) {
      const app = await appShowing(days);
      const seen = app.run(() => {
        const { length } = barValues([], []);
        /** How many days ago a bar ends. */
        const age = (index) => daysBetween(dayOfBar(index), today());
        return [length, age(length - 1), age(length - 2), daysBetween(firstDayShown(), today())];
      });
      expect(seen).toEqual([bars, 0, days === 28 ? 1 : 7, days - 1]);
    }
  });

  test('a bar is what was eaten on its day, or the average day of its week without the unfinished ones', async () => {
    /** The last two bars, with something on these days, given as `[days ago, amount]`. */
    const lastBars = async (daysShown, all, finished) => {
      const app = await appShowing(daysShown);
      return app.run(
        (some, others) => {
          /** Days ago as dates. */
          const toDays = (list) =>
            list.map(([daysAgo, amount]) => ({ date: addDays(today(), -daysAgo), amount }));
          return barValues(toDays(some), toDays(others)).slice(-2);
        },
        all,
        finished,
      );
    };
    expect(
      await lastBars(
        28,
        [
          [0, 900],
          [1, 2000],
        ],
        [[1, 2000]],
      ),
    ).toEqual([2000, 900]);
    expect(await lastBars(28, [[0, 900]], [])).toEqual([null, 900]);
    // days 0 to 6 are this week, 7 to 13 the one before
    const finished = [
      [1, 2000],
      [6, 1000],
      [7, 1800],
      [13, 2200],
      [14, 9999],
    ];
    expect(await lastBars(84, [[0, 100], ...finished], finished)).toEqual([2000, 1500]);
  });

  test('a bar says its day or its week in words', async () => {
    const daily = await appShowing(28);
    expect(daily.get("describeBar(27, '1,850 cal')")).toBe('Today: 1,850 cal');
    expect(daily.get('describeBar(26, null)')).toBe('Yesterday: nothing logged');
    expect(daily.get('barHint()')).toMatch(/its day/);
    const weekly = await appShowing(84);
    expect(weekly.get("describeBar(11, '1,850 cal')")).toBe(
      `Week to ${weekly.get('formatShortDate(today())')}: 1,850 cal a day`,
    );
    expect(weekly.get('barHint()')).toMatch(/its week/);
  });

  test('a line runs from its first day at the left to today at the right', async () => {
    const app = await ready();
    const points = app.run(() => {
      const line = [30, 15, 0].map((daysAgo) => ({
        date: addDays(today(), -daysAgo),
        value: 80,
        trend: 81,
      }));
      return chartPoints(line, addDays(today(), -20), (kg) => kg * 2);
    });
    expect(points).toEqual([
      { x: 0, value: 162, raw: 160 },
      { x: 0.25, value: 162, raw: 160 },
      { x: 1, value: 162, raw: 160 },
    ]);
  });

  test('Progress counts how many of the last seven days have something logged', async () => {
    const app = await ready();
    app.run(() => {
      const n = [500, 0, 0, 0, null, null, null, null];
      const entry = { at: '', meal: '', name: 'x', key: '', q: 1, unit: '', ug: null, n };
      for (const daysAgo of [0, 0, 2, 6, 7, 8]) {
        state.log.push({ id: newId(), date: addDays(today(), -daysAgo), ...entry });
      }
    });
    await app.go('#progress');
    expect(app.$('#view').textContent).toMatch(/logged 3 of the last 7 days/);
  });
});

describe('drawing', () => {
  const LEFT = 6;
  const RIGHT = 282;
  const BOTTOM = 128;

  test('bars stand on the bottom, as high as their value, and a missing one is a dot', async () => {
    const app = await ready();
    const svg = app.run(() => barChart([1000, null, 2000], { name: 'Calories' }));
    const [half, full] = shapes(app, svg, '.chart-bar');
    expect(half.y + half.height).toBeCloseTo(BOTTOM, 0);
    expect(full.y + full.height).toBeCloseTo(BOTTOM, 0);
    expect(half.height * 2).toBeCloseTo(full.height, 0);
    expect(half.x).toBeGreaterThan(LEFT);
    expect(full.x + full.width).toBeLessThan(RIGHT);
    expect([half['data-bar'], full['data-bar']]).toEqual([0, 2]);
    expect(shapes(app, svg, 'circle')).toHaveLength(1);
    expect(svg).toContain('Calories: 2 of 3 with data, average 1,500');
  });

  test('the target is a dashed line at its height, also above every bar', async () => {
    const app = await ready();
    const svg = app.run(() => barChart([1000], { reference: 2000 }));
    const [bar] = shapes(app, svg, '.chart-bar');
    const [line] = shapes(app, svg, '.chart-reference');
    expect(line.y1).toBe(line.y2);
    expect((BOTTOM - line.y1) / bar.height).toBeCloseTo(2, 1);
    expect(line.y1).toBeGreaterThan(12);
  });

  test('a line stays inside its frame, and shows the goal only when that is near', async () => {
    const app = await ready();
    /** The chart of a weight that goes from 80 to 78, with this goal. */
    const draw = (goal) =>
      app.run(
        (reference) =>
          lineChart(
            [
              { x: 0, value: 80, raw: 80.5 },
              { x: 0.5, value: 79, raw: null },
              { x: 1, value: 78, raw: 78 },
            ],
            { reference, decimals: 1, name: 'Weight' },
          ),
        goal,
      );
    const svg = draw(77);
    const dots = shapes(app, svg, 'circle');
    expect(dots).toHaveLength(3); // two that were measured, and the latest
    expect(dots[0].cx).toBe(LEFT);
    expect(dots.at(-1).cx).toBe(RIGHT);
    expect(dots[0].cy).toBeLessThan(dots.at(-1).cy);
    const [goal] = shapes(app, svg, '.chart-reference');
    expect(goal.y1).toBeGreaterThan(dots.at(-1).cy);
    expect(goal.y1).toBeLessThan(BOTTOM);
    expect(svg).toContain('Weight: 3 points, latest 78. Dashed line at 77');
    // 1.5 times the height of the line, 2.5, plus 3: up to 8.25 away
    expect(draw(70)).toContain('Dashed line at 70');
    expect(draw(69.5)).not.toContain('Dashed line');
    expect(draw(88.5)).toContain('Dashed line');
    expect(draw(89)).not.toContain('Dashed line');
  });

  test('nothing to show draws nothing', async () => {
    const app = await ready();
    expect(app.run(() => [barChart([null, null]), lineChart([])])).toEqual(['', '']);
  });
});
