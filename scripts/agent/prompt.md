You are doing a scheduled, unattended work session on this repository. No human is watching, so don't ask questions; make reasonable decisions and note them in the commit body.

This session: work through up to {{TASKS}} task(s) from TASKS.md, one after another.

Follow the "Autonomous runs" section of CLAUDE.md exactly:

1. Run `npm run check`. If it fails, fixing it is your first task (it counts toward the {{TASKS}}).
2. Take the first unchecked task in TASKS.md and implement it (small to medium scope; split it if it is too big).
3. Add or update tests and run `npm run check` until it passes.
4. Tick the task in TASKS.md, add follow-ups you discovered, and commit (Conventional Commits). Use one commit per task, or split a task into a few logical commits when that reads naturally (e.g. refactor, then feature, then docs). Every commit must pass `npm run check`. No empty or cosmetic filler commits.
5. Repeat from step 2 until you have done {{TASKS}} task(s) or the next task is too large to finish well. Stopping early is fine.

Do not push. Finish with a short summary: what you did, what you skipped and why, and what the next task is.
