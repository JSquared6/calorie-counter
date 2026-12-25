#!/usr/bin/env python3
"""Builds js/foods-data.js, the food list that ships inside the app.

Two public domain USDA sources:
  SR    National Nutrient Database for Standard Reference, Release 28: FOOD_DES.txt, NUT_DATA.txt and WEIGHT.txt
        (a copy is in github.com/alyssaq/usda-sqlite under data/). Mostly single foods. Five-digit ids.
  FNDDS Food and Nutrient Database for Dietary Studies 2017-2018, as the FoodData Central CSV files food.csv,
        food_nutrient.csv and food_portion.csv (a copy is in github.com/emtee40/Open_FNDDS under app/src/main/res/raw/).
        What people really eat: dishes, sandwiches, drinks. Seven-digit ids.

    python3 tools/build-foods.py <SR folder> <FNDDS folder>

One line per food, tab separated:  id  name  kcal protein carbs fat fibre sugar satfat sodium(mg)  portions  other names
Nutrients are per 100 g. Portions are "label~grams" joined by "|", and the first may
end in "~how many to start with"; other names (joined by ";") are searched, never shown.
Everyday foods come first, so a plain search finds them before the long tail:
  common-foods.tsv  SR id, everyday name, usual portion, other names
  dishes.tsv        FNDDS id, everyday name, usual portion, other names
  mixes.tsv         name, portion, other names, ingredients as id*grams (F = FNDDS id minus 1097510): simple meals neither
                    source has, added up here from their parts
"""
import csv, json, os, re, sys

src, fnd, here = sys.argv[1], sys.argv[2], os.path.dirname(os.path.abspath(__file__))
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

DROP = re.compile(r'(boiled|baked|frozen).*, drained, with salt$|infant formula|babyfood|New Zealand|Australian|trimmed to 1/[48]"|, (choice|select|prime)(,|$)|USDA commodity|mechanically|Alaska Native|Apache|Navajo|Hopi|Northern Plains|Shoshone|industrial|, enhanced|imported, |variety meats and by-products', re.I)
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
    if any('without flavor packet' in l for l, g in ps): ps = [(l, g) for l, g in ps if l != 'packet']   # that "packet" is the seasoning alone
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

tsv = lambda f, n: [(l.rstrip('\n').split('\t') + [''] * n)[:n] for l in open(os.path.join(here, f), encoding='utf-8') if l.strip()]
names = {r[0]: r for r in rows('FOOD_DES.txt')}

# ---------- FNDDS ----------
table = lambda f: csv.DictReader(open(os.path.join(fnd, f), encoding='utf-8'))
fname = {f['fdc_id']: re.sub(r'\s+', ' ', f['description']).strip() for f in table('food.csv')}
FK = {'1008': '208', '1003': '203', '1005': '205', '1004': '204', '1079': '291', '2000': '269', '1258': '606', '1093': '307'}
for r in table('food_nutrient.csv'):
    if r['nutrient_id'] in FK: nut.setdefault(r['fdc_id'], {})[FK[r['nutrient_id']]] = float(r['amount'])
fport, usual = {}, {}
for r in sorted(table('food_portion.csv'), key=lambda r: int(r['seq_num'])):
    l, g = r['portion_description'].strip(), float(r['gram_weight'])
    if g <= 0: continue
    if l == 'Quantity not specified': usual[r['fdc_id']] = g; continue
    if l.startswith('Guideline') or len(l) > 44 or re.search(r'NS (as|size)|cubic inch|surface inch|\(NFS\)', l): continue
    l = re.sub(r', NFS$|^1 (?=\D)|\s*\([^)]*("|dia|approx|inch)[^)]*\)', '', l).replace('tablespoon', 'tbsp').replace('teaspoon', 'tsp')
    l = re.sub(r', any size$', '', re.sub(r'^1 (?=[\d.]+ (oz|fl))', '', l)).replace('~', ' ').replace('|', ' ').strip()
    if l and len(l) <= 40 and l not in [x for x, _ in fport.get(r['fdc_id'], [])]: fport.setdefault(r['fdc_id'], []).append((l, g))
# The survey says how much people usually have. That amount leads, under its own label when it has one.
def fportions(k, first):
    ps, u = fport.get(k, []), usual.get(k); out = []
    if first and '~' in first: out.append((first.split('~')[0], *map(float, first.split('~')[1:])))
    elif u:
        same = [l for l, g in ps if abs(g - u) < .6]; out.append((min(same, key=len), u) if same else counted(ps, u))
    return (out + [p for p in ps if p[0] != (out[0][0] if out else '')])[:6]
