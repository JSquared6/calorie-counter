// A clumsy, fast user, shared by the fuzz and soak tests. It runs inside the page: taps whatever is on screen, types good
// values and rubbish into every field, submits half-filled forms and jumps between screens.
(function () {
  // 'NaN' goes only into number fields, so NaN on screen is always a real fault and never someone's food name.
  const TYPED = [
    ...['', ' ', '0', '-5', '1e9', 'NaN', '1,200', '12,5', '0.5', '2', '150', '1990', '70.5'],
    ...['99999999999', '<img src=x onerror=alert(1)>', '"\'&', '🍜🍜', 'egg', 'chicken breast'],
    ...['a'.repeat(400), '../..', '%00', '٣'],
  ];
  const ADDRESSES = [
    ...['#today', '#progress', '#you', '#today/2026-02-30', '#today/2020-01-01'],
    ...['#welcome', '#welcome/1', '#welcome/2', '#welcome/3', '#welcome/4', '#welcome/5'],
    ...['#welcome/99', '#howto', '#howto/3', '#howto/x', '#__proto__', '#constructor'],
    '#%E0%A4%A',
  ];
  const TEXT_FIELDS = 'input:not([type=file]):not([type=checkbox]),textarea,select';
  const BUTTONS = 'button,a[href^="#"],summary,input[type=checkbox]';
  /** These reload the page or download a file. */
  const NEVER_TAPPED =
    '#reloadFiles,#exportData,#saveWarnBackup,#openBackup,#crashReload,#updateNow,#updateRow,input[type=file]';
  const BROKEN_TEXT = /.{0,60}(NaN|Infinity|undefined|\[object).{0,60}/;

  /** How much of what it does is each action. The rest of the time it taps something. */
  const SHARE = { jump: 0.05, type: 0.35, turnRuler: 0.04, submit: 0.06, doubleTap: 0.15 };

  /** Makes an event happen to an element. */
  const send = (element, type) =>
    element.dispatchEvent(new Event(type, { bubbles: true, cancelable: true }));

  /** Uses the app without any plan, and remembers what it did. `skipped` fits the buttons it leaves alone. */
  class Monkey {
    constructor(random, skipped) {
      this.random = random;
      this.skipped = skipped;
      this.done = [];
    }

    /** One of a list, by chance. */
    pick(list) {
      return list[Math.floor(this.random() * list.length)];
    }

    /** One of the elements that fit, by chance, or null. */
    pickElement(root, selector) {
      const found = [...root.querySelectorAll(selector)];
      return found.length ? this.pick(found) : null;
    }

    /** The last things it did, for the report of a fault. */
    get lastActions() {
      return this.done.slice(-8).join(' → ');
    }

    /** Goes to a screen by its address. */
    jump() {
      const address = this.pick(ADDRESSES);
      this.done.push(address);
      location.hash = address;
    }

    /** Something to put in a field: sensible, extreme, empty or hostile. */
    valueFor(field) {
      if (field.tagName === 'SELECT') return this.pick([...field.options]).value;
      if (field.type === 'date') {
        return this.pick([today(), addDays(today(), -30), '', '1999-01-01']);
      }
      const isNumber = /decimal|numeric/.test(field.inputMode);
      return this.pick(TYPED).replace('NaN', isNumber ? 'NaN' : 'Nan');
    }

    /** Types something into a field. */
    type(field) {
      const value = this.valueFor(field);
      this.done.push(`${field.id}=${value.slice(0, 20)}`);
      field.value = value;
      send(field, 'input');
      send(field, 'change');
    }

    /** Drags a ruler somewhere. */
    turnRuler(ruler) {
      this.done.push('turn ' + ruler.id);
      ruler.scrollLeft = Math.floor(this.random() * 3000);
      ruler.dispatchEvent(new Event('scroll'));
    }

    /** Sends a form. */
    submit(form) {
      this.done.push('submit ' + form.id);
      send(form, 'submit');
    }

    /** Taps a button. */
    tap(root) {
      /** True for a button that a person could tap, and that doesn't end the test. */
      const canTap = (button) =>
        !button.disabled &&
        !button.closest('[hidden]') &&
        !button.matches(NEVER_TAPPED) &&
        !button.matches(this.skipped);
      const buttons = [...root.querySelectorAll(BUTTONS)].filter(canTap);
      if (!buttons.length) return;
      const button = this.pick(buttons);
      const name = button.id || button.className || button.textContent;
      this.done.push('tap ' + name.slice(0, 24));
      button.click();
      if (this.random() < SHARE.doubleTap && button.isConnected) button.click();
    }

    /** Does one thing by chance, in the open sheet or else on the page. */
    act() {
      const sheet = document.querySelector('#sheet');
      const root = sheet.open || sheet.hasAttribute('open') ? sheet : document;
      let chance = this.random();
      /** True for one of the actions, each as often as its share says. */
      const isTurnOf = (action) => {
        const isIt = chance < SHARE[action];
        chance -= SHARE[action];
        return isIt;
      };
      if (isTurnOf('jump')) return this.jump();
      const field = isTurnOf('type') && this.pickElement(root, TEXT_FIELDS);
      if (field) return this.type(field);
      const ruler = isTurnOf('turnRuler') && this.pickElement(root, '.ruler');
      if (ruler) return this.turnRuler(ruler);
      const form = isTurnOf('submit') && this.pickElement(root, 'form');
      if (form) return this.submit(form);
      return this.tap(root);
    }

    /** Fails when the app has crashed or shows a broken number. */
    checkScreen() {
      if (document.querySelector('#crashReload')) {
        throw new Error(`crash card after: ${this.lastActions}`);
      }
      const broken = document.querySelector('#view').textContent.match(BROKEN_TEXT);
      if (broken) {
        throw new Error(`bad text on screen: …${broken[0]}… after: ${this.lastActions}`);
      }
    }
  }

  /**
   * Does a number of random things, and throws when a screen breaks.
   * @param {() => number} random
   * @param {number} steps
   * @param {string} [skipped] a selector for what not to tap
   * @returns {string[]} what it did
   */
  window.monkey = (random, steps, skipped = '#none') => {
    const monkey = new Monkey(random, skipped);
    for (let step = 0; step < steps; step++) {
      try {
        monkey.act();
      } catch (error) {
        throw new Error(`${error.message}\n${error.stack}\nafter: ${monkey.lastActions}`, {
          cause: error,
        });
      }
      monkey.checkScreen();
    }
    return monkey.done;
  };

  /** Puts the fields of a record in order, so two records can be compared as text. */
  const sortKeys = (key, value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => (a < b ? -1 : 1)));
  };
  /** A record as text to compare: without the time it was saved, and with its fields in a fixed order. */
  window.recordText = (record) => JSON.stringify({ ...record, _saved: undefined }, sortKeys);

  /**
   * What must always hold: the live record is exactly what a reload would accept, so nothing on screen can be lost or
   * altered by closing the app.
   * @returns {string} where the two differ, or `''`
   */
  window.stateFaults = () => {
    const live = recordText(state);
    const reloaded = recordText(hydrate(JSON.parse(JSON.stringify(state))));
    if (live === reloaded) return '';
    let at = 0;
    while (live[at] === reloaded[at]) at++;
    /** The text around the first difference. */
    const near = (text) => text.slice(Math.max(0, at - 80), at + 60);
    return `a reload would change the data near: ${near(live)}  →  ${near(reloaded)}`;
  };
})();
