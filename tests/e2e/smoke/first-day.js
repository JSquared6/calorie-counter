// Someone's first day, all of it with the network off: setup, the walkthrough, a recipe, and logging food.

/** A person's first day, from setup to the first foods. */
export async function walkFirstDay(phone) {
  await walkSetup(phone);
  await readRecipe(phone);
  await logFood(phone);
  await answerGoalQuestion(phone);
}

/** Goes through every page of setup. */
async function walkSetup({ page, check, look }) {
  /** Taps the big button of the page. */
  const next = () => page.click('#wForm .primary');
  await next();
  await page.waitForSelector('#gGoal');
  await look('goal');
  await page.click('#gGoal [data-v=lose]');
  await next();
  await page.waitForSelector('#yBorn');
  await look('about');
  await page.click('#ySex [data-v=M]');
  await page.fill('#yBorn', '1988');
  await page.fill('#yFt', '5');
  await page.fill('#yIn', '10');
  await page.fill('#yKg', '190');
  await next();
  await page.waitForSelector('#gKg');
  await page.fill('#gKg', '170');
  await look('pace');
  await next();
  await page.waitForSelector('#b_waist');
  await look('sizes');
  await page.fill('#b_waist', '36');
  await next();
  await page.waitForSelector('.tall');
  await look('plan');
  await next();
  for (const step of [1, 2, 3]) {
    await page.waitForFunction(
      (number) => location.hash === `#howto/${number}` && $('#gNext'),
      step,
    );
    await look(`howto ${step}`);
    await page.click('#gNext');
  }
  await page.waitForSelector('#hero');

  const isCalm = await page.evaluate(() => {
    const moment = $('#moment');
    const letsTapsThrough = getComputedStyle(moment).pointerEvents === 'none';
    return !moment.hidden && /all set/.test(moment.textContent) && letsTapsThrough;
  });
  check('a calm moment after setup, and it lets taps through', isCalm);
  const target = await page.evaluate(() => state.targets[0].kcal);
  check('offline: first setup gives a target', target > 1500, target);
  await look('today');
}

const RECIPE = `Skillet supper
Serves 4
1½ lbs ground beef
1 (15 oz) can kidney beans, drained
2 cups rice
2 tbsp moon dust
Bake until crisp.`;

/** Pastes a recipe, opens its odd line and takes that out. Nothing is logged. */
async function readRecipe({ page, check, look }) {
  await page.click('#addBtn');
  await look('tray');
  await page.click('#tRecipe');
  await look('recipe');
  await page.fill('#rText', RECIPE);
  await page.click('#rForm .primary');
  await page.waitForSelector('#rLines');
  await look('recipe lines');
  const read = await page.evaluate(() => ({
    name: recipe.name,
    makes: recipe.makes,
    asks: recipe.lines.map((line) => line.ask),
    kcal: servingNutrients()[0],
  }));
  check(
    'offline: a recipe is read, and the odd line is marked',
    read.name === 'Skillet supper' &&
      read.makes === 4 &&
      read.asks.length === 4 &&
      read.asks.filter(Boolean).length === 1 &&
      read.kcal > 600 &&
      read.kcal < 1000,
    JSON.stringify(read),
  );
  await page.click('[data-l="3"]');
  await look('ingredient');
  await page.click('#lDel');
  await page.waitForSelector('#rLines');
  await page.evaluate(() => {
    state.draft = null;
    save();
    closeSheet();
  });
  await page.waitForTimeout(100);
}

/** Searches for a food and logs it, and logs calories by hand. */
async function logFood({ page, check, look }) {
  await page.click('#addBtn');
  await page.click('#tFav');
  await look('favorites');
  await page.click('[data-close]');
  await page.click('#addBtn');
  await page.click('#tFind');
  await look('add');
  await page.click('#aMealT');
  await look('wheel');
  await page.click('#aMealT');
  await page.fill('#aQ', 'oatmeal');
  await look('search');
  await page.click('[data-open="0"]');
  await look('portion');
  await page.click('#pSave');
  await page.waitForSelector('#aQ');
  await page.click('#aQuickN');
  await look('quick');
  await page.fill('#n_kcal', '250');
  await page.click('#qForm .primary');
  await page.waitForTimeout(200);
  const entries = await page.evaluate(() => state.log.length);
  check('offline: food is found and logged', entries === 2, entries);
}

/** A sheet that opens another: the first one's late close event must not eat the second one's. */
async function answerGoalQuestion({ page, check, look }) {
  await page.evaluate(() => {
    window.recordBefore = JSON.stringify(state);
    state.targets = [];
    Object.assign(state.profile, { goalSet: false, goal: 'keep' });
    location.hash = '#you';
  });
  await page.waitForSelector('#yAbout');
  await page.evaluate(() => render());
  await page.click('#yAbout');
  await page.click('#ySheet .primary');
  await page.waitForSelector('#gGoal');
  await look('goal sheet');
  await page.click('#gGoal [data-v=gain]');
  await page.click('#ySheet .primary');
  await page.waitForTimeout(200);
  const goal = await page.textContent('#yGoal');
  check(
    'About you leads to the goal question, and You shows the answer',
    /Gain weight/.test(goal),
    goal,
  );
  await page.evaluate(() => {
    state = hydrate(JSON.parse(window.recordBefore));
    save();
    location.hash = '#today';
  });
  await page.waitForSelector('#hero');
}
