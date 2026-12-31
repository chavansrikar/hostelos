# HOSTELOS — Project Status

> Status is updated at the end of every working session. Evidence lives in
> `FEATURE_REGISTRY.md` and `SESSION_HANDOFF.md`. Last update: 2026-12-31
> (plain ACE campus UI + mobile fit + sign-in scroll fix, D-038; landing cleanup
> D-039/D-040; D-041 blue hostel-building logo mark + refined landing content;
> 1921 keys per language; 241 unit tests, 36 SQL tests, 49 Playwright tests;
> local + live smoke 41/41; live commit `3d7536d` / deployment
> `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`).

## Current phase

**Production-capable app live on Vercel with Neon Postgres backend.** Owner,
Warden Easy + Advanced, Student, and Assistant Monitor (semi-admin) experiences
are complete. The interface is now a **plain ACE campus portal** (D-038):
quiet cream/white surfaces, 1px bordered cards, solid ACE-blue buttons, flat
logo mark, sentence-case labels, solid sticky headers and no NEXUS
ornaments/gradients/glows/hover effects. The landing page is a clean
single-column hero: the Warden Easy Mode preview card and all four preview
tiles/small boxes are removed (D-039, D-040), the header shows the official
ACE college logo (`public/ace-logo.svg`, white tile) directly beside the
HOSTELOS logo under the gold ACE notice strip (D-040), and **D-041** replaced
the old door glyph with a blue **hostel-building logo mark** (dome, pitched
roof, two-storey block, balcony, double doors, steps) across the app, PWA
icons, favicon and offline notice, and refined the landing content into a
professional overview (hero, compact demo card with the single `DEMO DATA`
pill, three role cards, ACE campus details, footer; pillars/duplicate CTAs/
repeated notice/footer pill removed; dictionaries now **1921 keys** each).
Mobile shells are safe on 320px+ screens (safe areas, `dvh` fallbacks, 16px
inputs, wrapping header clusters).
Live features include issue/suggestion/feedback reporting with an optional
annotated screenshot, public-safe status tracking (`/report/status`) and
post-resolution reporter follow-ups, owner triage inbox with post-resolution
screenshot deletion (`/owner/issues`), a public website updates changelog,
group exit requests (one lead + up to 5 companions, single lifecycle), an
installable PWA with an API-safe service worker and trilingual offline notice,
the read-only integration API, aggregate-only productive-time patterns and
per-hostel watchtower digest, and unified Canteen/Print/Management modules —
all with RLS + SECURITY DEFINER RPCs. Production hardening adds bounded DB pool
timeouts/retries, a 2.5s health DB probe (`503 degraded`), distributed
Postgres-backed rate limits (memory fallback), NeonStore timeout/retry/online
sync, strict production CSP/security headers and `DATABASE_URL_UNPOOLED`-first
migrations. Automated verification spans **241** unit tests, **36/36** SQL/RLS
tests, **49/49** Playwright E2E + axe + responsive (including 320px) +
localization + PWA tests, a dependency-free load test, live smoke and a GitHub
Actions workflow. Student points/stars is future backlog only (F-101, D-037).
Remaining backlog: notification channel adapters, native translation review,
real institution onboarding/seed replacement.

## Live deployment

