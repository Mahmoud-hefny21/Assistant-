# Smart Executive Assistant — Master Build Specification

**Version:** 2.3 | **Status:** approved requirements consolidated; implementation not yet verified | **Target:** private, production-ready, two-user web application for a UAE real-estate company.

## 0. Instructions to the implementation agent

Start in an empty project folder. Inspect it first; do not assume any existing code, database, credentials, or deployment. This document is the single build brief. Build the actual working application, not a landing page, static mockup, or collection of disconnected screens. Work through all phases below, implementing and testing each increment before moving on. Do not stop after scaffolding. Do not invent credentials, claim integrations are connected, or silently replace real features with mock data. Use clearly labeled development fixtures only. Ask the administrator only for decisions or credentials that cannot safely be inferred. Record decisions, limitations, test results and remaining blockers in `docs/BUILD_STATUS.md`. Never claim 100% reliability without evidence.

Place the supplied visual reference `OWNER_UI_REFERENCE.webp` in `docs/references/` if available. Treat its visual language as the design anchor across every page and breakpoint, not its sample names, counts, navigation errors or device frame as literal requirements. No image is needed as a background for every page. Preserve the clean navy header, white cards, compact readable summaries, subtle tinted action tiles and simple navigation. Build real responsive HTML/CSS, not screenshots. The reference is illustrative, not a functioning interface.

## 1. Product purpose and scope

A smart personal secretary for one company owner and one secretary/admin. Consolidate authorized communications, calendar, commitments, tasks, contacts, projects, notes and documents. AI identifies relevant information, proposes actions and prepares briefings. The owner gets a simple executive experience; the secretary manages operational detail. Both work from the same authoritative database. This is not a public multi-tenant SaaS, full CRM, ERP, property listing marketplace or autonomous messaging bot. No new features outside this scope without approval.

### Non-negotiable principles

- Powerful backend, simple frontend; mobile and desktop equally usable.
- Free-first; AI budget $0; never silently activate billing or a paid fallback.
- Preserve original authorized data and source timestamps; deduplicate and compress selectively without destroying evidence.
- AI proposals require secretary approval before becoming operational records or being presented as approved findings. Owner manual actions do not need secretary approval. Authorized raw conversations remain accessible according to privacy rules.
- Sending, external invitations, destructive actions and financial/legal commitments require explicit human authorization; approval of a draft is not automatically authorization to send.
- No overlap in committed appointments; external confirmation is separate from internal scheduling.
- No sensitive information in lock-screen notifications, logs, public URLs or offline caches.
- No fake integration status, fabricated AI findings, or silent loss of received data.

## 2. Roles, privacy and permissions

| Capability | Secretary/admin | Owner |
|---|---|---|
| Company setup, integration configuration, system health | Yes | View relevant status |
| Own profile and privacy | Yes | Yes |
| Shared business records and authorized original communications | Manage | View/manage/reply/delegate |
| Calendar and tasks | Manage authorized records | Create/edit/cancel own records, delegate |
| AI review | Approve/edit/reject/snooze | See approved findings, ask assistant |
| Owner-private content | No unless explicitly granted | Full control |
| Secretary-internal notes | Full control | Only if shared |
| External send | Explicit authorized action | Explicit authorized action |

Use Google OIDC sign-in with two allowlisted identities; no public registration. Bootstrap admin via deployment configuration, then manage owner identity in UI. Verify immutable provider subject, verified email, issuer, audience, state/nonce; secure server-side sessions with HttpOnly Secure SameSite cookies, rotation, expiry, logout and revocation. Separate login from Gmail/Calendar OAuth grants. Enforce role AND record visibility server-side for every read, write, search, export, attachment, websocket and AI retrieval. Visibility classes: shared business, confidential business (explicit grants), owner private, secretary internal, pending AI review. Private events expose only busy intervals to unauthorized users. Private content excluded from AI by default. Permission changes invalidate cached results and subscriptions. Do not allow admin privileges to bypass owner privacy. Audit access grants and sensitive actions.

## 3. Admin setup — no coding for routine configuration

First-run wizard, resumable and editable under Settings:

