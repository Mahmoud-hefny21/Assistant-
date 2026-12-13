# Validation notes

Tests use disposable PostgreSQL and synthetic identities. Chrome tests insert server sessions directly, so they do not validate Google's consent pages. Dashboard screenshots are produced in test-results for both roles and locales at eight widths. Files are synthetic and CI is configured to retain them for seven days.

The Windows build emitted roughly 87 KB gzip of initial JS plus a deferred 13 KB Socket.IO module. Records and Settings are split separately. Vite reports ignored React Query module-level use-client directives during the browser build. API and Web Vitals performance budgets, storage benchmarks and accessibility conformance have not been established.

AI tests cover source IDs, evidence validation, refusal of unsupported action types, privacy blocking, authorization and competing approval attempts. No model evaluation was run. Precision, recall, false positives and multilingual quality are unknown. Validate against a labeled Arabic, English, Franco and mixed-language corpus with cancellation, ambiguity and injection cases before activation.

Release gates include independent threat review, provider consent and quotas, backup restore, deployment smoke tests, cold starts, calendar reconciliation, push/device compatibility, retention decisions and owner acceptance. A green local suite does not close these gates.