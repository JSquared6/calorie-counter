// Years of logging, for the tests that need a phone that has been used for long. Both functions run inside the page.

/**
 * Fills the record with food and weigh-ins up to yesterday.
 * @param {object} amount
 * @param {number} amount.days
 * @param {number} amount.entriesADay
 * @param {number} amount.differentFoods
 * @param {number} amount.daysBetweenWeighIns
 */
export function fillRecord({ days, entriesADay, differentFoods, daysBetweenWeighIns }) {
  state.settings.welcomed = true;
  Object.assign(state.profile, { sex: 'F', born: 1990, cm: 168 });
  const foods = builtInFoods();
  const mealKeys = Object.keys(MEALS);
  const noSizes = { waist: 90, hips: null, chest: null, arm: null, thigh: null, neck: null };
  for (let daysAgo = days; daysAgo > 0; daysAgo--) {
    const date = addDays(today(), -daysAgo);
    for (let count = 0; count < entriesADay; count++) {
      const food = findFood(foods[(daysAgo * 7 + count * 31) % differentFoods].key);
      const [unit] = food.units;
      state.log.push({
        id: newId() + count,
        at: '',
        date,
        meal: mealKeys[count % mealKeys.length],
        name: food.name,
        key: food.key,
        q: 1,
        unit: unit.label,
        ug: unit.ug,
        n: food.nutrientsFor(1, unit),
      });
    }
    if (daysAgo % daysBetweenWeighIns === 0) {
      const kg = 80 - (days - daysAgo) / 60;
      state.body.push({ id: newId(), date, kg: Math.max(60, kg), fat: null, ...noSizes });
    }
  }
  updateTarget();
  return flush();
}
