# Releasing a version

`main` is the live site: GitHub Pages serves it within a minute or two of a merge. So a release is a merge, and everything below happens before it, on a branch.

## Before the merge

1. **Raise the version** in both places. `npm run check` fails when they differ.
   - `APP_VERSION` in `js/config.js`
   - `VERSION` in `sw.js`. This name is how phones notice that there is something new.
2. **Write down what changed**, twice:
   - `CHANGELOG.md`, for developers
   - `js/data/news.js`, in plain words. People see it once, after they update.
3. **Did a file get added or removed?** It must be in `ASSETS` in `sw.js`. `npm run check` compares.
4. **Did the shape of the saved data change?** `SCHEMA_VERSION` goes up, with a step in `js/state/migrations.js` and a test in `tests/saved-data.test.js` that reads the old shape.
5. **Is there a new barcode list?** Change the name `BARCODES` in `sw.js`, or phones keep the old one.
6. Run the long gate, with nothing else running. It takes about fifteen minutes and has to end in `GATE OPEN`.

   ```sh
   npm run gate -- --full
   ```

7. Open a pull request, and wait for its `gate` check. The owner of the app decides when it goes live.
8. Merge with **Create a merge commit**. Taking a release back, below, relies on it.

## After the merge

```sh
git checkout main && git pull
git tag v0.8.0 && git push origin v0.8.0
gh release create v0.8.0 --title "v0.8.0: …" --notes "…"      # or on GitHub: Releases, Draft a new release
```

Then look at the live site on a phone that has the app: open it, wait for the "Update available" popup, tap "Update now", and check that the version under You is the new one and that the log is still there.

## Taking a release back

Phones only move forward: they compare the name in `sw.js` with the one they have, and any other name is an update. So the old code comes back under a **new, higher** version:

```sh
git checkout main && git pull && git checkout -b take-back-0.8.0
git revert -m 1 <the merge commit of the bad release>
# raise APP_VERSION and VERSION above the bad release, and write the changelog and news entries
npm run gate
```

- `DATABASE_VERSION` in `js/state/database.js` must never go down. A phone that has a higher one refuses to open the database.
- `SCHEMA_VERSION` may go down: a newer record is read as far as the older code knows it. Fields it doesn't know are dropped at the next save, so avoid it when the new version already stored something that people would miss.

## Where it is served

GitHub Pages, set under Settings, Pages: "Deploy from a branch", `main`, `/ (root)`. A copy of the app under another account needs the same setting, a public repository on a free plan, and its own addresses in `404.html` and `WELCOME_URL` (`js/config.js`).

## Never

- change `APP_ID`, or start it with `fmf-`: it names everything people have saved, and another app on the same address deletes old `fmf-` caches;
- push to `main` without a green gate;
- reuse a version number.
