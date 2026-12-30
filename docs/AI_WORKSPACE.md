# AI Workspace (P1 + P2)
## Access
Dashboard → Công cụ → **AI & SEO** and **Kế hoạch & KPI**. Apply migration 005_ai_workspace.sql once after 004, before merging to the auto-deployed production branch. No additional worker, credentials, AI API, billing, R2 subscription, or provider API scopes.
## P1
- All owned channels, 20/page; source/platform/project/channel and date filters. Up to 31 days for insights. Shows latest observations per metric/source/kind/unit/currency, publication count of locally stored contents, stale-sync and missing-data recommendations; no derived rankings, cross-owner aggregation, or invented metrics.
- SEO: paged stored video metadata, editorial checklist for title length/thumbnail availability. Description, search volume, ranking, actual thumbnail quality and claimed optimization results are not measured. No mutation of platforms.
- Topics/competitors: manual research list and official-platform search links, hypothesis prompts, no scraping or automatically fetched competitor metrics.
- Deep AI: user copies prompt to existing ChatGPT/Codex/Claude MCP clients. 7 existing read-only tools; no change to OAuth scopes. AI output may be pasted into the report workspace manually; no external model calls made by app.
## P2
- Report/history: editable private text, origin and status; reports expire in 30 days consistent with API data retention. Do not paste tokens or confidential platform data. Reports can be deleted.
- Content calendar: user selects topic and start, three editable suggestions across seven days, dates/status/channel and notes. Pure planning, not automatic publishing or AI-generated predictions of ideal upload times.
- KPI: select owned channel, optional owned video ID, metric, exact source, daily/snapshot and two dates. Compare raw observations live, separated by unit and currency; missing is null, zero stays zero, no causal claims and no copies of metric values in workspace table. Future after date allowed. Old provider metrics may expire.
- Database RLS/service-role-only, owner-bound FK, owner scoped API, 100 writes/day/owner, prior 425 MB database guard. Authenticated dashboard session required for writes; MCP bearer cannot write. Calendar and KPI settings are retained until owner/channel deletion.
## Acceptance
Local 73 unit tests, typecheck and SQL regression (PGlite, test/sql-smoke.mjs). SQL regression tests owner isolation, FK, source and raw zero, report expiration and restricted authenticated role. CI build and production smoke must pass before marking complete. SQL test requires @electric-sql/pglite installed locally (not part of web runtime).
