/**
 * The shape of everything the app saves.
 *
 * There is one record, split into branches. What people logged never shares a branch with settings, so resetting
 * preferences can't touch history, and a backup stays readable. Weights are kilograms, lengths centimetres and
 * volumes millilitres, whatever units are shown.
 *
 * The short field names (`q`, `ug`, `n`, `at`) are what is stored on people's phones and in their backups. They can't
 * be renamed without a migration.
 * @module state/model
 */
import { SCHEMA_VERSION } from '../config.js';

/** @typedef {import('../core/nutrients.js').Nutrients} Nutrients */

/**
 * @template T
 * @typedef {T extends (infer Item)[]
 *   ? readonly Unchangeable<Item>[]
 *   : T extends object
 *     ? { readonly [Key in keyof T]: Unchangeable<T[Key]> }
 *     : T} Unchangeable
 * The same shape, with nothing in it that can be changed.
 */

/** @typedef {Record<string, any>} SavedRecord Saved data before it is checked: any field can hold anything. */

/**
 * @typedef {object} LogEntry
 * One thing eaten.
 * @property {string} id
 * @property {string} date the day, as `2026-12-30`
 * @property {string} at when it was eaten, as `08:15`, or `''` when nobody said
 * @property {'b' | 'l' | 'n' | 's' | ''} meal a key of `MEALS`, or `''` when nobody said
 * @property {string} name
 * @property {string} key the food it came from: `u:` built-in, `c:` the person's own, `b:` scanned, or `''`
 * @property {number} q how many units
 * @property {string} unit what one unit is called, or `''` for typed calories
 * @property {number | null} ug grams in one unit
 * @property {Nutrients} n the totals, for the whole amount
 */

/**
 * @typedef {object} BodyRecord
 * A weigh-in, tape measurements, or both. One record a day.
 * @property {string} id
 * @property {string} date
 * @property {number | null} kg
 * @property {number | null} fat body fat, in percent
 * @property {number | null} waist this and the rest in cm
 * @property {number | null} hips
 * @property {number | null} chest
 * @property {number | null} arm
 * @property {number | null} thigh
 * @property {number | null} neck
 */

/**
 * @typedef {object} Target
 * A daily target. It holds from its date until the next one.
 * @property {string} date
 * @property {number} kcal
 * @property {number} p protein in grams
 * @property {number} c carbs in grams
 * @property {number} f fat in grams
 * @property {'plan' | 'checkin' | 'own'} by who set it: the plan, a weekly check-in, or the person
 */

/**
 * @typedef {object} RecipeLine
 * One line of a recipe, as typed and as it was understood.
 * @property {string} text the line as typed
 * @property {string} said the words taken to be the food
 * @property {string} key the food that was picked, or `''`
 * @property {number} q
 * @property {string} unit
 * @property {number | null} ug grams in one unit
 * @property {Nutrients} n totals of the line
 * @property {'' | 'food' | 'amount'} ask what the app isn't sure of
 * @property {boolean} mine true when the person picked the food
 */

/**
 * @typedef {object} OwnFood
 * A food of the person's own, or a saved meal.
 * @property {string} id
 * @property {'food' | 'meal'} kind
 * @property {string} name
 * @property {string} serving what one serving is called
 * @property {number | null} g grams in a serving
 * @property {Nutrients} n for one serving
 * @property {readonly string[]} items names of what is in a meal
 * @property {string} code barcode digits; only on scans from before 0.6.0 that had no weight
 * @property {'off' | ''} src `off` when the numbers came from Open Food Facts
 * @property {{ makes: number, lines: readonly RecipeLine[] }} [recipe] only on a meal made from a recipe
 */

/**
 * @typedef {object} Product
 * A scanned product.
 * @property {string} code barcode digits
 * @property {string} name
 * @property {string} unitName such as `scoop`
 * @property {number} gramsPerUnit
 * @property {number} defaultUnits how many units people usually have
 * @property {Nutrients} per100g
 * @property {'off' | ''} src
 * @property {'' | 'size' | 'numbers'} check what still has to be settled from the label
 */

/**
 * @typedef {object} RecipeDraft
 * The recipe being put in.
 * @property {string} name
 * @property {number} makes servings
 * @property {string} text as typed
 * @property {readonly RecipeLine[] | null} lines null until the text has been read
 * @property {boolean} fresh true while nobody has set the servings
 */

/**
 * @typedef {object} Profile
 * About the person. Everything is optional.
 * @property {string} name
 * @property {'F' | 'M' | ''} sex
 * @property {number | null} born year of birth
 * @property {number | null} cm height
 * @property {'sit' | 'light' | 'mod' | 'very'} activity
 * @property {'lose' | 'keep' | 'gain'} goal
 * @property {boolean} goalSet true once they have answered lose, maintain or gain
 * @property {number} pace percent of body weight a week
 * @property {number | null} goalKg
 * @property {number | null} burn calories burned a day, learned from their own logs
 */

