// Recipes: reading what people paste, the screens, and what is kept.
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { IDBFactory } from 'fake-indexeddb';
import { boot, sleep } from './harness.js';
import { addProduct, ready, start } from './app-driver.js';

/** Opens the recipe sheet from the tray. */
const open = async (app) => {
  await app.tap('#logButton');
  await app.tap('#trayRecipe');
};
const STEW = `Grandma's Beef Stew
Prep Time: 20 mins
Servings: 6 servings

Ingredients
1x 2x 3x
For the stew:
▢ 2 lbs beef stew meat
▢ 3 Tbsp flour
▢ 1 tsp salt
▢ 4 medium potatoes, cubed
▢ 2 tbsp moon dust

Instructions
1. Brown the beef in 2 tbsp oil for 5 minutes.`;

describe('reading one line', () => {
  let app;
  beforeAll(async () => {
    app = await boot();
  });
  afterAll(() => app.close());
  /** An ingredient as the app reads it, with the food's name and the weight. */
  const line = (t) => {
    app.w.__t = t;
    return app.get(
      '(() => { const l = parseRecipeLine(__t), f = l.key && findFood(l.key); return { ...l, food: f ? f.name : "", grams: l.ug ? l.q * l.ug : null }; })()',
    );
  };
  test.each([
    ['2 cups all-purpose flour', /flour/i, 250],
    ['1½ cups milk', /Milk, whole/, 366],
    ['1 ½ cups milk', /Milk, whole/, 366],
    ['2 1/2 lbs ground beef', /Beef, ground/, 1134],
    ['1 (14.5 oz) can diced tomatoes, undrained', /Tomatoes.*canned/, 411],
    ['2 x 400g tins chopped tomatoes', /Tomatoes.*canned/, 800],
    ['2 (15 oz) cans kidney beans, drained', /Kidney beans/, 510],
    ['1 lb penne pasta', /Pasta, dry/, 454],
    ['2 cups cooked, shredded chicken', /Chicken.*cooked/, 280],
    ['3 garlic cloves, crushed', /Garlic, raw/, 9],
    ['1 head of garlic', /Garlic, raw/, 40],
    ['1-inch piece ginger, grated', /Ginger/, 6],
    ['Juice of 1 lemon', /Lemon juice/, 48],
    ['1 (3-4 lb) pork shoulder', /Pork.*shoulder/, 1588],
    ['1 stick butter', /Butter/, 113],
    ['Chicken breast, 2 lbs', /Chicken breast/, 907],
    ['butter 2 tbsp', /Butter/, 28],
    ['1 bunch green onions', /Onions, green/, 100],
  ])('%s', (t, food, grams) => {
    const l = line(t);
    expect(l.food).toMatch(food);
    expect(l.ask).toBe('');
    expect(Math.abs(l.grams - grams)).toBeLessThan(grams * 0.1 + 1);
  });
  test('seasonings and water count as nothing, and what nobody can know is asked', () => {
    for (const t of [
      'Salt and pepper to taste',
      'Pinch of red pepper flakes',
      '2 bay leaves',
      '1 cup water',
      'Cooking spray',
    ])
      expect(line(t)).toMatchObject({ key: '', ask: '' });
    expect(line('Salt').n[0]).toBe(0);
    expect(line('2 tbsp moon dust')).toMatchObject({ key: '', ask: 'food' });
    expect(line('2 tbsp moon dust').n[0]).toBe(null);
    expect(line('olive oil').ask).toBe('amount');
  });
  test('a can or jar that no list gives the weight of counts as 400 g, and is marked to check', () => {
    expect(line('1 jar honey')).toMatchObject({ grams: 400, ask: 'amount' });
    expect(line('1 can apples')).toMatchObject({ grams: 400, ask: 'amount' });
    expect(line('1 can coconut milk')).toMatchObject({ grams: 400, ask: '' }); // its list says so
    expect(line('1 can tuna')).toMatchObject({ grams: 142, ask: '' }); // the weight of its portion
  });
  test('odd lines never break it', () => {
    for (const t of [
      '',
      '1',
      '1/0 cup sugar',
      '999999 cups oil',
      '%%%',
      '(((',
      '1 (',
      '½',
      '0 eggs',
      'a'.repeat(5000),
      '<img src=x onerror=1>',
      '١ cup rice',
      '-3 eggs',
      '1 cup',
    ]) {
      const l = line(t);
      expect(l.q).toBeGreaterThan(0);
      expect(app.get('n => n.every(v => v == null || (isFinite(v) && v >= 0))')(l.n)).toBe(true);
    }
  });
  test('a whole page: the name, the servings, the ingredients, and not the steps', () => {
    app.w.__t = STEW;
    const r = app.get('parseRecipeText(__t)');
    expect(r).toMatchObject({ name: "Grandma's Beef Stew", makes: 6 });
    expect([...r.lines]).toEqual([
      '2 lbs beef stew meat',
      '3 Tbsp flour',
      '1 tsp salt',
      '4 medium potatoes, cubed',
      '2 tbsp moon dust',
    ]);
    app.w.__t = 'Tacos\nserves 4\n1 lb hamburger\n8 taco shells\nBake until crisp.';
    expect(app.get('parseRecipeText(__t)')).toMatchObject({
      name: 'Tacos',
      makes: 4,
      lines: ['1 lb hamburger', '8 taco shells'],
    });
    app.w.__t = 'chicken, rice, cheese';
    expect([...app.get('parseRecipeText(__t)').lines]).toEqual(['chicken', 'rice', 'cheese']);
  });

  /** The ingredients in a recipe with these rows, below a name. */
  const linesOf = (...rows) => {
    app.w.__t = ['Supper', '1 lb hamburger', ...rows].join('\n');
    return app.get('parseRecipeText(__t)').lines.slice(1);
  };
  test('“For the …” names a part of the recipe in up to 6 words; longer than that it is an ingredient', () => {
    expect(linesOf('For the creamy green pepper sauce')).toEqual([]);
    const seven = 'For the pan butter or olive oil';
    expect(linesOf(seven)).toEqual([seven]);
  });
  test('a numbered row is an ingredient in up to 6 words, and a step when it is longer', () => {
    expect(linesOf('1. Salted butter at room temperature')).toHaveLength(1);
    expect(linesOf('1. Salted butter goes in the large pan')).toEqual([]);
  });
  test('a row without an amount is an ingredient in up to 14 words; with one it can be longer', () => {
    /** A row of so many words. */
    const words = (count) => ['parsley', ...Array(count - 1).fill('leaves')].join(' ');
    expect(linesOf(words(14))).toHaveLength(1);
    expect(linesOf(words(15))).toEqual([]);
    expect(linesOf(`2 ${words(15)}`)).toHaveLength(1);
  });
  test('three amounts on one row are three ingredients, and two are left as they were written', () => {
    /** The ingredients in a recipe that is only this row. */
    const split = (row) => {
      app.w.__t = row;
      return app.get('parseRecipeText(__t)').lines;
    };
    expect(split('1 onion, 2 carrots, 1 lb beef')).toEqual(['1 onion', '2 carrots', '1 lb beef']);
    expect(split('1 onion, 2 carrots')).toEqual(['1 onion, 2 carrots']);
  });
});