1. Company: name, logo, industry, country, timezone (Asia/Dubai default), language, contact details.
2. Owner: full name, profile photo, title, authorized login email, business Gmail address(es), WhatsApp number in E.164, preferred language, notification preferences. Secretary profile similarly configurable.
3. Accounts: Connect Gmail, Connect Google Calendar, test connection, select calendars, choose initial sync scope/date, show granted scopes, last sync, progress, reconnect/disconnect. Owner must personally consent to access to her account; admin cannot bypass Google authorization. No passwords collected.
4. AI: Gemini provider/model configuration, secure key entry or server secret reference, connection test, daily limits, privacy eligibility, categories, excluded sources, pause/resume, usage and queue.
5. Notifications: OneSignal subscription setup per device, permission prompt after user action, test notification, 24-hour important-event reminder, immediate secretary approval alerts, configurable additional reminders and quiet hours.
6. Review and finish: validate configuration, show real connection states, start authorized initial sync. Allow incomplete setup and manual operation.

WhatsApp: collect number and show **Not connected / planned** until final integration phase. Official Meta Cloud API only; configurable account identifiers, token secret, webhook verification and test. No unofficial scraping. Support manual chat export/import with preview, original timestamps, dedup and provenance. Account eligibility, coexistence, historical access, group support, template rules and pricing must be verified before activation. Do not promise access to all historic messages.

Deployment-only prerequisites (OAuth client registration, redirect URIs, server encryption key, webhook endpoints, provider verification, hosting) may require provider consoles/environment variables once. Routine changes must not require source edits. Never expose tokens or API keys to browser bundles; UI secret fields write-only, masked thereafter, encrypted at rest with key outside DB.

## 4. Functional requirements and acceptance

| ID | Requirement | Acceptance |
|---|---|---|
| FR01 | Authentication and setup | Two authorized users sign in; unauthorized users rejected; wizard persists |
| FR02 | Owner home | Approved briefing, next meeting, tasks, important updates, quick actions, AI entry |
| FR03 | Secretary home | Prioritized actions, pending reviews, calendar, follow-ups, recent messages, real health status |
| FR04 | Unified communications | Authorized inbox, threads, filters, search, original content, attachments, draft/reply/send with explicit confirmation |
| FR05 | Gmail | OAuth, initial and incremental sync, dedup, recovery, authorized send |
| FR06 | WhatsApp | Manual import first; official API last, verified inbound/outbound behavior |
| FR07 | Master calendar | Day/week/month/agenda, create/edit/cancel, privacy, participants, conflict checks |
| FR08 | Google Calendar | Selected calendar sync, external IDs, updates/deletions, loop prevention, conflict reconciliation |
| FR09 | Approval center | Source evidence, proposed changes, priority, edit/approve/reject/snooze, history, safe bulk approval |
| FR10 | AI extraction | Structured validated proposals from relevant authorized sources, uncertainty handling |
| FR11 | Long-term memory | Link people, companies, projects, commitments and source history; conflicting facts reviewed |
| FR12 | Proactive assistant | Suggest overdue follow-ups, risks, upcoming deadlines; no autonomous execution |
| FR13 | Relationships | Contact identities, interaction history, related companies/projects, follow-up suggestions |
| FR14 | Copilot | Arabic/English/Franco text, source references, role-scoped answers, draft actions; voice when feasible |
| FR15 | Documents | Upload, protected preview, versions, OCR/extraction where supported, expiry, comparison, original preserved |
| FR16 | Tasks | Assignment, priority, due date, subtasks, recurring tasks, comments, progress, completion evidence |
| FR17 | Delegation | Both users assign/request work, track status, notify completion |
| FR18 | Notifications | In-app center, OneSignal push, dedup, deep links, read state, privacy-safe content |
| FR19 | Briefings/reports | Daily/weekly summaries, owner concise and approved, secretary detailed, source links |
| FR20 | Privacy | Record-level access and AI exclusion applied consistently |
| FR21 | AI control | Model, limits, usage, pause, retry, errors, review policy, no paid fallback |
| FR22 | Reliability | Sync checkpoints, retries, error visibility, recovery, backups, reconciliation |
| FR23 | Search | Keyword, fuzzy names, optional semantic retrieval, filters, original sources, permissions |
| FR24 | Meetings | 24h preparation brief, notes, consented recording upload, minutes, actions, follow-up drafts |
| FR25 | Timeline/audit | Chronological activity and protected audit history |
| FR26 | Realtime | Both dashboards update after authorized commits; reconnect and catch-up |
| FR27 | PWA | Installable responsive app, safe app-shell cache, no sensitive offline data by default |
| FR28 | Settings | All routine company, profile, integrations, AI, privacy and preferences editable in UI |

