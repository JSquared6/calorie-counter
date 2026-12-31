// Monte Carlo: many simulated people use the real app logic for months. Their true burn, forgetfulness, under-counting,
// water weight and willingness to follow the plan are all random. It checks that targets stay safe and sensible, and
// measures how good the burn estimate is.
//   npm run montecarlo [people=400] [weeks=26] [seed=1]
import fs from 'node:fs';
import { boot } from './harness.js';
import { seededRandom } from './random.js';

const [people = 400, weeks = 26, seed = 1] = process.argv.slice(2).map(Number);

const MS_PER_DAY = 864e5;
const KCAL_PER_KG = 7700;
/** The most a check-in may move the target, plus rounding. */
const MOST_CHANGE = 260;
/** The biggest deficit the app may suggest, plus rounding. */
const MOST_DEFICIT = 760;
const MOST_SURPLUS = 410;

/* ---------- chance ---------- */

const random = seededRandom(seed);
/** One of a list, by chance. */
const pick = (list) => list[Math.floor(random() * list.length)];
/** The value, or the nearest end of the range it falls outside of. */
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
/** A number from a bell curve. */
const normal = (mean, spread) =>
  mean + spread * Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());

/* ---------- the app, with a clock moved by hand ---------- */

const app = await boot({ hash: '#today' });
const page = app.w;
const RealDate = page.Date;
let now = new Date(new Date().getFullYear(), 0, 5, 12).getTime();
page.Date = class extends RealDate {
  constructor(...parts) {
    super(...(parts.length ? parts : [now]));
  }
  /** The time on the simulated phone. */
  static now() {
    return now;
  }
};
page.eval(fs.readFileSync(new URL('./monkey.js', import.meta.url), 'utf8'));
page.eval('save = () => {}; askForPersistentStorage = () => {}');

/** What the simulated people do with the app. */
const phone = page.eval(`({
  start(profile, kg) {
    state = createBlankState();
    Object.assign(state.profile, profile);
    saveBodyRecord(today(), { kg });
    const plan = planFor(state.profile, trendKg());
    if (plan) setTarget(plan, 'plan');
  },
  eat(kcal) {
    const n = [kcal, null, null, null, null, null, null, null];
    state.log.push({ id: newId(), date: today(), at: '', meal: 'l', name: 'x', key: '', q: 1, unit: '', ug: null, n });
  },
  weigh(kg) {
    saveBodyRecord(today(), { kg });
  },
  checkIn(isAccepting) {
    const learned = learnBurn();
    const offer = checkinOffer();
    if (offer && isAccepting) acceptCheckin(offer);
    if (offer) state.settings.checkin = today();
    return { learned, offer };
  },
  target: () => targetOn(today()),
  trend: () => trendKg(),
  lowWeight: (cm) => lowestHealthyWeight(cm),
  lowestTarget: (profile) => lowestSafeTarget(profile),
  faults: () => stateFaults(),
})`);

/* ---------- a person ---------- */

/** A goal weight that fits the goal, or null when they are there already. */
function randomGoalWeight(goal, kg, cm) {
  const healthy = 18.5 * (cm / 100) ** 2;
  const goalKg =
    goal === 'lose' ? Math.max(kg * (1 - random() * 0.2), healthy) : kg * (1 + random() * 0.1);
  const isInTheRightDirection = goal === 'gain' ? goalKg > kg : goalKg < kg;
  return isInTheRightDirection ? goalKg : null;
}

/** Someone as the app knows them (`profile`), and the truth it can't see (the rest). */
function createPerson() {
  const sex = pick(['M', 'F', '']);
  const cm = clamp(normal(sex === 'M' ? 176 : 163, 8), 145, 205);
  const age = Math.round(15 + random() * 65);
  const bmi = clamp(normal(28, 5.5), 17, 48);
  const kg = bmi * (cm / 100) ** 2;
  const goal = pick(['lose', 'lose', 'lose', 'keep', 'gain']);
  const born = new RealDate(now).getFullYear() - age;
  const activity = pick(['sit', 'light', 'mod', 'very']);
  const profile = { sex, cm, born, activity, goal, pace: pick([0.25, 0.5, 0.75]), goalKg: null };
  if (random() < 0.6 && goal !== 'keep') profile.goalKg = randomGoalWeight(goal, kg, cm);

  const trueSex = sex || pick(['M', 'F']);
  const usualActivity = { sit: 1.2, light: 1.375, mod: 1.55, very: 1.725 }[activity];
  const trueActivity = clamp(usualActivity + normal(-0.05, 0.12), 1.1, 2);
  const metabolism = normal(1, 0.08);
  const sexTerm = trueSex === 'M' ? 5 : -161;
  return {
    profile,
    age,
    kg,
    /** The share of what they eat that they write down. */
    countedShare: clamp(normal(0.9, 0.08), 0.6, 1.05),
    chanceToLog: 0.6 + random() * 0.4,
    chanceOfHalfADay: random() * 0.08,
    chanceToWeigh: pick([1, 0.5, 2 / 7, 1 / 7]),
    waterWeightKg: 0.3 + random() * 0.7,
    kcalOffPlan: normal(0, 120),
    kcalDayToDay: 100 + random() * 300,
    acceptsCheckins: random() < 0.85,
    trueBurn: (weight) => metabolism * trueActivity * (10 * weight + 6.25 * cm - 5 * age + sexTerm),
  };
}

