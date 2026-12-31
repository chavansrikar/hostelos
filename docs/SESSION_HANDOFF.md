# Development Session Handoff

> Last updated: 2026-12-31 (plain ACE campus UI + mobile fit + sign-in scroll
> fix, D-038; landing cleanup D-039/D-040 — all preview tiles removed,
> official ACE college logo in header; local gates green: tsc/lint clean,
> vitest 241/241, SQL 36/36, Playwright 49/49, Neon + demo builds PASS, local
> prod smoke 41/41; deployed commit `092441b` as
> `dpl_7zgCPwVxgp2qHiS2WQkCcFYLuMTt`, live smoke **41/41 PASS**).

## Project State
HOSTELOS is **live at https://hostelos-os.vercel.app with the Neon Postgres
backend** (`NEXT_PUBLIC_DATA_BACKEND=neon` set in Vercel for
production/preview/development). All role experiences (Owner, Warden Easy +
Advanced, Student, Assistant Monitor semi-admin) work against persisted Neon
data with RLS + SECURITY DEFINER RPCs.

The current pass combines the **plain ACE campus UI + mobile-fit redesign
(D-038)** with the **landing cleanup (D-039/D-040, 2026-12-31)**:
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
- Landing rebuilt as a plain ACE page (gold ACE notice strip, sticky header,
  plain hero `landing-title`, ACE campus chip, solid CTAs + `pwa-install`,
  five plain feature cards, three role cards, ACE campus details, demo notice,
  footer with official ACE link `ace-official-link` and public links).
  **D-039** removed the outer Warden Easy Mode preview card (white card
  wrapper, preview header with logo/`DemoPill`/`landing.easyMode` label,
  neutral tiles and voice-confirm footer) and deleted `landing.easyMode` from
  `en`/`te`/`hi` (dictionaries now **1935 keys each**; `BRAND_ALLOWLIST` only
  `app.name`). **D-040** then removed the remaining tinted 2×2
  `landing-small-boxes` grid and `previewTiles` entirely — the hero is a
  single left-aligned column (`max-w-3xl`) with no preview card, tiles or
  placeholder icons. D-040 also added the **official ACE college logo**:
  `public/ace-logo.svg` (self-hosted from
  `https://www.aceec.ac.in/wp-content/uploads/2025/07/ACE-Logo.svg`, 41,703
  bytes, pure vector paths) rendered at the start of the landing header
  (`data-testid="ace-header-logo"`, `alt` = localized `ace.campusTitle`,
  `width={1726}` `height={479}`, `h-7! sm:h-9!` in a plain white bordered tile
  so it stays legible in light + dark themes) directly before the HOSTELOS
  `LogoMark`/`Logo` link. Because the global unlayered `img { height: auto }`
  overrides plain height utilities, the logo uses Tailwind important height
  utilities (`h-7! sm:h-9!`) and `shrink-0`; the landing section nav now shows
  at `xl+` (`hidden xl:flex`) so the added logo never overlaps nav links at
  1024px. Gold `AceNoticeStrip`, theme toggle, `demo-pill` (`md+`) and
  sign-in stay. All existing landing testids preserved.
- Login/report/feedback/updates/status and owner/warden/student/monitor/
  modules shells simplified; duplicate owner “Live operations”/“Historical
  analysis” eyebrows and the `LIVE` pill removed. 17 dead i18n keys deleted
  total across D-038/D-039 (16 in D-038 + `landing.easyMode` in D-039;
  `en`/`te`/`hi` now **1935 keys each**; `BRAND_ALLOWLIST` only
  `app.name`); `font-mono` kept only for functional codes/references.
- Mobile/WebView fit: safe-area padding on body/headers/student bottom nav/
  footer/drawers; `dvh` with `100vh` fallbacks; 16px form controls at
  `<=767px` (prevents iOS focus zoom); wrapping `min-h-16` header clusters;
  `main[id="main"]` `scroll-margin-top`; Playwright responsive coverage
  includes 320×568 for public pages, owner updates/issues, student routes and
  warden easy/modules shells. Header measured at 320/360/390/768/1024/1280 in
  en/te/hi with zero horizontal overflow and no overlapping children.
- Fixed sign-in landing mid-scroll under the sticky header on mobile (global
  `html { scroll-behavior: smooth }` interrupted Next route scroll reset).
  Removed global smooth scrolling; verified `scrollY = 0` after demo sign-in
  for owner/warden/student/monitor at 360px.
- `scripts/smoke.mjs` self-heals non-cancelable active requests left by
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

**Telugu/Hindi localization covers all 1935 keys per language**
(`en`/`te`/`hi`); native review remains pending (KI-002).