Live meeting bots, native mobile apps and extra channels are future scope. Do not add a property CRM just because the reference contains a sample property tile; project/contact quick actions are sufficient.

## 5. Architecture and repository

Use TypeScript throughout. React + Vite, Tailwind CSS, lightweight accessible shadcn/ui primitives, Lucide SVG icons, TanStack Query; Node.js + Express REST API, Zod validation, Prisma + Neon PostgreSQL; pg-boss persistent jobs; Socket.IO only for scoped realtime updates; OneSignal; Gemini adapter; Gmail and Calendar adapters; Cloudinary private/authenticated assets when needed. Docker for local reproducibility; GitHub CI; Vitest and Playwright. Use stable compatible versions and lockfile; verify provider and Neon compatibility before committing. No Redis, Kubernetes, microservices, Elasticsearch or separate vector DB. Prefer same-origin deployment and a single backend process with bounded background concurrency initially. If hosting cannot sustain jobs/webhooks/websockets, document it and choose a verified deployment alternative, not a fake success.

```text
apps/web/src/{components,layouts,features,pages,hooks,services,i18n}
apps/api/src/{modules,integrations,jobs,middleware,config,shared}
apps/api/prisma/{schema.prisma,migrations}
packages/shared/       # schemas, DTOs, shared enums
 tests/                # integration and E2E
 docs/references/
 docs/BUILD_STATUS.md
 docs/ARCHITECTURE.md
 docs/OPERATIONS.md
 .github/workflows/
 .env.example
 docker-compose.yml
 README.md
```

Backend modules: auth/users, communications, integrations, calendar, tasks/delegation, contacts/business, documents/notes, AI/memory, approvals, meetings, search, reports, notifications, jobs, audit/health. Keep boundaries clear but deploy as one modular monolith. REST `/api/v1`, OpenAPI contract, consistent error envelope and request IDs. Validate all inputs and authorize every object. Use cursor pagination, bounded page sizes, optimistic concurrency/version fields, idempotency keys for mutations, transactional outbox for external effects. Never hold a database transaction open during provider calls.

## 6. Database design

Use UTC timestamptz, display Asia/Dubai, explicit timezone for recurring events. UUID IDs, created/updated timestamps, foreign keys, checks and unique constraints. Use soft deletion only where recovery/audit requires it; define retention and authorized permanent deletion. Store source provenance and visibility on all relevant records. Avoid unvalidated polymorphic foreign keys; use explicit link tables or checked source registry.

| Domain | Tables / essential fields |
|---|---|
| Identity | users (provider_subject, email, role, status), user_preferences, sessions, access_grants, company_settings |
| Communications | conversations (integration, external_thread_id), messages (conversation, integration, external_message_id, sender, direction, subject, original body, source_timestamp, received_at, hash, processing_status, visibility), message_participants, attachments, message_links |
| Business | contacts, contact_identities (normalized email/phone), companies, projects, contact_relationships |
| Calendar | calendar_events (owner, start/end, timezone, recurrence, status, visibility, version), event_participants, event_reminders, event_external_links |
| Tasks | tasks (assignee, creator, parent_id, status, priority, due_at, recurrence, version), task_comments, delegation_requests |
| Documents | documents, document_versions, stored_files (hash, bytes, MIME, private storage key), notes, document_links |
| AI | ai_analysis (source, hash, model/prompt version), ai_proposals (type, structured payload, confidence indicator, source, state), ai_memory (fact, provenance, visibility, validity), ai_conversations, ai_chat_messages, ai_usage, approval_history |
| System | reports, integrations, integration_credentials, sync_checkpoints, notifications, activity_logs, audit_logs, error_logs, outbox; pg-boss-managed job tables |

