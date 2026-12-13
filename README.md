# Executive Assistant

Private two-person workspace. Under development. See [verification and gaps](docs/BUILD_STATUS.md) before use.

## Local development
Use Node 24 LTS or 26 and a UTF-8 PostgreSQL database. From repository root run `npm ci`, `npm run generate`, `npm run verify`. The tests create a disposable loopback PostgreSQL instance on port 55439. Run `npm run e2e` after the build with Chrome installed. Browser tests seed sessions in the isolated database only.

Copy .env.example to .env locally. For a persistent instance configure DATABASE_URL, BASE_URL, ADMIN_EMAIL and the two Google OAuth credentials. Register BASE_URL/api/v1/callback as a Google web client redirect. Use HTTPS and no trailing slash in BASE_URL. Run `npm run db`, `npm run build`, then `npm start`. Serve the single process on port 3000 behind HTTPS. Never expose test credentials or commit a populated .env.

The first Google login must match ADMIN_EMAIL. Use Settings to configure the company, authorized owner email and preferences. The owner signs in separately. Bound identities cannot be reassigned from the wizard. Use synthetic data until deployment review.
