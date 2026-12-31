# UX clarity — phase before new features

- Analytics: summary and trends, audience breakdowns, Reach/CTR, then detailed data/CSV. Default screen does not fetch the raw table. The detail table keeps human-readable source names, short scope labels (daily/snapshot/window), exact window dates and optional original provenance; exports are unchanged.
- Audience cards read at most one owner-scoped 250-row page for the selected channel, choose one exact newest report window per dimension family, and never aggregate overlapping windows. Display up to 12 categories per card; limits are disclosed. No missing value is converted to zero.
- Channels and content hide technical IDs from primary display; filters are visible only for applicable dashboard pages. Research and SEO use separate task tabs; settings groups advanced MCP controls. Production keeps source, pipeline and approval unchanged apart from removing irrelevant filters and showing channel name rather than ID.
- Reach: job creation remains manual and idempotent. No automatic polling, report download or new external provider. Pending reports must not be represented as 0 CTR or 0 impressions.
- Free-only: no dependencies, migrations, credentials, billing, job schedule, R2 or paid service changes. Production deployment must follow the existing free-plan confirmation.
- Run npm test, npm run typecheck, npm run build. With Playwright and Chromium available, run test/analytics-layout-smoke.mjs, test/creator-ui-smoke.mjs and the other existing browser fixtures against a local dev server. Preview metrics are explicitly synthetic.