- **Production URL:** https://hostelos-os.vercel.app (canonical; `NEXT_PUBLIC_SITE_URL` set, legacy `https://hostelos-kappa.vercel.app` **308-redirects** here; bare `hostelos.vercel.app` is owned by an unrelated HostelOS project — Vercel `409 owned-on-other-team`).
- **Latest deploy:** commit `3d7536d` (2026-12-31) — D-041: blue hostel-building logo mark (app logo, PWA icons, favicon, offline notice), refined landing content (single demo card/pill, three role cards, no pillars/CTA band/repeated notice/footer pill; 1921 keys each); Vercel deployment `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX` (`hostelos-rffsb6m3z-chavansrikars-projects.vercel.app`), aliased to https://hostelos-os.vercel.app; health 200 `backend:"neon" backendReady:true`; `/favicon.ico` 4,201 bytes, `/icons/icon-512.png` 12,281, `/icons/icon-maskable-512.png` 6,357, `/icons/icon-192.png` 4,774, `/icons/apple-touch-icon.png` 2,690, `/ace-logo.svg` 41,703 bytes; `/offline.html` building mark on flat `#0a47a9`; `/sw.js` cache `hostelos-pwa-v2`; landing HTML has `ace-logo.svg` + `ace-header-logo` + `ace-notice-strip` + building path (3) + single `demo-pill` with zero `demo-banner`/`landing-small-boxes`/`landing-cta-login`/old door path/"Warden Easy Mode"; legacy redirect/security headers pass; live smoke **41/41 PASS** (`/tmp/opencode/smoke-live-landing3.log`).
- **Previous deploy:** commit `092441b` (2026-12-31) — landing cleanup D-040 (all preview tiles removed, official ACE college logo in header); deployment `dpl_7zgCPwVxgp2qHiS2WQkCcFYLuMTt`, live smoke **41/41** (`/tmp/opencode/smoke-live-landing2.log`); commit `aaa6a7a` (D-039, `dpl_5iAvxMoqZNqn6SDnF9gKTa8EVkXY`, live smoke 41/41); commit `01677af` (D-038 plain ACE UI + mobile fit, `dpl_CJbMyjpj23XVu916CQuX4huG1BCF`, live smoke 41/41); commit `7fbc29b` (2026-12-30 resilience: group exits, issue screenshots/follow-ups/status tracker, hardening + rate limits + CSP, PWA; `dpl_DVvZJJARyZU7Jqg8pVRDZW5hNEqd`); `f963af5` (ACE campus portal, live smoke 39/39); `2138897` (localization); `741df79` (NEXUS).
- **Project:** `chavansrikars-projects/hostelos` (`prj_CrZmwf1Cr82ra4YA2XvEOjruilIo`), connected to GitHub `chavansrikar/hostelos`.
- **Backend on live:** `neon` (`NEXT_PUBLIC_DATA_BACKEND=neon`; Neon Postgres, migrations `db/migrations/0001..0018` applied). Demo mode remains the default when unset and is always labelled `DEMO DATA`.
- **Health:** `GET /api/health` → `200` `{"status":"ok","service":"hostelos","version":"0.2.0","backend":"neon","backendReady":true,"database":"configured","demoData":true,"integrationApi":true,...}` once Neon is warm; returns `503` `status:"degraded"` if the 2.5s DB readiness probe fails (observed once on the first cold probe immediately after a deploy; subsequent probes returned 200).
- **Public live pages:** `/`, `/login`, `/report`, `/feedback`, `/report/status`, `/updates`, plus role consoles and `/modules/*`.
- **Owner inbox:** `/owner/issues` (status + kind filters, triage note, correction, annotated screenshot view + post-resolution delete, follow-up list, audit); **owner updates manager:** `/owner/updates`.
- **Group exits:** student request forms include companion picker (`GroupMemberPicker`); group badges/member lists (`GroupMembers`) in student/warden/owner/monitor/history; `/api/exit-requests/mates` companion search.
- **PWA:** `/manifest.webmanifest` (standalone, 192/512/maskable icons, `/report` + `/report/status` shortcuts), `/sw.js` (static/offline cache only; never `/api/*`), `/offline.html` trilingual offline notice, install button (`InstallAppButton`) on landing; icons generated by `scripts/generate-pwa-icons.py`.
- **Integration API:** `/api/v1/integration/{health,students,requests,summary}` — API-key auth (`INTEGRATION_API_KEYS`, Bearer or `x-api-key`), read-only, service-role-only RPCs (`0012_integration_api.sql`).

## Snapshot

