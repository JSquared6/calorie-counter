/**
 * Adding food: the search, the favorites and the usual foods, with the ways to scan, type or make something new.
 * @module screens/log/add-food
 */
import { addDays } from '../../core/dates.js';
import { $, escapeHtml, onEnter } from '../../core/dom.js';
import { entriesOn, logAgain, usualFoods } from '../../domain/food-log.js';
import { searchFoods } from '../../domain/food-search.js';
import { favoriteKeys, findFood } from '../../domain/foods.js';
import { formatVolume, glassMl } from '../../domain/water.js';
import { MEALS } from '../../state/model.js';
import { state } from '../../state/store.js';
import { noteButton } from '../../ui/controls.js';
import { render } from '../../ui/router.js';
import { closeSheet, openSheet } from '../../ui/sheet.js';
import { haptics, sounds } from '../../ui/sound.js';
import { mealChoices, wireMealAndTime } from '../../ui/time-picker.js';
import { showToast } from '../../ui/toast.js';
import { undoAdding } from '../../ui/undo.js';
import { openRecipe } from '../recipe/recipe.js';
import { addWater } from '../water/add-water.js';
import { adding } from './adding.js';
import { entriesInWords, sameAsTitle } from './day-before.js';
import { foodRowHtml, rowOfEntry, rowOfFavorite, rowOfFood, wireFoodRows } from './food-rows.js';
import { logNewRecipe } from './new-recipe.js';
import { openNewFavorite } from './new-favorite.js';
import { openOwnFood } from './own-food.js';
import { openQuickCalories } from './quick-calories.js';
import { openScanner } from './scan.js';

/** @typedef {import('../../domain/food-log.js').LogPlace} LogPlace */
/** @typedef {import('../../state/model.js').LogEntry} LogEntry */
/** @typedef {ReturnType<typeof wireFoodRows>} ShowRows shows other rows in a list of foods */

/** How many favorites show above the usual foods. */
const TOP_FAVORITES = 3;

/** A search for drinking water, which has a card of its own. */
const DRINKING_WATER = /^((plain|tap|ice|iced|bottled|drinking|sparkling) )?water$/i;

const NO_FAVORITES =
  '<p class="muted">Foods and meals you have again and again live here. Open a food and tap its star ☆ to keep it here.</p>';
const NO_USUAL_FOODS =
  '<p class="muted">Search for what you had. The foods you eat often will wait here for you.</p>';

/**
 * Opens the sheet.
 * @param {LogPlace} place the day, the meal and the time that food is added to
 * @param {object} [options]
 * @param {boolean} [options.showsOnlyFavorites]
 * @param {string} [options.searchText] what is in the search field
 */
export function openAddFood(place, { showsOnlyFavorites = false, searchText = '' } = {}) {
  adding.place = place;
  adding.searchText = searchText;
  adding.goBack = () =>
    openAddFood(adding.place, { showsOnlyFavorites, searchText: adding.searchText });

  openSheet(
    showsOnlyFavorites ? 'Favorites' : 'Add food',
    `<div class="find"><input id="foodSearch" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" placeholder="Search foods" aria-label="Search foods" value="${escapeHtml(searchText)}"><button type="button" class="btn" id="openScanner">Scan</button></div>
    ${mealChoices('addMeal', place.meal)}
    <div id="foodList"></div>
    <div class="links">
      <button type="button" class="linkbtn" id="openQuickCalories">Quick calories</button>
      <button type="button" class="linkbtn" id="newFood">New food</button>
      <button type="button" class="linkbtn" id="openRecipe">New recipe</button>
      <button type="button" class="linkbtn" id="newFavorite">New favorite</button>
    </div>`,
    { onClose: render, time: { id: 'addMeal', at: place.at } },
  );

  const showRows = wireFoodRows($('#foodList'));
  const lastEntries = lastEntryByFood();
  const input = $('#foodSearch');
  /** Shows what fits the search box: results, only favorites, or the usual foods. */
  const showList = () => {
    adding.searchText = input.value.trim();
    if (adding.searchText) showSearch(showRows, lastEntries);
    else if (showsOnlyFavorites) showFavorites(showRows);
    else showUsual(showRows);
  };
  showList();
  input.addEventListener('input', showList);
  onEnter(input, () => input.blur()); // puts the keyboard away
  wireMealAndTime('addMeal', (meal, at) => {
    const isSameMeal = adding.place.meal === meal;
    adding.place = { ...adding.place, meal, at };
    if (!isSameMeal) showList();
  });

  $('#openScanner').addEventListener('click', () => openScanner());
  $('#openQuickCalories').addEventListener('click', () => openQuickCalories());
  $('#newFood').addEventListener('click', () =>
    openOwnFood({ name: adding.searchText, onCreated: logNewRecipe }),
  );
  $('#openRecipe').addEventListener('click', () => openRecipe({ onCreated: logNewRecipe }));
  $('#newFavorite').addEventListener('click', () => openNewFavorite({ addFood: openAddFood }));
}

