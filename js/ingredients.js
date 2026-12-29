/* Reads a recipe the way people write one ("2 cups rice", "1 (15 oz) can black beans, drained", "salt to taste") and turns
   each line into a food from the list and an amount in grams. Nothing is asked of anyone else: it all happens here.
   A line it isn't sure of says so (ask), so the person can check it. The food it picked is always on screen. */
'use strict';

// What recipes mean by a word, which is often not what a search finds first: "rice" is dry and "chicken breast" is raw.
// names (with ; between) | food id | e: grams of one   k: grams in a can or package   c: grams in a cup   d: how much of a can is food once it's drained   s: a seasoning, so no amount means next to nothing
const GROCERY = `egg;whole egg;beaten egg|01123|e50
egg white|01124|e33
egg yolk;yolk|01125|e17
milk;whole milk|01077
2% milk;reduced fat milk|01079
1% milk;low fat milk|01082
skim milk;fat free milk;nonfat milk|01085
buttermilk|1097527
evaporated milk|1097537|k354
condensed milk;sweetened condensed milk|1097540|k397
almond milk|14091
oat milk|m-oat-milk
soy milk|16222
coconut milk|1100591|k400,c240
coconut cream|1100591|k400,c240
heavy cream;whipping cream;heavy whipping cream;double cream;cream|01053|c240
half and half|01049
sour cream|01056|k227
greek yogurt;plain greek yogurt|01293|k170,c245
yogurt;plain yogurt;yoghurt|01116|k227
butter;unsalted butter;salted butter|01001|e113
margarine|1103826|e113
ghee;clarified butter|1103844
shortening;crisco;lard|04002
olive oil;extra virgin olive oil;evoo|04053
oil;vegetable oil;canola oil;cooking oil;neutral oil;sunflower oil;avocado oil;peanut oil;corn oil;grapeseed oil|04582
coconut oil|04047
sesame oil;toasted sesame oil|04058
cheddar;cheddar cheese;cheese;shredded cheese;grated cheese;sharp cheddar|01009|c113,k227
mozzarella;mozzarella cheese|01028|c112,k227
monterey jack;monterey jack cheese;pepper jack;pepper jack cheese;jack cheese|1098018|k227
colby jack;colby jack cheese|1098011|k227
colby;colby cheese|1098010|k227
mexican cheese;mexican blend;mexican cheese blend;mexican blend cheese;taco cheese|01251|k227
parmesan;parmesan cheese;parmigiano reggiano;parmigiano;pecorino;pecorino romano;romano cheese;romano|01032
swiss;swiss cheese|01040|c108
gruyere;gruyere cheese|1098016
provolone;provolone cheese|1098031|e21
american cheese;velveeta|1098061|e21,k454
feta;feta cheese|01019|k170
goat cheese;chevre|01159|k113,c225
blue cheese;gorgonzola|01004
cotija;cotija cheese|1098043
queso fresco|1098042
cream cheese|01017|e226,k226
ricotta;ricotta cheese|01036|k425
cottage cheese|01012|k454,c225
chicken breast;chicken;chicken breast half;chicken tenderloin;chicken tender;chicken cutlet|05062|e200,c140
rotisserie chicken|05064|e550
cooked chicken;shredded chicken;cooked chicken breast;leftover chicken;cooked shredded chicken|05064|e172
chicken thigh|05096|e115
bone in chicken thigh;skin on chicken thigh|05091|e150
chicken drumstick;chicken leg;drumstick|05075|e95
chicken wing;wing|05100|e60
whole chicken|05006|e920
ground chicken|05332|k454
canned chicken|05311|k125
ground turkey|05305|k454
turkey breast|05219
cooked turkey;leftover turkey|05220
ground beef;hamburger meat;minced beef;beef mince;mince;ground chuck;lean ground beef;hamburger|23567|k454
beef stew meat;stew meat;stewing beef;beef for stew;stew beef|23093
chuck roast;beef chuck roast;beef chuck;pot roast;beef roast;chuck;braising steak|23143|e1360
sirloin;sirloin steak;steak;round steak;beef;stir fry beef;beef strip|13954|e225
flank steak;skirt steak|13970|e680
ribeye;ribeye steak;rib eye steak|23230|e326
brisket;beef brisket|13904
corned beef|13346
short rib;beef short rib|23128
ground pork;pork mince;minced pork|10219|k454
pork chop;pork loin chop;pork loin;pork loin roast;boneless pork chop|10020|e150
pork tenderloin|10218|e450
pork shoulder;pork butt;boston butt;pork roast;pork|10070
spare rib;pork rib;baby back rib;rib|10192
bacon|10862|e11.5
raw bacon|10123|e28
turkey bacon|1098627|e11
ham;cooked ham;diced ham|07029|c140
venison;deer;deer burger;deer meat;ground venison;ground deer;venison burger;deer steak;venison steak|17164
prosciutto;pancetta|1098295|e9.2
italian sausage;sausage;pork sausage;breakfast sausage;hot italian sausage;sausage meat;ground sausage|07036|e91,k454
kielbasa;smoked sausage;andouille;andouille sausage;polish sausage|07970|e396,k396
chorizo|07019|e60
pepperoni|1098699|e2
hot dog;frankfurter|1098669|e57
ground lamb;lamb mince|17224
salmon;salmon fillet|15236|e170
canned salmon|15083|k213
tuna;canned tuna;tuna in water;chunk light tuna;tuna fish|15121|k142
cod;white fish;cod fillet;fish fillet;fish;haddock;halibut|15015|e170
tilapia;tilapia fillet|15261|e116
shrimp;prawn;raw shrimp|15149|e8
cooked shrimp|15151|e6
scallop|1099145|e13
crab;crab meat;crabmeat;lump crab meat|1099117|k170
imitation crab|15138
clam;canned clam|1099109|k184
anchovy;anchovy fillet|1098766|e4,k45
tofu;firm tofu;extra firm tofu|16126|e400,k400
tempeh|16114|k227
black bean|16018|k425
kidney bean;red bean;dark red kidney bean|16033|k260,d.6
pinto bean|16043|k260,d.6
white bean;cannellini bean;great northern bean;navy bean;butter bean;canned bean;bean|16026|k425
chickpea;garbanzo bean;garbanzo|16057|k255,d.6
baked bean;pork and bean|16009|k454
refried bean|1100411|k454
chili bean;ranch style bean|16026|k425
dried black bean;dry black bean|16014
dried pinto bean;dry pinto bean|16042
dried white bean;dry white bean;dried navy bean;dry navy bean;dried bean;dry bean|16049
dried kidney bean;dry kidney bean|16027
dried chickpea;dry chickpea|16056
lentil;brown lentil;green lentil;dried lentil;dry lentil|16069|k454
red lentil|16144
cooked lentil;canned lentil|16070|k255,d.6
split pea;dried split pea;green split pea|16085|c197
rice;white rice;long grain rice;long grain white rice;uncooked rice;uncooked white rice;basmati rice;jasmine rice;arborio rice;basmati;jasmine;sushi rice|20044
brown rice;uncooked brown rice|20036
instant rice;minute rice|20048
cooked rice;cooked white rice;steamed rice;leftover rice|20045
cooked brown rice|20037
farro;spelt;wheat berry|20140
quinoa;uncooked quinoa;dry quinoa|20035
cooked quinoa|20137
couscous|20028
bulgur;bulgur wheat|20012
barley;pearl barley;pearled barley|20005
pasta;spaghetti;penne;macaroni;elbow macaroni;rotini;fettuccine;linguine;fusilli;rigatoni;ziti;farfalle;bow tie pasta;shell pasta;angel hair;orzo;dry pasta;uncooked pasta;ditalini;noodle;shell|20120|k454,c100
lasagna noodle;lasagna sheet;lasagna;lasagne sheet;lasagne|20120|e20,k454
whole wheat pasta;whole wheat spaghetti|20124|k454,c100
cooked pasta;cooked spaghetti;cooked macaroni;cooked noodle|20121
egg noodle|20109|k340
rice noodle;rice vermicelli|20133|k227
ramen;ramen noodle;instant ramen|06583|e81,k81
tortellini;cheese tortellini|1102176|k255
ravioli;cheese ravioli|1102151|k255
gnocchi;potato gnocchi|1102087|k500
oat;rolled oat;old fashioned oat;quick oat;oatmeal|08120
flour;all purpose flour;plain flour;ap flour;white flour|20081
self rising flour;self raising flour|20082
bread flour|20083|c127
cake flour|20084|c114
whole wheat flour;wholemeal flour|20080
almond flour;almond meal;ground almond|12061|c96
cornmeal;polenta;yellow cornmeal|20020|c140
cornstarch;corn starch;cornflour|20027
bread crumb;breadcrumb;dry bread crumb|18079
seasoned bread crumb;italian bread crumb|18376
panko;panko bread crumb;panko breadcrumb|18079|c55
cracker;ritz cracker;butter cracker;ritz|1101291|e3,k97,c80
saltine;saltine cracker|18228|e3,c70
corn flake;cornflake;corn flake cereal|08020|c28
rice krispie;crisp rice cereal;rice cereal|1101799|c26
oreo;oreo cookie;chocolate sandwich cookie|1100986|e14,k405
instant pudding;instant vanilla pudding;vanilla pudding;vanilla pudding mix;instant vanilla pudding mix;pudding mix;instant pudding mix|19202|k99
cheddar cheese soup;cheese soup|06011|k298
graham cracker;graham cracker crumb|1101276|e14,c100
stuffing mix;stuffing|18081|k170
crouton|18242
bread;white bread;sandwich bread|18069|e29,c45
whole wheat bread|18075|e32,c45
french bread;baguette;crusty bread;italian bread;sourdough bread;sourdough|18029|e250,k450,c45
hamburger bun;burger bun;bun|1100687|e52,k416
hot dog bun|1100686|e45,k360
slider bun;dinner roll;slider roll|1100684|e28,k336
english muffin|18258|e57
pita;pita bread|18041|e60
naan|1100638|e90
flour tortilla;tortilla|18364|e48,k480
corn tortilla|18363|e24
taco shell;tostada shell;tostada|18360|e13,k156
tortilla chip;corn chip|19056|k280,c26
pie crust;pie shell;pastry crust;refrigerated pie crust|18948|e229,k458
graham cracker crust;graham cracker pie crust|18942|e183
puff pastry;puff pastry sheet|18337|e245,k490
phyllo dough;phyllo;filo pastry|18338|e19,k454
pizza dough;bread dough;pizza crust dough|18631|e454,k391
crescent roll;crescent roll dough;crescent dough;refrigerated crescent roll|18014|e28,k227
biscuit dough;refrigerated biscuit;canned biscuit;biscuit|18633|e58,k464
wonton wrapper|18368|e8
egg roll wrapper|18368|e32
sugar;white sugar;granulated sugar;caster sugar;cane sugar;superfine sugar|19335
brown sugar;light brown sugar;dark brown sugar;coconut sugar;palm sugar|19334|c213
powdered sugar;confectioner sugar;confectioners sugar;icing sugar|19336|c120
honey|19296
maple syrup|19353
corn syrup;light corn syrup|1103949
molasses|19304
agave;agave nectar;agave syrup|1103957
chocolate chip;semisweet chocolate chip;semi sweet chocolate chip;semisweet chocolate;dark chocolate chip|19080|c170,k340
milk chocolate chip;milk chocolate|19120|k326
dark chocolate|19904|k100
white chocolate;white chocolate chip|1104034|c170,k311
cocoa powder;cocoa;unsweetened cocoa;unsweetened cocoa powder|19165
marshmallow;mini marshmallow;miniature marshmallow|1104077|e7,k283
vanilla;vanilla extract;pure vanilla extract|02050|s1
whipped topping;cool whip|1097903|k226
pumpkin;pumpkin puree;canned pumpkin|11424|k425
applesauce;apple sauce|1102646
cherry pie filling|1102659|k595
apple pie filling|1102648|k595
cream of mushroom soup;condensed cream of mushroom soup;cream of mushroom|06043|k298
cream of chicken soup;condensed cream of chicken soup;cream of chicken|06016|k298
cream of celery soup;cream of celery|06043|k298
tomato soup;condensed tomato soup|06159|k305
onion soup mix;dry onion soup mix|06094|k39,e39
chicken broth;chicken stock;chicken bone broth;stock;broth;turkey broth;turkey stock|06194|k411
beef broth;beef stock|06611|k411
vegetable broth;vegetable stock;veggie broth|06700|k411
bouillon cube;chicken bouillon cube;beef bouillon cube;stock cube;chicken stock cube;chicken bouillon;beef bouillon;bouillon;better than bouillon|06080|e4,s1,c96
tomato;fresh tomato;vine tomato|11529|e123
roma tomato;plum tomato|11529|e62
cherry tomato;grape tomato|11529|e17,c149,k283
canned tomato;diced tomato;whole tomato;chopped tomato;petite diced tomato;fire roasted tomato;whole peeled tomato;san marzano tomato|11531|k411,c240
crushed tomato|11693|k794
stewed tomato|11533|k411
rotel;tomato and green chile;diced tomato with green chile;tomato with green chile;rotel tomato;tomato with green chili;tomato and green chili|11537|k283
tomato sauce;tomato passata;passata;tomato puree|11549|k425
tomato paste;tomato puree concentrate|11546|k170
sun dried tomato|11955
sun dried tomato in oil|11956
pasta sauce;spaghetti sauce;marinara;marinara sauce;tomato basil sauce|06931|k680,c260
alfredo sauce|1098143|k425
pizza sauce|06931|k397,c250
enchilada sauce;red enchilada sauce|1103298|k283
green enchilada sauce|1103299|k283
salsa;picante sauce|06164|k454
salsa verde;tomatillo salsa|27028|k454
green chile;green chili;diced green chile;diced green chili;chopped green chile;chopped green chili|31015|k113
onion;yellow onion;white onion;red onion;brown onion;sweet onion;vidalia onion|11282|e110
green onion;scallion;spring onion|1103363|e15,s1
shallot|11677|e30
leek|1103357|e90
garlic;garlic clove;minced garlic;clove garlic|11215|e3,s1
ginger;fresh ginger;ginger root;gingerroot|11216|e15,s1
carrot|11124|e61
baby carrot|11124|e10,k454
celery;celery stalk;celery rib;celery stick|11143|e40
bell pepper;red bell pepper;red pepper;yellow bell pepper;orange bell pepper;yellow pepper;sweet pepper;orange pepper;capsicum|11821|e119
green bell pepper;green pepper|11333|e119
jalapeno;jalapeno pepper;serrano;serrano pepper;chile pepper;chili pepper;thai chili;red chili;green chilli;red chilli;chilli|11979|e14,s1
poblano;poblano pepper|1103368|e65
mushroom;button mushroom;cremini mushroom;baby bella mushroom;portobello mushroom;white mushroom;baby bella|11260|e18,k227
potato;russet potato;yukon gold potato;gold potato;white potato;baking potato;yellow potato|11352|e213
red potato;baby potato;new potato;fingerling potato|11355|e80
sweet potato;yam|11507|e130
hash brown;frozen hash brown;hash brown potato|11390|k850
tater tot|1103011|k907,e8
french fry;frozen french fry|1102956|k907
broccoli;broccoli floret|11090|e350,k340
frozen broccoli|11092|k340
cauliflower;cauliflower floret|11135|e588
cauliflower rice;riced cauliflower|11135|k340
spinach;baby spinach;fresh spinach|11457|k170
frozen spinach;frozen chopped spinach|11463|k284
kale|11233|e200
cabbage;green cabbage|11109|e908
red cabbage|11112|e839
napa cabbage;chinese cabbage|11109|e840
coleslaw mix|11109|k397
bok choy;pak choi|11116|e150
lettuce;romaine;romaine lettuce;iceberg lettuce;lettuce leaf|11251|e600,s1
arugula|11959
zucchini;courgette|11477|e196
yellow squash;summer squash|1103378|e200
butternut squash|11485|e1000
acorn squash|11482|e431
eggplant;aubergine|11209|e458
cucumber;english cucumber|11205|e301
asparagus|11011|e15
green bean;string bean|11052|k411
canned green bean|11056|k262,d.6
corn;corn kernel;frozen corn;sweet corn;whole kernel corn;canned corn|11167|e90,k285,d.66
creamed corn;cream style corn|1103507|k418
hominy|20030|k425
pea;frozen pea;green pea;sweet pea|11312|k340
pea and carrot;frozen pea and carrot|11322|k340
mixed vegetable;frozen mixed vegetable;frozen vegetable;stir fry vegetable;frozen stir fry vegetable|11583|k340
rutabaga;swede;turnip root|11435|e386
black eyed pea;blackeyed pea;cowpea|1100427|k255,d.6
brussels sprout;brussel sprout|11098|e19
snow pea;snap pea;sugar snap pea|1103377
bean sprout|11043
beet|11080|e82
radish|11429|e4.5
parsnip|11298|e120
turnip|11564|e122
olive;black olive;kalamata olive|1103680|e4,k170
green olive|1103679|e4
artichoke heart;artichoke|1103334|k240
avocado|09037|e150
apple;granny smith apple|09003|e182
banana;ripe banana;overripe banana|09040|e118
lemon juice;fresh lemon juice|09152|e48
lime juice;fresh lime juice|09160|e44
lemon|1102594|e65,s1
lime|1102596|e65,s1
orange juice|09206|e86
orange|09200|e131
pineapple;pineapple chunk;pineapple tidbit;crushed pineapple|09266|k567,e905
strawberry|09316|e12,k454
blueberry|09050
raspberry|09302
blackberry|09042
cranberry;fresh cranberry|09078|k340
dried cranberry;craisin|09079|c120
raisin|09298
date;medjool date|09421|e24,c150
peach|09236|e150,k411
pear|09252|e178
mango|09176|e200
almond|12061|e1.2
sliced almond;slivered almond|12061|c92
walnut|12155|e4
pecan|12142|e1.5
cashew|12085|e1.5
peanut;roasted peanut|16087|e1
pistachio|12151|e0.7
pine nut|1100548
peanut butter;creamy peanut butter;crunchy peanut butter|16098
almond butter|12195
tahini|1100609
coconut flake;shredded coconut;flaked coconut;sweetened coconut;desiccated coconut;coconut|12179|k199
sesame seed|1100608|s1
chia seed|12006
flaxseed;flax seed;flax meal;flaxseed meal;ground flaxseed;ground flax|12220|c112
sunflower seed|12036
soy sauce;low sodium soy sauce;tamari;coconut aminos;light soy sauce;dark soy sauce|16123
teriyaki sauce|1100459
hoisin;hoisin sauce|1100455
oyster sauce|1100181
fish sauce|1099270
worcestershire;worcestershire sauce|06971
sriracha|06631|s1
hot sauce;tabasco;buffalo sauce;tabasco sauce;frank red hot|1103683|s1
bbq sauce;barbecue sauce|06150
ketchup;catsup|11935
mustard;dijon mustard;yellow mustard;dijon;whole grain mustard;spicy brown mustard|02046|s1
mayonnaise;mayo|04025
ranch;ranch dressing|04639
ranch seasoning;ranch mix;ranch dressing mix;ranch seasoning mix;dry ranch mix|06094|k28,e28,s1
italian dressing|1103878
pesto;basil pesto|1103851|c232
miso;miso paste;white miso|16112
curry paste;red curry paste;green curry paste;thai red curry paste;gochujang|16112
jam;jelly;preserve;apricot preserve;strawberry jam|19297|c320
relish;pickle relish;sweet relish|11945
pickle;dill pickle|1103668|e65
caper|02054|s1
vinegar;apple cider vinegar;cider vinegar;white vinegar;red wine vinegar;rice vinegar;white wine vinegar;rice wine vinegar;distilled vinegar;sherry vinegar;malt vinegar|02048
balsamic vinegar;balsamic|02069
balsamic glaze|19304|s1
white wine;dry white wine;cooking wine;sherry;dry sherry;shaoxing wine;rice wine;mirin|14106|c235
red wine;dry red wine|14096|c235
beer;lager|14003|e355,k355
coffee;brewed coffee;espresso|14209
gelatin;jello;jell o|19172|k85
pancake mix;baking mix;bisquick|18297|c125
cake mix;yellow cake mix;chocolate cake mix|18152|k432
brownie mix|18152|k520
taco seasoning;taco seasoning mix;fajita seasoning|02075|k28,e28,s1,c136
chili seasoning;chili seasoning mix|02076|k35,e35,s1,c136
gravy mix;brown gravy mix;au jus mix;au jus gravy mix|06118|k25,e25,s1
chili powder|02009|s1,c128
garlic powder|02020|s1
onion powder|02026|s1
paprika;smoked paprika;sweet paprika|02028|s1
cumin;ground cumin|02014|s1
cinnamon;ground cinnamon|02010|s1
curry powder;garam masala|02015|s1
nutritional yeast|18375|c80
yeast;active dry yeast;instant yeast;dry yeast|18375|k7,e7,s1
baking powder|18371|s1
protein powder;whey protein;whey protein powder|14066|e32
hummus|16158
guacamole|1102734
kimchi|1103667
sauerkraut|1103568|k411
salt;kosher salt;sea salt;table salt;fine salt;fine sea salt|02047|s1`;
// Next to no calories, however much a recipe takes of it.
const NOTHING = new Set('water|ice|ice cube|salt|pepper|black pepper|white pepper|cayenne|cayenne pepper|red pepper flake|pepper flake|chili flake|chilli flake|chile flake|red chili flake|oregano|basil|basil leaf|thyme|rosemary|sage|parsley|flat leaf parsley|italian parsley|cilantro|coriander|dill|mint|mint leaf|chive|tarragon|marjoram|bay leaf|bay|turmeric|allspice|nutmeg|clove|cardamom|coriander seed|cumin seed|fennel seed|celery seed|celery salt|mustard powder|mustard seed|italian seasoning|italian herb|herb|mixed herb|herbes de provence|seasoning|seasoned salt|seasoning salt|season salt|old bay|old bay seasoning|cajun seasoning|creole seasoning|everything bagel seasoning|poultry seasoning|pumpkin pie spice|chinese five spice|five spice|lemon pepper|garlic salt|onion salt|peppercorn|spice|msg|accent|saffron|sumac|baking soda|bicarbonate of soda|cream of tartar|cooking spray|nonstick cooking spray|nonstick spray|pam|food coloring|liquid smoke|lemon zest|lime zest|orange zest|zest|lemon wedge|lime wedge|stevia|almond extract|peppermint extract|xanthan gum|toothpick|skewer|lemongrass|star anise'.split('|').map(s => s.split(' ').map(oneOf).join(' ')));
// Words that say how it is cut, bought or served, and not what it is.
const HOW = new Set(`fresh freshly large medium small big jumbo extra chopped diced minced sliced slices slice shredded grated crushed ground peeled cored seeded deseeded pitted trimmed cubed cube cubes halved halves half quartered torn crumbled melted softened cold warm hot lukewarm boiling room temperature uncooked raw drained rinsed undrained thawed frozen canned can finely coarsely roughly thinly thickly thin thick lightly packed heaping level scant rounded boneless skinless bone skin on in lean unsalted salted regular plain organic natural whole leftover ripe firm good quality store bought homemade favorite your choice about approximately optional divided plus more each additional extra virgin bite sized size pieces piece strips strip chunks chunk rings wedges matchsticks julienned toasted roasted leaves leaf florets stalks stalk ribs heads bulb cloves sprig sprigs bunch kernels patted beaten sifted mashed squeezed pure original classic brand kraft heinz campbells hunts mccormick philadelphia sweet yellow white red green brown baby mini unsweetened sweetened old fashioned long grain all purpose thick cut center style sharp mild and the of a an g oz lb kg ml cup tbsp tsp with their liquid temp cut very good`.split(/\s+/).map(oneOf));
let SHELF = null;
function shelf() {
  if (SHELF) return SHELF;
  return SHELF = GROCERY.split('\n').flatMap(l => { const [names, id, more = ''] = l.split('|'), x = { key: 'u:' + id }; for (const m of more.split(',')) if (m) x[m[0]] = +m.slice(1); return names.split(';').map(name => ({ ...x, words: name.split(' ').map(oneOf), name })); });
}

