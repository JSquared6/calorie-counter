"""What both USDA sources have in common: the nutrients the app shows, portions, and text."""

import re
from typing import NamedTuple

NUTRIENT_COUNT = 8

# Where each nutrient of a food goes: the order of NUTRIENTS in js/core/nutrients.js.
KCAL, PROTEIN, CARBS, FAT, FIBRE, SUGAR, SATURATED_FAT, SODIUM = range(NUTRIENT_COUNT)

# A food without these four is left out.
REQUIRED = (KCAL, PROTEIN, CARBS, FAT)

MOST_PORTIONS = 6
LONGEST_LABEL = 40
GRAMS_PER_OUNCE = 28.35


class Portion(NamedTuple):
    """One way to measure a food: `medium banana`, 118 g. `count` is how many the app starts with, when we know."""

    label: str
    grams: float
    count: float | None = None


def portion_from_text(text):
    """Reads `label~grams` or `label~grams~count`, as in common-foods.tsv and dishes.tsv."""
    label, *numbers = text.split('~')
    return Portion(label, *map(float, numbers))


def without_separators(text):
    """The list uses ~ and | between portions, so a label can't have them."""
    return text.replace('~', ' ').replace('|', ' ')


def soften_capitals(name):
    """KELLOGG'S becomes Kellogg's. Words of up to three letters stay: they are often abbreviations."""
    return re.sub(r"\b[A-Z][A-Z'&.]{3,}\b", lambda match: match.group(0).capitalize(), name)


def start_with_capital(text):
    """The text with its first letter as a capital, and the rest as it is."""
    return text[:1].upper() + text[1:]
