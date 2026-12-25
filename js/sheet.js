/* The bottom sheet, the tap-twice delete, and the small charts. */
'use strict';

let route = { name: 'today', args: [] };
const SCREENS = {};   // name → () => html
const AFTER = {};     // name → wiring after render

const sheetEl = () => $('#sheet');
let sheetGone = null;   // runs once when the sheet closes, however it closes
function sheet(title, body, { onClose, back } = {}) {
  const d = sheetEl(), old = $('#sheetBody'), b = old.cloneNode(false); old.replaceWith(b);   // a fresh body: old handlers go with it
  b.innerHTML = `<div class="sheet-h">${back ? '<button type="button" class="ic" data-back aria-label="Back">‹</button>' : ''}<h2>${esc(title)}</h2><button type="button" class="ic" data-close aria-label="Close">✕</button></div>${body}`;
  paint(b); b.scrollTop = 0; if (onClose !== undefined) sheetGone = onClose;
  $('[data-close]', b).addEventListener('click', closeSheet); if (back) $('[data-back]', b).addEventListener('click', back);
  if (!d.open) d.showModal(); return b;
}
function closeSheet() { const d = sheetEl(); if (d.open) d.close(); }
sheetEl().addEventListener('close', () => { if (!sheetEl().open) $('#sheetBody').replaceChildren();   // a closed form must not answer for one on screen with the same field names
  document.body.append($('#toast')); const f = sheetGone; sheetGone = null; if (f) f(); updSync(); });
sheetEl().addEventListener('click', e => { if (e.target === sheetEl()) closeSheet(); });   // a tap outside
// Drag the sheet's top edge down to close it.
(() => {
  const d = sheetEl(); let y0 = null, dy = 0;
  d.addEventListener('pointerdown', e => { if (e.target.closest('.sheet-h') && !e.target.closest('button')) { y0 = e.clientY; dy = 0; try { d.setPointerCapture(e.pointerId); } catch (x) { } } });
  d.addEventListener('pointermove', e => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); d.style.transform = `translateY(${dy}px)`; });
  const end = () => { if (y0 == null) return; y0 = null; d.style.transform = ''; if (dy > 90) closeSheet(); };
  d.addEventListener('pointerup', end); d.addEventListener('pointercancel', end);
})();
function confirmTap(btn, label, fn) {
  if (btn.dataset.armed) return fn();
  const was = btn.textContent; btn.dataset.armed = '1'; btn.textContent = label;
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = was; } }, 3000);
}
// Rows of choices that act like radio buttons. Read the value back with segVal().
const seg = (id, opts, cur, label) => `<div class="seg" id="${id}" role="group" aria-label="${esc(label)}">${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
function wireSeg(id, fn) { const el = $('#' + id); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; $$('button', el).forEach(x => x.setAttribute('aria-pressed', x === b)); Haptic.tap(); if (fn) fn(b.dataset.v); }); }
const segVal = id => { const b = $(`#${id} [aria-pressed=true]`); return b ? b.dataset.v : ''; };
const field = (id, label, val, mode = 'decimal', extra = '') => `<label class="f">${label}<input id="${id}" type="text" inputmode="${mode}" autocomplete="off" value="${esc(val ?? '')}" ${extra}></label>`;

/* ---------- charts: plain SVG, one quiet line or a row of soft bars ---------- */
const CW = 320, CH = 150, CL = 6, CR = 38, CT = 12, CB = 22;
// pts: [{ x: 0..1, v, raw }], ref: a dashed line. Missing days are gaps the line crosses, never zeros.
function lineChart(pts, { ref, dp = 0, labels = [], name = '' } = {}) {
  const vs = pts.flatMap(p => [p.v, p.raw]).filter(v => v != null); if (!vs.length) return '';
  let lo = Math.min(...vs), hi = Math.max(...vs); const near = ref != null && ref > lo - (hi - lo + 3) * 1.5 && ref < hi + (hi - lo + 3) * 1.5;
  if (near) { lo = Math.min(lo, ref); hi = Math.max(hi, ref); }
  const pd = (hi - lo) * 0.12 || 1; lo -= pd; hi += pd;
  const X = x => CL + x * (CW - CL - CR), Y = v => CT + (1 - (v - lo) / (hi - lo)) * (CH - CT - CB), last = pts[pts.length - 1];
  const g = [lo + pd, hi - pd].map(v => `<text x="${CW - CR + 6}" y="${(Y(v) + 4).toFixed(1)}">${fmt(v, dp)}</text>`).join('')
    + (near ? `<line x1="${CL}" x2="${CW - CR}" y1="${Y(ref).toFixed(1)}" y2="${Y(ref).toFixed(1)}" class="ref"/>` : '')
    + pts.map(p => p.raw == null ? '' : `<circle cx="${X(p.x).toFixed(1)}" cy="${Y(p.raw).toFixed(1)}" r="2" class="raw"/>`).join('')
    + (pts.length > 1 ? `<path d="${pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.v).toFixed(1)}`).join('')}" class="ln"/>` : '') + `<circle cx="${X(last.x).toFixed(1)}" cy="${Y(last.v).toFixed(1)}" r="4" class="pt"/>`;
  return chartBox(g, labels, `${name}: ${pts.length} points, latest ${fmt(last.v, dp)}${near ? `. Dashed line at ${fmt(ref, dp)}` : ''}`);
}
function barChart(vals, { ref, labels = [], name = '' } = {}) {
  const have = vals.filter(v => v != null); if (!have.length) return '';
  const top = Math.max(...have, ref || 0) * 1.08, iw = (CW - CL - CR) / vals.length, w = Math.min(20, iw * 0.62), Y = v => CT + (1 - v / top) * (CH - CT - CB);
  const g = vals.map((v, i) => v == null ? `<circle cx="${(CL + iw * (i + .5)).toFixed(1)}" cy="${CH - CB - 2}" r="1.5" class="raw"/>` : `<rect x="${(CL + iw * (i + .5) - w / 2).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${w.toFixed(1)}" height="${(CH - CB - Y(v)).toFixed(1)}" rx="${(w / 3).toFixed(1)}" class="br"/>`).join('')
    + (ref ? `<line x1="${CL}" x2="${CW - CR}" y1="${Y(ref).toFixed(1)}" y2="${Y(ref).toFixed(1)}" class="ref"/><text x="${CW - CR + 6}" y="${(Y(ref) + 4).toFixed(1)}">${fmt(ref)}</text>` : '');
  return chartBox(g, labels, `${name}: ${have.length} of ${vals.length} with data, average ${fmt(avg(have))}${ref ? `. Dashed line at ${fmt(ref)}` : ''}`);
}
const chartBox = (g, labels, aria) => `<svg class="chart" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${esc(aria)}">${g}${labels[0] ? `<text x="${CL}" y="${CH - 4}">${esc(labels[0])}</text>` : ''}${labels[1] ? `<text x="${CW - CR}" y="${CH - 4}" text-anchor="end">${esc(labels[1])}</text>` : ''}</svg>`;
