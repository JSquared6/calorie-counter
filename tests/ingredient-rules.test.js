// The rules for reading one ingredient, where a small change in the words makes it another food or another weight.
import { beforeAll, describe, expect, test } from 'vitest';
import { ready } from './app-driver.js';

let app;
beforeAll(async () => {
  app = await ready();
});

/** The amount of a line, before any food is looked up. */
const amountOf = (text) => app.run((line) => parseAmount(line), text);
/** What a line counts as: the food's name, its grams, and what is left to ask. */
const read = (text) =>
  app.run((written) => {
    const { key, q, ug, ask } = parseRecipeLine(written);
    return { name: key && findFood(key).name, grams: Math.round(q * ug), ask };
  }, text);

describe('the amount', () => {
  test('“half and half” is cream, and “half an onion” is half of one', () => {
    expect(amountOf('half and half')).toMatchObject({ quantity: null, food: 'half and half' });
    expect(amountOf('half an onion')).toMatchObject({ quantity: 0.5, food: 'onion' });
    expect(read('1/4 cup half and half').name).toBe('Half and half');
  });

  test('big and jumbo count as large, and the other sizes are kept', () => {
    for (const size of ['big', 'jumbo', 'large']) {
      expect(amountOf(`2 ${size} eggs`)).toMatchObject({ size: 'large', food: 'eggs' });
    }
    for (const size of ['small', 'medium']) {
      expect(amountOf(`2 ${size} eggs`)).toMatchObject({ size, food: 'eggs' });
    }
    expect(amountOf('2 eggs').size).toBe('');
  });

  test('a piece can be named after the food, and only when there is a number', () => {
    expect(amountOf('3 garlic cloves')).toMatchObject({
      unit: 'clove',
      kind: 'piece',
      food: 'garlic',
    });
    expect(amountOf('garlic cloves')).toMatchObject({ unit: '', food: 'garlic cloves' });
  });

  test('a weight in brackets is for each pack, but for all of a cup', () => {
    expect(amountOf('2 cans (400 g) tomatoes').grams).toBe(800);
    expect(amountOf('4 chicken breasts (200 g each)').grams).toBe(800);
    expect(amountOf('2 cups (250 g) flour').grams).toBe(250);
    expect(amountOf('2 lb (900 g) potatoes').grams).toBe(null);
  });

  test('a pinch without a number is one, and other food without a number has none', () => {
    expect(amountOf('pinch of cinnamon')).toMatchObject({ quantity: 1, unit: 'pinch' });
    expect(amountOf('flour').quantity).toBe(null);
  });
});

describe('the food', () => {
  test('ground beef goes by how lean it is, however that is written', () => {
    const plain = read('1 lb ground beef').name;
    expect(plain).toMatch(/85% lean/);
    expect(read('1 lb 90% lean ground beef').name).toMatch(/90% lean/);
    expect(read('1 lb 80/20 ground beef').name).toMatch(/80% lean/);
    expect(read('1 lb 20% fat ground beef').name).toMatch(/80% lean/);
  });

  test('green beans are canned when the line says so, and raw otherwise', () => {
    expect(read('1 cup green beans')).toMatchObject({
      name: 'Beans, snap, green, raw',
      grams: 100,
    });
    expect(read('1 can green beans')).toMatchObject({ grams: 262 });
    for (const line of ['1 can green beans', '2 cups canned green beans']) {
      expect(read(line).name).toMatch(/green, canned/);
    }
  });

  test('bacon is raw by the pound or the pack, and cooked by the slice', () => {
    expect(read('1 lb bacon')).toMatchObject({
      name: 'Pork, cured, bacon, unprepared',
      grams: 454,
    });
    expect(read('1 pack bacon')).toMatchObject({
      name: 'Pork, cured, bacon, unprepared',
      grams: 340,
    });
    expect(read('2 slices bacon').name).toBe('Bacon, cooked');
  });

  test('of “butter or margarine” it is the first', () => {
    expect(read('1 tbsp butter or margarine')).toEqual({ name: 'Butter', grams: 14, ask: '' });
  });
});

describe('the weight', () => {
  test('a slice, a stalk or a head has its own', () => {
    expect(read('1 slice bread').grams).toBe(29);
    expect(read('2 stalks celery').grams).toBe(80);
    expect(read('1 head garlic').grams).toBe(40);
    expect(read('1 medium banana').grams).toBe(118);
  });

  test('without an amount it is a tablespoon, and the app asks', () => {
    expect(read('flour')).toMatchObject({ grams: 8, ask: 'amount' });
    expect(read('butter or margarine')).toMatchObject({ grams: 14, ask: 'amount' });
  });
});
