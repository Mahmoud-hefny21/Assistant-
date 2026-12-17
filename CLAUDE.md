# Smart Executive Assistant

Spec: `SMART_EXECUTIVE_ASSISTANT_MASTER.md`. Status log: `docs/BUILD_STATUS.md`. AI rules: `docs/AI.md`. Deploy: `docs/VERCEL.md`.

## Must hold
- Every item read goes through `visible(u)` (`apps/api/src/records.ts`). Counts too.
- Admin never sees owner `private`/`confidential` items. Confidential content never goes to an AI provider.
- AI: one provider per request, no failover, no paid calls from scheduled jobs. Claude/Grok need billing + privacy approval and per-request confirmation.
- UI strings go through `t(en, ar)`; use logical CSS properties (RTL). Use the design tokens in `apps/web/src/style.css` (`--navy`, `--card`, `--ai`, …) and existing classes (`.summary`, `.brief`, `.line`, `.quick`) before adding new ones.
- Vercel Hobby: schedules every 15 min at most (`vercel.json` `schedules`), never `crons` more than daily.

## Workflow
- `npm run verify` = lint + typecheck + tests (embedded Postgres) + build. `npm run e2e` = Chrome workflows. `/gate` runs both and commits.
- Git needs `-c safe.directory=C:/Users/Mahmoud/Desktop/assistant`; commits use `-c user.name="Codex" -c user.email="codex@localhost"`.
- Codex edits this repo too: check `tasklist | grep -i codex` before editing or committing.
- Never push without the user's OK (push = production deploy). Never point tools at the production Neon database.
