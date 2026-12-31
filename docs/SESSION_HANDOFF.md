# Development Session Handoff

> Last updated: 2026-12-31 (blue hostel-building logo mark + refined landing
> content, D-041; prior passes D-038 plain ACE UI/mobile fit, D-039/D-040
> landing cleanup + official ACE college logo in header; local gates green:
> tsc/lint clean, vitest 241/241, SQL 36/36, Playwright 49/49 (+ PWA 2/2 after
> SW cache bump), Neon + demo builds PASS, local prod smoke 41/41; deployed
> commit `3d7536d` as `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`, live smoke **41/41
> PASS**).

## Project State
HOSTELOS is **live at https://hostelos-os.vercel.app with the Neon Postgres
backend** (`NEXT_PUBLIC_DATA_BACKEND=neon` set in Vercel for
production/preview/development). All role experiences (Owner, Warden Easy +
Advanced, Student, Assistant Monitor semi-admin) work against persisted Neon
data with RLS + SECURITY DEFINER RPCs.

The current pass is **D-041 (2026-12-31)** on top of the **plain ACE campus UI
+ mobile-fit redesign (D-038)** and **landing cleanup (D-039/D-040)**:
- **Blue hostel-building logo mark (D-041):** `HostelMark` in
  `src/components/shared/logo.tsx` replaces the old `DoorOpen` glyph inside
  `LogoMark` — arched dome over a pitched roof, two-storey hostel block with
  four upper windows, balcony ledge, central double doors with side windows,
  plinth and three entry steps, drawn in `currentColor` as white on the flat
  ACE-blue `--primary` tile (light `#0a47a9`, dark `#2f6fd6`, high-contrast
  `#0a47a9`). Glyph sizes bumped in `Logo` (`sm/md/lg` → `size-5/size-6/size-7`)
  and `shell.tsx` call sites (`size-8` tile → `size-5` icon, `size-9` tile →
  `size-6` icon). `scripts/generate-pwa-icons.py` now renders the same mark on
  a flat `#0a47a9` background (no gradients) and writes the 16/32/48
  `src/app/favicon.ico`; regenerated `public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png`
  and `src/app/favicon.ico`. `public/offline.html` uses the building mark on a
  flat blue tile. `public/sw.js` cache bumped `hostelos-pwa-v1` →
  `hostelos-pwa-v2` so returning PWAs discard stale cached icons/favicon.
- **Refined landing content (D-041, `src/app/page.tsx`):** header keeps the
  official ACE college logo (`public/ace-logo.svg`, `ace-header-logo`,
  `h-7! sm:h-9!` white tile) + HOSTELOS lockup, gold `AceNoticeStrip`, theme
  toggle and sign-in; nav trimmed to `#roles` / `/updates` / `/feedback` /
  `#campus` (`xl+`); header `DemoPill` removed. Hero keeps `ace-campus-chip`,
  professional headline/sub, primary "Sign in to the demo"
  (`landing-login-link`), secondary "See how it works" → `#roles`,
  `InstallAppButton` (`pwa-install`) and a compact inline language row
  (`lang-en/te/hi`); second hero badge removed. Demo honesty is one compact
  card (`landing.demoTitle`/`landing.demoBody` + the single `DemoPill`;
  `DemoBanner` no longer on landing — still used on `/login`). Roles section
  `#roles` ("Who it's for" / "One platform, three focused experiences") has
  three cards without per-card sign-in links. Feature pillars, CTA band,
  repeated campus yellow notice and footer demo pill removed. ACE campus
  section keeps `ace-campus-section`, `ace-official-link` and all required
  details (`admissions@aceec.ac.in`, `+91 8712225044`, `10-acre campus`,
  `5,130 students`, `Monday–Saturday`); footer keeps report/feedback/updates/
  GitHub links. No Warden preview card, no preview tiles, no
  `landing-small-boxes`, no tile labels, no "Warden Easy Mode" heading/text.
- **i18n (D-041):** rewrote `landing.headline`/`sub`/`rolesEyebrow`/
  `rolesTitle`/`roleOwnerBody`/`roleWardenBody`/`roleStudentBody` in
  `en`/`te`/`hi`; deleted 14 dead landing keys (`landing.badge`,
  `landing.pillar1Title`..`pillar4Body`, `landing.platformEyebrow`,
  `landing.platformTitle`, `landing.ctaBandTitle`, `landing.ctaBandBody`,
  `landing.footer`). Dictionaries are **1921 keys each**
  (`BRAND_ALLOWLIST` only `app.name`; all `CRITICAL_KEYS` landing entries
  preserved; every non-brand key differs from English).