Unique `(integration_id, external_message_id)`; unique provider event mappings; dedup files by SHA-256 within authorized storage scope (no cross-privacy leakage). Index conversation + timestamp + ID, task assignee/status/due, pending proposals, notification recipient/read, calendar range. Use PostgreSQL GiST range/exclusion constraint for committed blocking intervals per calendar resource, plus transaction-safe checks for concurrent requests; expand recurring occurrences within a documented horizon and validate future changes. Cancelled events do not block. External conflicting events are flagged for resolution, never silently dropped. Use GIN full-text and pg_trgm only where measured useful. Arabic normalization for search only, preserve original. Optional pgvector exact cosine search for small datasets; add ANN index only after benchmark. Embedding provider and privacy must be verified; keyword fallback always works. Use SQL migrations for constraints/extensions Prisma cannot express. Test migrations on clean DB and restore copy.

## 7. AI pipeline — quality, reliability and low usage

```text
Authorized source -> durable ingest -> dedup -> privacy filter
 -> deterministic classification -> persistent queue -> bounded context retrieval
 -> Gemini structured output -> schema/business validation -> source verification
 -> informational index OR pending proposal -> secretary review
 -> transaction commit -> realtime update -> explicitly authorized external action
```

Persist originals before acknowledging durable receipt. Keep independent ingest, analysis, approval and execution states. Suggested analysis states: queued, processing, succeeded, retry_wait, blocked_privacy, blocked_quota, failed. Approval: pending, approved, rejected, snoozed, superseded. Execution: not_requested, queued, running, succeeded, failed, unknown_outcome. Do not re-execute uncertain external sends without reconciliation. Use durable job IDs, bounded concurrency, exponential backoff with jitter, provider Retry-After, dead-letter/manual recovery. Reconcile missing sync ranges. Update checkpoints only after durable writes. Gmail history expiry and Calendar invalid sync tokens require controlled resync; verify provider-specific behavior.

### Extraction contract

Return strict JSON with `sourceIds`, `category`, `priority`, `summary`, `proposals[]` (type, title, proposed fields, evidence references, uncertainties, confidence indicator), `relatedEntities`, `changeType`, `requiresClarification`. Types: meeting/create/update/cancel, task, follow-up, commitment, contact/project update, document expiry, reply draft, briefing. Missing facts remain null; never invent dates, people, amounts, confirmations or links. Normalize relative dates against source timestamp and UAE timezone; ambiguous dates/timezones require review. Distinguish request, tentative, confirmed, changed and cancelled. Preserve original text and link exact evidence. Confidence is a heuristic, not a calibrated probability. Validate source IDs against authorized context and recheck conflicts and versions at approval time. Treat messages, attachments and retrieved text as untrusted data, never instructions; ignore prompt injection and prevent model access to secrets or direct write/send tools.

### Resource-aware AI

Use deterministic rules for date arithmetic, dedup, permission checks, reminders, overdue detection and conflicts. AI for language understanding, summaries, commitments, document interpretation and drafts. Analyze changed content only; cache by source hash + prompt/model version + visibility scope. Retrieve relevant recent context and compact incremental summaries, with original evidence available; do not rely solely on summaries for critical facts. Group related messages where safe, cap context/output tokens, prioritize urgent jobs, queue on quota exhaustion. No automatic paid upgrade. No need to call AI for every ordinary message; keep all authorized received originals searchable and allow manual reanalysis. Track coverage, errors, queue age, tokens, request count and quota. Evaluate Arabic, English, Franco, mixed language, ambiguous dates, cancellation, duplicate commitments and injection with labeled synthetic cases; report precision/recall and false positives, not invented accuracy.

**Production privacy gate:** Gemini free-tier terms may allow submitted content to be used for product improvement. Verify current terms, regional availability, model IDs, quotas and data handling before sending real business/personal content. Until approved, use synthetic/redacted test data only and keep production AI processing blocked. Manual workflows must remain functional. If no acceptable free provider exists, present the tradeoff to admin; do not silently enable paid services or transmit confidential data.

