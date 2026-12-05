You are doing a scheduled, unattended work session on this repository. No human is watching, so don't ask questions; make reasonable decisions and note them in the commit body.

Follow the "Autonomous runs" section of CLAUDE.md exactly:

1. Run `npm run check`. If it fails, fixing it is this session's task.
2. Otherwise pick the first unchecked task in TASKS.md and implement it (small to medium scope; split it if it is too big).
3. Add or update tests and run `npm run check` until it passes.
4. Tick the task in TASKS.md and add follow-ups you discovered.
5. Commit with a Conventional Commits message. Do not push.

Finish with a short summary: what you did, what you skipped and why, and what the next task is.
