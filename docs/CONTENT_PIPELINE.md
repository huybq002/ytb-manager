# YTB Manager 3.0 Alpha — GitHub + production MCP + approval

Base: feat/ytb-manager-v2-free @ 20a4412d (merge of Creator Intelligence 0c26017d; identical tree). This is a separate feature branch; do not merge into the Cloudflare auto-deploy branch until owner approves and migrations are verified. No new paid infra, storage, provider upload scopes, or API keys.

## Review/test environment
- Verify existing migrations 001–006 on the target database. Apply additive **007_content_pipeline.sql** once, after 006. Do not rerun earlier migrations. Use a separate test database first.
- `npm ci && npm test && npm run typecheck && npm run build:cloud`. `node test/sql-smoke.mjs` requires PGlite installed for local tests only.
- Dashboard → Sản xuất → Nguồn GitHub: connect one repo/branch/root to an owned channel. Public mode verifies branch via unauthenticated GitHub API (no token or redirect); Runner mode supports private repositories by having the AI client access GitHub with its own existing credentials. No GitHub App install, automatic webhook or polling yet.
- Example: repository huybq002/yt-len-story, branch main, root phim, channel Chuyện Len. Select user-owned channel, then create task in Sản xuất. Optional import path `phim/nguoi-cha-van-doi-con/kich-ban.md` imports Markdown at a pinned branch SHA, as *untrusted data*, not instructions. No video download.
- Sản xuất: lists up to 30 tasks/page, source/state filters, task detail, status, revision, history. Markdown imports are drafts; editable review package contains actual MP4 hash and metadata, not a claim of rendering or automatic quality verification.
- Create a Runner token from the source card. Only display once; 30-day expiry, shared limits with existing MCP keys (5 active, 20 created/day, 200 calls/owner/day, 1000 global/day). Revoke from existing Tài nguyên → Kết nối AI key table. Existing analytics bearer and OAuth are unchanged and cannot access production tools. Runner tokens are scoped to a single source; do not send to untrusted AI. No GitHub credential accepted.
- Runner can read source brief, assigned tasks/Markdown, start task, submit versioned package, read feedback. No channels from other sources, publish, approve, delete or GitHub mutation. Human session only for approval. Revision compare-and-set and SQL transaction protect against races. Approval history retains exact snapshot; requests to change approved content invalidate approval.
- Chờ duyệt: review local MP4 from runner or GitHub Actions artifact run, verify SHA-256 in browser (or compute locally for >500 MiB). File remains on device. For thumbnail, if hash supplied verify too. Check actual video, script, metadata, rights, audience, AI disclosure; checkbox is user attestation, not automated rights verification. Submit revised package before approval. No automatic publishing or cleanup in this phase.

## Local runner
Copy the standalone file `tools/production-runner.mjs` to a trusted local machine (Node 24), or use MCP directly from Codex/Claude. Runner never reads tokens from Git, never transfers MP4 or deletes files. Set `YTB_MCP_URL=https://YOUR-APP/api/mcp` and `YTB_PRODUCTION_TOKEN` via local secret/env. Use commands:
```sh
node production-runner.mjs source
node production-runner.mjs list
node production-runner.mjs start TASK_UUID REVISION
node production-runner.mjs submit TASK_UUID NEW_REVISION /path/to/repo/phim/slug/package.json
node production-runner.mjs feedback TASK_UUID
```
Example manifest beside rendered files in repo working directory (do not commit MP4 or sensitive draft contents):
```json
{
 "video_file":"slug.mp4",
 "script_file":"kich-ban.md",
 "thumbnail_file":"thumbnail.jpg",
 "title":"Tiêu đề YouTube",
 "description":"Mô tả",
 "tags":"tag 1, tag 2",
 "thumbnail":"Mô tả ảnh bìa",
 "quality_notes":"QC thực tế, nguồn và quyền sử dụng đã kiểm tra",
 "audience":"not_made_for_kids",
 "privacy":"private",
 "ai_disclosure":"review_required",
 "artifact_run":""
}
```
Omit thumbnail_file if none. The runner hashes files with streaming SHA-256 and derives commit via local git HEAD. If script is too long for MCP 16 KiB request limit, summarize accurately. Change ai_disclosure to yes/no only after review of actual content. Source repo and local file correspondence are user/runner attestations, not verified by service; browser compares file hashes. Keep temporary artifacts until publishing confirmed in future module.

The standalone Runner can be called after a successful render/QC script or a trusted GitHub Actions workflow using repository secrets (never from fork PRs or untrusted workflows). Pass the task UUID and latest revision from the MCP task listing. The GitHub repository integration is explicit pull plus Runner push; no automatic GitHub workflow configuration is made by this MVP.

## Limits and next steps
- 100 production writes/day/owner, 20 GitHub calls/day/owner, 40 global, database 425 MB guard; no new automatic jobs. GitHub public unauthenticated limits may be lower; stop on errors. No server-side use of repo Markdown as commands, no external URLs fetched. Source listing bounded 100, task listing bounded pages; history latest 30 displayed.
- Package text capped at 14 KiB, 100-char title, 3500-char description, actual video size/hash, commit SHA, QC, audience/privacy/AI flags. This is one target channel per source; platform-specific adapters, private GitHub App/webhook, durable large-file store with preview, automatic thumbnail AI, automated scheduling/upload/verification/retention and post-publish analytics feedback are future phases. Manual approval does not perform any provider-side writes or deletion.
- No production deploy, migration, OAuth changes, R2 or billing changes during development. Do not call real provider upload during smoke.