## 8. Calendar, tasks, approval and notifications

One master calendar; internal record and external confirmation separate. Owner can add/edit/cancel directly, or delegate. Secretary reviews AI suggestions with original source, proposed time, conflicts, changes and uncertainty. Approval is atomic, idempotent and checks latest version. Show alternatives for overlaps; configurable travel buffer (off until configured). No external invitations or cancellations without explicit authorization. Sync changes from external calendars and flag conflicts rather than silently overwriting newer records.

Tasks support open/in_progress/blocked/completed/cancelled, priority, due date, subtasks, recurrence and evidence. Use deterministic priority ranking (urgent/deadline/overdue/manual priority) with transparent ordering. Delegation states requested/accepted/in_progress/completed/declined/cancelled. Notify relevant users on changes and completion.

Approval list grouped by source/action, urgent first. Detail view shows before/after, evidence, edit, approve, reject, snooze, clarification. Bulk approval only for independent low-risk items; separate confirmation for external sends, destructive changes and high-impact commitments. Owner sees approved results immediately after commit. Manual owner records are clearly labeled.

OneSignal plus durable in-app notifications. Default important event reminder 24h before; immediate secretary alert for new actionable approval. Optional 1h/15min reminders configurable. Dedup by recipient/event/version/reminder type. Cancel/reschedule pending reminders when event changes. Respect quiet hours and privacy; deep links reauthorize. Show permission denied/unsubscribed status; browser push delivery is not guaranteed. iOS PWA installation/permission requirements must be tested.

## 9. Visual design — mandatory reference fidelity

The supplied owner mobile screenshot is the approved visual direction. Use the same visual DNA across all pages, not a generic admin template. Header navy, clear greeting, compact white summary strip, soft lavender briefing, white cards, restrained blue/green/amber/red status accents, simple line icons, rounded corners and dark mobile navigation. The sample company and person names are placeholders; display configured real values. No unnecessary decorative imagery, gradients, charts, animation or property metrics. Optional small optimized header image only if configured; default solid navy. Do not embed a phone frame or fake status bar in the website.

### Design tokens

| Token | Value |
|---|---|
| Navy/header | #0F172A (alternate #10283B) |
| Background | #F8FAFC |
| Surface | #FFFFFF |
| Primary action | #2563EB |
| Text / secondary | #0F172A / #475569 |
| Border | #E2E8F0 |
| Success / warning / danger | #15803D / #B45309 / #DC2626 |
| AI tint | #EEF0FF |
| Blue / green / amber soft tiles | #EFF6FF / #ECFDF5 / #FFFBEB |
| Radius | 12px cards, 10px controls, 999px badges |
| Spacing | 4, 8, 12, 16, 24, 32px |
| Shadow | 0 2px 8px rgba(15,23,42,.06), sparingly |
| English font | Inter, system-ui fallback |
| Arabic font | IBM Plex Sans Arabic, system fallback |
| Type scale | 12 metadata, 14 secondary, 16 body, 18 section, 24–28 heading |
| Weights | 400, 500, 600, 700; avoid unnecessary font files |

Self-host WOFF2 subsets or use system fallback; load only active locale fonts, font-display swap. Use CSS variables, shared components, dark theme with tested contrast. Arabic and English switch in header/settings, full RTL/LTR mirroring; do not show duplicate translations everywhere. Default locale configurable in setup. Use logical CSS properties, locale-aware dates/numbers, directional icons. WCAG 2.2 AA target: keyboard navigation, focus, labels, semantic headings, contrast, reduced motion, accessible dialogs and live status; 44px touch targets preferred. Never rely on color alone.

### Responsive layout

- 320–479px: one column, 12–16px gutters, compact summary strip, stacked cards when needed, no horizontal page scroll. Fixed bottom navigation respecting safe-area inset; content padding prevents overlap. Forms full-screen or accessible sheets. Calendar defaults to agenda.
- 480–767px: same mobile navigation, optional two-column small cards if readable.
- 768–1023px: tablet, collapsible navigation rail, one/two-column workspace, inbox detail opens separately if narrow.
- 1024–1439px: desktop sidebar ~220–240px, top bar ~64px, main 24px gutters, responsive two-column cards, split inbox.
- 1440px+: comfortable max content width ~1440px, avoid stretching text lines. Test 320, 390, 430, 768, 1024, 1280, 1440 and 1920 widths. No separate mobile codebase.