describe('putting a recipe in', () => {
  test('paste, fix the one it can’t find, name it, and log a serving', async () => {
    const idb = new IDBFactory();
    const app = await ready({ idb });
    await open(app);
    app.fill('#recipeText', STEW);
    await app.submit('#recipeForm');
    expect(app.$('#recipeName').value).toBe("Grandma's Beef Stew");
    expect(app.$('#recipeServings').value).toBe('6');
    expect(app.$('#recipeHeading').textContent).toMatch(/^1 to check/);
    const before = app.get('servingNutrients()[0]');
    expect(before).toBeGreaterThan(250);
    expect(before).toBeLessThan(400);
    await app.tap('[data-line="4"]');
    app.fill('#lineSearch', 'sugar');
    await app.tap('#lineFoods [data-hit]');
    await app.tap('#lineDone');
    expect(app.$('#recipeHeading').textContent).toMatch(/^Tap a line/);
    expect(app.get('servingNutrients()[0]')).toBeGreaterThan(before);
    app.fill('#recipeServings', '3');
    expect(app.get('servingNutrients()[0]')).toBeGreaterThan(before * 1.9);
    await app.submit('#recipeForm');
    const s = app.snapshot();
    expect(s.log).toHaveLength(1);
    expect(s.foods).toHaveLength(1);
    expect(s.foods[0]).toMatchObject({ kind: 'meal', serving: '1 serving', recipe: { makes: 3 } });
    expect(s.log[0].n[0]).toBe(s.foods[0].n[0]);
    expect(s.draft).toBe(null);
    await app.flush();
    const b = await start({ idb, ls: app.lsDump() });
    expect(b.snapshot()).toEqual(app.snapshot());
    // the food picked by hand is remembered
    expect(b.get("parseRecipeLine('1 cup moon dust')")).toMatchObject({
      key: s.foods[0].recipe.lines[4].key,
      ask: '',
    });
    expect(app.errors).toEqual([]);
  });
  test('regression (found by the 0.7.0 score): "Save and log" puts one serving in the day by itself, at the time and meal picked before, and Undo takes only that back', async () => {
    const app = await ready();
    await app.tap('#logButton');
    app.$('#trayMeal [data-choice="n"]').click();
    const { at } = app.$('#trayMealTime').dataset;
    await app.tap('#trayRecipe');
    app.fill('#recipeText', 'Rice bowl\nserves 2\n2 cups rice\n1 tbsp olive oil');
    await app.submit('#recipeForm');
    expect(app.$('#recipeForm .primary').textContent).toBe('Save and log');
    await app.submit('#recipeForm');
    await sleep(10);
    const { log, foods } = app.snapshot();
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ name: 'Rice bowl', q: 1, meal: 'n', at, n: foods[0].n });
    expect(app.$('#sheet').hasAttribute('open')).toBe(false);
    expect(app.$('#view').textContent).toMatch(/Rice bowl/);
    expect(app.toast()).toMatch(/^Saved\. 1 serving added at/);
    await app.tap('#undo');
    expect(app.snapshot().log).toHaveLength(0);
    expect(app.snapshot().foods).toEqual(foods);
    expect(app.errors).toEqual([]);
  });
  test('what’s typed survives leaving the app, at either step, and Start again can be undone', async () => {
    const idb = new IDBFactory();
    const a = await ready({ idb });
    await open(a);
    a.fill('#recipeText', '1 lb ground beef');
    await a.flush();
    const b = await ready({ idb, ls: a.lsDump() });
    await open(b);
    expect(b.$('#recipeText').value).toBe('1 lb ground beef');
    await b.tap('#recipeClear');
    expect(b.$('#recipeText').value).toBe('');
    expect(b.snapshot().draft).toBe(null);
    await b.tap('#undo');
    expect(b.$('#recipeText').value).toBe('1 lb ground beef');
    await b.submit('#recipeForm');
    b.fill('#recipeName', 'Chili');
    b.fill('#recipeNewLine', '1 onion');
    await b.tap('#recipeAddLine');
    await b.flush();
    const c = await ready({ idb, ls: b.lsDump() });
    await open(c);
    expect(c.$('#recipeName').value).toBe('Chili');
    expect(c.w.document.querySelectorAll('#recipeLines [data-line]')).toHaveLength(2);
    await c.tap('[data-back]');
    expect(c.$('#recipeText').value).toBe('1 lb ground beef\n1 onion');
    expect([...a.errors, ...b.errors, ...c.errors]).toEqual([]);
  });
  test('an ingredient’s amount changes, it can be removed and put back, and going back to the text keeps it', async () => {
    const app = await ready();
    await open(app);
    app.fill('#recipeText', '1 cup rice\n2 tbsp butter\n1 tsp zaatar mix');
    await app.submit('#recipeForm');
    await app.tap('[data-line="0"]');
    app.fill('#lineAmount', '2');
    await app.tap('#lineDone');
    expect(app.get('recipe.lines[0]')).toMatchObject({
      q: 2,
      unit: 'cup',
      text: '2 cups rice',
      ask: '',
    });
    await app.tap('[data-line="1"]');
    const i = [...app.$('#lineUnit').options].findIndex((o) => o.text === 'g');
    app.fill('#lineUnit', String(i));
    app.fill('#lineAmount', '100');
    await app.tap('#lineDone');
    expect(app.get('recipe.lines[1]')).toMatchObject({ q: 100, unit: 'g', text: '100 g butter' });
    expect(app.get('recipe.lines[1].n[0]')).toBeCloseTo(717, -1);
    await app.tap('[data-line="2"]');
    await app.tap('#lineAsZero');
    expect(app.get('recipe.lines[2]')).toMatchObject({ key: '', ask: '' });
    await app.tap('[data-line="1"]');
    await app.tap('#lineDelete');
    expect(app.get('recipe.lines.length')).toBe(2);
    await app.tap('#undo');
    expect(app.get('recipe.lines[1].text')).toBe('100 g butter');
    await app.tap('[data-back]');
    await app.submit('#recipeForm');
    expect(app.get('recipe.lines.map(l => l.q).join()')).toBe('2,100,1');
    await app.submit('#recipeForm');
    expect(app.toast()).toMatch(/name/);
    expect(app.snapshot().foods).toHaveLength(0);
    app.fill('#recipeServings', '0');
    app.fill('#recipeName', 'x');
    await app.submit('#recipeForm');
    expect(app.toast()).toMatch(/How many servings/);
    expect(app.errors).toEqual([]);
  });
  test('a saved recipe opens for changes, leaves logged days alone, and Delete can be undone', async () => {
    const app = await ready();
    await open(app);
    app.fill('#recipeText', 'Rice bowl\nserves 2\n2 cups rice\n1 tbsp olive oil');
    await app.submit('#recipeForm');
    await app.tap('#recipeKeep');
    expect(app.$('#moment').textContent).toMatch(/Rice bowl saved/);
    const f = app.snapshot().foods[0];
    app.get(
      "logFood({ date: today(), meal: '', at: '' }, findFood('c:' + state.foods[0].id), 1, findFood('c:' + state.foods[0].id).units[0])",
    );
    const was = app.snapshot().log[0].n;
    app.get(`openOwnFood({ id: '${f.id}' })`);
    expect(app.$('.sheet-heading h2').textContent).toBe('Edit recipe');
    app.fill('#recipeServings', '4');
    await app.submit('#recipeForm');
    const g = app.snapshot().foods[0];
    expect(g.id).toBe(f.id);
    expect(g.n[0]).toBeCloseTo(f.n[0] / 2, 0);
    expect(app.snapshot().log[0].n).toEqual(was);
    expect(app.snapshot().draft).toBe(null);
    app.get(`openOwnFood({ id: '${f.id}' })`);
    await app.tap('#recipeDelete');
    expect(app.snapshot().foods).toHaveLength(0);
    await app.tap('#undo');
    expect(app.snapshot().foods).toEqual([g]);
    app.get('exportBackup()');
    await sleep(30);
    const text = await app.exported();
    const other = await ready();
    await other.importText(text);
    expect(other.snapshot().foods).toEqual([g]);
    expect([...app.errors, ...other.errors]).toEqual([]);
  });
  test('regression (found by the monkey): a very long name, ingredient or list is kept as it is after a reload', async () => {
    const app = await ready();
    /** True when what is on screen would survive a reload. */
    const same = () =>
      app.get(
        'JSON.stringify(hydrate(JSON.parse(JSON.stringify(state)))) === JSON.stringify(state)',
      );
    const long = 'a'.repeat(400);
    const many = Array.from({ length: 100 }, (_, i) => `${i + 1} cups rice ${'b'.repeat(180)}`);
    await open(app);
    app.w.__t = many;
    app.get(
      "recipe.lines = __t.map(t => parseRecipeLine(t)); recipe.text = ''; keepDraft(); closeSheet()",
    );
    await open(app);
    await app.tap('[data-back]');
    expect(app.snapshot().draft.text.length).toBeGreaterThan(8000);
    expect(same()).toBe(true);
    app.fill('#recipeText', `1 cup rice\n1 cup ${long}`);
    expect(same()).toBe(true);
    await app.submit('#recipeForm');
    app.fill('#recipeName', long);
    expect(same()).toBe(true);
    await app.submit('#recipeForm');
    expect(app.snapshot().foods[0].name).toHaveLength(60);
    expect(same()).toBe(true);
    app.get("openPortion('c:' + state.foods[0].id)");
    await app.tap('#portionSave');
    expect(same()).toBe(true);
    expect(app.errors).toEqual([]);
  });
  test('a scanned product goes in a recipe by name, and its key survives a reload', async () => {
    const app = await ready();
    addProduct(app, {
      code: '0036000291452',
      name: 'House salsa',
      unitName: 'jar',
      gramsPerUnit: 400,
      per100g: [50, 1, 10, 0, null, null, null, null],
    });
    await open(app);
    app.fill('#recipeText', '100 g house salsa\n1 cup rice');
    await app.submit('#recipeForm');
    expect(app.get('recipe.lines[0]')).toMatchObject({ key: 'b:0036000291452', ask: '' });
    expect(app.get('recipe.lines[0].n[0]')).toBe(50);
    await app.tap('[data-line="0"]');
    expect(app.$('#lineUnit').options.length).toBeGreaterThan(2);
    await app.tap('#lineDone');
    expect(app.get('hydrate(JSON.parse(JSON.stringify(state))).draft.lines[0].key')).toBe(
      'b:0036000291452',
    );
    expect(app.errors).toEqual([]);
  });
  test('a recipe can’t smuggle in markup', async () => {
    const app = await ready();
    await open(app);
    app.fill('#recipeText', '<img src=x onerror=1>\n2 cups <b>rice</b>');
    await app.submit('#recipeForm');
    expect(app.$('#recipeLines img')).toBe(null);
    await app.tap('[data-line="0"]');
    expect(app.$('#sheetBody img')).toBe(null);
  });
});
