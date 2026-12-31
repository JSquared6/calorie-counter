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
  const next = () => page.click('#setupForm .primary');
  await next();
  await page.waitForSelector('#goalChoice');
  await look('goal');
  await page.click('#goalChoice [data-choice=lose]');
  await next();
  await page.waitForSelector('#birthYear');
  await look('about');
  await page.click('#sexChoice [data-choice=M]');
  await page.fill('#birthYear', '1988');
  await page.fill('#heightFeet', '5');
  await page.fill('#heightInches', '10');
  await page.fill('#weightNow', '190');
  await next();
  await page.waitForSelector('#goalWeight');
  await page.fill('#goalWeight', '170');
  await look('pace');
  await next();
  await page.waitForSelector('#size_waist');
  await look('sizes');
  await page.fill('#size_waist', '36');
  await next();
  await page.waitForSelector('.tall');
  await look('plan');
  await next();
  for (const step of [1, 2, 3]) {
    await page.waitForFunction(
      (number) => location.hash === `#howto/${number}` && $('#guideNext'),
      step,
    );
    await look(`howto ${step}`);
    await page.click('#guideNext');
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
  await page.click('#logButton');
  await look('tray');
  await page.click('#trayRecipe');
  await look('recipe');
  await page.fill('#recipeText', RECIPE);
  await page.click('#recipeForm .primary');
  await page.waitForSelector('#recipeLines');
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
  await page.click('[data-line="3"]');
  await look('ingredient');
  await page.click('#lineDelete');
  await page.waitForSelector('#recipeLines');
  await page.evaluate(() => {
    setDraft(null);
    closeSheet();
  });
  await page.waitForTimeout(100);
}

/** Searches for a food and logs it, and logs calories by hand. */
async function logFood({ page, check, look }) {
  await page.click('#logButton');
  await page.click('#trayFavorites');
  await look('favorites');
  await page.click('[data-close]');
  await page.click('#logButton');
  await page.click('#trayFind');
  await look('add');
  await page.click('#addMealTime');
  await look('wheel');
  await page.click('#addMealTime');
  await page.fill('#foodSearch', 'oatmeal');
  await look('search');
  await page.click('[data-open="0"]');
  await look('portion');
  await page.click('#portionSave');
  await page.waitForSelector('#foodSearch');
  await page.click('#openQuickCalories');
  await look('quick');
  await page.fill('#nutrient_kcal', '250');
  await page.click('#quickForm .primary');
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
  await page.waitForSelector('#openAbout');
  await page.evaluate(() => render());
  await page.click('#openAbout');
  await page.click('#profileForm .primary');
  await page.waitForSelector('#goalChoice');
  await look('goal sheet');
  await page.click('#goalChoice [data-choice=gain]');
  await page.click('#profileForm .primary');
  await page.waitForTimeout(200);
  const goal = await page.textContent('#openGoal');
  check(
    'About you leads to the goal question, and You shows the answer',
    /Gain weight/.test(goal),
    goal,
  );
  await page.evaluate(() => {
    replaceState(hydrate(JSON.parse(window.recordBefore)));
    flush();
    location.hash = '#today';
  });
  await page.waitForSelector('#hero');
}
