// How the app looks to people who need less motion, or more contrast.

/** For people who asked their phone for less motion, the big moments stand still. */
export async function checkReducedMotion({ page, check }) {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const isStill = await page.evaluate(() => {
    showMoment('x', 'y');
    const moment = $('#moment');
    const style = getComputedStyle(moment);
    const isMoving = [style, getComputedStyle(moment.querySelector('path'))].some(
      ({ animationName }) => animationName !== 'none',
    );
    return !isMoving && Number(style.opacity) === 1 && moment.getClientRects().length > 0;
  });
  check('reduced motion: the moment shows and stays still', isStill);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
}

/**
 * Runs inside the page. Finds text that is too pale against what is really behind it, by the WCAG AA rule.
 * https://www.w3.org/TR/WCAG21/#contrast-minimum
 */
function findPaleText() {
  const LOWEST_CONTRAST = 4.5;
  /** The numbers in a CSS colour: red, green, blue, and how solid it is when that is given. */
  const channelsOf = (color) => (color.match(/[\d.]+/g) || []).map(Number);
  /** A colour channel as an amount of light (the sRGB formula in WCAG). */
  const linear = (channel) => {
    const share = channel / 255;
    return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  /** How bright a colour is to the eye, from 0 to 1 (WCAG). */
  const luminance = ([red, green, blue]) =>
    0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  /** The first solid colour behind an element. */
  const backgroundOf = (element) => {
    for (let behind = element; behind; behind = behind.parentElement) {
      const color = channelsOf(getComputedStyle(behind).backgroundColor);
      if (color.length === 3 || color[3] > 0.7) return color;
    }
    return [255, 255, 255];
  };
  /** True when some text stands in the element itself, not only in one inside it. */
  const hasOwnText = (element) =>
    [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.data.trim());
  /** True for text that people have to be able to read. Drawings and switched-off buttons are left out. */
  const isRead = (element) =>
    element.getClientRects().length > 0 &&
    hasOwnText(element) &&
    !element.disabled &&
    !element.closest('svg,#toast,option');

  return [...document.querySelectorAll('body *')].filter(isRead).flatMap((element) => {
    const text = luminance(channelsOf(getComputedStyle(element).color));
    const behind = luminance(backgroundOf(element));
    const contrast = (Math.max(text, behind) + 0.05) / (Math.min(text, behind) + 0.05);
    if (contrast >= LOWEST_CONTRAST) return [];
    return [`${element.textContent.trim().slice(0, 20)} ${contrast.toFixed(2)}`];
  });
}

/** Measures the contrast of all text, on every screen, in light and dark. */
export async function checkContrast({ page, check }) {
  for (const theme of ['light', 'dark']) {
    const pale = [];
    for (const address of ['#today', '#progress', '#you']) {
      await page.evaluate(
        ([newTheme, hash]) => {
          state.settings.theme = newTheme;
          applyTheme();
          location.hash = hash;
          render();
        },
        [theme, address],
      );
      await page.waitForTimeout(350);
      pale.push(...(await page.evaluate(findPaleText)));
    }
    check(
      `${theme}: all text meets AA contrast (4.5:1)`,
      !pale.length,
      pale.slice(0, 5).join(' | '),
    );
  }
}
