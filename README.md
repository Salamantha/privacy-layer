# Privacy Layer

[![CI](https://github.com/Salamantha/privacy-layer/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Salamantha/privacy-layer/actions/workflows/ci.yml)

A client-side content filter for your feeds. Pick what you don't want to see, and Privacy Layer hides it, collapses it, or blurs it on the sites you use.

- **Not interested in a topic?** Your Instagram, YouTube or Reddit feed is full of Dune posts. Add a "Dune" profile and they disappear.
- **Working in a shared space?** Turn on *Work mode* to hide your personal side projects on GitHub while you share your screen. Press `Alt+Shift+P` to pause or resume everything.

Privacy Layer works like an ad blocker. It only changes how pages look **in your own browser**. It doesn't automate actions, scrape data or call any site's API, and your filters never leave your device.

## Status

Early stage. Desktop browser extension (Chrome, Edge, Brave and other Chromium browsers) with:

- keyword, phrase and regex rules (unicode-aware whole-word matching); add `!cs` to a rule line for case-sensitive matching or `!partial` to match inside longer words, and `!off` to keep a rule but disable it
- profiles with their own action (hide / collapse / blur) and site scope
- built-in support for Instagram, X, Reddit, YouTube, GitHub and LinkedIn, plus an opt-in generic mode for other sites
- a popup with per-page counts (in total and per profile) and a global pause (the toolbar icon turns grey while paused), and an options page for editing filters

See [TASKS.md](TASKS.md) for the roadmap.

## Install (development)

```sh
npm install
npm run build
```

Then open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and select the `dist/` folder.
Use `npm run watch` while developing.

## Phones

Mobile support reuses the same WebExtension code:

- **Android**: Firefox for Android (and other Android browsers that support extensions).
- **iOS / iPadOS**: a Safari Web Extension, built from this code with Xcode's `safari-web-extension-converter`.

Hiding content inside native apps such as the Instagram app is not planned. It would need accessibility or VPN tricks that are fragile and can break those apps' terms of service.

## Project layout

```
src/core/       platform-independent engine: rules, matching, settings, site adapters, DOM actions
src/extension/  browser-extension glue: content script, background worker, popup, options
static/         manifest, HTML and icons (static/icons/, generated)
tests/          vitest unit tests (happy-dom for DOM tests)
scripts/        icon generator; scripts/agent/ has the scheduled Claude Code runs that work through TASKS.md
.github/        CI workflow (npm ci + npm run check on Node 22)
```

## Scripts

| Command             | What it does                      |
| ------------------- | --------------------------------- |
| `npm run build`     | bundle the extension into `dist/` |
| `npm run watch`     | rebuild on change                 |
| `npm test`          | unit tests                        |
| `npm run typecheck` | TypeScript, no emit               |
| `npm run check`     | all of the above; CI runs this    |
| `npm run icons`     | regenerate `static/icons/` (SVG, 16/32/48/128 PNG, grey 16/32 "paused" PNG) from `scripts/generate-icons.mjs` |