/** Lives a day: eats, writes it down or forgets to, and maybe steps on the scale. Returns the new weight. */
function liveDay(person, kg, target) {
  const written = Math.max(600, target.kcal + person.kcalOffPlan + normal(0, person.kcalDayToDay));
  const eaten = written / person.countedShare;
  const newKg = kg + (eaten - person.trueBurn(kg)) / KCAL_PER_KG;
  if (random() < person.chanceToLog) {
    phone.eat(Math.round(random() < person.chanceOfHalfADay ? written * 0.3 : written));
  }
  if (random() < person.chanceToWeigh) {
    phone.weigh(clamp(newKg + normal(0, person.waterWeightKg), 25, 390));
  }
  return newKg;
}

/* ---------- what must hold ---------- */

/** What is wrong with a target by itself: below the lowest safe one, or macros that don't add up. */
function targetFaults(target, profile) {
  const faults = [];
  const kcalOfMacros = target.p * 4 + target.c * 4 + target.f * 9;
  const hasNegative = Math.min(target.p, target.c, target.f) < 0;
  if (target.kcal < phone.lowestTarget(profile)) {
    faults.push(`target ${target.kcal} is under the lowest one allowed`);
  }
  if (target.kcal > 7000) faults.push(`target ${target.kcal}`);
  if (hasNegative || Math.abs(kcalOfMacros - target.kcal) > 15) {
    faults.push(`grams don't add up: ${JSON.stringify(target)}`);
  }
  return faults;
}

/** What is wrong with the target a check-in offers, against the rules for safe targets in CLAUDE.md. */
function offerFaults({ burn, next }, before, { profile, age }) {
  const faults = [];
  const change = Math.abs(next.kcal - before.kcal);
  const deficit = burn - next.kcal;
  const isLowWeight = phone.trend() <= phone.lowWeight(profile.cm);
  const needsCare = age < 18 || isLowWeight;
  // Someone who needs care may be lifted to what they burn at once.
  if (change > MOST_CHANGE && !needsCare) {
    faults.push(`target jumped ${before.kcal} → ${next.kcal}`);
  }
  if (deficit > MOST_DEFICIT) faults.push(`deficit of ${deficit}`);
  if (deficit > 10 && needsCare) {
    faults.push(`deficit of ${deficit} for someone ${age < 18 ? 'under 18' : 'at a low weight'}`);
  }
  const isHeldUp = next.kcal <= phone.lowestTarget(profile) || change >= 240;
  if (deficit < -MOST_SURPLUS && !isHeldUp) faults.push(`surplus of ${-deficit}`);
  return faults;
}

/* ---------- the simulation ---------- */

const results = {
  faults: [],
  daysLived: 0,
  targetChanges: [],
  /** How far each burn estimate was off, in calories. Below zero is too low. */
  estimateErrors: [],
  firstEstimateErrors: [],
  trendErrors: [],
  /** The real weekly loss, as a share of the pace that was planned. */
  paceShares: [],
  weeksAtLowestTarget: 0,
};

