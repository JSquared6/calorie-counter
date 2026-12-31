/**
 * Recipes, step 1: paste or type the ingredients.
 * @module screens/recipe/text-sheet
 */
import { $, escapeHtml } from '../../core/dom.js';
import { TEXT_MAX } from '../../core/limits.js';
import { setDraft } from '../../domain/foods.js';
import { askForPersistentStorage } from '../../state/store.js';
import { render } from '../../ui/router.js';
import { isSheetOpen, openSheet } from '../../ui/sheet.js';
import { haptics } from '../../ui/sound.js';
import { showToast } from '../../ui/toast.js';
import { finishUndo } from '../../ui/undo.js';
import { adding } from '../log/adding.js';
import { clearDraft, keepDraft, readRecipeText, recipe, setRecipeText } from './draft.js';

const EXAMPLE = '1 lb ground beef&#10;1 onion&#10;2 cans diced tomatoes&#10;8 oz spaghetti';

/**
 * Opens the sheet to type or paste the ingredients.
 * @param {import('./recipe.js').RecipeSteps} steps
 */
export function openRecipeText(steps) {
  openSheet(
    'New recipe',
    `<form id="recipeForm" class="stack" autocomplete="off">
      <label class="field">Paste or type the ingredients, one on each line. No nutrition facts needed.<textarea id="recipeText" rows="9" maxlength="${TEXT_MAX.recipeText}" autocapitalize="sentences" placeholder="${EXAMPLE}">${escapeHtml(recipe.text)}</textarea></label>
      <button class="btn primary">Work out the calories</button>
    </form>
    <p class="center"><button type="button" class="linkbtn" id="recipeClear"${recipe.text ? '' : ' hidden'}>Start again</button></p>`,
    { back: () => adding.goBack(), onClose: render },
  );
  const textBox = $('#recipeText');
  if (!recipe.text) textBox.focus();

  textBox.addEventListener('input', () => {
    setRecipeText(textBox.value);
    $('#recipeClear').hidden = !textBox.value;
    keepDraft({ isTyping: true });
  });

  $('#recipeClear').addEventListener('click', () => {
    const cleared = clearDraft();
    haptics.tap();
    steps.toText();
    showToast('Cleared', () => {
      setDraft(cleared);
      finishUndo('Put back');
      if (isSheetOpen()) steps.restart();
    });
  });

  $('#recipeForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!readRecipeText(textBox.value)) {
      showToast('Add an ingredient, like 1 lb ground beef');
      return;
    }
    askForPersistentStorage();
    haptics.tap();
    steps.toReview();
  });
}