/** Each food's last entry, looked up once because the search asks for it with every letter. */
function lastEntryByFood() {
  const lastEntries = new Map();
  for (const entry of state.log) {
    if (entry.key && entry.unit) lastEntries.set(entry.key, entry);
  }
  return lastEntries;
}

/* ---------- the lists ---------- */

/**
 * Shows what a search found, and says so when it is only a guess.
 * @param {ShowRows} showRows
 * @param {Map<string, LogEntry>} lastEntries
 */
function showSearch(showRows, lastEntries) {
  const { searchText, place } = adding;
  const { hits, isNear } = searchFoods(searchText);
  const rows = hits.map(({ key, name }) =>
    rowOfFood(findFood(key), { name, lastEntry: lastEntries.get(key) ?? null }),
  );
  const nearNote = isNear ? '<p class="eyebrow">No exact match. These are close.</p>' : '';
  const nothingFound = `<p class="muted">Nothing called “${escapeHtml(searchText)}”. Try fewer words, or add it as a new food.</p>`;
  const offersWater = state.settings.water && DRINKING_WATER.test(searchText);
  showRows(
    rows,
    (offersWater ? waterNote() : '') +
      (rows.length ? nearNote + rows.map(foodRowHtml).join('') : nothingFound),
  );
  $('#openWater')?.addEventListener('click', () => addWater(place.date, glassMl()));
}

/** The offer to count a glass, for someone who looks for water among the foods. */
const waterNote = () =>
  noteButton(
    'openWater',
    'Drank some water?',
    `Add ${formatVolume(glassMl())} to your water for the day.`,
    '+',
  );

/**
 * Shows every favorite, or how to make one.
 * @param {ShowRows} showRows
 */
function showFavorites(showRows) {
  const rows = favoriteKeys().map(rowOfFavorite);
  showRows(rows, rows.map(foodRowHtml).join('') || NO_FAVORITES);
}

/**
 * The first favorites, then what this person usually has.
 * @param {ShowRows} showRows
 */
function showUsual(showRows) {
  const allFavorites = favoriteKeys();
  const favorites = allFavorites.slice(0, TOP_FAVORITES).map(rowOfFavorite);
  const usual = usualFoods(adding.place.meal)
    .filter(({ key }) => !allFavorites.includes(key))
    .map(rowOfEntry);
  const rows = [...favorites, ...usual];
  const rowsHtml = rows.map(foodRowHtml);

  const allButton =
    allFavorites.length > TOP_FAVORITES
      ? `<button type="button" class="linkbtn" id="showMoreFoods">All ${allFavorites.length}</button>`
      : '';
  const favoritesHtml = favorites.length
    ? `<div class="spread"><p class="eyebrow">Favorites</p>${allButton}</div>` +
      rowsHtml.slice(0, favorites.length).join('') +
      (usual.length ? '<p class="eyebrow">Usual</p>' : '')
    : '';
  const sameMeal = sameMealDayBefore();
  showRows(
    rows,
    (sameMeal.length
      ? noteButton('openDayBefore', sameAsTitle(adding.place.date), entriesInWords(sameMeal), '+')
      : '') +
      favoritesHtml +
      rowsHtml.slice(favorites.length).join('') +
      (rows.length ? '' : NO_USUAL_FOODS),
  );
  $('#showMoreFoods')?.addEventListener('click', () =>
    openAddFood(adding.place, { showsOnlyFavorites: true }),
  );
  $('#openDayBefore')?.addEventListener('click', () => repeatMeal(sameMeal));
}

/** The same meal of the day before, unless something was logged for this meal already. */
function sameMealDayBefore() {
  const { date, meal } = adding.place;
  /**
   * True for an entry of the meal that is being filled.
   * @param {LogEntry} entry
   */
  const isThisMeal = (entry) => entry.meal === meal;
  if (!meal || entriesOn(date).some(isThisMeal)) return [];
  return entriesOn(addDays(date, -1)).filter(isThisMeal);
}

/**
 * Logs a whole meal of the day before again.
 * @param {LogEntry[]} entries
 */
function repeatMeal(entries) {
  const { place } = adding;
  const ids = entries.map((entry) => logAgain(entry, place).id);
  sounds.click();
  haptics.tap();
  closeSheet();
  showToast(`${MEALS[place.meal]} added`, () => undoAdding(ids));
}