# The survey's amount as something a person can picture: "6 pieces", "1.25 cups", "3 oz". The third value is how many to start with.
WHOLE = re.compile(r'(mini|fun|snack|bite|small|large|thin|thick|cocktail|raw|yield|package|bag|box|can|bottle|order|sausage|pod|kernel|cube|ball|chunk|fl oz|oz\b|cup|tbsp|tsp|\d)', re.I)
def counted(ps, u):
    fl = [g for l, g in ps if l.startswith('fl oz')]   # only drinks have it
    if fl and u >= 100: return ('fl oz', fl[0], round(u / fl[0]))
    for step, most, fits in ((1, 8, lambda l: not WHOLE.search(l)), (.25, 4, lambda l: re.match(r'cup\b', l) and not re.search('raw|miniature|ice', l)), (1, 4, lambda l: l == 'tbsp')):
        for l, g in ps:
            q = round(u / g / step) * step
            if fits(l) and step <= q <= most and abs(q * g - u) <= .04 * u: return (l, g, q)
    q = round(u / 28.35 * 2) / 2
    return ('oz', 28.35, q) if abs(q * 28.35 - u) <= .04 * u else ('g', 1, round(u / 5) * 5 if u >= 20 else round(u, 1))
FDROP = re.compile(r'NS as|baby ?food|infant|toddler|human|as ingredient|for use (on|with)|school|no added fat|fat added|made with (butter|margarine|oil|animal|cooking spray)|cooked with|reduced sodium|low sodium|lower sodium|Gerber|Enfamil|Similac|frozen meal|usda|industrial', re.I)
def ftidy(n):
    n = re.sub(r', NFS\b|\bNFS\b,? ?', '', n)
    n = re.sub(r'^Soft drink, (cola|pepper type|ginger ale|root beer|cream soda)', lambda m: m.group(1).capitalize(), n)
    n = re.sub(r'McDonalds\b', "McDonald's", n); n = re.sub(r"\b[A-Z][A-Z'&.]{3,}\b", lambda m: m.group(0).capitalize(), n)
    n = n.replace('submarine sandwich', 'sub sandwich').replace('Frankfurter or hot dog', 'Hot dog').replace(' or turkey', '/turkey'); n = re.sub(r'\s+,', ',', re.sub(r'\s+', ' ', n)).strip(' ,')
    return n[:1].upper() + n[1:]

# ---------- everyday foods first, then the long tail ----------
common, dishes, mixes = tsv('common-foods.tsv', 4), tsv('dishes.tsv', 4), tsv('mixes.tsv', 4)
missing = [r[0] for r in common if r[0] not in names] + [r[0] for r in dishes if r[0] not in fname]
if missing: sys.exit(f'ids that are not in the data: {missing}')
out, seen = [], set()
def put(k, name, n, ps, alias=''):
    if not all(x in n for x in KEYS[:4]) or name.lower() in seen: return
    seen.add(name.lower())
    ps = [x for x in ps if x[1] >= 0.1]
    out.append('\t'.join([k, name.replace('\t', ' ')] + [num(n[x]) if x in n else '' for x in KEYS] + ['|'.join('~'.join([l, f'{g:g}' if q and l == 'oz' else num(g)] + [f'{x:g}' for x in q if x != 1]) for l, g, *q in ps), alias]))
for k, name, first, alias in common: put(k, name, nut.get(k, {}), portions(port.get(k, []), first), alias)
for k, name, first, alias in dishes: put(k, name, nut.get(k, {}), fportions(k, first), alias)
for name, label, alias, parts in mixes:
    items = [(str(1097510 + int(i[1:])) if i[0] == 'F' else i, float(g)) for i, g in (p.split('*') for p in parts.split())]
    lost = [i for i, _ in items if i not in nut]
    if lost: sys.exit(f'{name}: no such ingredient {lost}')
    w = sum(g for _, g in items); n = {x: sum(nut[i][x] * g for i, g in items) / w for x in KEYS if all(x in nut[i] for i, _ in items)}   # unknown in one part: unknown in the whole
    put('m-' + re.sub(r'[^a-z]+', '-', name.lower()), name, n, [(label, w)], alias)
everyday = len(out); used = {r[0] for r in common + dishes}
rest = [(k, tidy(r[2]), portions(port.get(k, []), '')) for k, r in names.items() if k not in used and r[1] != '0300' and not DROP.search(r[2])]
rest += [(k, ftidy(n), fportions(k, '')) for k, n in fname.items() if k not in used and len(n) <= 66 and not FDROP.search(n)]
for k, name, ps in sorted(rest, key=lambda x: (len(x[1]), x[1])): put(k, name, nut.get(k, {}), ps)
text = '\t'.join('\n'.join(c) for c in zip(*(l.split('\t') for l in out), strict=True))   # column by column: gzip packs like with like, a fifth smaller
with open(os.path.join(here, '..', 'js', 'foods-data.js'), 'w', encoding='utf-8') as f:
    f.write('/* The built-in food list. Made by tools/build-foods.py from two public domain USDA databases (Standard Reference 28 and FNDDS 2017-2018).\n   Per 100 g: kcal, protein, carbs, fat, fibre, sugar, saturated fat, sodium (mg); then portions, then other names. Kept column by column\n   (all the ids, then all the names, and so on), which makes the download a fifth smaller. Do not edit by hand. */\n')
    f.write(f"'use strict';\nconst FOODS_COMMON = {everyday};\nconst FOODS_TEXT = {json.dumps(text, ensure_ascii=False)};\n")
print(len(out), 'foods,', everyday, 'everyday,', len(text.encode()) // 1024, 'KB')