| Area | State | Evidence |
| --- | --- | --- |
| Phase 0 blueprint (docs/, AGENTS.md) | Complete | 23 docs + AGENTS.md; release docs synced 2026-12-31 (D-038, DESIGN_SYSTEM plain rewrite) |
| App scaffold (Next.js 16, React 19, TS strict, Tailwind v4) | Complete | `npx tsc --noEmit` clean; `npm run lint` clean; Neon-mode build PASS |
| Plain ACE UI + mobile-safe shells + landing cleanup + ACE header logo + building mark (D-038..D-041) | **Live** | `globals.css`, `shared/{shell,logo,ace-campus,report-*,updates-list}.tsx`, `ui/{button,card,misc,table,dialog,form}.tsx`, `public/ace-logo.svg`, `public/icons/*`, `src/app/favicon.ico`, `public/offline.html`, `public/sw.js` (`hostelos-pwa-v2`), `src/app/page.tsx` (single-column hero, no Warden card/tiles, official ACE logo `ace-header-logo` + HOSTELOS building logomark, nav `xl+`, compact demo card with single `demo-pill`, 3 role cards, ACE campus details, no pillars/CTA band/repeated notice/footer pill), all pages; `HostelMark` building SVG for logo/PWA/favicon/offline; visual QA 320–1280 light+dark+te/hi; Playwright 320px public/owner/student/warden + modules + landing regression (building mark, single demo pill, 3 roles); sign-in scroll fix (`scrollY 0` all roles); live commit `3d7536d` / deployment `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`, live smoke **41/41** (2026-12-31) |
| Domain layer + unit tests | Complete | `npx vitest run` **241/241 PASS** (21 files) |
| Demo seed + command layer + store + queries | Complete | `src/lib/data/*`; `DEMO_DB_VERSION = 4` (group members + `stu-131` Kiran Kumar) |
| Neon Postgres backend + own auth | **Live** | `db/migrations/0001..0018` applied to Neon (0016–0018 applied 2026-12-30 and verified); own scrypt auth + `hostelos_session` cookie; bounded pg Pool `src/lib/db/client.ts` |
| RLS + SECURITY DEFINER RPCs + SQL tests | Complete | `npm run test:sql` **36/36 PASS** (Docker Postgres 17; migrations `0001..0018`, tests `00..17`) |
| Group exit requests | **Live** | Migration `0016`, `src/lib/domain/group.ts`, `GroupMemberPicker`/`GroupMembers`, `/api/exit-requests/mates`; SQL `15_group_exit_requests.sql` PASS; vitest `group.test.ts` + `group-requests.test.ts`; Playwright `group-exit.spec.ts` 2/2 PASS; D-033 |
| Production hardening & load resilience | **Live** | Bounded pool/timeouts/retries, health 2.5s probe → 503, shared rate limiter `0017` + `src/lib/rate-limit.ts` (login/command/mates/issues/status/followup/screenshot), NeonStore timeout/retry/online + SyncIndicator, CSP/security headers, `DATABASE_URL_UNPOOLED` migration preference; vitest `rate-limit.test.ts` 7 + `resilience.test.ts` 8; `tests/unit/security-headers.test.ts`; Playwright `security.spec.ts` 2/2; D-034 |
| Issue screenshots, annotations, public status tracker, follow-ups, post-resolution owner deletion | **Live** | Migration `0018`, `/api/issues` (10-arg), `/api/issues/status` (GET/POST), `/api/issues/screenshot` (DELETE), `/report/status`, `ScreenshotAnnotator`/`ScreenshotView`/`ReportStatusView`, owner sections; SQL `17_issue_screenshots_followups.sql` PASS; vitest `screenshots.test.ts` 17; Playwright `issue-screenshots.spec.ts` PASS; 78 i18n keys; D-035 |
| Installable PWA + offline resilience | **Live** | `src/app/manifest.ts`, `public/{sw.js,offline.html,icons/*}`, `src/components/shared/pwa.tsx`, layout metadata + early prompt capture, `/sw.js` no-store + `Service-Worker-Allowed: /`, cache `hostelos-pwa-v2`; icons/favicon/offline notice use the D-041 building mark on flat `#0a47a9`; vitest `pwa.test.ts` 3; Playwright `pwa.spec.ts` 2/2 PASS; D-036, D-041 |
| Warden Easy Mode / Advanced Mode | Complete | 6 easy + 5 advanced routes + detail; module shortcuts; tutorial + voice with confirmation gate; plain tiles, 320px pass |
| Student mobile app | Complete | 8 routes + lifecycle + group companion picker; module shortcuts; 320px pass; sign-in lands at top |
| Owner console | Complete | 11 routes + 2 detail routes incl. `/owner/issues` (screenshot/follow-up controls), `/owner/updates`, watchtower + patterns on `/owner`; duplicate live/historical eyebrows removed |
| Assistant Monitor (semi-admin) | **Live** | `/monitor` with watchtower/patterns + `/modules/*` manager access; owner-only monitor management on `/modules/management`; no `/owner`, `/warden`, `/student` links; migration `0014` applied |
| Suggestions & feedback + website updates changelog | **Live** | kind-aware form + `/feedback`; `site_updates` + `/owner/updates` + `/updates`; audit `site_update.save|delete` |
| ACE campus theme + real campus details | **Live** | `src/app/globals.css` tokens, `theme.tsx`, `ace-campus.tsx`, inline bootstrap; light default + persisted night (`hostelos.theme.v1`); Playwright `theme.spec.ts` PASS (light+dark axe) |
| Productive-time patterns + watchtower | **Live** | `src/lib/domain/patterns.ts`, `operations-intel.tsx`; aggregate-only, no names/rankings; on `/owner`, `/monitor`, `/modules/management` |
| Unified modules: Canteen, Print/Xerox, Management | **Live** | `/modules/*`; migration `0015`; `manager_*`/`canteen_*`/`print_*`; Playwright `modules.spec.ts` 9/9 PASS; SQL 14 PASS |
| Integration API `/api/v1/integration/*` | **Live** | `src/lib/integration/*` + routes + `0012_integration_api.sql`; SQL 11 PASS; live guarded by API key; per-instance rate limit (KI-013) |
| Telugu/Hindi localization + Indic typography | **Live**; **1921 keys** each | `en`/`te`/`hi` 1921 keys each incl. group/issue/PWA copy and rewritten landing copy (D-041); plain UI copy; coverage/placeholder guards (`BRAND_ALLOWLIST = app.name`); Playwright localization 4/4 PASS incl. te/hi 360px |
| Playwright E2E + axe + responsive + localization + PWA + security | Complete | `NODE_OPTIONS=--dns-result-order=ipv4first npx playwright test` **49/49 PASS** (`/tmp/opencode/e2e-landing3-full.log`; demo-mode server `127.0.0.1:3101`); PWA spec re-run 2/2 after `hostelos-pwa-v2` bump (`/tmp/opencode/e2e-landing3-pwa.log`) |
| Load test (`scripts/load-test.mjs`) | Complete | Prior run PASS on `/api/health` (Neon server), concurrency 5, 2s, 33 req, 0 errors, p95 498ms |
| CI workflow (`.github/workflows/ci.yml`) | Complete (green baseline) | Run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873) on commit `2eb2aa8` green; latest release pushed 2026-12-31 |
| Vercel production deployment | **Live (Neon backend)** | https://hostelos-os.vercel.app — commit `3d7536d`, deployment `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`, live smoke **41/41** (2026-12-31) |

