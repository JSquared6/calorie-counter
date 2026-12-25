#!/usr/bin/env python3
"""Builds js/foods-data.js, the food list that ships inside the app.

Source: USDA National Nutrient Database for Standard Reference, Release 28 (public domain), the ASCII files
FOOD_DES.txt, NUT_DATA.txt and WEIGHT.txt. A copy is in github.com/alyssaq/usda-sqlite under data/.

    python3 tools/build-foods.py <folder with the three files>

One line per food, tab separated:  id  name  kcal protein carbs fat fibre sugar satfat sodium(mg)  portions
Nutrients are per 100 g. Portions are "label~grams" joined by "|". Foods in tools/common-foods.tsv come first, under
their everyday names (and, in a third column, the usual portion as label~grams), so a plain search finds them before the long tail.
"""
import json, os, re, sys

src, here = sys.argv[1], os.path.dirname(os.path.abspath(__file__))
rows = lambda f: ([c.strip('~') for c in l.rstrip('\r\n').split('^')] for l in open(os.path.join(src, f), encoding='latin-1'))
KEYS = ['208', '203', '205', '204', '291', '269', '606', '307']   # kcal, protein, carbs, fat, fibre, sugar, sat fat, sodium
nut, port = {}, {}
for r in rows('NUT_DATA.txt'):
    if r[1] in KEYS: nut.setdefault(r[0], {})[r[1]] = float(r[2])
for r in rows('WEIGHT.txt'):
    amt, label, g = float(r[2]), re.sub(r'\s+', ' ', r[3]).strip(), float(r[4])
    if g <= 0 or len(label) > 40: continue
    label = label if amt == 1 else f'{amt:g} {label}'
    port.setdefault(r[0], []).append((label.replace('~', ' ').replace('|', ' '), g))

DROP = re.compile(r'infant formula|babyfood|New Zealand|Australian|trimmed to 1/[48]"|, (choice|select|prime)(,|$)|USDA commodity|mechanically', re.I)
CUT = [r'broilers? or fryers, ', r'separable lean and fat, ', r'trimmed to 0" fat, ', r'all grades, ', r'mature seeds, ', r', commercially prepared', r'^Cereals ready-to-eat, ',
       r', with added vitamin A and vitamin D', r', with added vitamin D', r' \(may have been previously frozen\)', r'^Beverages, ', r'^Snacks, ', r'^Candies, ', r'^Nuts, ', r'^Seeds, ',
       r'^Spices, ', r'^Crustaceans, ', r'^Mollusks, ', r'^Fish, ', r'^Alcoholic beverage, ', r', all commercial varieties', r', enriched, with calcium propionate', r', dry heat', r'^Fast foods?, ']
def tidy(n):
    fast = re.match(r'Fast foods?, ', n, re.I)
    for c in CUT: n = re.sub(c, '', n, flags=re.I)
    n = re.sub(r"\b[A-Z][A-Z'&.]{3,}\b", lambda m: m.group(0).capitalize(), n)   # KELLOGG'S → Kellogg's
    n = re.sub(r'\s+', ' ', n).strip(' ,')
    return n[:1].upper() + n[1:] + (', fast food' if fast else '')
# Portions a person would pick: "medium", one whole thing, a slice, a cup, then ounces. The first one is what the app starts with.
def portions(ps, first):
    out, used = [], set()
    if first: out.append((first.split('~')[0], float(first.split('~')[1]))); used.add(out[0][0])
    fixed = []
    for l, g in ps:
        m = re.match(r'(0\.\d+) (.+)', l)
        if m: l, g = m.group(2), g / float(m.group(1))                  # "0.5 cup" 78 g -> "cup" 156 g
        l = re.sub(r'\s*\([^)]*("|dia|approx)[^)]*\)', '', l)            # drop inch measurements
        l = re.sub(r'^serving 1/2 cup$', 'half cup', l); l = re.sub(r'^(can|bottle) \1', r'\1', l); l = re.sub(r'\btablespoon\b', 'tbsp', l); l = re.sub(r'^56 grams 1 serving$', 'serving', l)
        fixed.append((l.strip(' ,'), g))
    def rank(p):
        l = p[0].lower()
        if re.search(r'\bmedium\b', l): return 0
        if re.search(r'package|unit|roast|nlea|inch|lb|yield|quart|pint|bunch|head|melon|stick|refuse|breast$|with bone', l): return 9
        if re.match(r'extra|mini|small|\w+, (mini|small|snack)|jumbo', l) or re.search(r'\bsmall\b', l): return 3
        if re.match(r'oz\b', l): return 5
        if re.match(r'(fl oz|tsp|leaf|50 |10 )', l): return 6
        if re.match(r'(cup|tbsp)', l): return 2
        return 1
    for l, g in sorted(fixed, key=rank):
        if l and l not in used and len(out) < 6 and g >= .5: used.add(l); out.append((l, g))
    return out
num = lambda v: f'{round(v, 1):g}'

rows_c = [(l.rstrip('\n').split('\t') + [''])[:3] for l in open(os.path.join(here, 'common-foods.tsv')) if l.strip()]
common = [(k, n) for k, n, _ in rows_c]; first = {k: f for k, _, f in rows_c}
names = {r[0]: r for r in rows('FOOD_DES.txt')}
order = [(k, n) for k, n in common]
missing = [k for k, _ in common if k not in names]
if missing: sys.exit(f'common-foods.tsv has ids that are not in the data: {missing}')
picked = {k for k, _ in common}
rest = [(k, tidy(r[2])) for k, r in names.items() if k not in picked and r[1] != '0300' and not DROP.search(r[2])]
order += sorted(rest, key=lambda x: (len(x[1]), x[1]))
out, seen = [], set()
for k, name in order:
    n = nut.get(k, {})
    if not all(x in n for x in KEYS[:4]) or name.lower() in seen: continue
    seen.add(name.lower())
    ps = portions(port.get(k, []), first.get(k, ''))
    out.append('\t'.join([k, name.replace('\t', ' ')] + [num(n[x]) if x in n else '' for x in KEYS] + ['|'.join(f'{l}~{num(g)}' for l, g in ps)]))
text = '\n'.join(out)
with open(os.path.join(here, '..', 'js', 'foods-data.js'), 'w', encoding='utf-8') as f:
    f.write('/* The built-in food list. Made by tools/build-foods.py from the USDA National Nutrient Database, Release 28 (public domain).\n   Per 100 g: kcal, protein, carbs, fat, fibre, sugar, saturated fat, sodium (mg); then portions. Do not edit by hand. */\n')
    f.write(f"'use strict';\nconst FOODS_COMMON = {sum(1 for l in out if l.split(chr(9))[0] in picked)};\nconst FOODS_TEXT = {json.dumps(text, ensure_ascii=False)};\n")
print(len(out), 'foods,', len(text) // 1024, 'KB')
