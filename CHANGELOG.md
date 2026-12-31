# Changelog

Each release bumps `APP_VERSION` (`js/config.js`) and `VERSION` (`sw.js`) together, gets an entry here, and a git tag.

## v0.7.4: Easier to maintain, part two
No change in what the app does, how it looks or what it saves, apart from the two fixes.
- Fixed: a key pressed on a ruler that has no scale yet gave an error in the console. Now it does nothing.
- Fixed: a backup file damaged in a certain way gave an error while it was read. It was refused, and now the damaged part is left out.
- One way to change the saved record: `changeRecord()` in `js/state/store.js`, which also saves. `state` is read-only everywhere else, to the type checker and to lint. `save()` is gone.
- Over 200 more tests, for rules that nothing guarded. `npm run mutate` finds such rules: it changes them one at a time and runs the tests.
- Every function has a comment that says what it does, numbers that need explaining have a name, and `npm run lint` holds both.
- Every parameter has a type, and the type check now also covers the tools and the service worker. Whether a value can be null isn't checked yet.
- Element ids, classes, `data-` attributes and style tokens are full words.
- `styles.css` is now `css/`, one file for each part of the app.
- `npm run check` also looks at the guides: every file, function, command and link they name has to be there.
- The test tools are up to date.

## v0.7.3: Update popup
No change in what the app saves.
- "Update available" is now a popup with **Update now** and **Later**, in place of the small bar at the top. After the update, the app says what changed, as before. Later keeps the update on You.
- It waits while a sheet is open, while someone types, while an Undo is showing, and behind the warning that saving failed.
- Fixed: an app left open in the background looked for a new version only after half an hour. It now looks each time it comes back to the front, at most once a minute.
- Fixed: a version that was already downloading when the app started to watch for one wasn't offered until the next time.

## v0.7.2: Three fixes
No change in what the app saves.
- Fixed: **Save and log** on a new recipe only saved it. It now adds one serving to the meal and time that were picked, with Undo.
- Fixed: a scanned product with no listed size, or with numbers that can't be right, could be added as a guess of 100 g. The app now adds it only once the calories from the label, or an amount in grams or ounces, have been entered. The + beside a favorite or a search result asks too.
- Fixed: text now follows the text size set on the phone or in the browser, and the screens fit at 200%, down to phones 320 px wide. Nothing moves at the normal size.
- The browser walkthrough checks the screens at 200% text size, against the real width of the screen.

## v0.7.1: Easier to maintain
No change in what the app does or in what it saves, apart from the two fixes.
- Fixed: the app could open as an empty page when the browser stopped the service worker while it was handing out the files. The page now opens itself again, at most three times (`start-guard.js`).
- Fixed: on a small phone with a wide font, "Favorites" in the tray and the end of a line on You were cut off.
- The app is now 120 documented ES modules in layers, in place of 21 scripts sharing one scope. `docs/ARCHITECTURE.md` explains them.
- Guides for people: `CONTRIBUTING.md`, `docs/ARCHITECTURE.md`, `docs/CODEBASE_MAP.md`, `docs/RELEASING.md`, and a reference made by TypeDoc (`npm run docs`).
- New checks in the release gate: ESLint, Prettier, types in JSDoc, described exports, and the direction of imports. It runs on every pull request.
- The tools and tests are laid out the same way. `tools/check.sh`, `gate.mjs` and `build-barcodes.mjs` became `tools/check.js`, `gate.js` and `build-barcodes.js`.
- The first download may be 600 KB, up from 500: the code carries its comments and spacing, since nothing strips them.

