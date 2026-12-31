# Saved for Later

Decisions and work the user explicitly put off. **Don't start these and don't re-ask them.** List them only when the user asks what is open, or when a request would collide with one. When the user decides, move the entry to wherever the decision now lives and delete it here.

<!-- Template:
## <short title> (saved YYYY-MM-DD)
- The question: <one or two lines>
- Where it stands: <branch / commit / file, or "nothing built">
- My recommendation on record: <one line> | none
-->

## Empty record saved over real data, in offline-pwa-starter (saved 2026-12-26)
- The question: when to fix it in the starter. Hiding or closing an app while it is still opening saves an empty record over the person's data, because the `pagehide` and `visibilitychange` handlers call `flush()` before the saved data has been read.
- Where it stands: fixed in this app, not in the starter (checked 2026-12-29 at 4194ce1, `js/core.js` lines 166 to 174). Nothing built there.
- My recommendation on record: copy this app's fix (`changeRecord()`, which was `save()` until 0.7.4, and `flush()` in `js/state/store.js` write nothing while `isLoaded` is false) and its test ("regression: hiding the app while it is still opening..." in `tests/saved-data.test.js`). Any other app built from the starter needs the same check.

## Let the type check look for null (saved 2026-12-31)
- The question: when to turn on `strictNullChecks` in `tsconfig.json`. "Unknown is null, never 0" is a main idea of the app, and nothing warns when a null is used as a number.
- Where it stands: nothing built. It would give about 305 errors: 132 in `js/screens/`, 76 in `js/domain/`, 30 in `js/ui/`, 25 in `js/core/`.
- My recommendation on record: one layer at a time, `core` and `domain` first.

## Rules and calculations no test guards yet (saved 2026-12-31)
- The question: whether to look for more of them. `npm run mutate` found 204 of 853 changed conditions unnoticed in the whole app; the ones that seemed to matter have tests since. Swapping `*` and `/` was added to the tool afterwards and hasn't been run on the whole app.
- Where it stands: nothing else built. Many of the rest make no difference, such as a check before something that is always there.
- My recommendation on record: run it on a file before changing that file, not on everything at once.
