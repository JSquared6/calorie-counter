// The welcome page's two samples to play with: the dinner dial and the ruler. Nothing is saved, and nothing here touches the
// app's data. The page stands alone, so it doesn't use the app's code either.
'use strict';

const $ = (id) => document.getElementById(id);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const wholeNumber = (value) => Math.round(value).toLocaleString('en-US');
const percentOf = (value, target) => Math.min(100, (value / target) * 100);

// Every list of four numbers here is calories, then grams of protein, carbs and fat. They are the app's own numbers.
const TARGETS = [2100, 140, 220, 70];

/* ---------- the dinner dial ---------- */

/** What was eaten before dinner, the same as on the app's sample day. */
const EATEN_SO_FAR = [719, 50, 111, 9];

/** One for each button, in the order of the buttons on the page. */
const DINNER_FOODS = [
  [233, 25, 0, 14],
  [308, 15, 48, 7],
  [568, 24, 44, 33],
  [259, 18, 26, 10],
  [95, 1, 25, 0],
  [265, 4, 32, 14],
];

/** Indexes in DINNER_FOODS. */
const chosenFoods = new Set();

function showDial() {
  const totals = EATEN_SO_FAR.map((eaten, index) =>
    [...chosenFoods].reduce((sum, food) => sum + DINNER_FOODS[food][index], eaten),
  );
  const left = TARGETS[0] - totals[0];
  $('arc').style.strokeDasharray = `${percentOf(totals[0], TARGETS[0])} 200`;
  $('left').textContent = wholeNumber(Math.abs(left));
  $('words').textContent = left < 0 ? 'calories over 2,100' : 'calories left of 2,100';
  [...$('macs').children].forEach((bar, index) => {
    const grams = totals[index + 1];
    bar.querySelector('b').textContent = grams;
    bar.querySelector('s').style.width = `${percentOf(grams, TARGETS[index + 1])}%`;
  });
}

$('foods').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const food = Number(button.dataset.i);
  if (!chosenFoods.delete(food)) chosenFoods.add(food);
  button.setAttribute('aria-pressed', chosenFoods.has(food));
  showDial();
});
showDial();

/* ---------- the ruler: quarter cups, moved by scrolling, a click, an arrow key or a mouse drag ---------- */

const ruler = $('ruler');
/** One cup of the sample food. */
const ONE_CUP = [166, 5.9, 28.1, 3.5];
const STEPS_PER_CUP = 4;
const LAST_STEP = 15; // step 0 is a quarter cup, so this is 4 cups
const FIRST_SHOWN_STEP = 3; // 1 cup
const STEP_WIDTH = 20; // px, the width of `.ruler i` in welcome.css
const DRAG_STARTS_AT = 3; // px

/** How many steps a key moves. Home and End go past the end, and stop there. */
const KEY_STEPS = {
  ArrowLeft: -1,
  ArrowDown: -1,
  ArrowRight: 1,
  ArrowUp: 1,
  PageDown: -STEPS_PER_CUP,
  PageUp: STEPS_PER_CUP,
  Home: -LAST_STEP,
  End: LAST_STEP,
};

let currentStep = -1;

const cupsAt = (step) => (step + 1) / STEPS_PER_CUP;
const stepAtScroll = () => Math.round(ruler.scrollLeft / STEP_WIDTH);

function drawTicks() {
  for (let step = 0; step <= LAST_STEP; step++) {
    const tick = ruler.appendChild(document.createElement('i'));
    const cups = cupsAt(step);
    if (!Number.isInteger(cups)) continue;
    tick.className = 'M';
    tick.appendChild(document.createElement('b')).textContent = cups;
  }
}

function showAmount(wantedStep) {
  const step = clamp(wantedStep, 0, LAST_STEP);
  if (step === currentStep) return;
  currentStep = step;
  const cups = cupsAt(step);
  const unit = cups > 1 ? 'cups' : 'cup';
  const amounts = ONE_CUP.map((amount) => amount * cups);
  $('q').textContent = cups;
  $('unit').textContent = unit;
  ruler.setAttribute('aria-valuenow', cups);
  ruler.setAttribute('aria-valuetext', `${cups} ${unit}, ${wholeNumber(amounts[0])} calories`);
  [...$('nut').children].forEach((row, index) => {
    const isCalories = index === 0;
    row.querySelector('b').textContent = wholeNumber(amounts[index]) + (isCalories ? '' : ' g');
    if (isCalories) return;
    row.querySelector('s').style.width = `${percentOf(amounts[index], TARGETS[index])}%`;
  });
}

function goToStep(step) {
  showAmount(step);
  ruler.scrollLeft = clamp(step, 0, LAST_STEP) * STEP_WIDTH;
}

ruler.addEventListener('scroll', () => showAmount(stepAtScroll()));
ruler.addEventListener('keydown', (event) => {
  const steps = KEY_STEPS[event.key];
  if (!steps) return;
  event.preventDefault();
  goToStep(currentStep + steps);
});

/** Where a mouse drag began: `{ x, scrollLeft }`. Fingers scroll the ruler by themselves. */
let dragStart = null;
let hasDragged = false;

function endDrag() {
  if (!dragStart) return;
  dragStart = null;
  if (!hasDragged) return;
  ruler.style.scrollSnapType = '';
  goToStep(stepAtScroll());
}

ruler.addEventListener('pointerdown', (event) => {
  if (event.pointerType !== 'mouse') return;
  dragStart = { x: event.clientX, scrollLeft: ruler.scrollLeft };
  hasDragged = false;
});

addEventListener('pointermove', (event) => {
  if (!dragStart) return;
  const isButtonDown = event.buttons & 1;
  if (!isButtonDown) {
    endDrag(); // let go outside the window
    return;
  }
  const distance = event.clientX - dragStart.x;
  if (Math.abs(distance) > DRAG_STARTS_AT) {
    hasDragged = true;
    ruler.style.scrollSnapType = 'none';
  }
  if (hasDragged) ruler.scrollLeft = dragStart.scrollLeft - distance;
});
addEventListener('pointerup', endDrag);
addEventListener('pointercancel', endDrag);

ruler.addEventListener('click', (event) => {
  if (hasDragged) {
    hasDragged = false; // the end of a drag, not a tap
    return;
  }
  const { left, width } = ruler.getBoundingClientRect();
  const distance = event.clientX - left - width / 2;
  goToStep(currentStep + Math.round(distance / STEP_WIDTH));
});

drawTicks();
goToStep(FIRST_SHOWN_STEP);
