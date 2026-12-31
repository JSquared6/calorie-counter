#!/usr/bin/env python3
"""Builds js/data/foods-data.js, the food list that ships inside the app.

    python3 tools/build-foods.py <SR folder> <FNDDS folder>

It needs only Python, and two public domain USDA sources:

  SR     National Nutrient Database for Standard Reference, Release 28: FOOD_DES.txt, NUT_DATA.txt and WEIGHT.txt.
         A copy is in github.com/alyssaq/usda-sqlite under data/. Five-digit ids.
  FNDDS  Food and Nutrient Database for Dietary Studies 2017-2018, as the FoodData Central files food.csv,
         food_nutrient.csv and food_portion.csv. A copy is in github.com/emtee40/Open_FNDDS under
         app/src/main/res/raw/. Seven-digit ids.

Everyday foods come first, so a plain search finds them before the long tail. They are chosen by hand, in tools/foods/:

  common-foods.tsv  SR id, everyday name, usual portion, other names
  dishes.tsv        FNDDS id, everyday name, usual portion, other names
  mixes.tsv         name, portion, other names, ingredients: simple meals neither source has, added up from their parts

A portion is `label~grams`, or `label~grams~how many to start with`. Other names, joined by `;`, are searched and never
shown. An ingredient is `id*grams`, where `F12` is the twelfth food after FNDDS_FIRST_ID.
"""

import json
import os
import re
import sys

from foods.dietary_studies import DietaryStudies
from foods.shared import NUTRIENT_COUNT, REQUIRED, Portion
from foods.standard_reference import StandardReference

HERE = os.path.dirname(os.path.abspath(__file__))
OUTPUT = os.path.join(HERE, '..', 'js', 'data', 'foods-data.js')

FNDDS_FIRST_ID = 1097510
SMALLEST_PORTION_GRAMS = 0.1
TABLE_COLUMNS = 4  # of every file in tools/foods/

FILE_START = """/**
 * The built-in food list. Made by tools/build-foods.py from two public domain USDA databases (Standard Reference 28 and
 * FNDDS 2017-2018). Do not edit by hand.
 *
 * Per 100 g: kcal, protein, carbs, fat, fibre, sugar, saturated fat, sodium (mg); then portions, then other names. Kept
 * column by column (all the ids, then all the names, and so on), which makes the download a fifth smaller.
 * @module data/foods-data
 */
"""


def read_table(file_name):
    """The rows of a file in tools/foods/. Cells left off at the end of a row are empty."""
    with open(os.path.join(HERE, 'foods', file_name), encoding='utf-8') as file:
        rows = [line.rstrip('\n').split('\t') for line in file if line.strip()]
    return [(row + [''] * TABLE_COLUMNS)[:TABLE_COLUMNS] for row in rows]


def number_text(value):
    """The shortest text for a number, to one decimal."""
    return f'{round(value, 1):g}'


def portion_text(portion):
    """`label~grams`, or `label~grams~count` when people usually have more or less than one."""
    # A counted ounce keeps its two decimals: 3 of 28.35 g is not 3 of 28.4 g.
    is_counted_ounce = portion.label == 'oz' and portion.count is not None
    grams = f'{portion.grams:g}' if is_counted_ounce else number_text(portion.grams)
    count = [f'{portion.count:g}'] if portion.count not in (None, 1) else []
    return '~'.join([portion.label, grams, *count])


class FoodList:
    """The rows of the finished list. The first food to use a name keeps it."""

    def __init__(self):
        self.rows = []
        self.used_names = set()

    def add(self, food_id, name, nutrients, portions, other_names=''):
        """Adds a food, unless its name is taken or it lacks calories or a macro."""
        if name.lower() in self.used_names or any(key not in nutrients for key in REQUIRED):
            return
        self.used_names.add(name.lower())
        amounts = [number_text(nutrients[key]) if key in nutrients else '' for key in range(NUTRIENT_COUNT)]
        portions = [portion_text(portion) for portion in portions if portion.grams >= SMALLEST_PORTION_GRAMS]
        self.rows.append([food_id, name.replace('\t', ' '), *amounts, '|'.join(portions), other_names])