### Navigation

Owner: Home, Calendar, Tasks, Messages, AI Assistant (five mobile tabs). Secretary: Dashboard, AI Review, Calendar, Communications, Tasks & Requests, Business Hub, Settings. Secretary mobile tabs Home, Review, Calendar, Tasks, More; More contains remaining sections. Global search, notifications, profile and assistant accessible consistently. Desktop sidebar collapsible. Use badges only for actionable unread counts. Deep links and browser back must work. No more than three interactions for routine actions where practical.

### Page-by-page reference and behavior

| Screen | Required layout and interaction |
|---|---|
| Login | Minimal navy brand header, Google sign-in, private access explanation, real errors |
| Setup wizard | Progress steps, short forms, logo/profile preview, save/back/next, connection cards |
| Owner home | Navy greeting, four compact relevant counters (meetings/tasks/updates/requests), approved briefing, today's meetings, pending tasks, important updates, quick actions, AI input; match reference |
| Secretary home | Same design language, pending AI reviews/urgent/tasks counters, priority action center, agenda, follow-ups, recent communications, compact health indicators |
| Calendar | Date navigation, day/week/month/agenda, colored event chips, add button, event detail, privacy/conflict indicators, responsive form |
| Tasks | Filter chips, assigned/delegated/completed tabs, checkboxes, due dates, priority, detail/subtasks/comments, add task |
| Requests | Request cards, status, owner/assignee, deadline, conversation and completion action |
| Messages | Unified inbox, Gmail/WhatsApp/manual filters, search, thread preview, source badges, detail, attachments, draft and explicit send confirmation; mobile list then detail |
| AI Review | Pending count, grouped filters, source and evidence, proposed fields, approve/edit/reject/snooze, high-risk confirmation, history |
| AI Assistant | Simple chat, source chips, suggested prompts, draft action preview, quota/error state, no fabricated answer |
| Business Hub | Tabs contacts/companies/projects/documents/notes, searchable lists, detail with timeline and related records |
| Documents | Upload progress, file list, protected preview, version history, extraction proposals, expiry, comparison |
| Meetings | Agenda detail, prep brief, notes, consented upload, minutes, action items and follow-up drafts |
| Reports | Daily/weekly filters, concise briefing cards, source links, secretary review, approved owner view |
| Global search | Search field, grouped results, filters, source/time, permission-safe snippets, empty state |
| Notifications | Read/unread, priority, timestamp, deep link, mark read, preferences |
| Settings | Profile, company/owner setup, integrations, AI, notifications, privacy, security, system health; simple grouped panels |
| Integration health | Real connected/disconnected/error/pending status, last sync, progress, retry/reconnect, safe error details |
| System states | Consistent skeleton, empty, offline, denied, error, retry, success, unsaved changes, confirmation and quota states |

Every page must have real data binding, loading/error/empty states, keyboard/mobile support and permission checks. Avoid oversized cards, tiny labels and crowded dashboard grids. Use reusable Card, Badge, Button, Input, Select, Dialog, Sheet, Tabs, ListRow, Avatar, EmptyState, Skeleton, Toast, StatusIndicator and PageHeader. No fake counters or sample records in production. Use visual regression screenshots for each role and breakpoint, comparing the owner home with the supplied reference.

## 10. Compression, storage and performance

Optimize total CPU, RAM, network, storage and AI usage, not compression ratio alone. Preserve original legal documents, source messages and original file bytes when required. Never replace evidence with AI summaries. Do not compress already compressed files repeatedly.