/**
 * @typedef {object} Settings
 * Preferences, and what the app remembers about itself.
 * @property {'us' | 'metric'} units
 * @property {'system' | 'light' | 'dark'} theme
 * @property {boolean} sound
 * @property {'left' | 'eaten'} show the big number on Today
 * @property {boolean} welcomed true once setup is over
 * @property {string} checkin day of the last weekly check-in
 * @property {string} installDismissed day the install banner was closed
 * @property {string} lastBackup day of the last backup
 * @property {number} entriesAtBackup how many entries that backup had
 * @property {string} seen the version whose news was last shown
 * @property {boolean} water whether water is shown
 * @property {number | null} waterGoal in ml, null until chosen
 * @property {number | null} glass one glass in ml, null until chosen
 */

/**
 * @typedef {object} AppState
 * The whole saved record.
 * @property {number} schemaVersion
 * @property {LogEntry[]} log
 * @property {BodyRecord[]} body
 * @property {Target[]} targets oldest first
 * @property {{ date: string, ml: number }[]} water one total a day, oldest first
 * @property {OwnFood[]} foods
 * @property {Product[]} barcodes the database keeps these in a store of their own
 * @property {string[]} favs starred food keys, newest last; saved meals are favorites without a star
 * @property {RecipeDraft | null} draft
 * @property {Profile} profile
 * @property {Settings} settings
 * @property {number} [_saved] when it was last saved, in milliseconds
 */

/**
 * The meals, by the letter that is saved.
 * @type {Partial<Record<LogEntry['meal'], string>>}
 */
export const MEALS = { b: 'Breakfast', l: 'Lunch', n: 'Dinner', s: 'Snack' };

/** @typedef {Exclude<LogEntry['meal'], ''>} MealLetter a meal, by the letter that is saved */
/** @typedef {Exclude<keyof BodyRecord, 'id' | 'date'>} BodyField A measurement in a {@link BodyRecord}. */

/** The letters of the meals. */
export const MEAL_LETTERS = /** @type {MealLetter[]} */ (Object.keys(MEALS));

/** The tape measurements, by the field that is saved. */
export const BODY_SIZES = {
  waist: 'Waist',
  hips: 'Hips',
  chest: 'Chest',
  arm: 'Upper arm',
  thigh: 'Thigh',
  neck: 'Neck',
};

/** @typedef {keyof typeof BODY_SIZES} BodySize a tape measurement, by the name of its field */

/** The fields of the tape measurements. */
export const BODY_SIZE_FIELDS = /** @type {BodySize[]} */ (Object.keys(BODY_SIZES));

/** Every field of a {@link BodyRecord} that holds a measurement. */
export const BODY_FIELDS = /** @type {BodyField[]} */ (['kg', 'fat', ...BODY_SIZE_FIELDS]);

/** What a food key looks like: `u:01123`, `c:…` or `b:…`. */
export const FOOD_KEY = /^[ucb]:[\w-]{1,40}$/;

/** What a stored barcode looks like. */
export const BARCODE_DIGITS = /^\d{6,14}$/;

/**
 * What the choices in a profile and the settings can be. The first is the default.
 * @type {{
 *   activity: Profile['activity'][],
 *   goal: Profile['goal'][],
 *   pace: number[],
 *   units: Settings['units'][],
 *   theme: Settings['theme'][],
 *   show: Settings['show'][],
 * }}
 */
export const CHOICES = {
  activity: ['light', 'sit', 'mod', 'very'],
  goal: ['keep', 'lose', 'gain'],
  pace: [0.5, 0.25, 0.75],
  units: ['us', 'metric'],
  theme: ['system', 'dark', 'light'],
  show: ['left', 'eaten'],
};

/**
 * An empty record. A new saved field goes here and in `hydrate()`.
 * @returns {AppState}
 */
export const createBlankState = () => ({
  schemaVersion: SCHEMA_VERSION,
  log: [],
  body: [],
  targets: [],
  water: [],
  foods: [],
  barcodes: [],
  favs: [],
  draft: null,
  profile: {
    name: '',
    sex: '',
    born: null,
    cm: null,
    activity: 'light',
    goal: 'keep',
    goalSet: false,
    pace: 0.5,
    goalKg: null,
    burn: null,
  },
  settings: {
    units: 'us',
    theme: 'system',
    sound: true,
    show: 'left',
    welcomed: false,
    checkin: '',
    installDismissed: '',
    lastBackup: '',
    entriesAtBackup: 0,
    seen: '',
    water: true,
    waterGoal: null,
    glass: null,
  },
});