## v0.7.0: Recipes, water and sharing
- **Recipe**, in the + Log tray and under Add food: paste or type the ingredients of something you cooked, say how many servings it makes, and the app works out the calories, protein, carbs and fat in one serving from its own food list. No nutrition facts needed.
- It reads amounts the way recipes write them ("1½ cups", "2 x 400 g tins", "1 (14.5 oz) can", "juice of 1 lemon"), finds the title and the servings, and leaves out the cooking steps.
- Anything it isn't sure of is marked "Check". Tap an ingredient to pick another food, change the amount, count it as zero or remove it. A food picked by hand is remembered for the next recipe.
- What you type is kept as you go, so you can switch to the page the recipe is on and come back.
- A recipe is saved with your favorites. Changing it later doesn't touch days already logged.
- **Share with a friend**, under You: send a link to the welcome page through the phone's share menu, copy it, or show a QR code for a friend to scan. Only the link is shared, nothing from the log.
- **Water** on Today: one tap on + adds a glass, with Undo. Tapping the card opens other sizes, the day's total, a daily goal and the size of a glass. It starts at 8 oz glasses and a 64 oz goal (250 ml and 2,000 ml in metric), and works for past days too.
- Progress shows water as a bar for each day or week, once some has been logged. Searching for "water" under Add food offers to add a glass. The card can be turned off under You.
- Backups include water. "Clear food log" is now "Clear food and water log", with the same Undo.
- The saved record is now version 5: it can hold recipes, one unfinished recipe, and water.
- Fixed: saving a goal in the instant its sheet was closing could fail with an error. A sheet that has closed no longer answers anything.

## v0.6.0: Scanning that knows your scoop
- The app no longer asks any other website for anything. Barcodes are looked up in a list that comes with it: about 144,000 products sold in the United States, from Open Food Facts (13 MB on the phone, 6 MB to download, fetched after the app has opened). A product that isn't in the list is copied from its label once.
- Scanned products are saved on the phone by barcode (`custom_barcodes`), with a name, a unit such as scoop or bottle, the grams in one, how many you usually have, and the nutrients per 100 g. A scan looks there first and shows a "Saved" badge. Changes are saved when the food is logged.
- Serving sizes such as "2 scoops (36 g)" are read into a unit and its weight.
- Fixed: a product with no serving size came up as 100 g without a word, so a 140-calorie bottle of tea showed 28. The app now says that the size is missing, asks for the calories on the label, and works out the rest. It does the same when a product's numbers can't be right.
- 0.5×, 1×, 1.5× and 2× buttons and a switch between the unit and grams, for new food and for food already in the log. Everything follows as you change it.
- Search and Scan sit at the bottom of Today. A star on any food makes it a favorite, and each row in the log shows its grams.
- "Export backup" and "Import backup" under You cover everything, scanned products and favorites included.
- The saved data is now version 4. Products scanned before move over by themselves, and backups from earlier versions still restore.

## v0.5.1: No offline claims
- The install banner, the home screen steps, the app's description and the README no longer say that the app is offline or works with no signal: looking up a new barcode needs the internet.
- Messages that help when there is no signal stay, such as what to do when a barcode can't be looked up. How the app works is unchanged.

## v0.5.0: Calmer, and a little more alive
- The + Log tray has fewer things in it. The meal choices wait behind the time, and Close is quiet.
- "Same as yesterday" is in the tray: add one of yesterday's meals or the whole day, at the times they were eaten. A second tap takes a meal off again, and the whole day can be undone.
- No food starts at "1 typical serving" any more. Portions are in pieces, slices, cups, fluid ounces, ounces or grams, and counted foods start at the usual number. A restaurant pizza starts at one slice (317 cal; it was 633). Entries already logged keep their numbers.
- "Oat milk" finds oat milk.
- The calorie number on Today is bigger and bolder. When something is logged it counts to its new value, the arc and rings sweep on from where they were, and the new row glows for a second. Sheets slide away when closed. With reduced motion on, nothing moves.
- Tap a bar on Progress, draw a finger across, or use the arrow keys to read a day or week. "Open day" goes to it.
- After 14 full days, Progress says one thing the log shows about how you eat, such as weekends against weekdays. It's worked out on the phone.
- Fixed: a time wheel still turning while its sheet closed could cause an error.
- Fixed: tapping a measurement on Progress just after its last entry was deleted could cause an error.

## v0.4.3: A welcome page to share
- A page for people who don't have the app yet, at `/calorie-counter/welcome/`: what the app does, a dial and a ruler to try, screenshots with sample data, and the home screen steps for iPhone, Android and Samsung Internet.
- The app itself is unchanged and opens as before. The page isn't part of the app's download.