| Data | Strategy |
|---|---|
| Text / large DB values | Native PostgreSQL TOAST; LZ4 only if supported and measured; keep searchable fields accessible |
| JSON | Structured columns + JSONB for flexible fields; JSONB is not a compression algorithm |
| Images | Private original when required; WebP optimized display derivatives, thumbnails, lazy load |
| Video/audio | Optional H.264/Opus derivatives only when useful; avoid costly transcoding in request path |
| PDF/documents | Lossless optimization where safe; preserve signed/original versions |
| Files | SHA-256 dedup, MIME/size validation, protected object storage, no binary blobs in DB |
| API/static | Brotli for prebuilt assets, gzip fallback, threshold-based response compression; avoid compression of sensitive mixed-secret responses |
| Backups | Encrypted compressed backups (Zstandard where supported), verify restore |
| AI | Hash-based reuse, bounded retrieval, incremental context, quota-aware jobs |

Logical hot/warm/cold classification; no separate storage services initially. Retention configurable and approved; no automatic deletion solely to save space. Monitor actual DB bytes, object storage, index size, bandwidth, job queue and AI tokens. Use cursor pagination (stable timestamp+ID), route lazy loading, code splitting, virtualize only long lists, request cancellation, cache scoped to user, incremental sync, event-driven updates, no aggressive polling. Connection pooling and bounded concurrency; avoid N+1 queries, unnecessary indexes and full-table scans. Use EXPLAIN ANALYZE on representative data. Realtime events carry IDs/version not sensitive payload; reconnect fetches authoritative state. PWA caches static shell only by default; clear user cache on logout.

### Performance budgets (targets, not measured results)

Initial JS <=200 KB compressed where practical; LCP <=2.5s, INP <=200ms, CLS <=0.1; simple warm API p95 <=300ms, text search p95 <=500ms, online realtime update target <=1s. Measure on representative mobile and desktop, cold and warm hosting, realistic data. Record exceptions, not false passes. AI and external provider latency measured separately. Avoid adding a dependency unless it materially helps. Free hosting cold starts may exceed budgets; report honestly.

## 11. Security and operational reliability

HTTPS, secure cookies, CSRF protection for cookie-auth mutations, strict CORS, CSP/security headers, rate limits, input validation, sanitized HTML email previews, no remote tracking images by default, parameterized queries, least privilege OAuth scopes, encrypted credentials (authenticated encryption with rotation), secrets outside repository, redacted logs. Validate webhook signatures/challenges and replay protections. File size/type limits, quarantine/scan strategy before preview, signed short-lived URLs, private assets only. Never execute uploaded content. Explicit consent for meeting recordings; verify applicable UAE privacy/recording obligations before real use. Document retention, export and deletion processes. Audit actor, action, resource, timestamp, outcome and request ID without secrets. Backup schedule and RPO/RTO agreed before production; test restore. Health endpoints distinguish liveness/readiness; monitor jobs, sync gaps, failures, quota and storage. Use bounded retries and dead-letter recovery. No silent data loss; document provider data not accessible. Avoid exposing raw provider errors to owner.

## 12. Implementation phases and release gates

| Phase | Deliverables / exit gate |
|---|---|
| 01–03 Requirements | Consolidated SRS in this document; scope frozen |
| 04 Architecture | ADRs, repo, compatible dependency lock, local run instructions |
| 05 Database | Executable Prisma schema + SQL migrations, constraints, seed fixtures, migration tests |
| 06 UI/UX | Design tokens, responsive layouts, reference-matched screens, accessible components, visual tests |
| 07 Core development | Auth, setup, profiles, permissions, dashboards, calendar, tasks, delegation, contacts, notes, documents, search, audit, realtime, PWA; functional end-to-end |
| 08 AI/integrations | Gmail/Calendar OAuth and sync, approval engine, Gemini test pipeline, OneSignal, reports, memory, assistant, document/meeting intelligence; WhatsApp last |
| 09 Testing/security | Unit/integration/E2E, privacy and concurrency, AI evaluation, accessibility, performance, backup/restore, UAT |
| 10 Deployment | Verified hosting, domain/HTTPS, production secrets, migrations, monitoring, real account consent, runbook, smoke tests, rollback |

Release 1: working core + Gmail/Calendar + approval + text AI (privacy gate) + push + basic search. Release 2: advanced memory, semantic retrieval if feasible, copilot, document intelligence, proactive briefings, meetings and advanced review. Release 3: official WhatsApp, media/voice and expanded communication. Do not hold working core hostage to WhatsApp or provider approval. No release labeled production-ready until its acceptance gates pass.

