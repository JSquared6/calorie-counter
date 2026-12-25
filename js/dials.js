/* Dials: the calorie arc, the small macro rings, and the ruler you drag to set an amount. */
'use strict';

// Both are drawn with pathLength 100, so a percentage is the length of the line. paint() sets it from data-dash.
const arcSvg = pct => `<svg class="arc" viewBox="0 0 280 146" aria-hidden="true"><path d="M10 140a130 130 0 0 1 260 0"/><path class="v" pathLength="100" data-dash="${pct}" d="M10 140a130 130 0 0 1 260 0"/></svg>`;
const ringSvg = pct => `<svg class="ring" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11"/><circle class="v" pathLength="100" data-dash="${pct}" cx="14" cy="14" r="11"/></svg>`;

/* The ruler: a row of ticks that scrolls sideways and stops on one. The number it sets lives in a text field, so typing
   always works too. Moving the field moves the ruler; only the user's own drag, tap or arrow key changes the number, so
   a typed 0.33 stays 0.33. TICK is the width of one tick in styles.css. */
const TICK = 12, ruler = (id, label) => `<div class="ruler" id="${id}" role="slider" tabindex="0" aria-label="${esc(label)}"></div>`;
// scale({ lo, hi, step, major, unit }): what the ticks stand for, with a number at every major-th step. to(v): move there.
function wireRuler(id, fn) {
  const el = $('#' + id); let s = null, pos = 0, n = 0;
  const val = i => r2((s.k + i) * s.step), near = v => Math.max(0, Math.min(n, Math.round(v / s.step) - s.k));
  const mark = v => { el.setAttribute('aria-valuenow', v); el.setAttribute('aria-valuetext', `${fmt(v, 2)} ${s.unit || ''}`.trim()); };
  const turn = i => { if (!s || i === pos || i < 0 || i > n) return; pos = i; mark(val(i)); Haptic.tap(); fn(val(i)); };
  const jump = i => { turn(Math.max(0, Math.min(n, i))); el.scrollLeft = pos * TICK; };
  el.addEventListener('scroll', () => { if (el.isConnected && s) turn(Math.max(0, Math.min(n, Math.round(el.scrollLeft / TICK)))); });
  el.addEventListener('click', e => { const t = e.target.closest('[data-i]'); if (t) jump(+t.dataset.i); });
  el.addEventListener('keydown', e => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1, PageDown: -s.major, PageUp: s.major }[e.key]; if (by) { e.preventDefault(); jump(pos + by); } });
  return {
    scale(x) {
      s = { ...x, k: Math.round(x.lo / x.step) }; n = Math.round((x.hi - x.lo) / x.step); pos = 0;
      el.innerHTML = Array.from({ length: n + 1 }, (_, i) => `<i data-i="${i}"${(s.k + i) % s.major ? '' : ` class="M"><b>${fmt(val(i), 2)}</b`}></i>`).join('');
      el.setAttribute('aria-valuemin', val(0)); el.setAttribute('aria-valuemax', val(n)); mark(val(0));
    },
    to(v) { if (!s || !(v >= 0)) return; pos = near(v); mark(v); el.scrollLeft = pos * TICK; },
    has: v => !!s && v >= val(0) && v <= val(n),
  };
}
