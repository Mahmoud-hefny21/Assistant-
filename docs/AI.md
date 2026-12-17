# AI use and cost

In Assistant an admin chooses exactly one provider per request. Gemini requires a verified free project. Claude Haiku 5.5 and Grok 4.7 require the corresponding server API key, explicit billing approval and confirmation for each request. Each provider has a separate privacy gate. No failover, no paid calls from scheduled tasks and no automatic actions. After each background sync, free Gemini reads new Shared messages and notes from the last two days, once per version, within the daily cap; its suggestions wait in Review for approval. A failed source is not retried automatically. The configured daily request cap is shared across all providers and includes failed attempts. Disable paid providers by leaving their billing flags at no.

For 1,000 input and 300 output tokens, estimated standard text rates are USD 0.00025 for Claude and USD 0.0038 for Grok. Estimates use reported input and output only, excluding discounts, taxes and additional tools. Legacy rows may only have total tokens. Quota and billing dashboards remain authoritative. Daily counts reset at 00:00 UTC. Gemini free access can be rate limited. The application cannot verify provider billing or data handling agreements.

Check rates before enabling [Claude](https://platform.claude.com/docs/en/about-claude/pricing), [Grok](https://docs.x.ai/developers/models) or [Gemini](https://ai.google.dev/gemini-api/docs/pricing). Test synthetic sources first. Untrusted responses must satisfy the shared schema and evidence checks. Shared notes and messages are eligible only with privacy approval. Anonymous users and owner sessions cannot initiate analysis. Review and approval are mandatory.

## Claude connector (no API key)

The admin can connect their own Claude account (for example Claude Duet) as a custom connector: Settings → Claude connector → Create Claude link, then in Claude: Settings → Connectors → Add custom connector and paste the link. The link is a secret (only its hash is stored, it is shown once, a new link or Disconnect cancels it). Claude can search Shared records and items already waiting in Review, never private, confidential or internal ones, and can only add proposals to Review; the admin approves before anything reaches the owner. Usage counts against the admin's Claude plan, not this app. Endpoint: `POST /api/v1/mcp/<link>` (stateless MCP Streamable HTTP). Requires migration `010_claude`.

Accuracy check for Gemini: `tests/accuracy.ts` (run command in its header). Use `gemini-3.5-flash-lite`; `gemini-3.5-flash` often exceeds the 25 s timeout.