## Checks run (2026-12-31, building logo mark + refined landing D-041)

- `npx tsc --noEmit` — PASS.
- `npm run lint` — PASS (0 errors, 0 warnings).
- `npx vitest run` — PASS **241/241** (21 files; includes i18n **1921-key** coverage/placeholder guards and rate-limit/resilience/screenshots/pwa/group tests); re-ran `pwa.test.ts` **3/3** after the SW cache bump.
- `npm run test:sql` — PASS **36/36** (Docker `postgres:17-alpine`; migrations `0001..0018`, tests `00..17`; `/tmp/opencode/sql-landing3.log`).
- Focused Playwright (`theme`, `responsive`, `accessibility`, `localization`, `pwa`) — PASS **25/25** (`/tmp/opencode/e2e-landing3-focused.log`).
- `NODE_OPTIONS=--dns-result-order=ipv4first npx playwright test` — PASS **49/49** (demo mode, ~2.3 min; `/tmp/opencode/e2e-landing3-full.log`; includes updated landing regression in `theme.spec.ts`: building-mark SVG path in header HOSTELOS link, single `demo-pill`, zero `demo-banner`, zero `landing-cta-login`, 3 `#roles` cards, loaded official ACE logo, no Warden card/tiles/tile labels; plus 320px public/owner/student/warden tests); `tests/e2e/pwa.spec.ts` **2/2 PASS** after `hostelos-pwa-v2` bump (`/tmp/opencode/e2e-landing3-pwa.log`).
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` — PASS (`/tmp/opencode/neon-build-landing3.log`) · `NEXT_PUBLIC_DATA_BACKEND=demo npm run build` — PASS (`/tmp/opencode/demo-build-landing3.log`).
- Local production server (`127.0.0.1:3100`) demo-mode smoke — **41/41 PASS** (`/tmp/opencode/smoke-local-landing3.log`); rendered local landing HTML: `ace-logo.svg` (2 refs), `ace-header-logo` (1), `ace-notice-strip` (1), `hos-logo-mark` (3), `landing-title` (1), `demo-pill` (1), building path `M13 10.4` (3), `id="roles"` (1); zero `demo-banner`, `landing-small-boxes`, `landing-cta-login`, `"Warden Easy Mode"`, old door path.
- Header geometry + visual QA — Chromium measured 320/360/390/768/1024/1280 in en/te/hi: `scrollWidth == clientWidth`, no header child overflow/overlap, ACE logo loaded 85×28 (mobile) / 104×36 (`sm+`), nav visible only at `xl+` (1280), single demo pill visible, 3 role cards. Screenshots `/tmp/opencode/shots/landing-v3-{320,360,390,768,1024,1280}.png`, `landing-v3-{360,1280}-dark.png`, `landing-v3-{1280-te,1280-hi}.png`: blue building-mark tile + ACE logo lockup clean in light/dark/te/hi, focused professional landing with no pillars/CTA band/duplicate cards.
- Live verification (2026-12-31, commit `3d7536d` deployed as `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX`):
  - `curl -4 https://hostelos-os.vercel.app/api/health` → `200` `{"status":"ok","backend":"neon","backendReady":true,"integrationApi":true}`; `/ace-logo.svg` → `200` `image/svg+xml` 41,703 bytes; `/favicon.ico` → `200 image/vnd.microsoft.icon` 4,201 bytes; `/icons/icon-512.png` 12,281, `/icons/icon-maskable-512.png` 6,357, `/icons/icon-192.png` 4,774, `/icons/apple-touch-icon.png` 2,690; `/sw.js` contains `hostelos-pwa-v2`; `/offline.html` has building mark on flat `#0a47a9`; `https://hostelos-kappa.vercel.app/` → `308` to `https://hostelos-os.vercel.app/`; canonical `/` returns 200 with CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`, COOP, Referrer-Policy, Permissions-Policy.
  - Live landing HTML: `ace-logo.svg` (2 refs), `ace-header-logo` (1), `ace-notice-strip` (1), `hos-logo-mark` (3), `header-login-link` (1), `landing-title` (1), `data-testid="demo-pill"` (1), building path `M13 10.4` (3), `id="roles"` (1), "Smart hostel operations for ACE Engineering College" present; **zero** `demo-banner`, `landing-small-boxes`, `landing-cta-login`, `"Warden Easy Mode"` and old door path.
  - Live smoke `SMOKE_BASE_URL=https://hostelos-os.vercel.app node scripts/smoke.mjs` → **41/41 PASS** (`/tmp/opencode/smoke-live-landing3.log`; temporary untracked copy with Chromium IPv4 host-resolver mapping + raised timeouts on this host, removed after the run and never committed).

