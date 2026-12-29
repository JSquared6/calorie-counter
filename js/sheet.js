/* The bottom sheet, the tap-twice delete, and the small charts. */
'use strict';

let route = { name: 'today', args: [] };
const SCREENS = {};   // name → () => html
const AFTER = {};     // name → wiring after render

const sheetEl = () => $('#sheet');
let sheetGone = null;   // runs once when the sheet closes, however it closes
// at: { id, at } puts the time in the header, with its wheels under it. tray: the small floating panel + Log opens.
function sheet(title, body, { onClose, back, at, tray } = {}) {
  const d = sheetEl(), old = $('#sheetBody'), b = old.cloneNode(false); b.inert = false; old.replaceWith(b);   // a fresh body: old handlers go with it
  d.classList.toggle('tray', !!tray); d.setAttribute('aria-label', title);
  b.innerHTML = tray ? body : `<div class="sheet-h">${back ? '<button type="button" class="ic" data-back aria-label="Back">‹</button>' : ''}<h2>${esc(title)}</h2>${at ? timeChip(at.id, at.at) : ''}${at && back ? '' : '<button type="button" class="ic" data-close aria-label="Close">✕</button>'}</div>${at ? timeWheels(at.id) : ''}${body}`;
  paint(b); b.scrollTop = 0; if (onClose !== undefined) sheetGone = onClose;
  $$('[data-close]', b).forEach(x => x.addEventListener('click', closeSheet)); if (back) $('[data-back]', b).addEventListener('click', back);
  if (!$('#undo')) $('#toast').classList.remove('on');   // the last sheet's message would cover this one
  if (!d.open) d.showModal(); return b;
}
const moves = () => matchMedia('(prefers-reduced-motion:no-preference)').matches;
// A closed form must not answer for one on screen with the same field names, or to a wheel still turning. A lifeless picture of it stays while the sheet slides away.
function emptySheet() {
  const b = $('#sheetBody'); if (!moves() || !(window.CSS && CSS.supports('transition-behavior', 'allow-discrete'))) return b.replaceChildren();
  const pic = b.cloneNode(true), at = [b, ...$$('.ruler,.wheel', b)].map(e => [e.scrollTop, e.scrollLeft]); pic.inert = true;
  $$('form', pic).forEach(f => { const d = document.createElement('div'); d.className = f.className; d.append(...f.childNodes); f.replaceWith(d); }); $$('[id]', pic).forEach(e => e.removeAttribute('id'));
  b.replaceWith(pic); [pic, ...$$('.ruler,.wheel', pic)].forEach((e, i) => { [e.scrollTop, e.scrollLeft] = at[i]; }); setTimeout(() => { if (pic.isConnected && !sheetEl().open) pic.replaceChildren(); }, 260);
}
function closeSheet() { const d = sheetEl(); if (d.open) d.close(); }
sheetEl().addEventListener('close', () => { if (!sheetEl().open) emptySheet();
  document.body.append($('#toast')); const f = sheetGone; sheetGone = null; if (f) f(); updSync(); });
// The browser reports the closing a moment later, and only then is the form emptied. Until then a closed sheet answers nothing.
['click', 'submit', 'input', 'change'].forEach(t => sheetEl().addEventListener(t, e => { if (!sheetEl().open) { e.preventDefault(); e.stopImmediatePropagation(); } }, true));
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
// Rows of choices that act like radio buttons, with a highlight that slides between them. Read the value back with segVal().
const seg = (id, opts, cur, label) => `<div class="seg" id="${id}" role="group" aria-label="${esc(label)}" data-n="${opts.length}" data-i="${opts.findIndex(([v]) => String(v) === String(cur))}"><i class="thumb" aria-hidden="true"></i>${opts.map(([v, l]) => `<button type="button" data-v="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
// Presses one choice (or none). The first choice fades in where it is: sliding there from another would look like a change of mind.
function press(el, b) {
  const l = $$('button', el), i = l.indexOf(b); l.forEach(x => x.setAttribute('aria-pressed', x === b)); if (!el.dataset.n) return;
  if (i >= 0) { el.style.setProperty('--i', i); if (el.dataset.i === '-1') void el.offsetWidth; } el.dataset.i = i;
}
function wireSeg(id, fn) { const el = $('#' + id); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; press(el, b); Haptic.tap(); if (fn) fn(b.dataset.v); }); }
const segVal = id => { const b = $(`#${id} [aria-pressed=true]`); return b ? b.dataset.v : ''; };
/* When it was eaten, and which meal it was. The chip shows the time; a tap opens wheels to scroll: the hour, the minutes, and
   AM or PM on phones that use them. Opening them sets nothing: only a turn, or the button under them, does. The meal is the user's to say, and can stay unsaid. For one id: the chip is #idT,
   the wheels #idD, the meals #id. */
