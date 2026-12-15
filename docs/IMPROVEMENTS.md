# Workspace improvement plan

Work in order. Each gate requires lint, TypeScript, isolated PostgreSQL tests, production build, and Chrome tests for both roles. Stop at failing assertions and rerun after repairs. Track real account and device acceptance separately.

| Gate | Work | Evidence required |
|---|---|---|
| 1. Recovery | Protect drafts, reversible trash, restore and undo for authorized local records, retain audit evidence | Cancel navigation, stale version rejection, isolation, conflict rollback, restore and undo |
| 2. Daily workspace | Owner agenda, priority tasks, reply follow-ups, decisions, approved briefing, task and event editor, bilingual search, skeletons, persistent dark theme | Role-scoped results, date validation, keyboard and mobile flows, RTL and dark rendering |
| 3. Administration | Owner configuration and permission controls, account health and last sync, free usage, failures and safe retries, activity history, AI review | Role isolation, real stored status, no secrets, explicit retries, approval tests |
| 4. Live acceptance | Check running service, database, provider credentials, device subscriptions and actual authorized connections | Separate provider reachability from granted access, delivered push and live owner sign-in. No external send or confidential AI input without explicit approval. |

Recovery never purges evidence, revokes remote data, retries uncertain deliveries or changes another person's account.
- Gate 1 passed. Six migrations on isolated PostgreSQL, 15 tests, lint, typecheck, build and 3 Chrome workflows. Fixed failed navigation guard test. Verified rollback on meeting overlap and denial for other users. Migration 006 applied on Neon. Undo covers trash and restoration of authored local records only.
- Gate 2 passed. 16 tests, lint, typecheck, production build and 3 Chrome workflows. Both roles at eight widths in English and Arabic. Verified privacy of reply drafts and requests, approval filtering, Arabic mixed search, task filters, event times and saved theme. Initial JS gzip 90.73 kB. Follow-ups use linked unsent drafts only.
- Gate 3 passed. Lint, typecheck, production build, 16 tests and 3 Chrome workflows. Checked owner denial, secret and address redaction, end-session auditing on isolated accounts and RTL operations at 320px. Admin retries only their own Google sync. Uncertain sends require reconciliation. Counters reflect application activity, not provider invoices.
