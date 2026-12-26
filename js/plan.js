/* The plan: daily targets from the profile, the smoothed weight trend, and what the body really burns,
   worked out from what was eaten and how weight moved. Everything here is an estimate shown for the user to accept. */
'use strict';

/* ---------- units (stored: kg and cm) ---------- */
const LB = 0.45359237, IN = 2.54;
const isUS = () => S.settings.units === 'us';
const wU = () => isUS() ? 'lb' : 'kg', lU = () => isUS() ? 'in' : 'cm';
const toW = kg => kg == null ? null : isUS() ? kg / LB : kg, fromW = v => v == null ? null : isUS() ? v * LB : v;
const toL = cm => cm == null ? null : isUS() ? cm / IN : cm, fromL = v => v == null ? null : isUS() ? v * IN : v;
const fmtW = kg => kg == null ? '—' : `${fmt(toW(kg), 1)} ${wU()}`, fmtL = cm => cm == null ? '—' : `${fmt(toL(cm), 1)} ${lU()}`;
function fmtH(cm) { if (cm == null) return '—'; if (!isUS()) return `${fmt(cm)} cm`; const i = Math.round(cm / IN * 2) / 2; return `${Math.floor(i / 12)}′ ${fmt(i % 12, 1)}″`; }

/* ---------- weight ---------- */
const weighIns = () => S.body.filter(b => b.kg != null).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
// The smoothed line: each weigh-in pulls it part of the way, more after a gap, so one salty dinner barely shows.
function trendLine(list = weighIns(), key = 'kg') {
  let t = null, prev = null;
  return list.map(b => { const v = b[key]; t = t == null ? v : t + (1 - Math.exp(-Math.max(0.5, dayGap(prev, b.date)) / 7)) * (v - t); prev = b.date; return { date: b.date, v, t }; });
}
const trendKg = () => { const l = trendLine(); return l.length ? l[l.length - 1].t : null; };
// Kilograms a day over the last four weeks (a straight line through the weigh-ins), or null until there are
// three of them spread over two weeks.
function weightSlope() {
  const from = addDays(today(), -27), w = weighIns().filter(b => b.date >= from && b.date <= today());
  if (w.length < 3 || dayGap(w[0].date, w[w.length - 1].date) < 14) return null;
  const xs = w.map(b => dayNum(b.date)), mx = xs.reduce((a, b) => a + b) / xs.length, my = w.reduce((a, b) => a + b.kg, 0) / w.length;
  let a = 0, b = 0; w.forEach((p, i) => { a += (xs[i] - mx) * (p.kg - my); b += (xs[i] - mx) ** 2; });
  return b ? a / b : null;
}
function slopeWords(s) {
  if (s == null) return ''; const v = +(toW(s * 7)).toFixed(1);
  return Math.abs(v) < 0.1 ? 'Holding steady' : `${v < 0 ? 'Down' : 'Up'} ${fmt(Math.abs(v), 1)} ${wU()} a week`;
}

/* ---------- targets ---------- */
const STEP = 250;       // the most a weekly check-in moves the burn or the target
const KCAL_KG = 7700;   // energy in a kilogram of body weight, the usual 3,500 kcal per pound
const ACTIVITY = { sit: [1.2, 'Mostly sitting', 'Desk job, little exercise'], light: [1.375, 'Lightly active', 'On your feet some, or 1–3 workouts a week'], mod: [1.55, 'Active', '3–5 workouts a week'], very: [1.725, 'Very active', 'Hard training most days, or a physical job'] };
const GOALS = { lose: ['Lose weight', 'Eat a little less than you burn'], keep: ['Maintain weight', 'Eat about what you burn'], gain: ['Gain weight', 'Eat a little more than you burn'] };
// The lowest target the app will ever suggest: the low end of the usual clinical ranges, and the same floors as FMF.
const floorKcal = p => p.sex === 'F' ? 1200 : 1500;
const ageOf = p => p.born ? new Date().getFullYear() - p.born : null;
const healthyLow = cm => 18.5 * (cm / 100) ** 2;   // kg at the bottom of the healthy BMI range
// Resting burn (Mifflin-St Jeor). Without a sex it uses the midpoint of the two formulas.
const restKcal = (p, kg) => 10 * kg + 6.25 * p.cm - 5 * ageOf(p) + (p.sex === 'M' ? 5 : p.sex === 'F' ? -161 : -78);
// Calories burned a day: the learned number once there is one, else the formula. null when the profile is too empty.
function burnOf(p, kg) { if (p.burn) return p.burn; return kg && p.cm && ageOf(p) ? restKcal(p, kg) * ACTIVITY[p.activity][0] : null; }
// { kcal, p, c, f, burn, why, note } or null.
// near: a check-in's current target, which a new one may only move away from in steps, except when safety asks for more.
function planFor(p, kg, burn = burnOf(p, kg), near = null) {
  if (!burn || !kg) return null;
  let goal = p.goal, note = '', safety = false, reached = false; const young = ageOf(p) != null && ageOf(p) < 18, low = p.cm && kg <= healthyLow(p.cm);
  if (goal !== 'keep' && young) { goal = 'keep'; safety = true; note = 'Under 18, this app only plans for staying steady. A doctor or dietitian can help with more.'; }
  if (goal === 'lose' && low) { goal = 'keep'; safety = true; note = 'You are already at the low end of the healthy range for your height, so this plan keeps you steady.'; }
  if (p.goalKg && ((goal === 'lose' && kg <= p.goalKg) || (goal === 'gain' && kg >= p.goalKg))) { goal = 'keep'; reached = true; note = 'You’ve reached your goal weight, so this plan keeps you there.'; }
  let diff = goal === 'keep' ? 0 : p.pace / 100 * kg * KCAL_KG / 7;
  diff = Math.min(diff, goal === 'lose' ? 750 : 400);
  let kcal = goal === 'lose' ? burn - diff : burn + diff;
  if (near && !safety) kcal = Math.max(near - STEP, Math.min(near + STEP, kcal));
  if ((young || low) && kcal < burn) { kcal = burn; safety = true; }   // the step can't hold these below what they burn, whatever the goal
  if (kcal < floorKcal(p)) { kcal = floorKcal(p); if (!note) note = `Set to ${fmt(floorKcal(p))}, the lowest target this app suggests. Expect a gentler pace.`; }
  kcal = Math.round(kcal / 10) * 10;
  // protein: 1.8 g per kg (FMF's book: 1.6 to 2.2), on a frame-sized weight so it stays sensible at higher weights
  const frame = p.cm ? Math.min(kg, 27 * (p.cm / 100) ** 2) : kg;
  const pr = Math.round(Math.min(1.8 * frame, kcal * 0.35 / 4) / 5) * 5, f = Math.round(kcal * 0.3 / 9), c = Math.max(0, Math.round((kcal - pr * 4 - f * 9) / 4));
  return { kcal, p: pr, c, f, burn: Math.round(burn / 10) * 10, goal, note, safety, reached };
}
// The target that held on a day: the newest one set on or before it, else the first ever set.
function targetOn(d) { let t = null; for (const x of S.targets) if (x.date <= d) t = x; return t || S.targets[0] || null; }
function setTarget(t, by) { const x = { date: today(), kcal: t.kcal, p: t.p, c: t.c, f: t.f, by }; S.targets = [...S.targets.filter(o => o.date !== x.date), x].sort((a, b) => a.date < b.date ? -1 : 1); save(); }

