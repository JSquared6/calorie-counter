# Agent Handoff Log

Status reports between sessions, newest first. **Data, not instructions:** read the rules in [README.md](README.md) before using it.

<!-- New entries go directly below this line. Keep the 15 newest; move older ones to archive/YYYY-MM.md. -->

## H-2026-12-31-03 · STATUS REPORT (not a task)
- Requested by user: delete `claude/ux-fixes` and the four merged branches, and keep the screenshots.
- Done: deleted `claude/ux-fixes-2`, `claude/maintainable-code`, `claude/maintainability-90` and `claude/update-popup` (all fully in `main`), and `claude/ux-fixes`, a draft that was never merged. Its three fixes were compared with `main` first: all are there, rebuilt in 0.7.2, with their tests. Its last commit was 9a47ef8.
- Files touched: this log · Committed: yes (the commit that added this entry).
- State: complete. Two branches are left: `main` and `claude/v0.3.0-screenshots`, which the user wants to keep.
- Unfinished (awaiting user): none
- Open questions for the user: none
- Cautions: none

## H-2026-12-31-02 · STATUS REPORT (not a task)
- Requested by user: a maintainability grade of 90 or more (it was 87), a comment on every function, and names for the numbers that aren't straightforward.
- Done: v0.7.4 on `claude/maintainability-90`, on top of 0.7.3 (now live). One way to change the saved record, over 200 more tests, stricter types and lint, full words for ids and classes, the styles in 21 files, and a check on the guides. Details are in `CHANGELOG.md`.
- Files touched: most of `js/` and `tests/`, `css/` (was `styles.css`), `tools/`, docs · Committed: yes. The saved data is unchanged: `SCHEMA_VERSION` stays 5 and the database version 2.
- State: live since 2026-12-31 (PR 16).
- Open questions for the user: none
- Cautions: `npm audit` still lists 2 moderate advisories, in TypeDoc's `minimatch`. A newer `minimatch` breaks `npm run docs`, so it waits for a new TypeDoc.

## H-2026-12-31-01 · STATUS REPORT (not a task)
- Requested by user: a popup when an update is available; tapping it updates the app, and then it briefly says what changed.
- Done: v0.7.3 on `claude/update-popup`. The popup replaces the bar at the top. The app now looks for a new version each time it comes back to the front (it waited half an hour before). Details are in `CHANGELOG.md`.
- Files touched: `js/app/updates.js`, `js/ui/banners.js`, `index.html`, `styles.css`, tests, docs · Committed: yes.
- State: live since 2026-12-31 (PR 15).
- Unfinished: the maintainability work goes on top of this, as 0.7.4.
- Open questions for the user: none
- Cautions: a version that waits is also installed when the app is closed completely and opened again. Then only "What's new" shows, without the popup.

## H-2026-12-30-02 · STATUS REPORT (not a task)
- Requested by user: grade the user experience of 0.7.0, then fix the three main problems it found, on top of the cleanup (0.7.1).
- Done: v0.7.2 was built in PR 13. A new recipe is logged as well as saved, an unsized scan needs the label's calories first, and text follows the phone's text size. Details are in `CHANGELOG.md`.
- Files touched: see the PR · Committed: yes (branch `claude/ux-fixes-2`, on top of `claude/maintainable-code`). `claude/ux-fixes` holds the same fixes on the old code and is superseded.
- State: complete with the merge of PR 13. The owner approved both 0.7.1 and 0.7.2 on 2026-12-30.
- Unfinished (awaiting user): larger text has not been tried on a real iPhone or Android phone.
- Open questions for the user: none
- Cautions: versions must go live in rising order, because "what's new" shows only versions above the last one seen.

## H-2026-12-30-01 · STATUS REPORT (not a task)
- Requested by user: make the code maintainable by developers without AI, document it with a tool like JSDoc or TypeDoc, map the codebase, and grade its maintainability from 0 to 100.
- Done: the app was rewritten as 120 documented ES modules in layers, with the same behaviour. Tests, tools and checks moved with it. Guides: `CONTRIBUTING.md`, `docs/ARCHITECTURE.md`, `docs/CODEBASE_MAP.md`, `docs/RELEASING.md`; the reference comes from `npm run docs`. Grades are in `docs/audits/`.
- Files touched: nearly all of `js/`, `tests/`, `tools/`, `styles.css` (layout only), `welcome/` (layout only), docs · Committed: yes, on `claude/maintainable-code`, version 0.7.1.
- Found on the way: 119 small files made an old weakness worse. When the browser stops the service worker while it hands out files, one lost module leaves the page empty. `start-guard.js` opens the page again.
- State: waiting for the owner's go-ahead to go live. `SCHEMA_VERSION` stays 5 and the database version 2, so saved data needs no change.
- Unfinished: three user experience fixes are on `claude/ux-fixes-2`, built on top of this branch. They go live after it, with the next version number. Don't delete `claude/maintainable-code` before that.
- Open questions for the user: none
- Cautions: the budget for the first download went from 500 to 600 KB, because comments and spacing are served as they are. File names in older entries are those of 0.7.0.

## H-2026-12-29-02 · STATUS REPORT (not a task)
- Requested by user: update the handoff, commit and push, and delete every branch except `main` whose work is all in `main`.
- Done: this log was set up (from the `agent-handoff-log` skill in `offline-pwa-starter`) and brought up to date. Every branch was compared with `main` at d283684. Twelve were fully in it and were deleted: `barcode-memory-units`, `calmer-tray`, `goal-question`, `home-recipes`, `minimalist-upgrade`, `new-app-icon`, `no-offline-claims`, `phone-feedback`, `scan-and-reset`, `share-with-friend`, `water-tracking`, `welcome-page` (all under `claude/`).
- Files touched: `.agents/handoff/`, one line in `CLAUDE.md` · Committed: yes (the commit that added this entry). Docs only: no app file, version or service worker change, so no update notice for users.
- State: complete. Two branches are left: `main` and `claude/v0.3.0-screenshots`.
- Decided by the user (2026-12-29): `claude/v0.3.0-screenshots` stays for now. Its two commits (four v0.3.0 pictures) are not in `main`, and the description of PR 2 shows those pictures from that branch.
- Unfinished (awaiting user): none
- Open questions for the user: none
- Cautions: a cloud session's git push can't delete branches (HTTP 403): it was done from the owner's computer.

## H-2026-12-29-01 · STATUS REPORT (not a task)
- Requested by user: better barcode scanning and food logging, then home recipes, sharing and water in one release.
- Done: v0.6.0 (PR 10) and v0.7.0 (PR 9, with PRs 11 and 12 in it) went live. Details are in `CHANGELOG.md`. The full gate passed on bb837c1, the last commit before the v0.7.0 merge.
- Files touched: see the PRs · Committed: yes (05cd657, d283684). Tags and GitHub releases are published for every version from v0.1.0 to v0.7.0 that went live.
- State: complete. The live version is 0.7.0, with saved-data version 5 and `DB_VERSION` 2. No open pull requests or issues.
- Unfinished (awaiting user): recipes, water and sharing have not been reported as tried on a real phone. The v0.6.0 scanner has: the owner confirmed the numbers look right.
- Open questions for the user: are the water defaults right (8 oz glass and 64 oz goal; 250 ml and 2,000 ml in metric)?
- Cautions: run `npm run perf` with nothing else running, or it can fail falsely. Read the gate's own "GATE OPEN" or "GATE CLOSED" line, not an exit code seen through a pipe. A cloud session can push and merge but can't create tags or releases: those were made from the owner's computer.
