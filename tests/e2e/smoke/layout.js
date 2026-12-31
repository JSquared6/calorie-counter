// Looks at every screen and sheet the walk passes through: big enough to tap, readable, and nothing cut off or covered.

const PHONE_SIZE = [390, 844];
const USUAL_TEXT = 16;
/** A small phone, a phone enlarged to 200%, a phone on its side (two sizes), and text at twice the usual size. */
const TIGHT_SIZES = [
  [320, 640],
  [195, 422],
  [844, 390],
  [740, 360],
  [...PHONE_SIZE, 2 * USUAL_TEXT],
];

/** Runs inside the page. Finds controls that are too small, a page that is too wide, and text that makes an iPhone zoom. */
function measureScreen() {
  const SMALLEST_TAP = 48;
  const SMALLEST_FIELD_TEXT = 16;
  const sheet = document.querySelector('#sheet');
  const popup = document.querySelector('#updatePopup');
  const root = popup.open ? popup : sheet.open ? sheet : document.body;
  /** True for an element that a person can see. */
  const isVisible = (element) =>
    element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
  /** The visible elements that fit a selector, in the open sheet or else the page. */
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

/** Runs inside the page. Finds text outside its box, buttons out of reach, and things that lie over each other.
    A page too wide for a phone makes it zoom out, and innerWidth grows with it: so the real width is passed in. */
function findCutOff(screenWidth) {
  const sheet = document.querySelector('#sheet');
  const popup = document.querySelector('#updatePopup');
  const root = popup.open ? popup : sheet.open ? sheet : document.body;
  const found = new Set();
  /** The visible elements that fit a selector, in the open sheet or else the page. */
  const findAll = (selector) =>
    [...root.querySelectorAll(selector)].filter(
      (element) =>
        element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden',
    );
  /** How a report names an element: its id, class or tag, and the start of its text. */
  const nameOf = (element) =>
    `${element.id || element.className || element.tagName} ${element.textContent.trim().slice(0, 14)}`;
  const range = document.createRange();
  /** The box around each line of an element's text. */
  const textBoxes = (element) => {
    range.selectNodeContents(element);
    return [...range.getClientRects()].filter((box) => box.width > 0);
  };
  /** True when two boxes cover each other by more than the slack. */
  const overlap = (a, b, slack) =>
    a.left < b.right - 1 &&
    b.left < a.right - 1 &&
    a.top < b.bottom - slack &&
    b.top < a.bottom - slack;

  const boxes = 'button:not(.wheel),.tabbar a,.macro,.btn,.tile,.sum,h1,h2,.field,.rows div';
  for (const element of findAll(boxes)) {
    if (element.closest('#toast,#moment')) continue;
    const box = element.getBoundingClientRect();
    /** True for text that sticks out of the box around it. */
    const isOutside = (text) => text.left < box.left - 1.5 || text.right > box.right + 1.5;
    if (textBoxes(element).some(isOutside)) found.add(`spill ${nameOf(element)}`);
  }

  const macros = [...root.querySelectorAll('.macro span,.macro b')].map((element) => {
    range.selectNodeContents(element);
    return range.getBoundingClientRect();
  });
  macros.forEach((box, index) => {
    if (macros.slice(index + 1).some((other) => overlap(box, other, 3))) {
      found.add('macros overlap');
    }
  });

  for (const button of findAll(
    popup.open ? 'button' : sheet.open ? '.sheet-heading button' : '.tabbar a,#logButton',
  )) {
    const box = button.getBoundingClientRect();
    const onTop = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
    const isInside = box.left >= 0 && box.right <= innerWidth + 0.5;
    if (!isInside || !button.contains(onTop)) found.add(`out of reach ${nameOf(button)}`);
  }

  const camera = root.querySelector('.camera:not([hidden])')?.getBoundingClientRect();
  if (camera) {
    const isOnItsSide = innerWidth > innerHeight;
    if (camera.width < 120 || (isOnItsSide && camera.bottom > innerHeight)) {
      found.add('camera cut off');
    }
    for (const element of root.querySelectorAll('#cameraText,.scan .btn,#codeField')) {
      if (overlap(element.getBoundingClientRect(), camera, 1)) {
        found.add(`camera covers ${nameOf(element)}`);
      }
    }
  }

  const body = document.querySelector('#sheetBody');
  if (Math.max(innerWidth, document.documentElement.scrollWidth) > screenWidth) {
    found.add('page is wider');
  }
  if (sheet.open && body.scrollWidth > body.clientWidth) found.add('sheet is wider');
  return [...found];
}

/** Collects the layout faults of every screen that is looked at, and reports them together at the end. */
export class LayoutChecks {
  #page;
  #browserSettings;
  #small = [];
  #wide = [];
  #zooming = [];
  #cutOff = [];

  constructor(page) {
    this.#page = page;
  }

  /** Sets the default text size, in px, as a person does in the browser's settings. */
  async setTextSize(size) {
    this.#browserSettings ??= await this.#page.context().newCDPSession(this.#page);
    const fontSizes = { standard: size, fixed: size };
    await this.#browserSettings.send('Page.setFontSizes', { fontSizes });
    await this.#page.evaluate(() => dispatchEvent(new Event('resize')));
  }

  /** Gives the page a screen size and a text size, and waits until it has settled. */
  async #setSize([width, height, textSize = USUAL_TEXT], settleMs) {
    await this.#page.setViewportSize({ width, height });
    await this.setTextSize(textSize);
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
      const found = await this.#page.evaluate(findCutOff, size[0]);
      const where = `${size[0]}${size[2] ? ' large text' : ''} ${name}`;
      this.#cutOff.push(...found.map((fault) => `${where}: ${fault}`));
    }
    await this.#setSize(PHONE_SIZE, 60);
  }

  /** Larger text in the browser's settings has to make the app's text larger too. */
  async checkTextSize(check) {
    /** The size of the text in three places. */
    const measure = () =>
      this.#page.evaluate(() =>
        ['body', 'h1', '.hero small'].map((selector) =>
          parseFloat(getComputedStyle(document.querySelector(selector)).fontSize),
        ),
      );
    const usual = await measure();
    await this.setTextSize(1.5 * USUAL_TEXT);
    const large = await measure();
    await this.setTextSize(USUAL_TEXT);
    const follows = large.every((size, index) => Math.abs(size / usual[index] - 1.5) < 0.01);
    check('text follows the size set in the browser', follows, `${usual} became ${large}`);
  }

  /** Turns everything that was found on the way into checks. */
  report(check) {
    /** The first few faults, on one line. */
    const some = (faults, count) => faults.slice(0, count).join(' | ');
    check('every control is at least 48×48 px', !this.#small.length, some(this.#small, 8));
    check('nothing is wider than the screen', !this.#wide.length, some(this.#wide));
    check('every text field is 16px+ (no iOS zoom)', !this.#zooming.length, some(this.#zooming));
    check(
      '320 px, 200% enlargement, text at 200%, and sideways: nothing spills, overlaps or slides off',
      !this.#cutOff.length,
      `${this.#cutOff.length}: ${some(this.#cutOff, 30)}`,
    );
  }
}
