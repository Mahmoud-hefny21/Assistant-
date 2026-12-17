---
name: gate
description: Run the full quality gate for this repo (verify + Chrome e2e), record it in docs/BUILD_STATUS.md and commit. Never pushes.
disable-model-invocation: true
---

Run the project's quality gate, then commit. Argument (optional): the commit subject.

1. Stop if `tasklist | grep -i codex.exe` finds Codex running: it edits the same tree, so a commit could include its half-done work. Tell the user and stop.
2. `npm run verify` (lint, typecheck, tests, build). On failure: show the output, fix if it is from this session's change, else stop.
3. `npm run e2e` (Chrome workflows). Same rule on failure.
4. Append one line to `docs/BUILD_STATUS.md` in the style of the lines above it: what changed, what passed (test count, scenario count, initial JS gzip from the build output), and what was NOT verified.
5. Commit only the files this work changed (name them; never `git add -A`):
   `git -c safe.directory=C:/Users/Mahmoud/Desktop/assistant -c user.name="Codex" -c user.email="codex@localhost" commit -m "<subject>" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"`
6. Do not push. Pushing deploys to Vercel and needs the user's explicit OK.

Report: commit hash, what passed, what was skipped.
