/* First run: up to five short steps, all skippable. Each saves as it goes, so leaving half-way loses nothing. */
'use strict';

// 1 the goal, 2 about you, 3 pace and goal weight (not for maintaining), 4 measurements, 5 the target.
const STEPS = 5;
const stepsNow = () => S.profile.goalSet && S.profile.goal === 'keep' ? [1, 2, 4, 5] : [1, 2, 3, 4, 5];
SCREENS.welcome = () => {
  const s = Math.max(0, Math.min(STEPS, +route.args[0] || 0));
  const all = stepsNow(), at = all.filter(x => x <= s).length, dots = s ? `<div class="dots" role="img" aria-label="Step ${at} of ${all.length}">${all.map((_, i) => `<i class="${i < at ? 'on' : ''}"></i>`).join('')}</div>` : '';
  const wrap = (title, sub, body, btn, skip) => `<form id="wForm" class="welcome stack" autocomplete="off">${dots}<h1 class="title">${title}</h1><p class="muted">${sub}</p>${body}<div class="wfoot"><button class="btn primary">${btn}</button><button type="button" class="linkbtn" id="wSkip">${skip}</button></div></form>`;
  if (s === 0) return wrap('Hello there', 'A quiet place to keep track of what you eat. No account, no ads, and your log stays on your phone.', `<div class="f"><span>I measure in</span>${seg('wUnits', [['us', 'Pounds, inches'], ['metric', 'Kilos, cm']], S.settings.units, 'Units')}</div>`, 'Get started', 'Skip setup');
  if (s === 1) return wrap(ASK, 'Your daily target is built on this. You can change it any time.', goalPick(), 'Next', 'Skip setup');
  if (s === 2) return wrap('About you', 'This gives a first estimate of what your body burns in a day.', aboutForm(true), 'Next', 'Skip setup');
  if (s === 3) return wrap(GOALS[S.profile.goal][0], S.profile.goal === 'keep' ? 'Nothing more to choose.' : 'Slower is easier to keep up. You can change this any time.', paceForm(S.profile.goal), 'Next', 'Skip setup');
  if (s === 4) return wrap('Measurements', 'Optional. A tape often shows change before the scale does.', sizeFields(S.body.find(b => b.date === today())), 'Next', 'Not now');
  const p = planFor(S.profile, trendKg());
  if (!p) return wrap('You’re ready', 'Without a birth year, height and weight there’s no target yet. You can still log food, and add them later under You.', '', 'Start', 'Go back');
  return wrap('Your daily target', 'A starting point. After a couple of weeks your own logs make it more accurate.', `<div class="sum tall"><b>${fmt(p.kcal)}</b> calories a day<span>${fmt(p.p)} g protein · ${fmt(p.c)} g carbs · ${fmt(p.f)} g fat</span></div><p class="muted">You burn about ${fmt(p.burn)} a day${p.goal === 'keep' ? '' : `, so this is ${fmt(Math.abs(p.burn - p.kcal))} ${p.kcal < p.burn ? 'under' : 'over'} that`}. ${esc(p.note)} These are estimates, not medical advice.</p>`, 'Looks good', 'Go back');
};
AFTER.welcome = () => {
  const s = Math.max(0, Math.min(STEPS, +route.args[0] || 0)), next = n => { scrollTo(0, 0); go('#welcome/' + n); };
  const finish = () => { S.settings.welcomed = true; save(); askPersist(); };
  if (s === 0) wireSeg('wUnits', u => { S.settings.units = u; save(); }); if (s === 1) wireSeg('gGoal'); if (s === 2) wireAbout(); if (s === 3) wirePace(S.profile.goal);
  $('#wSkip').addEventListener('click', () => { if (s === 4) next(5); else if (s === 5) next(!planFor(S.profile, trendKg()) ? 2 : S.profile.goal === 'keep' ? 1 : 3); else { finish(); afterSetup = 'Add your first food whenever you like'; go('#howto/1'); } });
  $('#wForm').addEventListener('submit', e => {
    e.preventDefault(); Haptic.tap();
    if (s === 0 && onPhone() && !isStandalone()) return installSheet(() => next(1));   // first, because on an iPhone the home screen app starts with an empty log
    if (s >= 1 && s <= 3) { const m = s === 1 ? setGoal(segVal('gGoal')) : s === 2 ? saveAbout(true, true) : savePace(S.profile.goal); if (m) return toast(m); if (S.targets.length) replan(); }   // coming back to setup later: the target follows the answer
    if (s === 4) { const z = readSizes(); if (typeof z === 'string') return toast(z); if (Object.keys(z).length) putBody(today(), z); }
    if (s < STEPS) return next(stepsNow().find(x => x > s) || s + 1); const p = planFor(S.profile, trendKg()); if (p) { setTarget(p, 'plan'); Sfx.triad(); Haptic.win(); } finish(); afterSetup = p ? `${fmt(p.kcal)} calories a day, to start` : 'Add your first food whenever you like'; go('#howto/1');
  });
};
