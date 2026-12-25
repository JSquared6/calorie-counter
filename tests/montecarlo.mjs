// Monte Carlo: many simulated people use the real app logic for months. Their true burn, forgetfulness, under-counting,
// water weight and willingness to follow the plan are all random. It checks that targets stay safe and sensible, and
// measures how good the burn estimate is.      node tests/montecarlo.mjs [people=400] [weeks=26] [seed=1]
import fs from 'node:fs'; import { boot } from './harness.js';
const [people = 400, weeks = 26, seed = 1] = process.argv.slice(2).map(Number);
let a = seed | 0; const rnd = () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const norm = (m = 0, s = 1) => m + s * Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()), pick = l => l[Math.floor(rnd() * l.length)], clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v)), pct = (l, p) => { const s = [...l].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : NaN; };
const app = await boot({ hash: '#today' }), w = app.w;
// a clock moved by hand: the app's own today() then walks through the months
let now = new Date(w.eval('new Date().getFullYear()'), 0, 5, 12).getTime(); const RD = w.Date; w.Date = class extends RD { constructor(...x) { x.length ? super(...x) : super(now); } static now() { return now; } };
w.eval(fs.readFileSync(new URL('./monkey.js', import.meta.url), 'utf8')); w.eval('save = () => {}; askPersist = () => {}');
const mc = w.eval(`({ start(p, kg) { S = BLANK(); Object.assign(S.profile, p); putBody(today(), { kg }); const t = planFor(S.profile, trendKg()); if (t) setTarget(t, 'plan'); return t; },
  eat(kcal) { S.log.push({ id: uid(), date: today(), at: '', meal: 'l', name: 'x', key: '', q: 1, unit: '', ug: null, n: [kcal, null, null, null, null, null, null, null] }); }, weigh(kg) { putBody(today(), { kg }); },
  week(accept) { const l = learnBurn(), o = checkinOffer(); if (!o) return { l }; if (accept) takeCheckin(o); S.settings.checkin = today(); return { l, o }; },
  target: () => targetOn(today()), trend: () => trendKg(), low: cm => healthyLow(cm), floor: p => floorKcal(p), check: () => stateFaults() })`);