def add_chosen_foods(food_list, source, table):
    """Adds the foods of a hand-made table, in its order. Stops when the source doesn't have one."""
    unknown = [food_id for food_id, *_ in table if food_id not in source.names]
    if unknown:
        sys.exit(f'ids that are not in the data: {unknown}')
    for food_id, name, usual, other_names in table:
        portions = source.portions(food_id, usual)
        food_list.add(food_id, name, source.nutrients.get(food_id, {}), portions, other_names)


def read_ingredient(text):
    """Reads `id*grams`. An id such as `F12` is short for the twelfth food after FNDDS_FIRST_ID."""
    food_id, grams = text.split('*')
    if food_id.startswith('F'):
        food_id = str(FNDDS_FIRST_ID + int(food_id[1:]))
    return food_id, float(grams)


def mix_nutrients(ingredients, nutrients):
    """The nutrients of a meal per 100 g. What is unknown in one ingredient is unknown in the whole."""
    weight = sum(grams for _, grams in ingredients)
    return {
        key: sum(nutrients[food_id][key] * grams for food_id, grams in ingredients) / weight
        for key in range(NUTRIENT_COUNT)
        if all(key in nutrients[food_id] for food_id, _ in ingredients)
    }


def add_mixes(food_list, nutrients):
    """Adds the meals of mixes.tsv, each worked out from its ingredients."""
    for name, portion_label, other_names, parts in read_table('mixes.tsv'):
        ingredients = [read_ingredient(part) for part in parts.split()]
        unknown = [food_id for food_id, _ in ingredients if food_id not in nutrients]
        if unknown:
            sys.exit(f'{name}: no such ingredient {unknown}')
        food_id = 'm-' + re.sub(r'[^a-z]+', '-', name.lower())
        portion = Portion(portion_label, sum(grams for _, grams in ingredients))
        food_list.add(food_id, name, mix_nutrients(ingredients, nutrients), [portion], other_names)


def add_the_rest(food_list, sources, chosen_ids):
    """Every other food, short names first: they are the plainest ones."""
    others = [
        (source.tidy_name(food_id), food_id, source)
        for source in sources
        for food_id in source.names
        if food_id not in chosen_ids and source.is_wanted(food_id)
    ]
    for name, food_id, source in sorted(others, key=lambda other: (len(other[0]), other[0])):
        food_list.add(food_id, name, source.nutrients.get(food_id, {}), source.portions(food_id))


def write_list(rows, everyday_count):
    """Writes js/data/foods-data.js and returns the size of the list in bytes."""
    # Column by column: a download packs like with like, which makes it a fifth smaller.
    text = '\t'.join('\n'.join(column) for column in zip(*rows, strict=True))
    with open(OUTPUT, 'w', encoding='utf-8') as file:
        file.write(FILE_START)
        file.write('\n/** The list starts with this many everyday foods. */\n')
        file.write(f'export const EVERYDAY_FOOD_COUNT = {everyday_count};\n')
        file.write(
            '\n/** The list itself: columns separated by tabs, rows by line breaks. '
            '`builtInFoods()` in js/domain/foods.js reads it. */\n'
        )
        file.write(f'export const FOODS_TEXT = {json.dumps(text, ensure_ascii=False)};\n')
    return len(text.encode())


def main():
    """Reads both sources, then writes everyday foods, dishes, mixes and the rest, in that order."""
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    reference, studies = StandardReference(sys.argv[1]), DietaryStudies(sys.argv[2])
    common_foods, dishes = read_table('common-foods.tsv'), read_table('dishes.tsv')

    food_list = FoodList()
    add_chosen_foods(food_list, reference, common_foods)
    add_chosen_foods(food_list, studies, dishes)
    add_mixes(food_list, reference.nutrients | studies.nutrients)
    everyday_count = len(food_list.rows)
    add_the_rest(food_list, [reference, studies], {food_id for food_id, *_ in common_foods + dishes})

    size = write_list(food_list.rows, everyday_count)
    print(f'{len(food_list.rows)} foods, {everyday_count} of them everyday, {size // 1024} KB')


main()
