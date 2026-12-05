# Privacy Layer: notes for Claude

Client-side content filter (an ad-blocker-style WebExtension). Read README.md for the product and the layout.

## Commands

- `npm run check`: typecheck, tests and build. Must pass before any commit.
- `npm test`, `npm run typecheck`, `npm run build` separately.
- Use the Bash tool for shell commands.

## Code rules

- `src/core/` must not use `chrome.*` APIs. Keep it pure and unit-tested. Browser glue lives in `src/extension/`.
- Every behaviour change in `src/core/` gets a test in `tests/`.
- Site selectors live only in `src/core/sites.ts`.
- No new runtime dependencies. New dev dependencies only if a task clearly needs them; say why in the commit body.
- Strict TypeScript. No `any` and no `@ts-ignore`.

## Product rules (non-negotiable)

- Only change how pages look in the user's own browser. No automated clicks, scrolling, posting, scraping or private APIs.
- Filters and browsing data never leave the device: no network requests, analytics or remote rule fetching unless a task explicitly asks for it and the user opts in.
- Request the fewest extension permissions possible.

## Autonomous runs (scheduled agent)

When started by `scripts/agent/run-agent.ps1`:

1. Take the **first unchecked** task in TASKS.md. If it is too big for one session (roughly 300 changed lines), split it into smaller tasks in TASKS.md, do the first part, and say so.
2. Implement it, add or adjust tests, and run `npm run check` until it passes.
3. Tick the task (`- [x]`) and add any follow-up tasks you discovered at a sensible position.
4. Commit with a Conventional Commits message (`feat: …`, `fix: …`, `test: …`, `docs: …`, `refactor: …`, `chore: …`). Use one commit per task, or a few logical commits when a task naturally splits (refactor, feature, docs). Each commit must pass `npm run check`. No filler commits.
   The run prompt says how many tasks (1–3) to do; repeat steps 1–4 for each.
   Don't add `Co-Authored-By` or other attribution trailers.
5. Do **not** push; the runner pushes. Never rewrite history or force anything.
6. If `npm run check` fails at the start, fixing that is the task for this run.