## Current Branch
`feature/production-intelligence` — code commit `092441b` (`fix(ui): remove
landing preview tiles and add ACE college logo to header`, D-040) is the
deployed code commit and is pushed to `origin/feature/production-intelligence`;
its parent is `aaa6a7a` (`fix(ui): remove landing Warden preview card and
restore tinted small boxes`, D-039), then `d82ff87` (`docs: record plain UI
release live verification`), then `01677af` (`feat(ui): plain ACE campus
redesign, mobile-safe shells and smoke self-heal`), then `7fbc29b` (`feat:
group exits, issue screenshot annotations/follow-ups, hardening and installable
PWA`). The live-evidence docs commit for D-040 sits on top and is pushed with
it.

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
- **Latest deployment (landing cleanup + ACE college logo D-040, commit
  `092441b`):** deployment `dpl_7zgCPwVxgp2qHiS2WQkCcFYLuMTt`
  (`hostelos-olkgw9z9w-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app — health 200 (`backend:"neon"
  backendReady:true integrationApi:true`), `/ace-logo.svg` 200
  `content-type: image/svg+xml` `content-length: 41703`, landing HTML shows
  `ace-logo.svg` (2 refs) + `ace-header-logo` (1) + `ace-notice-strip` (1) +
  `hos-logo-mark` (3) + `header-login-link` (1) with zero `landing-small-boxes`
  / "Warden Easy Mode" / tile labels, legacy 308/security headers verified,
  live smoke **41/41 PASS** (2026-12-31, `/tmp/opencode/smoke-live-landing2.log`;
  temporary Chromium IPv4 host-resolver mapping + raised timeouts, removed
  before commit and never committed).
- **Prior deployment (landing tweak D-039, commit `aaa6a7a`):** deployment
  `dpl_5iAvxMoqZNqn6SDnF9gKTa8EVkXY`
  (`hostelos-22ab2rf1d-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app — landing showed the tinted small boxes
  (superseded by D-040), live smoke **41/41 PASS**
  (`/tmp/opencode/smoke-live-landing.log`).
- **Prior deployment (plain ACE UI pass, commit `01677af`):** deployment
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
  `owner_delete_issue_screenshot`. No new migrations in the D-038/D-039/D-040
  UI passes.
- SQL test suite `db/tests/00..17` + migrations `0001..0018` → **36/36 PASS**
  via `npm run test:sql` (Docker Postgres 17).
- Live data after smoke: stranded `EXIT_VERIFIED` request
  `776efbed-dbeb-4daa-beb1-2b1376501b67` for `student@hostelos.demo`
  (roll `24CS042`, City Central Library, created 2026-12-30 18:14 UTC) was
  completed by the self-heal to `RETURNED` at 2026-12-31 04:56:31 UTC; smoke
  request `7da9db79-e08b-445e-91ae-336938758b8b` was submitted and `RETURNED`
  at 04:57:36 UTC; later live smoke runs added/returned their own requests.
  Historical smoke requests remain in the live DB.

## Verification (local, 2026-12-31, landing cleanup D-040)
- `npx tsc --noEmit` — PASS · `npm run lint` — PASS (0 warnings) ·
  `npx vitest run` — **241/241 PASS** (21 files; includes i18n **1935-key**
  coverage/placeholder guards).
- `npm run test:sql` — **36/36 PASS** (`/tmp/opencode/sql-landing2.log`).
- Focused Playwright (`theme`, `responsive`, `accessibility`, `localization`)
  — **23/23 PASS** (`/tmp/opencode/e2e-landing2-focused.log`).
- `NODE_OPTIONS=--dns-result-order=ipv4first npx playwright test` — **49/49
  PASS** (~2.1 min; `/tmp/opencode/e2e-landing2-full.log`), including the
  updated landing regression test in `theme.spec.ts` (no Warden card, no
  `landing-small-boxes`, no tile labels, ACE notice strip + HOSTELOS header
  link + loaded official ACE logo `.complete && naturalWidth > 0` with alt/src
  assertions); theme/axe light+dark/localization/PWA/security/group exit/
  issues/modules/320px responsive all green.
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` — PASS
  (`/tmp/opencode/neon-build-landing2.log`); `NEXT_PUBLIC_DATA_BACKEND=demo npm
  run build` — PASS (`/tmp/opencode/demo-build-landing2.log`).
- Local production demo server (`127.0.0.1:3100`) + `node scripts/smoke.mjs
  http://127.0.0.1:3100` — **41/41 PASS**
  (`/tmp/opencode/smoke-local-landing2.log`); rendered local landing HTML
  contains `ace-logo.svg` (2), `ace-header-logo` (1), `ace-notice-strip` (1),
  `hos-logo-mark` (3) and zero `landing-small-boxes` / "Warden Easy Mode" /
  tile labels.
- Header geometry + visual QA: Chromium at 320/360/390/768/1024/1280 in
  en/te/hi → `scrollWidth == clientWidth`, no header child overflow/overlap,
  ACE logo 85×28 mobile / 104×36 `sm+`, nav fits at 1280; screenshots
  `/tmp/opencode/shots/landing-final-{320,360,390,768,1024,1280}.png` and
  `/tmp/opencode/shots/landing-final-{360,1280}-dark.png` (official logo
  legible in white tile both themes; HOSTELOS lockup beside it; no preview
  tiles).

Prior pass (`aaa6a7a`, D-039) verification: tsc/lint clean, vitest 241/241,
SQL 36/36, Playwright 49/49 (`/tmp/opencode/e2e-landing-1.log`), Neon + demo
builds PASS, local smoke 41/41 (`/tmp/opencode/smoke-local-landing.log`).
Earlier pass (`01677af`, D-038): tsc/lint clean, vitest 241/241, SQL 36/36,
Playwright 48/48 (`/tmp/opencode/e2e-ui-plain-2.log`), Neon + demo builds PASS,
local smoke 41/41 (`/tmp/opencode/smoke-local-ui.log`), 360/1280 visual QA and
sign-in `scrollY 0` confirmed.

## Deployment + live verification (2026-12-31, D-040)
- Code commit `092441b` deployed from a clean `git archive HEAD` snapshot to
  Vercel production as deployment `dpl_7zgCPwVxgp2qHiS2WQkCcFYLuMTt`
  (`hostelos-olkgw9z9w-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app (`/tmp/opencode/vercel-landing2-deploy.log`).
- **HTTP checks (`curl -4`):** `/api/health` → 200
  `{"status":"ok","service":"hostelos","version":"0.2.0","backend":"neon","backendReady":true,"database":"configured","demoData":true,"integrationApi":true,...}`;
  `/ace-logo.svg` → 200 `content-type: image/svg+xml`, `content-length: 41703`;
  legacy `https://hostelos-kappa.vercel.app/` → 308 to
  `https://hostelos-os.vercel.app/`; `/` → 200 with CSP, HSTS, `nosniff`,
  `X-Frame-Options: DENY`, COOP, Referrer-Policy, Permissions-Policy.
- **Live landing HTML:** `ace-logo.svg` present (2 refs), `ace-header-logo` (1),
  `ace-notice-strip` (1), `hos-logo-mark` (3), `header-login-link` (1);
  `landing-small-boxes` (0), `"Warden Easy Mode"` (0), tile labels (0).
- **Live smoke:** `node scripts/smoke.mjs https://hostelos-os.vercel.app` →
  **41/41 PASS** (`/tmp/opencode/smoke-live-landing2.log`), covering landing
  (with DEMO DATA pill), public report/feedback/updates/status pages, security
  headers, PWA manifest/service worker/offline notice, owner/monitor/warden/
  student routes, modules, management panels, full request lifecycle and zero
  console/page errors. This dev host required a temporary Chromium IPv4
  `--host-resolver-rules=MAP hostelos-os.vercel.app 216.198.79.67` mapping plus
  raised timeouts in a temporary untracked copy of `scripts/smoke.mjs`; it was
  deleted after the run and is not in the repo.
- **Prior deployment (`aaa6a7a`, D-039):** `dpl_5iAvxMoqZNqn6SDnF9gKTa8EVkXY`,
  live smoke **41/41** (`/tmp/opencode/smoke-live-landing.log`).
- **Prior deployment (`01677af`, D-038):** `dpl_CJbMyjpj23XVu916CQuX4huG1BCF`,
  live smoke **41/41** (`/tmp/opencode/smoke-live-ui.log`); it self-healed the
  stranded `EXIT_VERIFIED` request `776efbed-dbeb-4daa-beb1-2b1376501b67` to
  `RETURNED` (2026-12-31 04:56:31 UTC) and completed smoke request
  `7da9db79-e08b-445e-91ae-336938758b8b` (04:57:36 UTC).

## Pending (in order)
1. Notification channel adapters (email/SMS/push seams exist, no credentials);
   web push for PWA.
2. Native review of te/hi translations (KI-002) — all 1935 keys incl.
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
D-040 landing cleanup + official ACE college logo live deployment and smoke
evidence are verified and recorded above (`dpl_7zgCPwVxgp2qHiS2WQkCcFYLuMTt`,
live smoke 41/41). Move to the next backlog item: notification channel adapters
(email/SMS/push) behind the existing documented seam, followed by native te/hi
review (KI-002) and real institution onboarding/seed replacement. Note for
future live smoke runs from this dev host: Chromium needs a temporary IPv4
host-resolver mapping (`--host-resolver-rules`) and raised timeouts; never
commit host-specific hacks. If the landing header logo needs updating later,
replace `public/ace-logo.svg` from `https://www.aceec.ac.in/` and keep the
white tile/`alt`/testid intact.