Prior pass (`092441b`, D-040) evidence: tsc/lint clean, vitest 241/241, SQL 36/36, Playwright 49/49 (`/tmp/opencode/e2e-landing2-full.log`), Neon + demo builds PASS, local/live smoke 41/41 (`/tmp/opencode/smoke-local-landing2.log`, `/tmp/opencode/smoke-live-landing2.log`); `aaa6a7a` (D-039) and `01677af` (D-038) also green (`e2e-landing-1.log`, `e2e-ui-plain-2.log`).

## Risks / watch items

- Neon queries are remote (us-east-1) and add latency; the first `/api/health` probe right after a deploy can return `503 degraded` if the 2.5s readiness timeout trips on a cold connect — retry observes 200 (KI-012).
- From this dev host, Chromium IPv6 resolution to Vercel times out; live browser checks require mapping the hostname to IPv4 (`--host-resolver-rules`) and generous timeouts. Plain `node scripts/smoke.mjs https://hostelos-os.vercel.app` times out here unless patched temporarily (see SESSION_HANDOFF); never commit host-specific hacks.
- Demo mode remains browser `localStorage` and labelled `DEMO DATA`; Neon mode requires `NEXT_PUBLIC_DATA_BACKEND=neon` + database env vars.
- Integration API keys are static env values; its rate limit is per warm instance (in-memory), while app routes use the shared Postgres limiter (`0017`).
- Issue screenshots are inline base64 in Postgres with no automatic retention job yet (KI-014); owner deletion after resolution/closure is audited.
- Live database contains the fictional ACE Engineering College showcase seed (130 students/4 hostels) and demo accounts, plus the 12 default canteen menu items; real onboarding tooling/privacy approval pending before real student data. The stranded live `EXIT_VERIFIED` request `776efbed-dbeb-4daa-beb1-2b1376501b67` (`student@hostelos.demo`, roll `24CS042`) was completed to `RETURNED` by the self-healing live smoke on 2026-12-31; no active requests remain for that student, and historical smoke requests remain in the live DB.
- Telugu/Hindi translations cover all 1921 keys but remain engineering drafts pending native review (KI-002).
- Real email/SMS/push credentials absent — documented seams/no-op adapters; web push for PWA is backlog.
- PWA install/offline verified in Chromium E2E; physical iOS/Android manual check still recommended before institutional rollout (KI-015).
