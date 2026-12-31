# Development Session Handoff

> Last updated: 2026-12-31 (plain ACE campus UI + mobile fit + sign-in scroll
> fix, D-038; local gates green: tsc/lint clean, vitest 241/241, SQL 36/36,
> Playwright 48/48, Neon build PASS, local prod smoke 41/41; deployed commit
> `01677af` as `dpl_CJbMyjpj23XVu916CQuX4huG1BCF`, live smoke **41/41 PASS**).

## Project State
HOSTELOS is **live at https://hostelos-os.vercel.app with the Neon Postgres
backend** (`NEXT_PUBLIC_DATA_BACKEND=neon` set in Vercel for
production/preview/development). All role experiences (Owner, Warden Easy +
Advanced, Student, Assistant Monitor semi-admin) work against persisted Neon
data with RLS + SECURITY DEFINER RPCs.

The current pass is a **plain ACE campus UI + mobile-fit redesign (D-038,
2026-12-31)**:
- Removed NEXUS ornaments and technical copy everywhere (orbs, grid fade,
  orbit rings, pulse dots, gradient text/buttons, glass/blur panels, command
  deck, mono uppercase eyebrows/chips, hover shadows/lifts, `//` labels).
- Plain visual system: `--surface` cards with 1px `--border`, solid
  `--primary` buttons/logo mark/FAB (`#0a47a9` light / `#2f6fd6` night, white
  `--on-primary`), flat logo mark, sentence-case labels, solid sticky headers
  (`bg-surface/95 pt-[env(safe-area-inset-top)]`, no backdrop blur), plain
  sidebar footer `HOSTELOS · ACE Campus`, plain table headers, overlay without
  blur. `.hos-cosmos` kept as plain public-page scope. `docs/DESIGN_SYSTEM.md`
  rewritten for the plain system + mobile rules + maintainability/integration
  readiness.
- Landing rebuilt as a plain ACE page (notice strip, plain hero `landing-title`,
  ACE campus chip, solid CTAs + `pwa-install`, Warden Easy Mode preview card
  with `demo-pill` visible `sm+`, five plain feature cards, three role cards,
  demo notice, footer with official ACE link `ace-official-link` and public
  links). All existing testids preserved. Login/report/feedback/updates/status
  and owner/warden/student/monitor/modules shells simplified.
- Duplicate owner “Live operations”/“Historical analysis” eyebrows and the
  `LIVE` pill removed; 16 dead i18n keys deleted total (`en`/`te`/`hi` now
  **1936 keys each**; `BRAND_ALLOWLIST` only `app.name`); `font-mono` kept
  only for functional codes/references.
- Mobile/WebView fit: safe-area padding on body/headers/student bottom nav/
  footer/drawers; `dvh` with `100vh` fallbacks; 16px form controls at
  `<=767px` (prevents iOS focus zoom); wrapping `min-h-16` header clusters;
  `main[id="main"]` `scroll-margin-top`; Playwright responsive coverage now
  includes 320×568 for public pages, owner updates/issues, student routes and
  warden easy/modules shells.
- Fixed sign-in landing mid-scroll under the sticky header on mobile (global
  `html { scroll-behavior: smooth }` interrupted Next route scroll reset).
  Removed global smooth scrolling; verified `scrollY = 0` after demo sign-in
  for owner/warden/student/monitor at 360px.
- `scripts/smoke.mjs` now self-heals non-cancelable active requests left by
  interrupted runs (student return confirm + warden verify) and still cancels
  cancelable states before submitting a new request.

Earlier resilience release (commit `7fbc29b`) remains live: group exit
requests (D-033), issue screenshots with annotated canvas + public
`/report/status` tracker + post-resolution follow-ups/owner deletion (D-035),
production hardening with bounded DB pool/timeouts/retries, `503` +
`Retry-After`, 2.5s health probe, distributed Postgres rate limits (D-034),
installable PWA with API-safe service worker (D-036), and earlier ACE campus
portal features (correction field, ACE theme, patterns/watchtower, assistant
monitor, unified Canteen/Print/Management modules, public updates changelog,
read-only integration API). **Student points/stars** remains future backlog
only (F-101, D-037) — no code/tables/fields.

**Telugu/Hindi localization covers all 1936 keys per language**
(`en`/`te`/`hi`); native review remains pending (KI-002).

## Current Branch
`feature/production-intelligence` — `01677af` (`feat(ui): plain ACE campus
redesign, mobile-safe shells and smoke self-heal`) is the deployed code commit
and is pushed to `origin/feature/production-intelligence`; this live-evidence
docs commit sits on top and is pushed with it. Its parent is `7fbc29b`
(`feat: group exits, issue screenshot annotations/follow-ups, hardening and
installable PWA`).

