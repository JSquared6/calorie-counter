"""Reads the USDA Food and Nutrient Database for Dietary Studies 2017-2018 (FNDDS): dishes, sandwiches, drinks."""

import csv
import os
import re

from foods.shared import (
    CARBS,
    FAT,
    FIBRE,
    GRAMS_PER_OUNCE,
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

# FoodData Central's numbers for the nutrients.
NUTRIENT_CODES = {
    '1008': KCAL,
    '1003': PROTEIN,
    '1005': CARBS,
    '1004': FAT,
    '1079': FIBRE,
    '2000': SUGAR,
    '1258': SATURATED_FAT,
    '1093': SODIUM,
}

LONGEST_NAME = 66
LONGEST_SOURCE_LABEL = 44

# The survey's own name for "the amount people usually have".
USUAL_AMOUNT = 'Quantity not specified'

# Variants that differ from another food only in a detail, foods for babies, and foods for schools and kitchens.
UNWANTED = re.compile(
    r'NS as|baby ?food|infant|toddler|human|as ingredient|for use (on|with)|school|no added fat|fat added'
    r'|made with (butter|margarine|oil|animal|cooking spray)|cooked with|reduced sodium|low sodium|lower sodium'
    r'|Gerber|Enfamil|Similac|frozen meal|usda|industrial',
    re.IGNORECASE,
)

# NS and NFS mean "not (further) specified". Nobody measures a food in cubic inches.
UNWANTED_LABEL = re.compile(r'^Guideline|NS (as|size)|cubic inch|surface inch|\(NFS\)')

# Labels that don't stand for one whole piece that a person could count.
NOT_ONE_PIECE = re.compile(
    r'mini|fun|snack|bite|small|large|thin|thick|cocktail|raw|yield|package|bag|box|can|bottle|order|sausage|pod'
    r'|kernel|cube|ball|chunk|fl oz|oz\b|cup|tbsp|tsp|\d',
    re.IGNORECASE,
)

# A usual amount this close to a known portion is that portion.
SAME_WEIGHT_GRAMS = 0.6
# "6 pieces" may differ this much from the survey's grams.
CLOSE_ENOUGH = 0.04
SMALLEST_DRINK_GRAMS = 100


class DietaryStudies:
    """The foods of FNDDS by id: `names`, `nutrients` (a dict from nutrient to amount per 100 g) and portions."""

    def __init__(self, folder):
        self.folder = folder
        self.names = {row['fdc_id']: re.sub(r'\s+', ' ', row['description']).strip() for row in self._rows('food.csv')}
        self.nutrients = {}
        self.weights = {}
        self.usual_grams = {}
        for row in self._rows('food_nutrient.csv'):
            if row['nutrient_id'] in NUTRIENT_CODES:
                nutrient = NUTRIENT_CODES[row['nutrient_id']]
                self.nutrients.setdefault(row['fdc_id'], {})[nutrient] = float(row['amount'])
        for row in sorted(self._rows('food_portion.csv'), key=lambda row: int(row['seq_num'])):
            self._add_portion(row['fdc_id'], row['portion_description'].strip(), float(row['gram_weight']))

    def _rows(self, file_name):
        with open(os.path.join(self.folder, file_name), encoding='utf-8') as file:
            yield from csv.DictReader(file)

    def _add_portion(self, food_id, label, grams):
        if grams <= 0:
            return
        if label == USUAL_AMOUNT:
            self.usual_grams[food_id] = grams
            return
        if len(label) > LONGEST_SOURCE_LABEL or UNWANTED_LABEL.search(label):
            return
        label = tidy_label(label)
        portions = self.weights.setdefault(food_id, [])
        if label and len(label) <= LONGEST_LABEL and label not in [portion.label for portion in portions]:
            portions.append(Portion(label, grams))

    def is_wanted(self, food_id):
        """False for near copies, food for babies, and names too long to read on a phone."""
        name = self.names[food_id]
        return len(name) <= LONGEST_NAME and not UNWANTED.search(name)

    def tidy_name(self, food_id):
        """The name as a person would say it, without the survey's abbreviations."""
        name = re.sub(r', NFS\b|\bNFS\b,? ?', '', self.names[food_id])
        name = re.sub(
            r'^Soft drink, (cola|pepper type|ginger ale|root beer|cream soda)',
            lambda match: match.group(1).capitalize(),
            name,
        )
        name = soften_capitals(re.sub(r'McDonalds\b', "McDonald's", name))
        name = name.replace('submarine sandwich', 'sub sandwich')
        name = name.replace('Frankfurter or hot dog', 'Hot dog').replace(' or turkey', '/turkey')
        name = re.sub(r'\s+,', ',', re.sub(r'\s+', ' ', name)).strip(' ,')
        return start_with_capital(name)

    def portions(self, food_id, usual=''):
        """The portions to offer. First the one we chose by hand (`usual`), or else what people usually have."""
        portions = self.weights.get(food_id, [])
        first = self._first_portion(food_id, portions, usual)
        if not first:
            return portions[:MOST_PORTIONS]
        others = [portion for portion in portions if portion.label != first.label]
        return [first, *others][:MOST_PORTIONS]

    def _first_portion(self, food_id, portions, usual):
        if '~' in usual:
            return portion_from_text(usual)
        grams = self.usual_grams.get(food_id)
        if not grams:
            return None
        labels = [portion.label for portion in portions if abs(portion.grams - grams) < SAME_WEIGHT_GRAMS]
        return Portion(min(labels, key=len), grams) if labels else describe_amount(portions, grams)


def tidy_label(label):
    """`1 cup, NFS` becomes `cup`."""
    label = re.sub(r', NFS$|^1 (?=\D)|\s*\([^)]*("|dia|approx|inch)[^)]*\)', '', label)
    label = label.replace('tablespoon', 'tbsp').replace('teaspoon', 'tsp')
    label = re.sub(r'^1 (?=[\d.]+ (oz|fl))', '', label)
    label = re.sub(r', any size$', '', label)
    return without_separators(label).strip()


def is_piece(label):
    """True for something you can count: `cookie`, `wing`."""
    return not NOT_ONE_PIECE.search(label)


def is_cup(label):
    """True for a plain cup."""
    return re.match(r'cup\b', label) and not re.search('raw|miniature|ice', label)


def is_tablespoon(label):
    """True for a tablespoon."""
    return label == 'tbsp'


# How to count an amount: which labels, in what steps, and up to how many.
WAYS_TO_COUNT = [(is_piece, 1, 8), (is_cup, 0.25, 4), (is_tablespoon, 1, 4)]


def describe_amount(portions, grams):
    """An amount in grams as something a person can picture: 6 pieces, 1.25 cups, 3 oz."""
    fluid_ounces = [portion.grams for portion in portions if portion.label.startswith('fl oz')]
    if fluid_ounces and grams >= SMALLEST_DRINK_GRAMS:  # only drinks have them
        return Portion('fl oz', fluid_ounces[0], round(grams / fluid_ounces[0]))
    for fits, step, most in WAYS_TO_COUNT:
        for portion in portions:
            count = round(grams / portion.grams / step) * step
            is_close = abs(count * portion.grams - grams) <= CLOSE_ENOUGH * grams
            if fits(portion.label) and step <= count <= most and is_close:
                return Portion(portion.label, portion.grams, count)
    ounces = round(grams / GRAMS_PER_OUNCE * 2) / 2
    if abs(ounces * GRAMS_PER_OUNCE - grams) <= CLOSE_ENOUGH * grams:
        return Portion('oz', GRAMS_PER_OUNCE, ounces)
    return Portion('g', 1, round(grams / 5) * 5 if grams >= 20 else round(grams, 1))
