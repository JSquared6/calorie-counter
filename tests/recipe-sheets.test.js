// The sheets of a recipe: what each line says, changing one ingredient, and what stops a recipe from being saved.
import { describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

/** An app with the review of a recipe open, read from these lines. */
async function review(...lines) {
  const app = await ready();
  await app.tap('#logButton');
  await app.tap('#trayRecipe');
  app.fill('#recipeText', lines.join('\n'));
  await app.submit('#recipeForm');
  return app;
}
/** The text and the small print of each line of the recipe. */
const linesOf = (app) =>
  app.$$('#recipeLines [data-line]').map((row) => {
    return ['b', 'small'].map((part) => row.querySelector(part).textContent);
  });
/** The present ingredients of the recipe. */
const ingredients = (app) => app.get('recipe.lines');

describe('the lines of a recipe', () => {
  test('say what they count as, or why they don’t', async () => {
    const app = await review('200 g rice', '1 cup moon dust', '1 cup water');
    const [rice, dust, water] = linesOf(app).map(([, detail]) => detail);
    expect(rice).toMatch(/rice.* · 200 g$/i);
    expect(dust).toBe('Check Not found, so not counted. Tap to choose a food.');
    expect(water).toBe('Next to no calories');
  });

  test('cooking steps that were left out are counted', async () => {
    const step =
      'Cook the rice in a big pan for 20 minutes, until it is soft and the water is gone.';
    /** The words on the sheet of a recipe with these lines under the rice. */
    const words = async (...steps) => {
      const app = await review('200 g rice', ...steps);
      return app.$('#recipeForm').textContent;
    };
    expect(await words()).not.toMatch(/cooking steps/);
    expect(await words(step)).toMatch(/One line looked like cooking steps, so it was/);
    expect(await words(step, step)).toMatch(/2 lines looked like cooking steps, so they were/);
  });
});

describe('one ingredient', () => {
  test('offers 4 foods at first and 12 for a search, without the one it has', async () => {
    const app = await review('1 cup rice');
    await app.tap('[data-line="0"]');
    expect(app.$('#lineSearch').value).toBe('');
    const chosen = ingredients(app)[0].key;
    expect(app.$$('#lineFoods [data-hit]').length).toBeLessThanOrEqual(4);
    app.fill('#lineSearch', 'chicken');
    expect(app.$$('#lineFoods [data-hit]')).toHaveLength(12);
    app.fill(
      '#lineSearch',
      app.run((key) => findFood(key).name, chosen),
    );
    const names = app.$$('#lineFoods [data-hit]').map((button) => button.textContent);
    expect(names).not.toContain(app.run((key) => findFood(key).name, chosen));
    app.fill('#lineSearch', 'zzqqxx');
    expect(app.$('#lineFoods').textContent).toBe('Nothing called “zzqqxx”.');
  });

  test('a typed amount changes the sum and the text of the line', async () => {
    const app = await review('200 g rice');
    await app.tap('[data-line="0"]');
    const before = parseFloat(app.$('#lineSum').textContent);
    app.fill('#lineAmount', '100');
    expect(app.$('#lineSum').textContent).toMatch(/ · 100 g$/);
    expect(parseFloat(app.$('#lineSum').textContent)).toBeCloseTo(before / 2, -1);
    await app.tap('#lineDone');
    expect(ingredients(app)[0]).toMatchObject({ q: 100, text: '100 g rice' });
  });

  test('one that is only looked at keeps its text', async () => {
    const app = await review('200 g  rice');
    const { text } = ingredients(app)[0];
    await app.tap('[data-line="0"]');
    await app.tap('#lineDone');
    expect(ingredients(app)[0].text).toBe(text);
  });

  test('without a proper amount it can’t be kept', async () => {
    const app = await review('200 g rice');
    await app.tap('[data-line="0"]');
    for (const amount of ['', '0', '10001', '10000000']) {
      app.fill('#lineAmount', amount);
      expect(app.$('#lineSum').textContent).toBe('Type an amount');
      await app.tap('#lineDone');
      expect(app.toast()).toBe('Enter an amount, like 1 or 1.5');
    }
    expect(ingredients(app)[0].q).toBe(200);
  });

  test('an unknown one goes back as it was, or counts as zero', async () => {
    const app = await review('200 g rice', '1 cup moon dust');
    await app.tap('[data-line="1"]');
    expect(app.$('#lineFood').textContent).toMatch(/isn’t in the food list/);
    await app.tap('#lineDone');
    expect(linesOf(app)[1][1]).toMatch(/^Check/);
    await app.tap('[data-line="1"]');
    await app.tap('#lineAsZero');
    expect(linesOf(app)[1]).toEqual(['1 cup moon dust', 'Next to no calories']);
    expect(linesOf(app)[0][0]).toBe('200 g rice');
    await app.tap('[data-line="1"]');
    expect(app.$('#lineFood').textContent).toMatch(/counts as zero/);
  });

  test('one taken out in the middle goes back to its place', async () => {
    const app = await review('200 g rice', '1 onion', '2 eggs');
    await app.tap('[data-line="1"]');
    await app.tap('#lineDelete');
    expect(linesOf(app).map(([text]) => text)).toEqual(['200 g rice', '2 eggs']);
    await app.tap('#toast button');
    expect(linesOf(app).map(([text]) => text)).toEqual(['200 g rice', '1 onion', '2 eggs']);
  });

  test('its text says a size, a cup or a count the way people write it', async () => {
    const app = await review('2 large eggs', '3 onions', '1 cup chopped onion');
    const texts = [];
    for (const index of [0, 1, 2]) {
      await app.tap(`[data-line="${index}"]`);
      app.fill('#lineAmount', '1.5');
      await app.tap('#lineDone');
      texts.push(ingredients(app)[index].text);
    }
    expect(texts).toEqual(['1.5 large eggs', '1.5 onions', '1.5 cups chopped onion']);
  });
});

describe('a recipe is not saved', () => {
  test('without a name, servings or an ingredient that counts', async () => {
    const app = await review('200 g rice');
    /** Saves the recipe after filling in some fields, and gives the message. */
    const save = async (values) => {
      for (const [id, value] of Object.entries(values)) app.fill(`#${id}`, value);
      await app.tap('#recipeKeep');
      return app.toast();
    };
    expect(await save({ recipeName: ' ' })).toBe('Give the recipe a name');
    for (const recipeServings of ['0.4', '201', '']) {
      expect(await save({ recipeName: 'Rice', recipeServings })).toBe(
        'How many servings does it make?',
      );
    }
    await app.tap('[data-line="0"]');
    await app.tap('#lineDelete');
    expect(await save({ recipeName: 'Rice', recipeServings: '2' })).toBe('Add an ingredient first');
    expect(app.get('state.foods')).toEqual([]);
    // an ingredient that was typed but not added yet still counts
    await save({ recipeNewLine: '100 g rice' });
    expect(app.get('state.foods[0].recipe.lines')).toHaveLength(1);
  });

  test('with more food in a serving than the app can keep', async () => {
    const app = await review('9 cups oil', '9 cups butter');
    app.fill('#recipeName', 'Too much');
    app.fill('#recipeServings', '1');
    await app.tap('#recipeKeep');
    expect(app.toast()).toBe('That’s a lot of food. Check the amounts.');
    expect(app.get('state.foods')).toEqual([]);
  });
});

describe('the time wheels', () => {
  /** An app with + Log open and its wheels too, at this time, or at none. */
  const openWheels = async (time) => {
    const app = await ready();
    app.run((at) => {
      const box = document.querySelector('#view');
      box.innerHTML = timeChip('eaten', at) + mealChoices('eaten', '') + timeWheels('eaten');
      wireMealAndTime('eaten', () => {});
    }, time);
    await app.tap('#eatenTime');
    return app;
  };
  /** Presses a key on a wheel, and gives the time that is set. */
  const press = (app, wheel, key) => {
    const event = new app.w.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    app.$(`[data-wheel="${wheel}"]`).dispatchEvent(event);
    return app.get("chosenTime('eaten')");
  };
  /** The words of the row each wheel is on. */
  const rows = (app) => app.$$('.wheel').map((wheel) => wheel.getAttribute('aria-valuetext'));

  test('open on the time that is set, noon and midnight included', async () => {
    expect(rows(await openWheels('00:05'))).toEqual(['12', '05', 'AM']);
    expect(rows(await openWheels('12:00'))).toEqual(['12', '00', 'PM']);
    expect(rows(await openWheels('23:59'))).toEqual(['11', '59', 'PM']);
  });

  test('turn with the arrow keys and stop at their ends', async () => {
    const app = await openWheels('08:30');
    expect(press(app, 'h', 'ArrowDown')).toBe('09:30');
    expect(press(app, 'm', 'ArrowUp')).toBe('09:29');
    expect(press(app, 'p', 'ArrowDown')).toBe('21:29');
    expect(press(app, 'p', 'ArrowDown')).toBe('21:29');
    expect(press(app, 'h', 'Enter')).toBe('21:29');
    for (let turn = 0; turn < 12; turn++) press(app, 'h', 'ArrowUp');
    expect(rows(app)[0]).toBe('12');
    expect(app.$('[data-wheel="m"]').scrollTop).toBe(29 * 48);
  });

  test('a tap on a row turns to it, and the button clears the time or sets it', async () => {
    const app = await openWheels('08:30');
    await app.tap('[data-wheel="h"] [data-row="10"]');
    expect(app.get("chosenTime('eaten')")).toBe('10:30');
    expect(app.$('.use-time').textContent).toBe('Leave the time blank');
    await app.tap('.use-time');
    expect(app.get("chosenTime('eaten')")).toBe('');
    expect(app.$('#eatenWheels').hidden).toBe(true);
    await app.tap('#eatenTime');
    await app.tap('.use-time');
    expect(app.get("chosenTime('eaten')")).toMatch(/^\d\d:\d\d$/);
  });
});
