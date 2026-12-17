# Workspace improvement plan

Work in order. Each gate requires lint, TypeScript, isolated PostgreSQL tests, production build, and Chrome tests for both roles. Stop at failing assertions and rerun after repairs. Track real account and device acceptance separately.

| Gate | Work | Evidence required |
|---|---|---|
| 1. Recovery | Protect drafts, reversible trash, restore and undo for authorized local records, retain audit evidence | Cancel navigation, stale version rejection, isolation, conflict rollback, restore and undo |
| 2. Daily workspace | Owner agenda, priority tasks, reply follow-ups, decisions, approved briefing, task and event editor, bilingual search, skeletons, persistent dark theme | Role-scoped results, date validation, keyboard and mobile flows, RTL and dark rendering |
| 3. Administration | Owner configuration and permission controls, account health and last sync, free usage, failures and safe retries, activity history, AI review | Role isolation, real stored status, no secrets, explicit retries, approval tests |
| 4. Live acceptance | Check running service, database, provider credentials, device subscriptions and actual authorized connections | Separate provider reachability from granted access, delivered push and live owner sign-in. No external send or confidential AI input without explicit approval. |

Recovery never purges evidence, revokes remote data, retries uncertain deliveries or changes another person's account.

## Acceptance checklist

| Area | Where to check | Expected behavior |
|---|---|---|
| Navigation | Edit a task and click Home | Decline to discard and retain the draft. Closing the tab uses the browser warning. No drafts are persisted offline. |
| Recovery | Record details and Settings → Trash | An author may move local editable records to Trash and undo or restore. Linked records stay in place. Restore the parent first. Conflicts keep the record in Trash. External messages, provider events, evidence and review decisions have no delete control. |
| Daily home | Owner → Home | Newest approved briefing for the workspace day, meeting count, deadlines, urgent tasks, open requests and replies awaiting review. Empty sections do not imply AI analysis. |
| Search | Search → Record type | Mixed Arabic and English words may occur in any order. The server applies visibility and status filters before paging. |
| Editor | Calendar and Tasks | Start suggests a one-hour end. Invalid intervals are blocked. Recurring tasks require a date. A newer server version prevents stale writes. |
| Appearance | Settings → Theme | Preference survives reload. Loading placeholders, Arabic RTL and English LTR work in the same UI. |
| Operations | Admin → Operations | Inspect verified owner identity, sessions, account status, last sync, Gemini limits and usage, local file bytes, push registration count and recent activity. The activity log lists who did what and when, including sign-ins; the owner's entries appear only for records the admin may see, so private work is never listed or counted. Only the current admin's grants are listed. |
| Retry | Operations → Issues and retries | Retry your own sync, review the source for failed analysis, or ask the owner to reconnect. Never automatically resend an uncertain delivery. |
| AI | Review → Pending, Snoozed, Approved or Rejected | Inspect evidence, uncertainties and edited fields. Approval creates internal records only. |
| Providers | Settings → Accounts | Google login and mailbox or calendar authorization are separate. Each person authorizes their own account. Provider billing, remaining quotas and external delivery are not inferred from local counts. |

## Results
- Gate 1 passed. Six migrations on isolated PostgreSQL, 15 tests, lint, typecheck, build and 3 Chrome workflows. Fixed failed navigation guard test. Verified rollback on meeting overlap and denial for other users. Migration 006 applied on Neon. Undo covers trash and restoration of authored local records only.
- Gate 2 passed. 16 tests, lint, typecheck, production build and 3 Chrome workflows. Both roles at eight widths in English and Arabic. Verified privacy of reply drafts and requests, approval filtering, Arabic mixed search, task filters, event times and saved theme. Initial JS gzip 90.73 kB. Follow-ups use linked unsent drafts only.
- Gate 3 passed. Lint, typecheck, production build, 16 tests and 3 Chrome workflows. Checked owner denial, secret and address redaction, end-session auditing on isolated accounts and RTL operations at 320px. Admin retries only their own Google sync. Uncertain sends require reconciliation. Counters reflect application activity, not provider invoices.
- Gate 4 local verification passed on 2026-12-15. Archived commit 5c93d82 ran without .env using installed dependencies. Prisma generation, six migrations, lint, typecheck, 16 tests and three Chrome workflows passed. Vite stalled with a Windows dependency junction and succeeded directly in 3.04s. Initial JS 89.83 kB gzip. 32 responsive captures. Local live and ready returned 200, six protected reads returned 401 anonymously with no-store. Neon had both Google identities bound, no Gmail or calendar grants and zero push devices. Push stays off by request. Live sync awaits each account holder. Confidential Gemini input remains blocked. No external send, notification delivery, provider billing checks or live WhatsApp tests were performed.
- Verified dashboard links, approval edits reaching the owner, private draft navigation, save feedback, trash undo and blocked Gemini diagnostics with local fixtures. Lint, typecheck, 16 automated tests, production build and 4 Chrome scenarios passed on the workspace and isolated staged source. Dashboard checks covered 320 to 1920 px in English and Arabic. Push and external analysis stayed disabled during browser tests.
- Background sync and Vercel preparation. Migration 007 applied on Neon. Passed 18 local tests and 4 Chrome scenarios, lint, typecheck and production build. Cron authentication and overlap checks passed. Production Vercel and connected Google sync remain unverified.
