"""Reads the USDA National Nutrient Database for Standard Reference, Release 28 (SR): mostly single foods."""

import os
import re

from foods.shared import (
    CARBS,
    FAT,
    FIBRE,
    KCAL,
    LONGEST_LABEL,
    MOST_PORTIONS,
    PROTEIN,
    SATURATED_FAT,
    SODIUM,
    SUGAR,
    Portion,
    portion_from_text,
    soften_capitals,
    start_with_capital,
    without_separators,
)

# SR's own numbers for the nutrients.
NUTRIENT_CODES = {
    '208': KCAL,
    '203': PROTEIN,
    '205': CARBS,
    '204': FAT,
    '291': FIBRE,
    '269': SUGAR,
    '606': SATURATED_FAT,
    '307': SODIUM,
}

BABY_FOODS = '0300'
SMALLEST_PORTION_GRAMS = 0.5

# Foods nobody would look for: raw materials, near copies of another food, and very local ones.
UNWANTED = re.compile(
    '|'.join(
        [
            r'(boiled|baked|frozen).*, drained, with salt$',
            'infant formula',
            'babyfood',
            'New Zealand',
            'Australian',
            'trimmed to 1/[48]"',
            r', (choice|select|prime)(,|$)',
            'USDA commodity',
            'mechanically',
            'Alaska Native',
            'Apache',
            'Navajo',
            'Hopi',
            'Northern Plains',
            'Shoshone',
            'industrial',
            ', enhanced',
            'imported, ',
            'variety meats and by-products',
        ]
    ),
    re.IGNORECASE,
)

# Parts of a name that say nothing to someone looking for the food.
CLUTTER = [
    r'broilers? or fryers, ',
    r'separable lean and fat, ',
    r'trimmed to 0" fat, ',
    r'all grades, ',
    r'mature seeds, ',
    r', commercially prepared',
    r'^Cereals ready-to-eat, ',
    r', with added vitamin A and vitamin D',
    r', with added vitamin D',
    r' \(may have been previously frozen\)',
    r'^Beverages, ',
    r'^Snacks, ',
    r'^Candies, ',
    r'^Nuts, ',
    r'^Seeds, ',
    r'^Spices, ',
    r'^Crustaceans, ',
    r'^Mollusks, ',
    r'^Fish, ',
    r'^Alcoholic beverage, ',
    r', all commercial varieties',
    r', enriched, with calcium propionate',
    r', dry heat',
    r'^Fast foods?, ',
]

# Portions in the order a person would pick them: a medium one, one whole thing or a slice, a cup, a small one, ounces.
# The first pattern that fits gives a label its place, and a label that fits none is one whole thing.
WHOLE_THING = 1
PORTION_ORDER = [
    (0, re.compile(r'.*\bmedium\b')),
    (
        9,
        re.compile(
            r'.*(package|unit|roast|nlea|inch|lb|yield|quart|pint|bunch|head|melon|stick|refuse|breast$|with bone)'
        ),
    ),
    (3, re.compile(r'extra|mini|small|\w+, (mini|small|snack)|jumbo|.*\bsmall\b')),
    (5, re.compile(r'oz\b')),
    (6, re.compile(r'fl oz|tsp|leaf|50 |10 ')),
    (2, re.compile(r'cup|tbsp')),
]


class StandardReference:
    """The foods of SR by id: `names`, `nutrients` (a dict from nutrient to amount per 100 g) and portions."""

    def __init__(self, folder):
        self.folder = folder
        self.names = {}
        self.groups = {}
        self.nutrients = {}
        self.weights = {}
        for food_id, group, name, *_ in self._rows('FOOD_DES.txt'):
            self.names[food_id] = name
            self.groups[food_id] = group
        for food_id, code, amount, *_ in self._rows('NUT_DATA.txt'):
            if code in NUTRIENT_CODES:
                self.nutrients.setdefault(food_id, {})[NUTRIENT_CODES[code]] = float(amount)
        for food_id, _, count, label, grams, *_ in self._rows('WEIGHT.txt'):
            self._add_weight(food_id, float(count), label, float(grams))

    def _rows(self, file_name):
        """The files have one record per line, `^` between fields and `~` around text."""
        with open(os.path.join(self.folder, file_name), encoding='latin-1') as file:
            for line in file:
                yield [field.strip('~') for field in line.rstrip('\r\n').split('^')]

    def _add_weight(self, food_id, count, label, grams):
        label = re.sub(r'\s+', ' ', label).strip()
        if grams <= 0 or len(label) > LONGEST_LABEL:
            return
        if count != 1:
            label = f'{count:g} {label}'
        self.weights.setdefault(food_id, []).append(Portion(without_separators(label), grams))

    def is_wanted(self, food_id):
        """False for foods that nobody would look for, and all food for babies."""
        return self.groups[food_id] != BABY_FOODS and not UNWANTED.search(self.names[food_id])

    def tidy_name(self, food_id):
        """The name without the parts that say nothing to someone looking for the food."""
        name = self.names[food_id]
        is_fast_food = re.match(r'Fast foods?, ', name, re.IGNORECASE)
        for clutter in CLUTTER:
            name = re.sub(clutter, '', name, flags=re.IGNORECASE)
        name = re.sub(r'\s+', ' ', soften_capitals(name)).strip(' ,')
        return start_with_capital(name) + (', fast food' if is_fast_food else '')

    def portions(self, food_id, usual=''):
        """The portions to offer, best first. `usual` is the one we chose by hand, if any: it leads."""
        weights = self.weights.get(food_id, [])
        if any('without flavor packet' in portion.label for portion in weights):
            # Here "packet" is the seasoning alone.
            weights = [portion for portion in weights if portion.label != 'packet']
        chosen = [portion_from_text(usual)] if usual else []
        used = {portion.label for portion in chosen}
        for portion in sorted(map(tidy_portion, weights), key=place_in_order):
            is_new = portion.label and portion.label not in used
            if is_new and len(chosen) < MOST_PORTIONS and portion.grams >= SMALLEST_PORTION_GRAMS:
                used.add(portion.label)
                chosen.append(portion)
        return chosen


def tidy_portion(portion):
    """`0.5 cup` of 78 g becomes `cup` of 156 g, and the labels of one measure become the same."""
    label, grams = portion.label, portion.grams
    part = re.match(r'(0\.\d+) (.+)', label)
    if part:  # "0.5 cup" of 78 g becomes "cup" of 156 g
        label, grams = part.group(2), grams / float(part.group(1))
    label = re.sub(r'\s*\([^)]*("|dia|approx)[^)]*\)', '', label)  # measurements in inches
    label = re.sub(r'^serving 1/2 cup$', 'half cup', label)
    label = re.sub(r'^(can|bottle) \1', r'\1', label)
    label = re.sub(r'\btablespoon\b', 'tbsp', label)
    label = re.sub(r'^56 grams 1 serving$', 'serving', label)
    return Portion(label.strip(' ,'), grams)


def place_in_order(portion):
    """Where a portion goes in the list: the lowest number leads. See PORTION_ORDER."""
    label = portion.label.lower()
    return next((place for place, pattern in PORTION_ORDER if pattern.match(label)), WHOLE_THING)