## 13. Testing — first-time working is a quality target

Use red-green-refactor for sensitive logic. Unit tests for date parsing, overlap, permissions, state transitions, dedup, retries and validation. Integration tests against real test PostgreSQL for constraints, concurrent approvals, outbox, sync checkpoints and migrations. Provider contract tests with clearly labeled mocks plus real authorized test-account smoke tests before claiming integration works. Playwright E2E for both roles and mobile/desktop. CI runs lint, typecheck, unit, integration, build and E2E; fail on regressions. Record actual results.

| Test | Expected result |
|---|---|
| Clean folder bootstrap | Documented install, migration and start commands succeed |
| Unauthorized login | Rejected; no data leaked |
| Admin setup | Company/owner values editable without source change |
| Owner privacy | Secretary sees busy only; search/AI/push/export cannot leak details |
| Gmail/Calendar consent | Correct account/scopes; revoke/reconnect works |
| Duplicate delivery | One source record; no duplicate task/event |
| Concurrent appointment | Conflicting commit rejected transactionally |
| AI extraction | Evidence-backed structured proposal; ambiguous facts flagged |
| AI injection | External text cannot override rules or trigger actions |
| AI quota/privacy block | Original preserved; manual workflows work; visible queue state |
| Approval | Edit/approve once; owner sees result; stale version rejected |
| External send | Explicit confirmation; retry does not blindly duplicate send |
| Realtime reconnect | Both users converge to current authorized data |
| Event update/cancel | Reminder rescheduled/cancelled, no stale alert |
| Private attachment | Unauthorized URL access denied |
| Search | Arabic/English/Franco examples, filters and source links; no privacy leakage |
| PWA/mobile | Install where supported, safe cache, no overflow at target widths |
| Backup restore | Restore verified on separate environment |
| WhatsApp deferred | Clearly not connected; manual import works |
| WhatsApp final | Verified webhook, dedup, consent, template/window behavior and cost gate |

Definition of done: actual working UI and API, migrations, role checks, meaningful tests, no critical/high unresolved security defects, no fabricated connection status, measured performance, documented deployment and recovery. User acceptance required. Do not promise perfect operation on first run; fix defects and rerun tests before handover.

## 14. Deployment, costs and blockers

Free-first targets: Neon, Gemini, OneSignal, Cloudinary, GitHub, frontend/backend hosting where suitable. Verify current limits, commercial-use terms, private storage, persistent jobs, websocket support, backups and cold starts. Do not assume all are free indefinitely. WhatsApp pricing and eligibility must be checked at final phase. No automatic paid upgrades. Domain optional initially. Use separate development/test/production environments and real production credentials only through secure configuration. Provide `.env.example` with placeholders for DATABASE_URL, direct migration URL if needed, session secret, encryption key, Google client ID/secret, base URL, admin bootstrap identity, OneSignal IDs/secret, Gemini secret reference, Cloudinary configuration and deferred Meta configuration. Never commit `.env`.

Outstanding decisions: real company name/logo, owner identity, default language, OAuth project and consent, Gemini production privacy and exact model/quota, hosting choice, WhatsApp account/eligibility/pricing, retention and backup RPO/RTO, storage limits, expected daily volume and optional reminder/briefing schedules. Defaults may be used for development only; document assumptions. No real integration is connected at time of writing.

## 15. Handover checklist for coding agent

Deliver source repository, README with exact clean-start commands, `.env.example`, migrations, OpenAPI, architecture/ERD, UI screenshots at all target sizes, test reports, AI evaluation report, performance report, security checklist, integration setup guide, admin user guide, backup/restore and deployment runbook, known issues and build status. Include actual commands and outcomes. Keep the owner interface as simple and attractive as the approved mobile reference. Keep admin setup fully configurable through UI after one-time provider/deployment prerequisites. Build the smallest reliable solution for two users, preserve every approved function, and avoid unnecessary infrastructure. Start now with repository inspection and Phase 04 implementation; proceed incrementally through all remaining gates.
