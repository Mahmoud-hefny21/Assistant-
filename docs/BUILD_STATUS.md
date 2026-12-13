# Build status
Read master 2.3 and mobile WebP. Empty remote at inspection. Source PNG remains untouched locally.
01 Foundation uses Node, Vite and a same-origin Express server. No credentials or provider connections. Reference fidelity checks start with the dashboard. Production release blocked until all acceptance tests, provider consent, privacy review and UAT.
02–16 Pending.
Foundation verification on Windows with Node 26: lint, tsc, one HTTP smoke test and Vite build passed. Initial JS 69.37 kB gzip. Prisma upgraded after audit, Effect override for advisory GHSA-7589-6fvf-x4pw.
02 Core database: 001_core deployed twice to ephemeral PostgreSQL. Two tests passed including concurrent exclusion, cancellation and touching intervals. One typed Item registry with relational FK links instead of unrelated per-kind tables. Restore and live Neon checks pending. npm audit clean.
03 Google OIDC code flow and session guard. 3 tests pass plus lint, types and build. Synthetic identity checks only. Server-local OIDC challenges expire after five minutes. Live provider smoke test outstanding.
04 Setup API: versioned configuration, profile and role restrictions. 4 tests pass, lint, typecheck and build passed. First binding locks owner email. Unauthenticated unknown API routes now return 401.
