# Tasks

The scheduled agent picks the first unchecked task in this file. Keep tasks small to medium (one session each).
Reorder this list to change priorities.

## Now

- [x] Add a GitHub Actions workflow (`.github/workflows/ci.yml`) that runs `npm ci` and `npm run check` on push and pull request (Node 22).
- [x] Add a CI status badge to README.md (the lockfile includes the Linux native packages `npm ci` needs, e.g. `@rollup/rollup-linux-x64-gnu` and `@esbuild/linux-x64`).
- Note for a human: check that the CI run on GitHub is green. The scheduled agent can't query GitHub Actions (`gh` isn't permitted in unattended runs).
- [ ] Add extension icons (16/32/48/128 PNG, generated from a simple SVG shield/veil in `static/icons/`) and reference them in the manifest.
- [ ] Options page: show rule errors inline next to the profile that has them, instead of one status line.
- [ ] Options page: per-rule toggles for "case sensitive" and "whole word" (extend the line format, e.g. a `!cs` suffix, or add a small rule editor; document the choice).
- [ ] Popup: show which profiles matched on the current page and how often (content script keeps per-profile counts).
- [ ] Performance: only rescan items added or changed since the last scan (track MutationObserver records) and add a test for incremental scanning.
- [ ] Blur action: add an overlay label ("Blurred by Privacy Layer · click to show") so it is clear why something is blurred.

## Next

- [ ] Profile presets: a small built-in library (sports, politics, crypto, spoilers by title) the user can add with one click from the options page.
- [ ] Import/export settings as JSON (options page), with validation through `normalizeSettings` and tests.
- [ ] Temporary snooze: "pause for 30 min / 1 h / until tomorrow" in the popup (store `pausedUntil` in settings and add a migration).
- [ ] Scheduled profiles: enable a profile only during set hours or days (e.g. Work mode Mon–Fri 9–17). Pure scheduling logic in `src/core/schedule.ts` with tests.
- [ ] Verify and harden the site adapters (Instagram, X, Reddit, YouTube, GitHub, LinkedIn): document the selectors in `docs/sites.md`, add fixture HTML tests per site.
- [ ] Add adapters for Facebook, TikTok web, Threads, Bluesky and Hacker News.
- [ ] Match on more than text: link URLs and channel or account names (e.g. hide everything from a given YouTube channel).
- [ ] Firefox build: generate a Firefox manifest variant (background `scripts`, `browser_specific_settings`) from `build.mjs` with a `--target firefox` flag.

## Later

- [ ] Cross-device sync via `chrome.storage.sync` with chunking to stay under quota (opt-in).
- [ ] Safari Web Extension (iOS/macOS): document the `safari-web-extension-converter` workflow and fix any API differences.
- [ ] Firefox for Android: test and document the install, and adapt the popup for small screens.
- [ ] Desktop "screen privacy" companion (Tauri): hide or blur chosen windows, or show a privacy overlay during screen sharing. Write a design doc first (`docs/desktop-companion.md`).
- [ ] Localisation (English and German first) via `_locales`.
- [ ] Accessibility pass on the popup and options page (labels, focus order, contrast).
