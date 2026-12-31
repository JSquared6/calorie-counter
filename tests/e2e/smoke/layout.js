// Looks at every screen and sheet the walk passes through: big enough to tap, readable, and nothing cut off or covered.

const PHONE_SIZE = [390, 844];
/** A small phone, a phone enlarged to 200%, and a phone on its side (two sizes). */
const TIGHT_SIZES = [
  [320, 640],
  [195, 422],
  [844, 390],
  [740, 360],
];

/** Runs inside the page. Finds controls that are too small, a page that is too wide, and text that makes an iPhone zoom. */
function measureScreen() {
  const SMALLEST_TAP = 48;
  const SMALLEST_FIELD_TEXT = 16;
  const sheet = document.querySelector('#sheet');
  const root = sheet.open ? sheet : document.body;
  const isVisible = (element) =>
    element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
  const findVisible = (selector) => [...root.querySelectorAll(selector)].filter(isVisible);

  const controls = findVisible(
    'button,a.note,.tabbar a,select,summary,input:not([type=checkbox]):not([type=file]),label.btn',
  ).filter((control) => !control.matches('.linkbtn'));
  const small = controls.flatMap((control) => {
    const { width, height } = control.getBoundingClientRect();
    if (Math.round(width) >= SMALLEST_TAP && Math.round(height) >= SMALLEST_TAP) return [];
    const name = control.id || control.className || control.tagName;
    return [`${name} ${Math.round(width)}×${Math.round(height)}`];
  });
  const zoomingFields = findVisible('input:not([type=checkbox]):not([type=file]),select').filter(
    (field) => parseFloat(getComputedStyle(field).fontSize) < SMALLEST_FIELD_TEXT,
  );
  const body = document.querySelector('#sheetBody');
  const isWide =
    document.documentElement.scrollWidth > innerWidth ||
    (sheet.open && body.scrollWidth > body.clientWidth);
  return { small, isWide, makesPhoneZoom: zoomingFields.length > 0 };
}

/** Runs inside the page. Finds text outside its box, buttons out of reach, and things that lie over each other. */
function findCutOff() {
  const sheet = document.querySelector('#sheet');
  const root = sheet.open ? sheet : document.body;
  const found = new Set();
  const findAll = (selector) =>
    [...root.querySelectorAll(selector)].filter(
      (element) =>
        element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden',
    );
  const nameOf = (element) =>
    `${element.id || element.className || element.tagName} ${element.textContent.trim().slice(0, 14)}`;
  const range = document.createRange();
  const textBoxes = (element) => {
    range.selectNodeContents(element);
    return [...range.getClientRects()].filter((box) => box.width > 0);
  };
  const overlap = (a, b, slack) =>
    a.left < b.right - 1 &&
    b.left < a.right - 1 &&
    a.top < b.bottom - slack &&
    b.top < a.bottom - slack;

  const boxes = 'button:not(.wheel),.tabbar a,.mac,.btn,.tile,.sum,h1,h2,.f,.rows div';
  for (const element of findAll(boxes)) {
    if (element.closest('#toast,#moment')) continue;
    const box = element.getBoundingClientRect();
    const isOutside = (text) => text.left < box.left - 1.5 || text.right > box.right + 1.5;
    if (textBoxes(element).some(isOutside)) found.add(`spill ${nameOf(element)}`);
  }

  const macros = [...root.querySelectorAll('.mac span,.mac b')].map((element) => {
    range.selectNodeContents(element);
    return range.getBoundingClientRect();
  });
  macros.forEach((box, index) => {
    if (macros.slice(index + 1).some((other) => overlap(box, other, 3))) {
      found.add('macros overlap');
    }
  });

  for (const button of findAll(sheet.open ? '.sheet-h button' : '.tabbar a,#addBtn')) {
    const box = button.getBoundingClientRect();
    const onTop = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const isInside = box.left >= 0 && box.right <= innerWidth + 0.5;
    if (!isInside || !button.contains(onTop)) found.add(`out of reach ${nameOf(button)}`);
  }

  const camera = root.querySelector('.cam:not([hidden])')?.getBoundingClientRect();
  if (camera) {
    const isOnItsSide = innerWidth > innerHeight;
    if (camera.width < 120 || (isOnItsSide && camera.bottom > innerHeight)) {
      found.add('camera cut off');
    }
    for (const element of root.querySelectorAll('#camT,.scan .btn,#camC')) {
      if (overlap(element.getBoundingClientRect(), camera, 1)) {
        found.add(`camera covers ${nameOf(element)}`);
      }
    }
  }

  const body = document.querySelector('#sheetBody');
  if (document.documentElement.scrollWidth > innerWidth) found.add('page is wider');
  if (sheet.open && body.scrollWidth > body.clientWidth) found.add('sheet is wider');
  return [...found];
}

export class LayoutChecks {
  #page;
  #small = [];
  #wide = [];
  #zooming = [];
  #cutOff = [];

  constructor(page) {
    this.#page = page;
  }

  async #setSize([width, height], settleMs) {
    await this.#page.setViewportSize({ width, height });
    await this.#page.waitForTimeout(settleMs);
  }

  /** Looks at what is on screen now, at every size. The name says which screen it is when something is wrong. */
  async look(name) {
    await this.#page.waitForTimeout(260);
    const { small, isWide, makesPhoneZoom } = await this.#page.evaluate(measureScreen);
    this.#small.push(...small.map((control) => `${name}: ${control}`));
    if (isWide) this.#wide.push(name);
    if (makesPhoneZoom) this.#zooming.push(name);

    for (const size of TIGHT_SIZES) {
      await this.#setSize(size, 120);
      const found = await this.#page.evaluate(findCutOff);
      this.#cutOff.push(...found.map((fault) => `${size[0]} ${name}: ${fault}`));
    }
    await this.#setSize(PHONE_SIZE, 60);
  }

  report(check) {
    const some = (faults, count) => faults.slice(0, count).join(' | ');
    check('every control is at least 48×48 px', !this.#small.length, some(this.#small, 8));
    check('nothing is wider than the screen', !this.#wide.length, some(this.#wide));
    check('every text field is 16px+ (no iOS zoom)', !this.#zooming.length, some(this.#zooming));
    check(
      '320 px, 200% enlargement, and sideways: nothing spills, overlaps or slides off',
      !this.#cutOff.length,
      `${this.#cutOff.length}: ${some(this.#cutOff, 30)}`,
    );
  }
}
