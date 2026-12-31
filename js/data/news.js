/**
 * What each release changed, in plain words for the person using the app. Newest first. Every release adds one, and a test
 * checks that. `app/news.js` shows them.
 * @module data/news
 */

/** @type {{ version: string, changes: string[] }[]} */
export const NEWS = [
  {
    version: '0.7.4',
    changes: [
      'More tidying up on the inside, with many more automatic checks on how your numbers are worked out and saved. The app looks and works the same.',
      'Everything you logged is still here.',
    ],
  },
  {
    version: '0.7.3',
    changes: [
      'When a new version is ready, a message now pops up. Tap “Update now”, and the app updates and tells you what changed.',
      'It finds new versions sooner: each time you come back to the app.',
    ],
  },
  {
    version: '0.7.2',
    changes: [
      '“Save and log” on a new recipe now does both: it saves the recipe and adds one serving to your day.',
      'When a scanned product has no size listed, the app asks for the calories on the label before adding it, so a guess can’t end up in your log.',
      'If you use larger text on your phone, the app now follows it, and the screens still fit.',
    ],
  },
  {
    version: '0.7.1',
    changes: [
      'The app was tidied up on the inside, so that it is easier to look after for years to come. It looks and works the same.',
      'If the app ever opens as an empty page, it now tries again by itself.',
      'Everything you logged is still here.',
    ],
  },
  {
    version: '0.7.0',
    changes: [
      'Cooked supper from a recipe? Tap + Log, then Recipe, and paste or type the ingredients. The app works out the calories in a serving. No nutrition facts needed.',
      'It marks anything it isn’t sure of, so you can fix it with a tap. It remembers the foods you pick for next time.',
      'Recipes are saved with your favorites, so having it again takes one tap.',
      'Track your water: tap + on the new Water card on Today to add a glass. Tap the card for other sizes and your daily goal. You can turn it off under You.',
      'Share the app with a friend, under You: send them the link, or let them scan a code from your screen.',
    ],
  },
  {
    version: '0.6.0',
    changes: [
      'Search and Scan now sit at the bottom of Today, one tap away.',
      'About 144,000 products now come with the app, so a scan no longer asks another website. Anything else you type in once.',
      'The app notices when a product’s serving size is missing or its numbers look wrong. Type the calories from the label and it works out the rest.',
      'Log by the scoop, slice, bar or bottle, or switch to grams. Tap 0.5×, 1×, 1.5× or 2×, for new food and for food already in your log.',
      'Change a scanned product once and your phone remembers it.',
      'Tap the star on any food to make it a favorite.',
      'Export and import a backup under You. It includes your scanned products.',
    ],
  },
  {
    version: '0.5.1',
    changes: [
      'The app no longer describes itself as working with no signal, because looking up a new barcode needs the internet.',
      'Nothing else has changed. Products you’ve already scanned are still saved on your phone.',
    ],
  },
  {
    version: '0.5.0',
    changes: [
      'A calmer + Log button, with “Same as yesterday” in it: take one meal, or the whole day.',
      'Foods start at a size you can picture, such as 6 pieces of sushi. Oat milk is in the list too.',
      'Your calories in bigger, bolder type. They count to the new number when you log.',
      'Tap a bar on Progress to see that day, and open it.',
      'After a few weeks, Progress tells you something about how you eat.',
    ],
  },
  {
    version: '0.4.3',
    changes: [
      'There’s now a welcome page to share with a friend: jsquared6.github.io/calorie-counter/welcome/',
      'Nothing else in the app has changed.',
    ],
  },
  {
    version: '0.4.2',
    changes: [
      'Cans scan faster: the app can now read a barcode that bends round one.',
      'Scanned drinks and snacks more often show the numbers on the label. If they don’t match, one tap tries the other reading.',
      'Start over, near the bottom of You: clear just the food log, or erase everything on this device.',
    ],
  },
  {
    version: '0.4.0',
    changes: [
      'The app now asks what you want to do: lose, maintain or gain weight. Change it any time under You, then Goal.',
      'Choosing a pace shows the calories a day, the change to expect each week, and about when you’d reach your goal weight.',
      'Maintaining needs no pace: your target matches what you burn.',
    ],
  },
  {
    version: '0.3.1',
    changes: [
      'A new app icon: the FMF crosshair, filling up like your calorie arc.',
      'Android may take a few days to change it on your home screen. An iPhone keeps the old one. Don’t remove the app to change it: that can erase your log.',
    ],
  },
  {
    version: '0.3.0',
    changes: [
      'A calmer Today: an open arc, three small rings, and a card for each time you ate.',
      'One + Log button. Tap +100 cal for a quick guess, or add a usual food with one tap.',
      'Drag a ruler to set an amount, your weight or your target. Typing still works.',
      'Swipe a food to the left to duplicate or delete it.',
      'A short walkthrough, and steps for adding the app to your home screen, both in You.',
      'A smaller download.',
    ],
  },
  {
    version: '0.2.0',
    changes: [
      'Scanning reads barcodes from the live camera, any way up.',
      'Your day runs by the time you ate. Scroll to a time, then say which meal it was.',
      'Favorites: save a meal you have often and add it with one tap.',
      'It looks right with the phone turned sideways.',
      'Fresh sage green colours.',
      'A button for the FMF Fitness App, and one to check for updates, both in You.',
    ],
  },
  {
    version: '0.1.0',
    changes: ['The first version: your food, a daily target, barcodes, weight and progress.'],
  },
];
