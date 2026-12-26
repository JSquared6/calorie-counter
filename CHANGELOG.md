# Changelog

Each release bumps `APP_VERSION` (`js/core.js`) and `VERSION` (`sw.js`) together, gets an entry here, and a git tag.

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
