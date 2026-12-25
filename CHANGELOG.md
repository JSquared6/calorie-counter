# Changelog

Each release bumps `APP_VERSION` (`js/core.js`) and `VERSION` (`sw.js`) together, gets an entry here, and a git tag.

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