/** Does the weekly check-in and notes how well the app did. Returns the trend, for the week after. */
function endWeek(person, kg, history, report) {
  const { profile, age, acceptsCheckins } = person;
  const before = phone.target();
  const { learned, offer } = phone.checkIn(acceptsCheckins);
  if (learned.isReady) {
    // What the app can learn is the burn in the person's own way of counting.
    const error = learned.estimate - person.trueBurn(kg) * person.countedShare;
    if (!Number.isFinite(error)) report('the burn is not a number');
    results.estimateErrors.push(error);
    if (!history.hasEstimate) results.firstEstimateErrors.push(error);
    history.hasEstimate = true;
  }
  if (offer) {
    results.targetChanges.push(Math.abs(offer.next.kcal - before.kcal));
    offerFaults(offer, before, person).forEach(report);
  }

  const trend = phone.trend();
  results.trendErrors.push(Math.abs(trend - kg));
  const isLosingFreely =
    history.trend != null &&
    acceptsCheckins &&
    profile.goal === 'lose' &&
    !profile.goalKg &&
    history.day > 60 &&
    age >= 18 &&
    trend > phone.lowWeight(profile.cm) * 1.05;
  if (isLosingFreely && phone.target().kcal > phone.lowestTarget(profile) + 50) {
    results.paceShares.push((((history.trend - trend) / trend) * 100) / profile.pace);
  } else if (isLosingFreely) {
    results.weeksAtLowestTarget++;
  }
  history.trend = trend;
}

/** Lives through one person's months: eating, weighing, and a check-in each week. */
function simulate(person, number) {
  const history = { day: 0, trend: null, hasEstimate: false };
  /** Writes a fault down, with the person and the day. */
  const report = (fault) => results.faults.push(`person ${number}, day ${history.day}: ${fault}`);
  const start = now;
  let { kg } = person;
  phone.start(person.profile, kg);
  for (let day = 0; day < weeks * 7; day++) {
    history.day = day;
    results.daysLived++;
    const target = phone.target();
    if (!target || !Number.isFinite(target.kcal)) {
      report('no target');
      break;
    }
    targetFaults(target, person.profile).forEach(report);
    kg = liveDay(person, kg, target);
    now += MS_PER_DAY;
    if (day % 7 === 6) endWeek(person, kg, history, report);
  }
  const fault = phone.faults();
  if (fault) report(fault);
  now = start;
}

const startedAt = Date.now();
for (let number = 0; number < people; number++) simulate(createPerson(), number);
const seconds = Math.round((Date.now() - startedAt) / 1000);

/* ---------- the report ---------- */

/** The value that a share of the list lies below: 0.5 gives the median. */
function percentile(list, share) {
  const sorted = [...list].sort((a, b) => a - b);
  return sorted.length
    ? sorted[Math.min(sorted.length - 1, Math.floor(share * sorted.length))]
    : NaN;
}
/** How big the errors are, whichever way they go. */
const sizes = (errors) => errors.map(Math.abs);
const { faults, targetChanges, trendErrors, paceShares, weeksAtLowestTarget } = results;
const estimateErrors = sizes(results.estimateErrors);
const bias = results.estimateErrors.reduce((sum, error) => sum + error, 0) / estimateErrors.length;
const lowestShare = weeksAtLowestTarget / (weeksAtLowestTarget + paceShares.length);
/** A percentile without decimals. */
const whole = (list, share) => Math.round(percentile(list, share));
/** A percentile with two decimals. */
const exact = (list, share) => percentile(list, share).toFixed(2);

console.log(
  [
    `${people} people, ${weeks} weeks, ${results.daysLived.toLocaleString('en-US')} days, seed ${seed}, ${seconds} s`,
    `safety faults: ${faults.length}`,
    `check-ins offered: ${targetChanges.length}, target change: median ${whole(targetChanges, 0.5)}, 95th percentile ${whole(targetChanges, 0.95)}, largest ${Math.max(...targetChanges)} cal`,
    `burn estimate off by: median ${whole(estimateErrors, 0.5)}, 90th percentile ${whole(estimateErrors, 0.9)} cal (first estimate: median ${whole(sizes(results.firstEstimateErrors), 0.5)}; it leans ${Math.round(bias)} on average)`,
    `weight trend off by: median ${exact(trendErrors, 0.5)}, 95th percentile ${exact(trendErrors, 0.95)} kg`,
    `losing plans above the lowest target: real weekly loss is ${exact(paceShares, 0.5)} of the planned pace (median); ${Math.round(lowestShare * 100)}% of losing weeks sit at the lowest allowed target`,
    ...faults.slice(0, 20).map((fault) => `  FAULT ${fault}`),
  ].join('\n'),
);
const passed =
  !faults.length &&
  !app.errors.length &&
  percentile(estimateErrors, 0.5) < 200 &&
  percentile(trendErrors, 0.95) < 2;
console.log(passed ? 'PASS' : 'FAIL');
process.exit(passed ? 0 : 1);