const bad = [], errAll = [], bias = [], errFirst = [], jumps = [], pace = [], trendErr = []; let offers = 0, reached = 0, under = 0, floored = 0, simDays = 0; const t0 = Date.now();
const fault = (i, d, m) => { if (bad.length < 20) bad.push(`person ${i}, day ${d}: ${m}`); };
for (let i = 0; i < people; i++) {
  const sex = pick(['M', 'F', '']), cm = clamp(norm(sex === 'M' ? 176 : 163, 8), 145, 205), age = Math.round(15 + rnd() * 65), bmi = clamp(norm(28, 5.5), 17, 48), kg0 = bmi * (cm / 100) ** 2, goal = pick(['lose', 'lose', 'lose', 'keep', 'gain']), p = { sex, cm, born: new RD(now).getFullYear() - age, activity: pick(['sit', 'light', 'mod', 'very']), goal, pace: pick([0.25, 0.5, 0.75]), goalKg: null };
  if (rnd() < .6 && goal !== 'keep') { const g = goal === 'lose' ? Math.max(kg0 * (1 - rnd() * .2), 18.5 * (cm / 100) ** 2) : kg0 * (1 + rnd() * .1); if (goal === 'gain' ? g > kg0 : g < kg0) p.goalKg = g; }
  // the truth the app can't see
  const trueSex = sex || pick(['M', 'F']), mult = clamp({ sit: 1.2, light: 1.375, mod: 1.55, very: 1.725 }[p.activity] + norm(-.05, .12), 1.1, 2), body = norm(1, .08), counts = clamp(norm(.9, .08), .6, 1.05), logs = .6 + rnd() * .4, half = rnd() * .08, weighs = pick([1, .5, 2 / 7, 1 / 7]), water = .3 + rnd() * .7, follows = norm(0, 120), wild = 100 + rnd() * 300, accepts = rnd() < .85;
  const tdee = kg => body * mult * (10 * kg + 6.25 * cm - 5 * age + (trueSex === 'M' ? 5 : -161)); let kg = kg0, last = null, first = true; const start = now; mc.start(p, kg0);
  for (let d = 0; d < weeks * 7; d++) {
    simDays++; const t = mc.target(); if (!t || !isFinite(t.kcal)) { fault(i, d, 'no target'); break; }
    if (t.kcal < mc.floor(p)) fault(i, d, `target ${t.kcal} is under the floor`); if (t.kcal > 7000) fault(i, d, `target ${t.kcal}`); if (Math.min(t.p, t.c, t.f) < 0 || Math.abs(t.p * 4 + t.c * 4 + t.f * 9 - t.kcal) > 15) fault(i, d, `grams don't add up: ${JSON.stringify(t)}`);
    const noted = Math.max(600, t.kcal + follows + norm(0, wild)), ate = noted / counts; kg += (ate - tdee(kg)) / 7700;
    if (rnd() < logs) mc.eat(Math.round(rnd() < half ? noted * .3 : noted)); if (rnd() < weighs) mc.weigh(clamp(kg + norm(0, water), 25, 390));
    now += 864e5;
    if (d % 7 === 6) {
      const cur = mc.target(), { l, o } = mc.week(accepts), seen = tdee(kg) * counts;   // what the app can learn: burn in the user's own way of counting
      if (l.ready) { const e = l.est - seen; bias.push(e); errAll.push(Math.abs(e)); if (first) { errFirst.push(Math.abs(e)); first = false; } if (!isFinite(l.est)) fault(i, d, 'burn is not a number'); }
      if (o) { offers++; jumps.push(Math.abs(o.next.kcal - cur.kcal)); const diff = o.l.use - o.next.kcal; if (Math.abs(o.next.kcal - cur.kcal) > 260 && !o.next.safety) fault(i, d, `target jumped ${cur.kcal} → ${o.next.kcal}`); if (diff > 760) fault(i, d, `deficit of ${diff}`); if (diff > 10 && (age < 18 || mc.trend() <= mc.low(cm))) { under++; fault(i, d, `deficit of ${diff} for someone ${age < 18 ? 'under 18' : 'at a low weight'}`); } if (diff < -410 && o.next.kcal > mc.floor(p) && Math.abs(o.next.kcal - cur.kcal) < 240) fault(i, d, `surplus of ${-diff}`); }
      const tr = mc.trend(); trendErr.push(Math.abs(tr - kg)); if (last != null && accepts && goal === 'lose' && !p.goalKg && d > 60 && age >= 18 && tr > mc.low(cm) * 1.05) { if (mc.target().kcal > mc.floor(p) + 50) pace.push((last - tr) / tr * 100 / p.pace); else floored++; } last = tr; if (p.goalKg && Math.abs(tr - p.goalKg) < 1) reached++;
    }
  }
  const f = mc.check(); if (f) fault(i, 'end', f); now = start;
}
const r = v => Math.round(v), out = [`${people} people, ${weeks} weeks, ${simDays.toLocaleString('en-US')} days, seed ${seed}, ${((Date.now() - t0) / 1000).toFixed(0)} s`, `safety faults: ${bad.length}`, `check-ins offered: ${offers}, target change: median ${r(pct(jumps, .5))}, 95th percentile ${r(pct(jumps, .95))}, largest ${r(Math.max(...jumps))} cal`,
  `burn estimate off by: median ${r(pct(errAll, .5))}, 90th percentile ${r(pct(errAll, .9))} cal (first estimate: median ${r(pct(errFirst, .5))}; it leans ${r(bias.reduce((x, y) => x + y, 0) / bias.length)} on average)`, `weight trend off by: median ${pct(trendErr, .5).toFixed(2)}, 95th percentile ${pct(trendErr, .95).toFixed(2)} kg`, `losing plans above the floor: real weekly loss is ${pct(pace, .5).toFixed(2)} of the planned pace (median); ${r(floored / (floored + pace.length) * 100)}% of losing weeks sit at the lowest allowed target`];
console.log(out.join('\n')); bad.forEach(b => console.log('  FAULT ' + b)); const pass = !bad.length && pct(errAll, .5) < 200 && pct(trendErr, .95) < 2 && !app.errors.length; console.log(pass ? 'PASS' : 'FAIL'); process.exit(pass ? 0 : 1);