## v0.4.2: Better scanning of cans, and a way to start over
- A second barcode reader for codes bent round a can, slightly blurred or noisy (`js/bars.js`). It works beside the camera picture, and on photos too. The automatic full-size still comes a second sooner.
- When a product's label numbers were entered on Open Food Facts as if they were for 100 g, the app notices from the kilojoules and shows the label's numbers. The "Check the label" form also offers the other reading with one tap.
- You, Start over, as in the FMF Program: "Clear food log" empties the days and keeps the rest, "Erase everything on this device" goes back to setup. Both need a second tap and can be undone right after.
- Fixed: a check-in could hold the target slightly below what someone burns when they are at a low healthy weight or under 18 and not trying to lose. Found by the 5,000-person Monte Carlo.

## v0.4.0: Lose, maintain or gain
- Setup opens by asking whether you want to lose, maintain or gain weight, with nothing chosen in advance. Pace and goal weight come after About you, and only for losing or gaining.
- The pace step shows the calories, the weekly change and roughly when a goal weight would be reached. Gaining starts at Gentle.
- Until the question is answered, the plan is for maintaining. People already set up are asked once after updating; closing the question keeps their plan.
- Changing the goal while using your own target says that the target stays.
- The saved data is now version 3. Backups from earlier versions still restore.

## v0.3.1: A new app icon
- The rice bowl icon is replaced by one drawn from the FMF Program logo: the X in a crosshair, with the ring filling up like the calorie arc.
- Android updates the home screen icon by itself, which can take a few days. An iPhone keeps the icon it had when the app was added.

## v0.3.0: Quieter, and easier to use with one thumb
- One "+ Log" button in a floating bar opens a small tray: +100 cal, +250 cal and +10 g protein, your three most usual foods, and Scan, Favorites, Quick and Search. Repeated taps on a chip grow one entry.
- A ruler sets the amount: drag it, tap a tick, or type the number. The button shows the total before you add. The ruler also sets your weight and your calorie target.
- Today shows an open arc and three small rings. Each time you ate is a card. Swipe a row for Duplicate and Delete, or find both by tapping the row. Delete can be undone.
- Tap a card's heading to add more food at that time.
- A short walkthrough after setup, and steps for adding the app to the home screen on iPhone and Android. Both are under You.
- "Same as last time" in the weigh-in. A weight that isn't changed is kept to the gram.
- The bowl picture is gone from Today and the welcome screen.
- The first download is about 80 KB smaller. Every food and number in the list is the same.

## v0.2.0: After the first day on a phone
- Scanning works from the live camera: full HD, continuous focus, a 2× zoom, the main back camera, and the phone's own barcode reader where there is one. It reads a barcode any way up, picks the one in the middle, and takes a full-size still by itself when video isn't enough. Short codes on cans (UPC-E) are understood.
- The day is listed by the time you ate. Scroll to the hour, then the minutes, then say which meal it was. Either can be left blank. Entries from v0.1.0 are kept, with a time where one is known.
- Favorites: save any meal from its heading or from "New favorite", and find them in their own tab when adding food.
- Turned sideways, the app uses the width: the camera sits beside its controls, and Today has two columns.
- When a new version is out, "Update available" shows with a button to install it. It also waits on You, where you can check for updates yourself. After an update, the app shows once what changed. You lists the version number and what's new.
- You has a button for the FMF Fitness App.
- New colours: warm white or deep slate with sage green, and a colour each for protein, carbs and fat.

## v0.1.0: First version
- Today: calories left, protein, carbs and fat, four meals, day by day.
- Add food: your usual foods first, search over 11,700 built-in foods and dishes that understands other names, typos and near matches, quick calories, your own foods, saved meals, same as yesterday.
- Barcode scanning by camera, photo or typed number. New products are looked up in Open Food Facts, checked by you, then kept on the phone.
- Profile, goal and a suggested daily target with safe lower limits. A weekly check-in works out what you really burn and offers a small change.
- Progress: weight trend, average day, burn, and tape measurements.
- Undo after deleting an entry or adding a whole meal. A small calm moment when setup is done, a meal is saved or a target changes.
- Holds together at 200% enlargement and on 320 px phones.
- Works with no signal. No account. Backup and restore with undo. Light and dark.