/* ---------- one line: the amount, the unit, and what is left ---------- */
const FRACS = { '½': '1/2', '⅓': '1/3', '⅔': '2/3', '¼': '1/4', '¾': '3/4', '⅕': '1/5', '⅖': '2/5', '⅗': '3/5', '⅘': '4/5', '⅙': '1/6', '⅚': '5/6', '⅛': '1/8', '⅜': '3/8', '⅝': '5/8', '⅞': '7/8' };
const NUM = '(?:\\d+\\s+\\d+\\/\\d+|\\d+\\/\\d+|\\d{1,3}(?:,\\d{3})+|\\d*[.,]\\d+|\\d+)', NUMBER_WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, eight: 8, ten: 10, twelve: 12, dozen: 12, 'a dozen': 12, 'half a': .5, 'half an': .5, 'a half': .5, 'a couple': 2, 'a couple of': 2, 'a few': 3 };
const toNum = s => { s = s.trim(); const m = s.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/); return m ? (+m[1] || 0) + (+m[3] ? m[2] / m[3] : 0) : readNum(s); };
// grams, or teaspoons, in one of each
const WEIGH = { g: 1, kg: 1000, mg: .001, oz: OZ, lb: 453.6 }, SPOON = { tsp: 1, tbsp: 3, cup: 48, 'fl oz': 6, pint: 96, quart: 192, gallon: 768, ml: .2, l: 200, dl: 20, pinch: .06, dash: .12, drizzle: 2, splash: 2, knob: 3, handful: 12 };
const MEASURES = [['fl oz', 'fl\\.? ?oz\\.?|fluid ounces?'], ['tbsp', 'tablespoons?|tbsps?\\.?|tbs\\.?|tbl\\.?'], ['tsp', 'teaspoons?|tsps?\\.?'], ['cup', 'cups?|c\\.?(?= )'], ['kg', 'kilograms?|kilos?|kgs?\\.?'], ['mg', 'mg'], ['g', 'grams?|gr?m?s?\\.?'], ['lb', 'pounds?|lbs?\\.?|#'], ['oz', 'ounces?|ozs?\\.?'], ['ml', 'millilit(?:er|re)s?|mls?\\.?'], ['dl', 'dls?'], ['l', 'lit(?:er|re)s?|l'], ['pint', 'pints?|pts?\\.?'], ['quart', 'quarts?|qts?\\.?'], ['gallon', 'gallons?|gals?\\.?'],
  ['pinch', 'pinch(?:es)?'], ['dash', 'dash(?:es)?'], ['drizzle', 'drizzle'], ['splash', 'splash'], ['knob', 'knob'], ['handful', 'handfuls?']].map(([u, w]) => [u, new RegExp(`^(?:${w})(?![a-z])\\s*(?:of\\s+)?`)]);