## Live Deployment
- URL: https://hostelos-os.vercel.app (canonical); legacy
  `https://hostelos-kappa.vercel.app` 308-redirects to canonical; bare
  `hostelos.vercel.app` is owned by an unrelated product (Vercel `409
  owned-on-other-team`).
- Vercel project: `chavansrikars-projects/hostelos`
  (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`), GitHub-connected to
  `chavansrikar/hostelos`.
- Env: `NEXT_PUBLIC_DATA_BACKEND=neon` (prod/preview/dev), Neon
  `DATABASE_URL` (+ server-only `DATABASE_URL_UNPOOLED` local for DDL),
  `INTEGRATION_API_KEYS`, `NEXT_PUBLIC_SITE_URL=https://hostelos-os.vercel.app`;
  own auth (`hostelos_session` cookie, scrypt).
- **Latest deployment (plain ACE UI pass, commit `01677af`):** deployment
  `dpl_CJbMyjpj23XVu916CQuX4huG1BCF`
  (`hostelos-rnpmx9zad-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app — health/PWA/headers/API guards verified,
  live smoke **41/41 PASS** (2026-12-31, `/tmp/opencode/smoke-live-ui.log`).
- **Prior deployment (2026-12-30, commit `7fbc29b`):**
  `dpl_DVvZJJARyZU7Jqg8pVRDZW5hNEqd` (`hostelos-6fh58xng3-chavansrikars-projects.vercel.app`),
  aliased to https://hostelos-os.vercel.app; health/PWA/headers/API guards
  verified, live smoke attempt on this build passed 35/41 checks (6 failures
  from a stranded `EXIT_VERIFIED` request from an interrupted earlier run;
  self-heal shipped in `01677af` and verified by the 2026-12-31 live smoke
  **41/41**).
- **Earlier:** `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ` (`f963af5`, ACE campus portal,
  smoke 39/39).
- Deploy method: clean snapshot from `git archive HEAD` into
  `/tmp/opencode/hostelos-deploy` (no `node_modules`/`.next`/`.env*`) + copied
  `.vercel/project.json` → `NODE_OPTIONS=--dns-result-order=ipv4first vercel
  --prod --yes`.

## Database
- Migrations `db/migrations/0001..0018` all applied to live Neon (0016–0018
  applied 2026-12-30 via `scripts/db-migrate.sh` which prefers
  `DATABASE_URL_UNPOOLED`): `exit_request_members`, `api_rate_limit_windows`,
  `issue_report_screenshots`, `issue_report_followups`; RPCs
  `save_exit_draft_v2`, `submit_exit_request_v3`, `resubmit_exit_request_v2`,
  `search_exit_request_mates`, `exit_request_members_view`,
  `consume_rate_limit`, 10-arg `submit_issue_report`,
  `get_issue_report_status`, `add_issue_followup`,
  `owner_delete_issue_screenshot`. No new migrations in the plain UI pass.
- SQL test suite `db/tests/00..17` + migrations `0001..0018` → **36/36 PASS**
  via `npm run test:sql` (Docker Postgres 17).
- Live data after smoke: stranded `EXIT_VERIFIED` request
  `776efbed-dbeb-4daa-beb1-2b1376501b67` for `student@hostelos.demo`
  (roll `24CS042`, City Central Library, created 2026-12-30 18:14 UTC) was
  completed by the self-heal to `RETURNED` at 2026-12-31 04:56:31 UTC; smoke
  request `7da9db79-e08b-445e-91ae-336938758b8b` was submitted and `RETURNED`
  at 04:57:36 UTC; no active request remains for that student. Historical
  smoke requests remain in the live DB.

## Verification (local, 2026-12-31)
- `npx tsc --noEmit` — PASS · `npm run lint` — PASS (0 warnings) ·
  `npx vitest run` — **241/241 PASS** (21 files).
- `npm run test:sql` — **36/36 PASS**.
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` — PASS
  (`/tmp/opencode/neon-build-ui.log`); demo build PASS.
- `npx playwright test` (NODE_OPTIONS=--dns-result-order=ipv4first) —
  **48/48 PASS** (~2.2–2.4 min; `/tmp/opencode/e2e-ui-plain-2.log`), including
  new 320×568 tests for public pages, owner updates/issues, student routes and
  warden easy/modules shells; theme/axe light+dark/localization/PWA/security/
  group exit/issues/modules all green.
- Local production demo server (`127.0.0.1:3100`) + `node scripts/smoke.mjs
  http://127.0.0.1:3100` — **41/41 PASS**
  (`/tmp/opencode/smoke-local-ui.log`).
- Visual QA screenshots at 360px (landing/login/report/report status/updates/
  student/warden/owner) and 1280px (landing/owner) in `/tmp/opencode/shots/`;
  plain look confirmed, no overflow; sign-in lands at `scrollY 0` for all demo
  roles at 360px.

## Deployment + live verification (2026-12-31)
- Code commit `01677af` deployed from a clean `git archive HEAD` snapshot to
  Vercel production as deployment `dpl_CJbMyjpj23XVu916CQuX4huG1BCF`
  (`hostelos-rnpmx9zad-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app (`/tmp/opencode/vercel-ui-deploy2.log`).
- **HTTP checks (`curl -4`):** `/api/health` → 200
  `status:"ok" backend:"neon" backendReady:true integrationApi:true`;
  legacy `https://hostelos-kappa.vercel.app/` → 308 to
  `https://hostelos-os.vercel.app/`; `/`, `/login`, `/report`, `/feedback`,
  `/report/status`, `/updates`, `/offline.html`, `/manifest.webmanifest`,
  `/sw.js`, `/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png`
  → 200. `/sw.js` sends `cache-control: no-cache, no-store, must-revalidate`
  and `service-worker-allowed: /`; `/` sends CSP, HSTS, `nosniff`,
  `X-Frame-Options: DENY`, COOP, Referrer-Policy and Permissions-Policy.
  Hidden NEXUS strings (`GEOFENCE`, `AUDIT STREAM`, `GATE NODE`,
  `ACE // 01`) are absent from live HTML while plain landing markers are
  present. API guards: `/api/issues/status?ref=HOS-BAD` → 422;
  unauthenticated `/api/exit-requests/mates` → 401.
- **Live smoke:** `node scripts/smoke.mjs https://hostelos-os.vercel.app` →
  **41/41 PASS** (`/tmp/opencode/smoke-live-ui.log`), covering owner,
  monitor, warden Easy/Advanced, modules, management panels, student
  request lifecycle, PWA/security headers and zero console/page errors.
  This dev host required a temporary Chromium IPv4
  `--host-resolver-rules=MAP hostelos-os.vercel.app 216.198.79.3` mapping
  plus raised timeouts; the patch was reverted before commit and is not in
  the repo.
- **Self-heal on live data:** the stranded `EXIT_VERIFIED` request
  `776efbed-dbeb-4daa-beb1-2b1376501b67` was completed to `RETURNED` at
  2026-12-31 04:56:31 UTC via the student geofence confirm + warden verify
  return flow; the new smoke request
  `7da9db79-e08b-445e-91ae-336938758b8b` was submitted and `RETURNED` at
  04:57:36 UTC; no active requests remain for `student@hostelos.demo`.

## Pending (in order)
1. Notification channel adapters (email/SMS/push seams exist, no credentials);
   web push for PWA.
2. Native review of te/hi translations (KI-002) — all 1936 keys incl.
   group/issue/PWA/plain UI copy.
3. Replace showcase seed/demo accounts with real institution onboarding tooling
   before production use; retire remaining stale Supabase wording in older
   design docs (KI-001).
4. Issue screenshot object storage + automatic retention (KI-014); distributed
   limiter for `/api/v1/integration/*` (KI-013); consider health probe
   retry/timeout tuning (KI-012); optional cleanup of historical smoke requests
   in live DB if desired (owner-visible data only, not required for function).
5. Optional: update GitHub Actions `actions/checkout` / `actions/setup-node` to
   current majors.
6. Backlog only (not scheduled): student points/stars — requires
   privacy/ethics review (D-037/F-101); issue screenshot storage/retention.

## Known Issues
- KI-002 translations pending native review; KI-012 Neon latency + cold health
  probe can briefly return 503 + Chromium IPv6-to-Vercel timeout from this dev
  host; KI-013 integration key limiter is per-instance; KI-014 inline
  screenshot storage has no retention job; KI-015 PWA offline is notice-only
  and needs physical-device manual check; KI-009 no external pen test;
  showcase seed in live Neon; notification credentials absent.

## Next Exact Task
Live deployment + smoke evidence for `01677af` are verified and recorded above.
Move to the next backlog item: notification channel adapters (email/SMS/push)
behind the existing documented seam, followed by native te/hi review (KI-002)
and real institution onboarding/seed replacement. Note for future live smoke
runs from this dev host: Chromium needs a temporary IPv4 host-resolver mapping
(`--host-resolver-rules`) and raised timeouts; never commit host-specific
hacks.