const ROW = 48, H12 = (() => { try { return new Intl.DateTimeFormat(undefined, { hour: 'numeric' }).resolvedOptions().hour12 !== false; } catch (e) { return true; } })();
const WHEELS = { h: ['Hour', H12 ? ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'] : Array.from({ length: 24 }, (_, i) => pad(i))], m: ['Minutes', Array.from({ length: 60 }, (_, i) => pad(i))], ...(H12 ? { p: ['AM or PM', ['AM', 'PM']] } : {}) };
const timeChip = (id, at) => `<button type="button" class="at" id="${id}T" data-at="${esc(at)}" aria-expanded="false" aria-controls="${id}D"><span class="vh">Eaten at</span><b>${esc(fmtAt(at) || 'Set a time')}</b></button>`;
const timeWheels = id => `<div class="wheels" id="${id}D" hidden>${Object.entries(WHEELS).map(([k, [name, l]]) => `<div class="wheel" data-w="${k}" tabindex="0" role="spinbutton" aria-label="${name}" aria-valuemin="0" aria-valuemax="${l.length - 1}">${l.map((x, i) => `<span data-i="${i}">${x}</span>`).join('')}</div>`).join('')}<button type="button" class="linkbtn use"></button></div>`;
const mealRow = (id, meal) => seg(id, Object.entries(MEALS), meal, 'Which meal');
function wireWhen(id, fn) {
  const btn = $(`#${id}T`), dial = $(`#${id}D`), wheels = $$('.wheel', dial), tell = () => { if (fn) fn(segVal(id), whenVal(id)); };
  const pos = { h: 0, m: 0, p: 0 }, mark = w => { const k = w.dataset.w; $$('span', w).forEach((x, i) => x.classList.toggle('on', i === pos[k])); w.setAttribute('aria-valuenow', pos[k]); w.setAttribute('aria-valuetext', WHEELS[k][1][pos[k]]); };
  const use = $('.use', dial), name = () => { $('b', btn).textContent = fmtAt(btn.dataset.at) || 'Set a time'; use.textContent = btn.dataset.at ? 'Leave the time blank' : 'Use this time'; };
  const put = at => { if (at === btn.dataset.at) return; btn.dataset.at = at; name(); tell(); }, read = () => put(`${pad(pos.h + (H12 ? pos.p * 12 : 0))}:${pad(pos.m)}`); name();
  use.addEventListener('click', () => { Haptic.tap(); if (!btn.dataset.at) return read(); btn.click(); put(''); btn.focus(); });
  const turn = (w, i) => { const k = w.dataset.w; i = Math.max(0, Math.min(WHEELS[k][1].length - 1, i)); if (i === pos[k]) return; pos[k] = i; mark(w); Haptic.tap(); read(); };
  const spin = (w, i) => { turn(w, i); w.scrollTop = pos[w.dataset.w] * ROW; };
  btn.addEventListener('click', () => {
    dial.hidden = !dial.hidden; btn.setAttribute('aria-expanded', !dial.hidden); Haptic.tap(); if (dial.hidden) return;
    const at = whenVal(id) || atNow(), h = +at.slice(0, 2); Object.assign(pos, H12 ? { h: h % 12, p: h >= 12 ? 1 : 0 } : { h }, { m: +at.slice(3) }); wheels.forEach(w => { mark(w); w.scrollTop = pos[w.dataset.w] * ROW; });
  });
  wheels.forEach(w => {
    w.addEventListener('scroll', () => { if (w.isConnected && !dial.hidden) turn(w, Math.round(w.scrollTop / ROW)); });
    w.addEventListener('click', e => { if (e.target.dataset.i) spin(w, +e.target.dataset.i); });
    w.addEventListener('keydown', e => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); spin(w, pos[w.dataset.w] + by); } });
  });
  // a second tap on the chosen meal clears it
  const el = $('#' + id); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; press(el, b.getAttribute('aria-pressed') === 'true' ? null : b); Haptic.tap(); tell(); });
}
const whenVal = id => { const v = $(`#${id}T`).dataset.at; return isAt(v) ? v : ''; };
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
// Tapped or dragged across, a bar chart tells which bar is meant: see wireBars().
function barChart(vals, { ref, labels = [], name = '' } = {}) {
  const have = vals.filter(v => v != null); if (!have.length) return '';
  const top = Math.max(...have, ref || 0) * 1.08, iw = (CW - CL - CR) / vals.length, w = Math.min(20, iw * 0.62), Y = v => CT + (1 - v / top) * (CH - CT - CB);
  const g = vals.map((v, i) => v == null ? `<circle cx="${(CL + iw * (i + .5)).toFixed(1)}" cy="${CH - CB - 2}" r="1.5" class="raw"/>` : `<rect x="${(CL + iw * (i + .5) - w / 2).toFixed(1)}" y="${Y(v).toFixed(1)}" width="${w.toFixed(1)}" height="${(CH - CB - Y(v)).toFixed(1)}" rx="${(w / 3).toFixed(1)}" class="br" data-bar="${i}"/>`).join('')
    + (ref ? `<line x1="${CL}" x2="${CW - CR}" y1="${Y(ref).toFixed(1)}" y2="${Y(ref).toFixed(1)}" class="ref"/><text x="${CW - CR + 6}" y="${(Y(ref) + 4).toFixed(1)}">${fmt(ref)}</text>` : '');
  return chartBox(g, labels, `${name}: ${have.length} of ${vals.length} with data, average ${fmt(avg(have))}${ref ? `. Dashed line at ${fmt(ref)}` : ''}`);
}
const chartBox = (g, labels, aria) => `<svg class="chart" viewBox="0 0 ${CW} ${CH}" role="img" aria-label="${esc(aria)}">${g}${labels[0] ? `<text x="${CL}" y="${CH - 4}">${esc(labels[0])}</text>` : ''}${labels[1] ? `<text x="${CW - CR}" y="${CH - 4}" text-anchor="end">${esc(labels[1])}</text>` : ''}</svg>`;
// fn(i) runs when a bar is picked: by a tap, a finger drawn across, or the arrow keys. say(i) is its value in words.
function wireBars(el, n, fn, say) {
  let at = -1; const pick = i => { i = Math.max(0, Math.min(n - 1, i)); if (i === at) return; at = i; $$('[data-bar]', el).forEach(b => b.classList.toggle('on', +b.dataset.bar === i)); el.setAttribute('aria-valuenow', i); el.setAttribute('aria-valuetext', say(i)); Haptic.tap(); fn(i); };
  const from = e => { const r = el.getBoundingClientRect(); pick(Math.floor(((e.clientX - r.left) / r.width * CW - CL) / (CW - CL - CR) * n)); };
  Object.entries({ role: 'slider', tabindex: 0, 'aria-valuemin': 0, 'aria-valuemax': n - 1, 'aria-valuenow': n - 1, 'aria-valuetext': say(n - 1) }).forEach(([k, v]) => el.setAttribute(k, v));
  el.addEventListener('click', from); el.addEventListener('pointermove', e => { if (e.buttons || e.pointerType === 'touch') from(e); });
  el.addEventListener('keydown', e => { const by = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (by) { e.preventDefault(); pick(at < 0 ? n - 1 : at + by); } });
}