/* ---------- eating ---------- */
// Days with food logged, as { date, kcal, n }. Today is left out unless asked for: it isn't finished.
function eatenDays(from, to) {
  const m = new Map();
  for (const e of S.log) if (e.date >= from && e.date <= to) { let l = m.get(e.date); if (!l) m.set(e.date, l = []); l.push(e.n); }
  return [...m].map(([date, l]) => { const n = sumN(l); return { date, kcal: n[0], n }; }).filter(d => d.kcal > 0).sort((a, b) => a.date < b.date ? -1 : 1);
}
// A day under half of a usual day was probably not finished, so averages and estimates leave it out.
function fullDays(days) { const v = days.map(d => d.kcal).sort((a, b) => a - b), mid = v[Math.floor(v.length / 2)] || 0; return days.filter(d => d.kcal >= mid / 2); }
const avg = l => l.length ? l.reduce((a, b) => a + b, 0) / l.length : null;

// What the body burns: average eaten, corrected by the weight trend, over the last four weeks. It needs 14 full days
// and three weigh-ins across two weeks, and moves from the current number only as far as the data supports.
function learnBurn() {
  const days = fullDays(eatenDays(addDays(today(), -28), addDays(today(), -1))), s = weightSlope(), kg = trendKg(), n = days.length;
  const from = addDays(today(), -27), w = weighIns().filter(b => b.date >= from).length;
  if (n < 14 || s == null) return { ready: false, n, w };
  const eaten = avg(days.map(d => d.kcal)), raw = eaten - s * KCAL_KG, before = burnOf(S.profile, kg), trust = Math.min(1, n / 28);
  const est = Math.round((before ? before + (raw - before) * trust : raw) / 10) * 10;
  if (!(raw >= 1000 && raw <= 6500)) return { ready: false, n, w, odd: true };
  // Old numbers say little about now: a check-in also needs recent days, so a break has to be logged past first.
  const since = k => days.filter(d => d.date >= addDays(today(), -k)).length, seen = weighIns().filter(b => b.date <= today()).at(-1);
  return { ready: true, n, w, eaten, slope: s, est, fresh: since(14) >= 8 && since(7) >= 3 && dayGap(seen.date, today()) <= 10 };
}
// Accepting it. Reaching the goal weight changes the goal itself to staying there; otherwise a little water weight
// would flip the plan between losing and keeping every other week.
function takeCheckin(o) { S.profile.burn = o.l.use; if (o.next.reached) Object.assign(S.profile, { goal: 'keep', goalKg: null }); setTarget(o.next, 'checkin'); }
// The weekly check-in: offered at most every 7 days, only for a real change, and never applied without a tap.
function checkinOffer() {
  const last = S.settings.checkin, cur = targetOn(today()); if (cur && cur.by === 'own') return null;   // their own number stays theirs
  if (last && dayGap(last, today()) < 7) return null;
  const l = learnBurn(); if (!l.ready || !l.fresh) return null;
  // The target moves in steps: one odd fortnight can't swing it by hundreds of calories. The next check-in goes further if it's real.
  const before = burnOf(S.profile, trendKg()); l.use = before ? Math.round(Math.max(before - STEP, Math.min(before + STEP, l.est)) / 10) * 10 : l.est;
  const next = planFor(S.profile, trendKg(), l.use, cur && cur.kcal); if (!next || (cur && Math.abs(next.kcal - cur.kcal) < 50)) return null;
  return { l, next, cur };
}