const PACKS = /^(cans?|tins?|jars?|packages?|sleeves?|packets?|pkgs?\.?|pks?\.?|packs?|boxe?s?|bags?|cartons?|bottles?|containers?|tubs?|envelopes?|pouch(?:es)?|blocks?|tubes?|logs?|sachets?)(?![a-z])\s*(?:of\s+)?/;
const COUNTS = /^(cloves?|slices?|stalks?|ribs?|heads?|bunch(?:es)?|ears?|fillets?|filets?|sticks?|sprigs?|leaf|leaves|pieces?|links?|sheets?|lo(?:af|aves)|rashers?|strips?|scoops?|balls?|squares?|cubes?|bulbs?|wedges?|rounds?)(?![a-z])\s*(?:of\s+)?/;
const single = w => ({ leaves: 'leaf', loaves: 'loaf', bunches: 'bunch', boxes: 'box', pouches: 'pouch', filet: 'fillet', filets: 'fillet', rasher: 'slice', rashers: 'slice' })[w] || w.replace(/\.$/, '').replace(/s$/, '');
const tidy = s => String(s).replace(/(\d)?\s?([½⅓⅔¼¾⅕⅖⅗⅘⅙⅚⅛⅜⅝⅞])\s*/g, (m, d, f) => `${d ? d + ' ' : ' '}${FRACS[f]} `).normalize('NFKC').replace(/⁄/g, '/').replace(/[\u200b-\u200f\ufeff]/g, '').replace(/\s+/g, ' ').trim();
// "2 x 400g tins", "1 (14.5 oz) can", "3 cloves", "1 cup (125 g)". Returns { q, unit, kind: 'weigh' | 'spoon' | 'pack' | 'count' | '', g: grams the line itself gives | null, size, rest }
function readAmount(line) {
  let s = tidy(line).replace(/^[^\p{L}\p{N}(.]+/u, '').replace(/^\.(?!\d)/, '').replace(/(\d)\s*-\s*(\d+\/\d+)/, '$1 $2').replace(/(\d)\s*[–—]\s*(\d)/g, '$1-$2');
  s = s.replace(/^(\d*\s*\d*\/?\d*\s*)T(?:bs)?\.? (?=[a-zA-Z])/, '$1tbsp ').replace(/^(\d[\d\s/.]*)t\.? (?=[a-zA-Z])/, '$1tsp ').toLowerCase();
  const out = { q: null, unit: '', kind: '', g: null, size: '', rest: '' }, unitAt = t => { for (const [u, re] of MEASURES) { const m = t.match(re); if (m) return [u, t.slice(m[0].length)]; } return null; };
  const juice = s.match(/^(?:the )?(juice|zest)(?: and (?:juice|zest))?(?: (?:of|from))? (.*)$/); if (juice) { const a = readAmount(juice[2]); return { ...a, q: a.q ?? 1, rest: `${a.rest.replace(/s$/, '')} ${/juice/.test(s.slice(0, 20)) ? 'juice' : 'zest'}` }; }
  s = s.replace(/^(?:about|approximately|approx\.?|around|scant|heaping|generous|a generous|a good|a scant|a heaping|up to)\s+/, '');
  let m = s.match(new RegExp(`^(${NUM})(?!\\s*%)(?:\\s*(?:-|to|or)\\s*(${NUM})(?!\\s*%)(?!\\s*-?\\s*(?:oz|ounce|lb|pound|g\\b|inch)[^a-z]*(?:can|jar|pack|pkg|tin|box|bag)))?\\s*`));
  if (m) { const a = toNum(m[1]), b = m[2] ? toNum(m[2]) : null; out.q = b != null && b > a ? (a + b) / 2 : a; s = s.slice(m[0].length); }
  else if (!/^half (?:and|&) half/.test(s) && (m = s.match(/^(a couple of|a couple|a few|half an?|a half|a dozen|an?|one|two|three|four|five|six|eight|ten|twelve|dozen)\s+/))) { out.q = NUMBER_WORDS[m[1]]; s = s.slice(m[0].length).replace(/^(?:generous|good|heaping|small|large|big)\s+(?=pinch|handful|splash|drizzle|knob|dash)/, ''); }
  if (out.q != null && (m = s.match(/^[- ]?(?:inch|in\.?|")[- ](?:long )?(?:piece|knob|chunk|slice)s?\s+(?:of\s+)?(?=.*ginger|.*turmeric|.*galangal)/))) s = 'knob ' + s.slice(m[0].length);
  if (out.q == null && /^(?:pinch|dash|handful|splash|drizzle|knob)\b/.test(s)) out.q = 1;
  s = s.replace(/^(?:heaping|scant|level|rounded|packed|generous|generously)\s+/, '');
  let each = null; const weight = t => { const w = t.match(new RegExp(`(${NUM})\\s*-?\\s*(kilograms?|kgs?|grams?|g|ounces?|oz|pounds?|lbs?)\\b`)); if (!w) return null; const u = unitAt(w[2]); if (!u || !WEIGH[u[0]]) return null; const from = t.slice(0, w.index).match(new RegExp(`(${NUM})\\s*(?:-|to)\\s*$`)); return (from ? (toNum(from[1]) + toNum(w[1])) / 2 : toNum(w[1])) * WEIGH[u[0]]; };
  if (out.q != null) {
    // a weight for each one comes before the word for the pack: "2 x 400 g tins", "1 (15-ounce) can", "one 8 oz package"
    const p = s.match(new RegExp(`^(?:x\\s*|×\\s*)?\\(?\\s*(?:about\\s+)?(${NUM}\\s*-?\\s*(?:to\\s*${NUM}\\s*)?(?:fl\\.? ?oz\\.?|fluid ounces?|ounces?|oz\\.?|grams?|g|ml|kg|pounds?|lbs?\\.?))(?:\\s*\\/[^)]*|\\s*,[^)]*|\\s*\\([^)]*\\))?\\s*\\)?[\\s-]*(?=[a-z])`));
    if (p) { const after = s.slice(p[0].length), w = weight(p[1]) ?? (/ml/.test(p[1]) ? toNum(p[1].match(new RegExp(NUM))[0]) : /fl/.test(p[1]) ? toNum(p[1].match(new RegExp(NUM))[0]) * 30 : null); if (w && (PACKS.test(after) || /^[x×(]/.test(s) || COUNTS.test(after) || /\b(?:steaks?|breasts?|chops?|fillets?)\b/.test(after))) { each = w; s = after; } }
    const u = each ? null : unitAt(s);
    if (u) { out.unit = u[0]; out.kind = own(WEIGH, u[0]) ? 'weigh' : 'spoon'; s = u[1].replace(/^\/\s*/, ''); s = s.replace(new RegExp(`^(?:[/=]\\s*|\\s*)${NUM}\\s*-?\\s*(?:grams?|g|ounces?|oz|ml|cups?|lbs?|pounds?|kg)\\b\\.?\\s*(?=[a-z(])`), ''); if (out.kind === 'spoon' && (m = s.match(new RegExp(`^(?:\\+|plus|and)\\s+(${NUM})\\s*`)))) { const v = unitAt(s.slice(m[0].length)); if (v && SPOON[v[0]]) { out.q += toNum(m[1]) * SPOON[v[0]] / SPOON[out.unit]; s = v[1]; } } }
  }
  s = s.replace(/^\s*of\s+/, ''); const size = s.match(/^(?:extra[- ])?(small|medium|large|big|jumbo)(?:[- ]sized?)?\s+/); if (size) { out.size = size[1] === 'big' || size[1] === 'jumbo' ? 'large' : size[1]; s = s.slice(size[0].length); }
  if (!out.unit) {
    const p = s.match(PACKS), c = !p && s.match(COUNTS); if (p || (c && out.q != null)) { const w = (p || c)[0], one = single((p || c)[1]); if (s.slice(w.length).trim()) { out.kind = p ? 'pack' : 'count'; out.unit = one; s = s.slice(w.length); if (out.q == null) out.q = 1; } }
    const late = out.kind === 'pack' || each ? null : s.match(/^([^,(]*?)\s+(cloves?|stalks?|ribs?|slices?|fillets?|florets?)\b(?=\s*(?:[,(]|$))/); if (late && !out.kind && out.q != null && !/floret/.test(late[2])) { out.kind = 'count'; out.unit = single(late[2]); s = s.replace(late[0], late[1]); }
  }
  // a weight in brackets: for each when it says so, or when it follows the pack; otherwise it is the whole amount
  for (const b of s.match(/\([^)]*\)/g) || []) { const w = weight(b); if (!w) continue; if (/each|apiece/.test(b) || (/^\s*\(/.test(s) && out.kind === 'pack')) each = each ?? w; else if (out.kind !== 'weigh') out.g = w; }
  if (each) out.g = each * (out.q ?? 1); out.rest = s.replace(/^\([^)]*\)\s*/, '').trim(); return out;
}

/* ---------- which food it is ---------- */
// Salt content aside, these are the same food
const nameWords = s => wordsOf(s.replace(/\b(?:(?:low|reduced|less|lower)[- ]sodium|(?:sodium|gluten)[- ]free|no[- ]salt[- ]added)\b/g, ' ').replace(/&/g, ' and ').replace(/-/g, ' ')).split(' ').filter(Boolean).map(oneOf);
// The row of GROCERY that fits best. All its words must be there, and what is left over must only be words about how it's cut.
function onShelf(words) {
  let best = null; const set = new Set(words);
  for (const x of shelf()) {
    if (!x.words.every(w => set.has(w))) continue;
    const left = words.filter(w => !x.words.includes(w)), kin = left.length ? shelf().filter(y => y.key === x.key).flatMap(y => y.words) : [], odd = left.filter(w => !HOW.has(w) && !kin.includes(w) && !/\d/.test(w)), last = words.findLast(w => !HOW.has(w)) || words[words.length - 1], s = x.words.length * 10 - odd.length * 4 - left.length + (x.words.includes(last) ? 6 : 0) + (x.words.join(' ') === words.join(' ') ? 5 : 0);
    if (!best || s > best.s) best = { x, s, sure: !odd.length };
  }
  return best;
}
const isNothing = s => { const parts = s.split(/\s*(?:,|\band\b|&|\+|\/|\bor\b)\s*/).map(p => { const l = nameWords(p).filter(w => w !== 'dried' && w !== 'dry'); return [l.join(' '), l.filter(w => !HOW.has(w)).join(' ')]; }).filter(p => p[0]), named = parts.filter(p => p[1]); return named.length > 0 && named.every(p => p.some(x => NOTHING.has(x))) && named.some(p => p[1] || p[0]); };
const LEAN = [[95, '23557'], [92, '23472'], [88, '23562'], [83, '23567'], [78, '23572'], [73, '23577'], [0, '13498']];
// What was picked by hand for this ingredient in an earlier recipe wins: nobody should correct the same thing twice.
function pickedBefore(said) { for (let i = S.foods.length - 1; i >= 0; i--) { const r = S.foods[i].recipe, l = r && r.lines.find(l => l.said === said && l.key && l.mine); if (l && foodOf(l.key)) return l.key; } return ''; }
// { said, key, x: its row | null, sure, nothing }
function whatFood(rest, a) {
  const bare = rest.replace(/\([^)]*\)/g, ' ').replace(/\*+|\bnote \d+\b/g, ' ').replace(/\s*\b(?:to taste|as needed|if desired|for (?:serving|garnish|greasing|frying|dusting|drizzling|topping|the [a-z ]+)|to (?:serve|garnish|finish|cover)|plus (?:more|extra)|or (?:more|to taste|as needed)|optional)\b.*$/, '').replace(/\s+/g, ' ').trim();
  const segs = bare.split(/\s*[,;]\s*|\s+-\s+/).filter(Boolean), first = segs.map((s, i) => /^cooked(?: and \w+)?$/.test(s) ? `cooked ${segs.slice(i + 1).join(' ')}` : s).find(s => nameWords(s).some(w => !HOW.has(w))) || segs[0] || '', said = wordsOf(first).slice(0, 60);
  if (!said) return { said: wordsOf(rest).slice(0, 60), key: '', x: null, sure: false };
  if (isNothing(bare) || isNothing(first) || / or /.test(first) && isNothing(first.split(' or ')[0])) return { said, key: '', x: null, sure: true, nothing: true };
  const before = pickedBefore(said); if (before) return { said, key: before, x: null, sure: true, mine: true };
  const same = key1(said), own1 = S.foods.findLast(f => key1(wordsOf(f.name)) === same); if (own1) return { said, key: 'c:' + own1.id, x: null, sure: true };
  const scan1 = S.barcodes.findLast(b => key1(wordsOf(b.name)) === same); if (scan1) return { said, key: 'b:' + scan1.code, x: null, sure: true };
  const tries = [first, ...(/ (?:or|with|in|from|like|such as) /.test(first) ? [first.split(/ (?:or|with|in|from|like|such as) /)[0]] : [])].map(t => onShelf(nameWords(t))), hit = tries.find(t => t && t.sure);
  if (hit) {
    let x = hit.x; if (x.key === 'u:23567') { const m = rest.match(/(\d\d)\s*(?:%|\/\s*\d\d)/); if (m) { const v = +m[1] < 50 ? 100 - m[1] : +m[1]; x = { ...x, key: 'u:' + LEAN.find(l => v >= l[0])[1] }; } }
    if (x.key === 'u:11052' && (a.unit === 'can' || /\b(?:canned|cans?)\b/.test(rest))) x = { ...x, key: 'u:11056', k: 262, d: .6 };
    if (x.key === 'u:10862' && (a.kind === 'weigh' || a.kind === 'pack')) x = { ...x, key: 'u:10123', e: 28, k: 340 };   // slices are counted as cooked, a pound is weighed raw
    return { said, key: x.key, x, sure: true };
  }
  const found = searchFoods(said, 5), top = !found.near && found[0]; if (top) return { said, key: top.key, x: null, sure: key1(wordsOf(top.name)) === same };
  const guess = tries.find(Boolean); return { said, key: guess ? guess.x.key : '', x: guess ? guess.x : null, sure: false };
}

/* ---------- how much of it ---------- */
const PORTION = /^(half|\d+(?:\.\d+)?)?\s*(cup|tbsp|tsp|fl oz|tablespoon|teaspoon)s?\b/;
// Grams in a teaspoon of this food: from its own portions ("cup, shredded~113"), the ones that share words with the line first.
function spoonGrams(f, x, unit, words) {
  let best = null; const small = unit === 'tsp' || unit === 'tbsp';
  for (const p of f.units) { const m = p.label.match(PORTION); if (!m || /yield|cooked|dry,|pureed|popped/.test(p.label)) continue; const n = m[1] === 'half' ? .5 : +m[1] || 1, u = { tablespoon: 'tbsp', teaspoon: 'tsp' }[m[2]] || m[2], s = (small === (u !== 'cup' && u !== 'fl oz') ? 4 : 0) + (u === unit ? 2 : 0) + nameWords(p.label.slice(m[0].length)).filter(w => words.includes(w)).length * 2; if (!best || s > best.s) best = { s, g: p.ug / n / SPOON[u], cup: u === 'cup' }; }
  if (x && x.c && !(small && best && !best.cup)) return x.c / 48; return best ? best.g : null;
}
function oneGrams(f, x, a, words) {
  const sized = p => a.size && new RegExp(`\\b${a.size}\\b`).test(p.label), solid = f.units.filter(p => !PORTION.test(p.label) && !['g', 'oz'].includes(p.label) && !/^\d*\.?\d* ?(?:oz|lb|fl)\b|yield|^\d/.test(p.label)), scale = { small: .7, large: 1.35 }[a.size] || 1;
  if (a.kind === 'pack') { if (x && x.k) return [x.k, true]; const p = solid.find(p => new RegExp(`\\b${a.unit}\\b`).test(p.label)) || solid.find(p => /\b(can|package|container|bottle)\b/.test(p.label)); return p ? [p.ug, true] : [400, false]; }
  if (a.unit === 'bunch' && x && x.e && x.e < 60) return [100, true];
  if (x && x.key === 'u:11215' && /^(head|bulb)$/.test(a.unit)) return [40, true];
  if (a.kind === 'count') { const l = solid.filter(p => new RegExp(`\\b${a.unit}\\b`).test(p.label)), sz = l.find(sized), p = l.find(p => /medium/.test(p.label)) || l[0]; if (sz) return [sz.ug, true]; if (p) return [p.ug * scale, true]; if (x && x.e && !/^(slice|piece|bunch|head|leaf|wedge|strip|cube|round)$/.test(a.unit)) return [x.e, true]; if (/^(head|bunch|loaf)$/.test(a.unit) && x && x.e > 100) return [x.e, true]; if (x && x.e && x.e < 60) return [x.e, true];  return [{ slice: 28, bunch: 100, head: 500, leaf: 5, sprig: 1, wedge: 30, loaf: 450 }[a.unit] || (x && x.e) || 50, false]; }
  const p = solid.find(sized); if (p && !(x && x.e && x.e < 40)) return [p.ug, true]; if (x && x.e) return [x.e * scale, true];
  const q = solid.find(p => /medium/.test(p.label)) || solid.find(p => nameWords(p.label).some(w => words.includes(w))) || solid.find(p => /^(fruit|piece|whole)\b/.test(p.label)); return q ? [q.ug * scale, true] : [(solid[0] || { ug: 100 }).ug, false];
}
// "Chicken, 2 lbs", "butter 2 tbsp": the amount at the end
const BACKWARDS = new RegExp(`^([^\\d(]+?)[\\s,:–—-]+(${NUM}(?:\\s*(?:-|to)\\s*\\d+)?\\s*(?:cups?|c|tbsps?|tsps?|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|kg|ml|l|cans?|jars?|packages?|packets?|bags?|box(?:es)?|cloves?|heads?|slices?|sticks?|bunch(?:es)?|stalks?)?\\.?)$`, 'i');
const NONE = () => NUTS.map(() => null), FREE = () => NUTS.map((_, i) => i ? null : 0);
// One line as it is kept in a recipe: { text, said, key, q, unit, ug, n: its totals, ask: '' | 'food' | 'amount', mine: the person picked the food }
function toLine(text, forced) {
  text = tidy(text).slice(0, 200); const end = !/^\W*[\d½¼¾]/.test(text) && text.match(BACKWARDS), a = readAmount(end ? `${end[2]} ${end[1]}` : text), w = forced ? { said: whatFood(a.rest, a).said, key: forced, x: shelf().find(x => x.key === forced) || null, sure: true, mine: true } : whatFood(a.rest, a), line = { text, said: w.said, key: '', q: 1, unit: '', ug: null, n: NONE(), ask: 'food', mine: false };
  const f = w.key && foodOf(w.key), words = nameWords(text);
  if (w.nothing || (w.x && w.x.s && a.q == null && a.g == null)) return { ...line, n: FREE(), ask: '' }; if (!f) return line;
  const done = (q, unit, ug, ok) => { q = Math.min(1e4, Math.max(.01, r2(q))); ug = ug == null ? null : Math.min(5000, Math.max(.01, Math.round(ug * 1000) / 1000)); const n = f.per(q, { label: unit, ug }); if (!nutsFit(n)) return { ...line, key: w.key, n: NONE(), ask: 'amount' }; return { ...line, key: w.key, q, unit, ug, n, ask: !w.sure ? 'food' : ok ? '' : 'amount', mine: !!w.mine }; };
  if (f.own && !f.units[0].ug) { const plainOne = !a.kind || a.unit === 'serving'; return done(a.q ?? 1, f.units[0].label, null, plainOne && a.q != null); }
  if (a.g) return done(a.kind === 'pack' && a.unit !== 'bag' && w.x && w.x.d ? a.g * w.x.d : a.g, 'g', 1, true);   // a can's label counts the liquid too
  if (a.kind === 'weigh') { if (a.unit === 'mg') return done(a.q / 1000, 'g', 1, true); return done(a.q, a.unit, WEIGH[a.unit], true); }
  const tsp = u => spoonGrams(f, w.x, u, words);
  if (a.kind === 'spoon') { const g = tsp(a.unit), per = (g ?? 5) * SPOON[a.unit]; return done(a.q, a.unit, per, g != null); }
  if (a.q == null) { const g = tsp('tbsp'), [one] = g ? [0] : oneGrams(f, w.x, a, words); return g ? done(1, 'tbsp', g * 3, false) : done(1, 'whole', one, false); }
  const [g, ok] = f.own ? [f.units[0].ug, !a.kind || a.unit === f.units[0].label] : oneGrams(f, w.x, a, words); return done(a.q, a.unit || a.size || (f.own ? f.units[0].label : 'whole'), g, ok);
}

/* ---------- a whole recipe, typed or pasted from anywhere ---------- */
const STOP = /^(?:instructions?|directions?|methods?|preparation|steps?|how to make(?: it)?|nutrition(?:al)?(?: facts| info(?:rmation)?)?|notes?|recipe notes|tips|equipment)\b[^a-z0-9]*$/i, HEAD = /^(?:the )?ingredients?(?: list)?\b[^a-z0-9]*(?:\([^)]*\))?[^a-z0-9]*$/i;
const YIELD = /^(?:recipe )?(?:serves|servings?|serving size|yields?|makes)\b[^\d]{0,20}(\d{1,3})(?:\s*(?:-|–|to)\s*\d+)?(?!\s*(?:cups?|g|oz|ml)\b)/i, YIELD2 = /^(\d{1,3})\s+(?:servings?|portions?|people)\b[^a-z]*$/i;
const PART = /^(?:(?:for )?(?:the )?(?:toppings?|filling|sauce|dressing|marinade|crust|dough|glaze|frosting|icing|garnish(?:es)?|optional|(?:for |to )(?:serving|serve|garnish)|us customary.*|metric|(?:\d\/?\d?x\s*)+|(?:de)?select all|cook mode.*|check all|advertisement|ad))$/i, COOKS = /^(?:preheat|bake|mix|stir|combine|cook|add|pour|serve|heat|bring|simmer|place|whisk|drain|let|remove|spread|sprinkle|cover|chill|fold|melt|saut[eé]|in an? \w+ (?:bowl|pan|pot|skillet)|brown (?:the|beef|meat))\b/i;
const HAS_AMOUNT = /^[^\p{L}\p{N}½¼¾⅓⅔⅛]*[\d½¼¾⅓⅔⅛]/u, BARE = new RegExp(`^(?:${NUM}|[½¼¾⅓⅔⅛]|(?:${NUM}\\s*)?(?:cups?|tbsp|tsp|tablespoons?|teaspoons?|oz|ounces?|lbs?|pounds?|g|grams?|ml|cans?|cloves?))\\.?$`, 'i');
// → { name, makes: number | null, lines: [text], left: [what wasn't an ingredient] }
function readRecipe(text) {
  let rows = String(text).split(/\r?\n/).map(tidy).filter(s => /[\p{L}\p{N}]/u.test(s)), name = '', makes = null; const left = [], lines = [], had = rows.findIndex(r => HEAD.test(r));
  if (rows.length === 1 && /[,;]/.test(rows[0]) && rows[0].split(/[,;]\s+(?=\d|[½¼¾⅓⅔])/).length > 2) rows = rows[0].split(/[,;]\s+(?=\d|[½¼¾⅓⅔])/);   // all on one line
  if (had > 0) { const top = rows.slice(0, had); name = (top.find(r => !YIELD.test(r) && !YIELD2.test(r) && !/\d+ ?(?:min|hour|hr)|^(?:prep|cook|total|course|cuisine|author|by|print|pin|jump|rate|save|share)\b/i.test(r) && r.length < 70) || '').slice(0, 60); for (const r of top) { const m = r.match(YIELD) || r.match(YIELD2); if (m) makes = +m[1]; } rows = rows.slice(had); }
  // no heading and no amounts, all on one line: "chicken, rice, cheese"
  if (rows.length === 1 && !/\d/.test(rows[0]) && rows[0].split(',').length > 2) rows = rows[0].split(/,\s*(?:and\s+)?/);
  // some pages paste the amount, the unit and the food on lines of their own
  const joined = []; let held = ''; for (const r of rows) { if (BARE.test(r)) { held += (held ? ' ' : '') + r; continue; } joined.push(held ? `${held} ${r}` : r); held = ''; } if (held) joined.push(held); rows = joined;
  // a first line with no amount, over lines that have them, is the name
  if (had < 0 && rows.length > 2 && !HAS_AMOUNT.test(rows[0]) && !/\d/.test(rows[0]) && rows[0].length < 60 && rows.slice(1).filter(r => HAS_AMOUNT.test(r)).length >= (rows.length - 1) / 2) { const l = toLine(rows[0]); if (l.ask === 'food') name = rows.shift().replace(/:$/, '').slice(0, 60); }
  let over = false;
  for (const r of rows) {
    const m = r.match(YIELD) || r.match(YIELD2); if (m) { makes = +m[1]; continue; } if (HEAD.test(r)) { over = false; continue; } if (STOP.test(r)) over = true; if (over) continue;
    const bare = r.replace(/^[^\p{L}\p{N}½¼¾⅓⅔⅛(]+/u, ''), count = bare.split(' ').length;
    if (/:$/.test(bare) || PART.test(bare) || (/^for the\b/i.test(bare) && count < 7)) continue;   // "For the sauce:"
    if ((/^(?:step )?\d{1,2}[.):]\s+[A-Za-z]/.test(bare) && count > 6) || (!/^[\d½¼¾⅓⅔⅛]/.test(bare) && (count > 14 || COOKS.test(bare)))) { left.push(r); continue; }   // "1. Preheat the oven to…"
    lines.push(bare.replace(/^\d{1,2}[.)]\s+(?=\S)/, '').slice(0, 200));
  }
  return { name, makes: makes >= 1 && makes <= 100 ? makes : null, lines: lines.slice(0, 100), left };
}
