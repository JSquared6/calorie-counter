/**
 * Reading and writing the page.
 * @module core/dom
 */
import { clamp } from './numbers.js';

/**
 * @typedef {{
 *   addEventListener(type: string, handler: (event: any) => void, options?: any): void,
 *   setAttribute(name: string, value: any): void,
 *   cloneNode(deep?: boolean): any,
 *   style: any,
 * } & HTMLInputElement & { [name: string]: any }} PageElement
 * An element found by a selector. Only the selector knows whether it is a field, a form or a video, so the type allows
 * what any of them has.
 */

/**
 * The first element that matches a selector.
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {PageElement}
 */
export const $ = (selector, root = document) => root.querySelector(selector);

/**
 * Every element that matches a selector, as an array.
 * @param {string} selector
 * @param {ParentNode} [root]
 * @returns {PageElement[]}
 */
export const $$ = (selector, root = document) =>
  /** @type {PageElement[]} */ ([...root.querySelectorAll(selector)]);

/** @type {Record<string, string>} */
const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

/**
 * Text made safe to put inside HTML. Everything from saved or imported data goes through here before it touches
 * `innerHTML`: a backup file is untrusted input.
 * @param {unknown} text
 */
export const escapeHtml = (text) =>
  String(text ?? '').replace(/[&<>"']/g, (character) => HTML_ENTITIES[character]);

const HEX_COLOUR = /^#[0-9a-f]{3,8}$/i;
const DASH_GAP = 200; // longer than any line drawn with pathLength 100, so the rest of the line stays empty

/**
 * Applies the styling that has to be worked out. The security policy blocks `style=""`, so HTML carries the value in a
 * data attribute and this sets it from script:
 *
 * - `data-dash="40"` draws 40% of a line that has pathLength 100
 * - `data-n`, `data-i` on `.seg` give a row of choices its size and the place of its highlight
 * - `data-c="#aabbcc"` sets a colour (hex only)
 * @param {ParentNode} [root]
 */
export function applyDataStyles(root = document) {
  for (const line of $$('[data-dash]', root)) {
    const percent = clamp(Number(line.dataset.dash) || 0, 0, 100);
    line.style.strokeDasharray = `${percent} ${DASH_GAP}`;
    line.style.opacity = percent ? 1 : 0;
  }
  for (const row of $$('.seg[data-n]', root)) {
    row.style.setProperty('--n', row.dataset.n);
    row.style.setProperty('--i', Math.max(0, Number(row.dataset.i)));
  }
  for (const element of $$('[data-c]', root)) {
    if (HEX_COLOUR.test(element.dataset.c)) element.style.setProperty('--c', element.dataset.c);
  }
}

/**
 * Runs `handler` when Enter is pressed in a field, instead of submitting its form.
 * @param {HTMLElement} field
 * @param {(event: KeyboardEvent) => void} handler
 */
export function onEnter(field, handler) {
  field.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    handler(event);
  });
}

/** True unless the person asked their device for less movement. */
export const allowsMotion = () => matchMedia('(prefers-reduced-motion:no-preference)').matches;