- **Earlier same-day passes still live:** D-038 plain ACE visual system (quiet
  surfaces, 1px bordered cards, solid `--primary` buttons/logo mark/FAB,
  sentence-case labels, solid sticky headers, no NEXUS ornaments/hover
  effects), mobile/WebView fit (safe-area padding, `dvh` fallbacks, 16px
  inputs ≤767px, wrapping headers, `main[id="main"]` scroll margin, 320px
  responsive coverage), sign-in scroll-to-top fix, D-039/D-040 landing
  cleanup + official ACE header logo. `scripts/smoke.mjs` self-heals
  non-cancelable active requests left by interrupted runs.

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

**Telugu/Hindi localization covers all 1921 keys per language**
(`en`/`te`/`hi`); native review remains pending (KI-002).

## Current Branch
`feature/production-intelligence` — code commit `3d7536d` (`feat(ui): blue
hostel-building logo mark and refined landing content`, D-041) is the deployed
code commit and is pushed to `origin/feature/production-intelligence` together
with its docs commit. Prior: `032fc00` (docs D-040 live verification),
`092441b` (D-040 landing preview tiles removed + official ACE logo),
`aaa6a7a` (D-039), `d82ff87` (docs), `01677af` (D-038 plain ACE UI + mobile
fit), `7fbc29b` (group exits, issue screenshots/follow-ups, hardening, PWA).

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
- **Latest deployment (blue building mark + refined landing D-041, commit
  `3d7536d`):** deployment `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`
  (`hostelos-rffsb6m3z-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app — health 200 (`backend:"neon"
  backendReady:true integrationApi:true`), `/ace-logo.svg` 200
  `image/svg+xml` 41,703 bytes, `/favicon.ico` 200
  `image/vnd.microsoft.icon` 4,201 bytes, `/icons/icon-512.png` 12,281,
  `/icons/icon-maskable-512.png` 6,357, `/icons/icon-192.png` 4,774,
  `/icons/apple-touch-icon.png` 2,690; `/sw.js` has `hostelos-pwa-v2`;
  `/offline.html` has the building mark on flat `#0a47a9`; landing HTML shows
  `ace-logo.svg` (2 refs) + `ace-header-logo` (1) + `ace-notice-strip` (1) +
  `hos-logo-mark` (3) + `landing-title` (1) + `data-testid="demo-pill"` (1) +
  building path `M13 10.4` (3) + `id="roles"` (1) with zero `demo-banner`,
  `landing-small-boxes`, `landing-cta-login`, old door path and "Warden Easy
  Mode"; legacy 308/security headers verified; live smoke **41/41 PASS**
  (2026-12-31, `/tmp/opencode/smoke-live-landing3.log`; temporary Chromium
  IPv4 host-resolver mapping + raised timeouts, removed after the run and
  never committed).
- **Prior deployment (landing cleanup + ACE logo D-040, commit `092441b`):**
  `dpl_7zgCPwVxgp2qHiS2WQkCcFYLuMTt`, live smoke **41/41**
  (`/tmp/opencode/smoke-live-landing2.log`); `aaa6a7a` (D-039)
  `dpl_5iAvxMoqZNqn6SDnF9gKTa8EVkXY`, live smoke 41/41; `01677af` (D-038)
  `dpl_CJbMyjpj23XVu916CQuX4huG1BCF`, live smoke 41/41; `7fbc29b` (2026-12-30)
  `dpl_DVvZJJARyZU7Jqg8pVRDZW5hNEqd`; earlier `f963af5` (ACE campus portal,
  smoke 39/39).
- Deploy method: clean snapshot from `git archive HEAD` into
  `/tmp/opencode/hostelos-deploy` (no `node_modules`/`.next`/`.env*`) + copied
  `.vercel/project.json` → `NODE_OPTIONS=--dns-result-order=ipv4first vercel
  --prod --yes` (log `/tmp/opencode/vercel-landing3-deploy.log`).

## Database
- Migrations `db/migrations/0001..0018` all applied to live Neon (0016–0018
  applied 2026-12-30 via `scripts/db-migrate.sh` which prefers
  `DATABASE_URL_UNPOOLED`): `exit_request_members`, `api_rate_limit_windows`,
  `issue_report_screenshots`, `issue_report_followups`; RPCs
  `save_exit_draft_v2`, `submit_exit_request_v3`, `resubmit_exit_request_v2`,
  `search_exit_request_mates`, `exit_request_members_view`,
  `consume_rate_limit`, 10-arg `submit_issue_report`,
  `get_issue_report_status`, `add_issue_followup`,
  `owner_delete_issue_screenshot`. No new migrations in D-038..D-041.
- SQL test suite `db/tests/00..17` + migrations `0001..0018` → **36/36 PASS**
  via `npm run test:sql` (Docker Postgres 17; `/tmp/opencode/sql-landing3.log`).
- Live data after smoke: stranded `EXIT_VERIFIED` request
  `776efbed-dbeb-4daa-beb1-2b1376501b67` for `student@hostelos.demo`
  (roll `24CS042`, City Central Library, created 2026-12-30 18:14 UTC) was
  completed by the self-heal to `RETURNED` at 2026-12-31 04:56:31 UTC; smoke
  request `7da9db79-e08b-445e-91ae-336938758b8b` was submitted and `RETURNED`
  at 04:57:36 UTC; later live smoke runs (including D-040 and D-041) added and
  returned their own requests. Historical smoke requests remain in the live DB.

## Verification (local, 2026-12-31, D-041)
- `npx tsc --noEmit` — PASS · `npm run lint` — PASS (0 warnings) ·
  `npx vitest run` — **241/241 PASS** (21 files; includes i18n **1921-key**
  coverage/placeholder guards); `pwa.test.ts` **3/3 PASS** after SW cache bump.
- `npm run test:sql` — **36/36 PASS** (`/tmp/opencode/sql-landing3.log`).
- Focused Playwright (`theme`, `responsive`, `accessibility`, `localization`,
  `pwa`) — **25/25 PASS** (`/tmp/opencode/e2e-landing3-focused.log`).
- `NODE_OPTIONS=--dns-result-order=ipv4first npx playwright test` — **49/49
  PASS** (~2.3 min; `/tmp/opencode/e2e-landing3-full.log`), including the
  updated landing regression in `theme.spec.ts` (building-mark SVG path in
  header HOSTELOS link, single visible `demo-pill`, zero `demo-banner`, zero
  `landing-cta-login`, three `#roles` cards, loaded official ACE logo with
  alt/src, no Warden card/tiles/tile labels); post-SW-bump `pwa.spec.ts`
  **2/2 PASS** (`/tmp/opencode/e2e-landing3-pwa.log`).
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` — PASS
  (`/tmp/opencode/neon-build-landing3.log`); `NEXT_PUBLIC_DATA_BACKEND=demo npm
  run build` — PASS (`/tmp/opencode/demo-build-landing3.log`).
- Local production demo server (`127.0.0.1:3100`) + `node scripts/smoke.mjs
  http://127.0.0.1:3100` — **41/41 PASS**
  (`/tmp/opencode/smoke-local-landing3.log`). Rendered local landing HTML:
  `ace-logo.svg` (2), `ace-header-logo` (1), `ace-notice-strip` (1),
  `hos-logo-mark` (3), `landing-title` (1), `demo-pill` (1), building path
  `M13 10.4` (3), `id="roles"` (1); zero `demo-banner`, `landing-small-boxes`,
  `landing-cta-login`, "Warden Easy Mode", old door path.
- Header geometry + visual QA: Chromium at 320/360/390/768/1024/1280 in
  en/te/hi → `scrollWidth == clientWidth`, no header child overflow/overlap,
  ACE logo 85×28 mobile / 104×36 `sm+`, nav visible only at `xl+` (1280),
  single demo pill visible, 3 role cards; screenshots
  `/tmp/opencode/shots/landing-v3-{320,360,390,768,1024,1280}.png`,
  `landing-v3-{360,1280}-dark.png`, `landing-v3-{1280-te,1280-hi}.png` (blue
  building-mark tile + ACE logo lockup clean in light/dark/te/hi; professional
  focused landing with no pillars/CTA band/duplicate cards).

Prior pass (`092441b`, D-040) verification: tsc/lint clean, vitest 241/241,
SQL 36/36, Playwright 49/49 (`/tmp/opencode/e2e-landing2-full.log`), Neon +
demo builds PASS, local/live smoke 41/41
(`/tmp/opencode/smoke-local-landing2.log`, `/tmp/opencode/smoke-live-landing2.log`).
Earlier passes (`aaa6a7a` D-039, `01677af` D-038) also green.

## Deployment + live verification (2026-12-31, D-041)
- Code commit `3d7536d` deployed from a clean `git archive HEAD` snapshot to
  Vercel production as deployment `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`
  (`hostelos-rffsb6m3z-chavansrikars-projects.vercel.app`), aliased to
  https://hostelos-os.vercel.app (`/tmp/opencode/vercel-landing3-deploy.log`).
- **HTTP checks (`curl -4`):** `/api/health` → 200
  `{"status":"ok","service":"hostelos","version":"0.2.0","backend":"neon","backendReady":true,"database":"configured","demoData":true,"integrationApi":true,...}`;
  `/ace-logo.svg` → 200 `image/svg+xml` 41,703 bytes; `/favicon.ico` → 200
  `image/vnd.microsoft.icon` 4,201 bytes; `/icons/icon-192.png` 4,774,
  `/icons/icon-512.png` 12,281, `/icons/icon-maskable-512.png` 6,357,
  `/icons/apple-touch-icon.png` 2,690; `/sw.js` 200 (contains
  `hostelos-pwa-v2`); `/offline.html` 200 (building mark + flat `#0a47a9`);
  legacy `https://hostelos-kappa.vercel.app/` → 308 to
  `https://hostelos-os.vercel.app/`; `/` → 200 with CSP, HSTS, `nosniff`,
  `X-Frame-Options: DENY`, COOP, Referrer-Policy, Permissions-Policy.
- **Live landing HTML:** `ace-logo.svg` (2 refs), `ace-header-logo` (1),
  `ace-notice-strip` (1), `hos-logo-mark` (3), `header-login-link` (1),
  `landing-title` (1), `data-testid="demo-pill"` (1), building path
  `M13 10.4` (3), `id="roles"` (1), "Smart hostel operations for ACE
  Engineering College" present; **zero** `demo-banner`,
  `landing-small-boxes`, `landing-cta-login`, "Warden Easy Mode" and old door
  path.
- **Live smoke:** `SMOKE_BASE_URL=https://hostelos-os.vercel.app node
  scripts/smoke.mjs` → **41/41 PASS**
  (`/tmp/opencode/smoke-live-landing3.log`), covering landing (with DEMO DATA
  pill), public report/feedback/updates/status pages, security headers, PWA
  manifest/service worker/offline notice, owner/monitor/warden/student routes,
  modules, management panels, full request lifecycle and zero console/page
  errors. This dev host required a temporary Chromium IPv4
  `--host-resolver-rules=MAP hostelos-os.vercel.app 216.198.79.3` mapping plus
  raised timeouts in a temporary untracked copy of `scripts/smoke.mjs`; it was
  deleted after the run and is not in the repo.

## Pending (in order)
1. Notification channel adapters (email/SMS/push seams exist, no credentials);
   web push for PWA.
2. Native review of te/hi translations (KI-002) — all 1921 keys incl.
   group/issue/PWA/plain UI/landing copy.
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
D-041 blue hostel-building logo mark + refined landing content are deployed
and live-verified (`dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`, live smoke 41/41).
Move to the next backlog item: notification channel adapters (email/SMS/push)
behind the existing documented seam, followed by native te/hi review (KI-002)
and real institution onboarding/seed replacement. Notes for future work:
- Live smoke from this dev host needs a temporary Chromium IPv4 host-resolver
  mapping (`--host-resolver-rules=MAP hostelos-os.vercel.app 216.198.79.3`)
  and raised timeouts; never commit host-specific hacks.
- The brand mark lives in `HostelMark` (`src/components/shared/logo.tsx`); if
  the geometry changes, mirror it in `scripts/generate-pwa-icons.py` and
  `public/offline.html`, regenerate icons/favicon, and bump `CACHE_NAME` in
  `public/sw.js` (+ `CACHE_NAME` in `tests/e2e/pwa.spec.ts`).
- `public/ace-logo.svg` is the self-hosted official college logo; keep the
  white tile/`alt`/`ace-header-logo` testid intact if updating it.
