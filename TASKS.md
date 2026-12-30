# HOSTELOS — Build Tasks (working ledger)

> Working ledger for the current build session (short-lived; durable state lives in `docs/`).
> Note: `/shared/LEDGER.md` does not exist in this environment; this file is the project-level ledger.

## Doing
- Production resilience hardening + clean URL cutover (in progress): URL cutover done; DB hardening edits in `src/lib/db/{client,http}.ts` still uncommitted.

## Done — Clean canonical URL cutover (2026-12-30)
- [x] Verified `hostelos.vercel.app` is unavailable: Vercel API `POST /v10/projects/hostelos/domains` → `409 owned-on-other-team` (unrelated Spanish HostelOS PMS serves 200 there).
- [x] Set Vercel env `NEXT_PUBLIC_SITE_URL=https://hostelos-os.vercel.app` (production, preview, development).
- [x] Configured `hostelos-kappa.vercel.app` domain redirect → `https://hostelos-os.vercel.app` (Vercel API `PATCH /v9/projects/hostelos/domains/hostelos-kappa.vercel.app`, `redirectStatusCode: 308`).
- [x] Verified live: `curl -I https://hostelos-kappa.vercel.app/` → `308 Location: https://hostelos-os.vercel.app/`; `GET https://hostelos-os.vercel.app/api/health` → 200 `backend:"neon" backendReady:true integrationApi:true`.
- [x] Updated canonical URL references in `README.md`, `docs/{DEPLOYMENT_GUIDE,PROJECT_STATUS,SESSION_HANDOFF,RELEASE_NOTES,FEATURE_REGISTRY,DECISIONS}.md` (D-032) and `scripts/smoke.mjs` comment.

## Done — ACE campus portal: committed, pushed, deployed, live-verified (2026-12-30)
- [x] Committed code + docs as `f963af5` (`feat(ace): ACE campus portal — correction field, campus theme, watchtower, assistant monitor and unified modules`; 74 files) and pushed to `origin/feature/production-intelligence`.
- [x] Deployed clean `git archive HEAD` snapshot (`/tmp/opencode/hostelos-deploy` + copied `.vercel/project.json`) via `NODE_OPTIONS=--dns-result-order=ipv4first vercel --prod --yes` → deployment `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ` (`hostelos-bpg4h9so6-chavansrikars-projects.vercel.app`), aliased https://hostelos-kappa.vercel.app. (First deploy attempt returned transient `Not authorized`; debug retry built + aliased successfully.)
- [x] Live health: `GET https://hostelos-kappa.vercel.app/api/health` → 200 `status:"ok" version:"0.2.0" backend:"neon" backendReady:true integrationApi:true`.
- [x] Live smoke: `SMOKE_BASE_URL=https://hostelos-kappa.vercel.app NODE_OPTIONS=--dns-result-order=ipv4first node scripts/smoke.mjs` → **39/39 checks passed** (owner + monitor module routes/watchtower/patterns, student→warden full request lifecycle, public report/feedback/updates, 0 console/page errors).
- [x] Deployment evidence recorded in `docs/{PROJECT_STATUS,SESSION_HANDOFF,RELEASE_NOTES,FEATURE_REGISTRY,KNOWN_ISSUES,DEPLOYMENT_GUIDE}.md`; F-091..F-095 marked `DEPLOYED`.

## Done — ACE campus portal: UI, E2E, gates, live migrations (2026-12-30)
- [x] Shared intel UI: `src/components/shared/operations-intel.tsx` (`PatternsSection`, `WatchtowerSection`; watchtower card testids `watchtower-<lowercode>`, `data-level`, factual counts only, no student names). Integrated into `/owner` (between live and historical sections) and `/monitor` (after KPIs before `monitor-hostels`).
- [x] Unified modules UI: `src/app/modules/layout.tsx` (guard), `src/app/modules/page.tsx` (hub; locked management card for non-managers, `modules-page`, `module-card-*`, `modules-member-note`), `canteen/page.tsx` (`canteen-page`, cart/order/manager queue/menu editor), `print/page.tsx` (`print-page`, live estimate, submit, manager queue). `src/app/modules/management/page.tsx`: `MonitorsSection` (owner-only create/toggle + `management-owner-only` for monitor), `CreateHostelForm`, `HostelList`, `HostelManagementCard` (generate/assign wardens, generate/add/toggle/move staff, accessible `staff-toggle-*` label-in-name), watchtower+patterns; non-manager gets `management-forbidden`.
- [x] Navigation/shells: `OWNER_NAV`/`MONITOR_NAV` include `/modules` (hub exact active match) + `/modules/canteen|print|management`; `ModulesMemberShell` tabs `modules-tab-hub|canteen|print`, mobile header hides logo and SyncIndicator below `sm` and right cluster `ms-auto` → 315px cluster fits 360px. Student home `home-modules` shortcuts (`home-module-canteen|print`); warden easy home `warden-modules` (`warden-module-canteen|print`).
- [x] Playwright `tests/e2e/modules.spec.ts` (9 tests): owner management lifecycle (monitor create/duplicate error/toggle, hostel create/GANGA uppercase, generate+assign warden, generate/add/toggle/move staff, watchtower-ganga), monitor management + owner-only hidden, student canteen order `CQ-1005` ₹60 + cancel, monitor canteen advance/cancel/add menu/toggle, student print ₹200 `PR-1005` + cancel, monitor print queue, member hub locks/forbidden/warden tabs, axe on owner+monitor module pages, te/hi localization + 360px overflow.
- [x] `scripts/smoke.mjs` updated for live: owner watchtower/patterns + module pages + management panels; monitor watchtower/patterns + module manager panels + `management-owner-only`; student modules hub locked management card, canteen, print, `management-forbidden`.
- [x] Final local gates: `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **185/185 PASS** (14 files) · `npm run test:sql` **30/30 PASS** · `npx playwright test` **38/38 PASS** (all specs, 1.8m) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` with DB env blanked **PASS**.
- [x] Live Neon migrations applied via `scripts/db-migrate.sh`: `0013_correction_field.sql`, `0014_assistant_monitor.sql`, `0015_modules.sql`; verified `schema_migrations` rows + 12 default `canteen_menu_items` + all `manager_*`/`canteen_*`/`print_*`/`admin_create_monitor`/`admin_set_monitor_status` RPCs present.

## Done — ACE campus portal: features 3–5 backend, SQL, i18n, unit tests (2026-12-30)
- [x] Domain: `src/lib/domain/patterns.ts` (productive time 08:00–18:00 local, hourly/weekday/reason/peak-window distributions, trend vs prior window, localizable insights, `buildWatchtowerDigest` per active hostel sorted critical→attention→steady, `pendingCanteenOrders`/`activePrintJobs`/`availableMenu`), `src/lib/domain/modules.ts` (print pricing, canteen/print state machines + cancel rules), `types.ts` (`StaffRole`, `CanteenMenuItem`, `CanteenOrder`, `PrintJob`, `DemoDb` additions), `policies.ts` (`MANAGER_ACTIONS` shared owner+monitor, `OWNER_ACTIONS`, `isManager`, `canteen.order`/`print.submit` any active actor, `staff.manage`/`canteen.manage`/`print.manage`/`monitor.manage`), `validation.ts` (monitor/staff/canteen/print schemas), `seed.ts` (`DEMO_DB_VERSION = 3`, 11 staff, 12 menu items, 4 orders `CQ-1001..1004`, 4 print jobs `PR-1001..1004`).
- [x] Commands/reducer (`src/lib/data/commands.ts`): `admin.createMonitor`, `admin.setMonitorStatus`, `admin.createStaff|generateStaff|updateStaff|assignStaff`, `admin.generateWardens`, `canteen.placeOrder|updateOrderStatus|saveMenuItem|setMenuItemAvailability`, `print.submitJob|updateJobStatus`; hostel/warden admin commands routed through `requireManager`; audits for all.
- [x] Neon/SQL: `db/migrations/0014_assistant_monitor.sql` (manager helpers, owner-only monitor RPCs, manager hostel/warden RPCs, `staff_members` + RPCs, RLS, audit), `db/migrations/0015_modules.sql` (`canteen_menu_items`, `canteen_orders`, `print_jobs`, sequences from 1001, RLS, RPCs, 12 default menu items), `src/lib/db/commands-server.ts` (schema + RPC routing + `CLIENT_ID_TABLES`), `src/lib/data/snapshot.ts` (snapshot SQL + mappers), `neon-store.ts` (`ID_TABLES`), `db/tests/13_assistant_monitor.sql`, `db/tests/14_modules.sql`, `scripts/test-sql.sh`; `npm run test:sql` **30/30 PASS**.
- [x] i18n: +258 keys per language covering modules/canteen/print/watchtower/patterns/management/staff roles/audit actions; monitors copy updated; 1846 keys each; `i18n.test.ts` 12/12; helpers `staffRoleLabel`, `canteenCategoryLabel`, `canteenStatusLabel`, `printStatusLabel`, `printColorLabel`, `printSidesLabel`, `watchtowerLevelLabel` in `src/i18n/index.ts`.
- [x] Unit tests: `src/lib/domain/__tests__/patterns.test.ts` (clipping/timezone/multi-day, aggregates/insights/no-data, watchtower ordering & alerts, list helpers), `modules.test.ts` (pricing, flows, cancel), `src/lib/data/__tests__/modules-commands.test.ts` (monitor creation/permissions, hostel creation, warden generation, staff create/generate/assign/toggle, owner-only locks, canteen orders/status/cancel/menu, print submit/status/cancel), `policies.test.ts` AU-11 monitor policies. Evidence: `npx tsc --noEmit` clean; `npx vitest run` **185/185 PASS** (14 files).

## Next
- [ ] Notification channel adapters (email/SMS/push seams documented, no credentials).
- [ ] Native review of te/hi translations (KI-002), all keys incl. owner/report/domain/modules copy.
- [ ] Replace showcase seed/demo accounts with real institution onboarding tooling; retire stale Supabase wording in older docs (KI-001).

## Done — ACE campus portal: correction field + ACE theme (2026-12-30)
- [x] Optional clear-correction field on `/report` + `/feedback` end-to-end demo + Neon (`db/migrations/0013_correction_field.sql`, `db/tests/12_correction_field.sql`, `src/lib/issues/*`, `src/components/shared/report-form.tsx`, `src/app/api/issues/route.ts`, `src/app/owner/issues/page.tsx`, `src/i18n/{en,te,hi}.ts`). Evidence: `npm run test:sql` **26/26 PASS**; unit tests in `npx vitest run` **146/146 PASS**; owner inbox shows correction (`owner-issues.spec.ts`).
- [x] ACE theme: real https://www.aceec.ac.in palette (white/cream, ACE blue `#0a47a9`, orange `#f06135`, charcoal bars, gold strip `#e09900`), default light with persisted night dark (`html[data-theme]`, `localStorage hostelos.theme.v1`, inline head bootstrap), real ACE campus details (Ankushapur/Ghatkesar/Medchal–501301, `admissions@aceec.ac.in`, `+91 8712225044`, Mon–Sat 09:30–16:30, founded 2007, 10-acre campus, 5,130 students, official link). Files: `src/app/globals.css`, `src/app/layout.tsx`, `src/app/manifest.ts`, `src/app/page.tsx`, `src/app/login/page.tsx`, `src/components/shared/{logo,ace-campus,theme,preferences,shell,report-form,updates-list}.tsx`, `tests/e2e/theme.spec.ts`, i18n 26 keys.
- [x] Gates/evidence: `npm run lint` clean; `npx tsc --noEmit` clean; `npx vitest run` **146/146 PASS**; `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` without DB env PASS; Playwright theme+axe+responsive **15/15 PASS**. Uncommitted at time of writing.

## Backlog
- [ ] Notification channel adapters (email/SMS/push seams documented, no credentials).
- [ ] Native review of te/hi translations (KI-002).
- [ ] Replace showcase seed/demo accounts with real institution onboarding tooling; retire remaining stale Supabase wording in older design docs (KI-001).
- [ ] Optional: bump `actions/checkout` / `actions/setup-node` majors in CI to clear Node 20 deprecation annotation.

## Done — Complete Telugu/Hindi localization + Indic typography (2026-12-29)
- [x] Full dictionary coverage: `src/i18n/{en,te,hi}.ts` each **1556 keys**; removed Tier 3 English exemption for owner/report/correction copy; only brand/proper strings (`app.name`, `landing.nodeCode`, `landing.nexusBrand`, `landing.heroLanguages`, `landing.previewNodeId`) allowed identical. Coverage/placeholder guards in `src/i18n/__tests__/i18n.test.ts`.
- [x] Domain localization: `src/i18n/index.ts` helpers (`hasTranslationKey`, `roleLabel`, `auditActionLabel`, `auditEntityLabel`, `reasonLabel`, `hostelTypeLabel`, `distributionLabel`, `errorMessageKey`); localized `src/lib/domain/{time,ranges,analytics,insights,reports}.ts` (`formatDuration`, dates/ranges, `formatDelta`, trends, alerts, owner intelligence, generic reports/CSV) with English defaults preserved; `src/lib/ui-helpers.ts` `minutesLateLabel` uses `formatDuration`.
- [x] UI localization: owner console pages, monitor, warden home/reports/student detail, student, report/feedback/updates, login (`describeError` localized invalid/account/lock/rate messages), global error, shell/sidebar/nav, dialogs/toasts/loading, form hints/placeholders; localized report-form validation + owner issues/updates fallback errors.
- [x] Indic typography: `src/app/globals.css` Noto Telugu/Devanagari fallbacks, `html[lang="te"] body` line-height 1.75 / `hi` 1.7, `overflow-wrap: break-word`, `letter-spacing: normal !important` for Indic text, balanced headings 1.42, controls 1.55.
- [x] Responsive fix: `min-w-0` on `Card` (`src/components/ui/card.tsx`) stops Telugu `/owner/analytics` grid expansion at 390px; charts/tables scroll inside cards.
- [x] Tests: `npx vitest run` **145/145 PASS** (11 files; includes 7 domain localization tests in `src/lib/domain/__tests__/localization.test.ts`); `npx playwright test` **25/25 PASS** (incl. 4 localization tests in `tests/e2e/localization.spec.ts`, axe 6/6, responsive 5/5; log `/tmp/opencode/e2e-localization.log`).
- [x] Other gates: `npm run lint` clean, `npx tsc --noEmit` clean, `npm run test:sql` **24/24 PASS**, `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` without DB env/`.env.local` PASS.
- [x] Visual audit `/tmp/opencode/lang-audit.mjs`: **49/49 page/viewport checks** (landing/login/owner/warden/student/monitor te/hi incl. 360/390px) → **0 horizontal overflow, 0 page/console errors**; screenshots `/tmp/opencode/shots/`.
- [x] Docs updated: `docs/ACCESSIBILITY_GUIDELINES.md` §3/§8, `docs/KNOWN_ISSUES.md` KI-002/KI-010, `docs/DECISIONS.md` D-027, `docs/RELEASE_NOTES.md` 0.2.0-i18n, `docs/FEATURE_REGISTRY.md` F-052/F-054/F-057/F-066, `docs/PROJECT_STATUS.md`, `docs/SESSION_HANDOFF.md`, `docs/DEPLOYMENT_GUIDE.md`, `TASKS.md`.
- [x] Committed `2138897` (`fix(i18n): complete Telugu/Hindi localization and Indic typography`) and pushed to `origin/feature/production-intelligence`.
- [x] Deployed production snapshot from `git archive HEAD` to existing Vercel project `hostelos` → deployment `dpl_GisVKsjfHoPuFAyY6ERdUf4RYW8u` (`hostelos-ew6p57e46-...`), aliased to https://hostelos-kappa.vercel.app (`/tmp/opencode/deploy-i18n.log`; accidental `hostelos-deploy` project removed afterward).
- [x] Post-deploy live verification (2026-12-29): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; live JS confirmed new localization bundle (`issues.titleTooShort`/`accountLocked` present); `scripts/smoke.mjs` **34/34 PASS** (`/tmp/opencode/smoke-i18n.log`; IPv4 resolver workaround for broken NAT64 in this environment); live Indic audit `/tmp/opencode/lang-audit-live.mjs` **20/20 checks, 0 horizontal overflow, 0 page/console errors** — landing te/hi (1280/820/390/360), login hi (1280/390), owner te `/owner` `/owner/analytics` `/owner/reports` `/owner/audit` (1280 + analytics 390), owner hi (1280/390), warden te + warden2 hi (1280/390); screenshots `/tmp/opencode/shots-live-i18n/`.

## Files changed (localization)
- `src/i18n/{en,te,hi,index}.ts`, `src/i18n/__tests__/i18n.test.ts`
- `src/lib/domain/{analytics,insights,ranges,reports,time}.ts`, `src/lib/domain/__tests__/localization.test.ts`, `src/lib/ui-helpers.ts`
- `src/app/globals.css`, `src/app/{page,login/page,global-error,report/page,feedback/page,updates/page,monitor/page,student/page}.tsx`
- `src/app/owner/{page,analytics/page,audit/page,hostels/page,issues/page,reports/page,settings/page,students/page,updates/page,wardens/page}.tsx`, `src/app/owner/students/[id]/student-detail.tsx`, `src/app/warden/{page,reports/page}.tsx`, `src/app/warden/students/[id]/student-detail.tsx`
- `src/components/{providers.tsx,ui/card.tsx,ui/dialog.tsx,ui/misc.tsx,shared/range-filter.tsx,shared/report-form.tsx,shared/shell.tsx,shared/updates-list.tsx}`
- `tests/e2e/localization.spec.ts`; docs/ + `TASKS.md`

## Done — HOSTELOS // NEXUS visual redesign (2026-12-29)
- [x] Redesign tokens + typography in `src/app/globals.css` / `src/app/layout.tsx`: NEXUS palette, `.hos-cosmos` deep-space scope, glass `.hos-panel`/`.hos-chip`, `.hos-gradient-text`, `.hos-orb*`/`.hos-grid-fade`/`.hos-orbit-ring`, `.hos-rail`/`.hos-topbar`, `.hos-command` deck + `.hos-cmd-*`/`.hos-command-tile`, `.hos-stat`/`.hos-easy-tile`/`.hos-student-status`/`.hos-student-backdrop`, `.hos-fab`; `Space_Grotesk` (`--font-display`) + `JetBrains_Mono` (`--font-mono`); full `html[data-high-contrast="true"]` resets; `themeColor: "#050711"`.
- [x] Restyled UI primitives + logo: `button.tsx` gradient `.hos-btn-primary`, `card.tsx` display titles + hover pop, `form.tsx`, `misc.tsx` (`StatCard` variants `default|compact|command`, `PageHeader`/`Alert`/`EmptyState`/`SegmentedControl`), `table.tsx`, `tabs.tsx`, `logo.tsx` gradient mark + `.hos-logo-accent`.
- [x] Redesigned landing `/` (`src/app/page.tsx` cosmos hero, telemetry chips, platform/role sections, CTA band; fixed `to-orange-550` → `to-orange-500`) and login `/login` (split cosmos auth + 7 demo cards); restyled `/report`, `/feedback` (`report-form.tsx`) and `/updates` (`updates-list.tsx`) in `.hos-cosmos`; all testids preserved; 5 new `landing.*` keys in `src/i18n/{en,te,hi}.ts`.
- [x] Redesigned app chrome (`src/components/shared/shell.tsx` obsidian rail, glass topbars, student cosmos backdrop, gradient FAB, display headers) and dashboards: owner `/owner` (`.hos-command` live operations deck + 4 command KPIs + alerts/quick links panels + 11 compact KPIs), warden easy `/warden` (`.hos-easy-tile` tone glows + `.hos-stat` quick status), student `/student` (`.hos-student-status` cards); narrow-grid robustness fixes in monitor, warden overview, owner hostel detail, owner historical breakdown.
- [x] Verified gates: `npm run lint` clean, `npx tsc --noEmit` clean, `npx vitest run` **131/131**, `npx playwright test` **21/21** (axe 6/6 + responsive 5/5), `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` without DB env/`.env.local` PASS, `npm run test:sql` **24/24**; 19 after screenshots `/tmp/opencode/shots-after/`; landing overflow 0 at 1440/820/390; HC check `/tmp/opencode/high-contrast-check.mjs` → `data-high-contrast="true"`, 0 overflow / 0 errors on `/owner/issues`, `/owner`, `/updates`, `/report`, `/`, screenshots `/tmp/opencode/shots-hc/`.
- [x] Updated docs: `docs/DESIGN_SYSTEM.md` (NEXUS rewrite), `docs/DECISIONS.md` D-026, `docs/RELEASE_NOTES.md` 0.2.0-nexus, `docs/FEATURE_REGISTRY.md` F-054, `docs/PROJECT_STATUS.md`, `docs/SESSION_HANDOFF.md`, `docs/KNOWN_ISSUES.md` KI-002, `TASKS.md`.
- [x] Committed `741df79` (`feat(design): HOSTELOS // NEXUS redesign with cosmos public surfaces and command-deck app chrome`) and pushed to `origin/feature/production-intelligence`.
- [x] Deployed production snapshot from `git archive HEAD` → Vercel deployment `dpl_2fajg8EnEBPBnD6CgYmBsRZqtztf` (`hostelos-nvefa0da3-chavansrikars-projects.vercel.app`), aliased to https://hostelos-kappa.vercel.app (log `/tmp/opencode/deploy-nexus.log`).
- [x] Live verification (2026-12-29 after redeploy): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` **34/34 PASS** (`/tmp/opencode/smoke-nexus.log`); live UI check `/tmp/opencode/live-nexus-check.mjs` + `live-nexus-check2.mjs` → overflow 0 with 0 page/console errors on public `/`, `/login`, `/report`, `/feedback`, `/updates` at 360px; owner `/owner` at 1440/390 (`commandDeck=1`, `compactKpis=11`), `/owner/issues` + `/owner/updates` at 390px; warden easy `/warden` at 360/820; student `/student` at 360 — screenshots `/tmp/opencode/shots-live/`; integration API no auth 401, Bearer health 200 `keyLabel:"ace"`, summary 200 (130 students, 4 hostels, 82 requests, 8 overdue).
- [x] GitHub Actions run [52495688026](https://github.com/chavansrikar/hostelos/actions/runs/52495688026) on `741df79` — **all green** (quality, SQL, Playwright E2E + axe).

## Files changed (HOSTELOS // NEXUS)
- `src/app/{globals.css,layout.tsx,page.tsx,login/page.tsx,owner/page.tsx,warden/page.tsx,warden/overview/page.tsx,student/page.tsx,monitor/page.tsx,owner/hostels/[id]/hostel-detail.tsx}`
- `src/components/shared/{logo,shell,report-form,updates-list}.tsx`, `src/components/ui/{button,card,form,misc,table,tabs}.tsx`
- `src/i18n/{en,te,hi}.ts`, `TASKS.md`, `docs/{DESIGN_SYSTEM,DECISIONS,RELEASE_NOTES,FEATURE_REGISTRY,PROJECT_STATUS,SESSION_HANDOFF,KNOWN_ISSUES}.md`

## Done — 0.2.0-hardening: E2E + axe + CI + load test + a11y/responsive (2026-12-29)
- [x] Playwright config `playwright.config.ts`: demo-mode Next dev server `127.0.0.1:3101` (no DB), cached Chromium executable fallback, `E2E_BASE_URL` override, CI 1 worker/1 retry.
- [x] E2E suite `tests/e2e/`: `helpers.ts`, `public-feedback.spec.ts` (3), `owner-updates.spec.ts` (2), `owner-issues.spec.ts` (1), `authz.spec.ts` (4), `responsive.spec.ts` (5), `accessibility.spec.ts` (axe WCAG 2.1 A/AA, 6) → `npx playwright test` **21/21 PASS** (log `/tmp/opencode/e2e-final.log`).
- [x] UI/a11y/responsive fixes: header `flex-wrap` in `report-form.tsx` + `updates-list.tsx`; `min-w-0` owner insight cards in `src/app/owner/page.tsx`; `notification-bell.tsx` accessible name via `sr-only` unread label (badge `aria-hidden`, label-in-name); `user-menu.tsx` `sr-only` name/role; `owner/issues/page.tsx` closes triage dialog after save.
- [x] `.github/workflows/ci.yml`: `quality` (npm ci, lint, typecheck, vitest, Neon-mode build without DB env), `sql` (postgres:17-alpine service + `TEST_DATABASE_URL` + client), `e2e` (Playwright Chromium install + test + artifact upload on failure).
- [x] `scripts/load-test.mjs` + `"test:load"` npm script; `LOAD_DURATION_SECONDS=2 LOAD_CONCURRENCY=5 node scripts/load-test.mjs http://localhost:3100` PASS (cold p95 2251.7ms; warm 33 req, 0 errors, p50 295.8ms, p95 498.4ms).
- [x] Docs sync: `docs/PROJECT_STATUS.md`, `docs/SESSION_HANDOFF.md`, `docs/KNOWN_ISSUES.md` (KI-011 resolved), `docs/FEATURE_REGISTRY.md` (F-055/F-056 DEPRECATED, F-057/F-058/F-059/F-066/F-067, F-065 DEPLOYED), `docs/DECISIONS.md` D-025, `docs/RELEASE_NOTES.md` 0.2.0-hardening, `docs/DEPLOYMENT_GUIDE.md` (Neon/CI/E2E/load), `README.md`.
- [x] Committed `2eb2aa8` and pushed to `origin/feature/production-intelligence`.
- [x] Deployed Vercel production from snapshot (deployment `hostelos-51y3eycha-chavansrikars-projects.vercel.app` ready → https://hostelos-kappa.vercel.app).
- [x] Post-deploy live verification: `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` **34/34 PASS** (`/tmp/opencode/smoke-final.log`); live UI overflow check **8/8** (public `/`, `/login`, `/report`, `/feedback`, `/updates` at 360px; owner `/owner`, `/owner/issues`, `/owner/updates` at 390px — `scrollWidth === clientWidth`, `/tmp/opencode/live-ui-check.log`); integration API health 200 `keyLabel:"ace"`, summary 200 (130 students, 4 hostels, 80 requests, 3 overdue, updates draft 0/published 0), no auth 401, `limit=0` 422 `VALIDATION`.
- [x] First GitHub Actions run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873) on `2eb2aa8` — **ALL GREEN**: SQL 27s, quality 1m06s, Playwright E2E + axe 3m43s (only Node 20 actions deprecation annotation).
- [x] Final local gates: `npm run lint` clean (0 warnings), `npx tsc --noEmit` clean, `npx vitest run` **131/131**, `npm run test:sql` **24/24**, Neon-mode build with `.env.local` hidden and no DB env **PASS**, `npx playwright test` **21/21**.

## Done — Integration API `/api/v1/integration/*` (2026-12-29)
- [x] Migration `db/migrations/0012_integration_api.sql`: service_role-only SECURITY DEFINER RPCs `integration_students`, `integration_requests`, `integration_summary` (whitelisted fields, validation, pagination 1..500); applied to Neon.
- [x] SQL test `db/tests/11_integration_api.sql` + `scripts/test-sql.sh` → `npm run test:sql` **24/24 PASS**.
- [x] `src/lib/db/client.ts` `withServiceRoleContext`; `src/lib/integration/{keys,rate-limit,validation,http}.ts`; routes `src/app/api/v1/integration/{health,students,requests,summary}/route.ts`; `/api/health` uses `hasIntegrationKeys()`.
- [x] Unit tests `src/lib/integration/__tests__/integration.test.ts` 9/9; full `npx vitest run` **131/131 PASS** (10 files).
- [x] Committed `b0ec5b8`, pushed to `feature/production-intelligence`; `INTEGRATION_API_KEYS` (`ace=<key>`) set in Vercel production/preview/development (key file `/tmp/opencode/integration-key.txt`, chmod 600, never printed).
- [x] Deployed production (`hostelos-3jgol92ja-...` ready) and verified live 2026-12-29: `/api/health` `backend:"neon" backendReady:true integrationApi:true`; no auth 401 `NOT_AUTHENTICATED`; Bearer health 200 `keyLabel:"ace" apiVersion:1`; `x-api-key` students?limit=2 200 `total:130` first `23CIVIL153`; requests?state=pending 200 `total:6`; summary 200 (ACE, 130 students, 4 hostels, 80 requests, 3 overdue); limit=0 422 `VALIDATION`; wrong key 401.
- [x] Docs synced: API_DOCUMENTATION §9, DATABASE_SCHEMA §8, AUTHORIZATION_MATRIX §8, DECISIONS D-024, FEATURE_REGISTRY F-065, DEPLOYMENT_GUIDE, README, `.env.example`, PROJECT_STATUS, SESSION_HANDOFF, RELEASE_NOTES, KNOWN_ISSUES.

## Done — v2 production deploy + live verification (2026-12-29)
- [x] Deployed v2 snapshot to Vercel production → https://hostelos-kappa.vercel.app (commit `70c8a1b` on `feature/production-intelligence`).
- [x] Live `/api/health` → `backend:"neon"`, `backendReady:true`, version 0.2.0; live `/report` `/feedback` `/updates` `/owner/issues` `/owner/updates` all 200.
- [x] Live v2 API E2E on Neon: anon suggestion 201 (`HOS-DA5C8E7C`), anon feedback 201 (`HOS-76ADBC31`), owner `GET /api/issues?kind=feedback` 200 only feedback, owner draft update 201 with linked report + `publishedAt:null`, public `/api/updates` count 0 (draft hidden), owner publish 200 with `publishedAt`, public list includes published update, owner DELETE 200; temp rows cleaned from Neon.
- [x] Live smoke `node scripts/smoke.mjs https://hostelos-kappa.vercel.app` → **34/34 PASS** (backend ready, all public v2 pages, owner pages incl. `/owner/issues` + `/owner/updates`, monitor, full request lifecycle, no page/console errors).
- [x] Final local gates: `npm run lint` clean, `npx tsc --noEmit` clean, `npx vitest run` **122/122 PASS**; `npm run test:sql` 22/22 PASS.

## Done — Neon live backend + issue triage + v1 production deploy (2026-12-28/29)
- [x] Neon Postgres wired as live backend: pg Pool (`src/lib/db/client.ts`), own scrypt auth + `hostelos_session` cookie, `/api/auth/login|logout`, `/api/state`, `/api/command`; RLS + SECURITY DEFINER RPCs (`db/migrations/0001..0010`).
- [x] Live issue reporting: anyone (anon or signed in) submits via `/report` → `POST /api/issues` → `submit_issue_report`; owner inbox `/owner/issues` → `GET/PATCH /api/issues` triage with status + note + audit (`issue_report.update`); GitHub Issues link.
- [x] Profile photo upload (all roles, `0009_profile_avatar.sql`), monitor role read-only (`0008_monitor_role.sql`), repeat-exit + home-visit intelligence.
- [x] v1 live deploy to https://hostelos-kappa.vercel.app with `NEXT_PUBLIC_DATA_BACKEND=neon`; live E2E verified login, anon issue submit, owner list, triage 200.
- [x] Base commit `cae149d` on `feature/production-intelligence`.

## Done — v2 feedback/suggestions + website updates (2026-12-29)
- [x] Migration `0011_feedback_updates.sql`: `issue_reports.kind` (`issue|suggestion|feedback`) + expanded categories with kind validation; 8-arg `submit_issue_report`; 2-arg `owner_list_issue_reports(p_status,p_kind)`; `site_updates` table + `list_published_site_updates`, `owner_list_site_updates`, `owner_save_site_update`, `owner_delete_site_update` (audited `site_update.save|delete`).
- [x] Applied 0011 to Neon (`schema_migrations` row present; new RPC signatures confirmed via `pg_proc`).
- [x] SQL test `db/tests/10_feedback_updates.sql` + `09_issue_reports.sql` signature sync + `scripts/test-sql.sh` → `npm run test:sql` **22/22 PASS**.
- [x] Shared types/validation/demo store/API: `src/lib/issues/{types,validation,demo-store}.ts`, `/api/issues` (kind-aware, 2-arg list), `/api/updates` (public GET, owner `scope=owner` GET, POST, DELETE); vitest `src/lib/issues/__tests__/issues.test.ts` 11/11; full `npx vitest run` **122/122 PASS**.
- [x] UI: unified `/report` form with kind selector (`kind-issue/suggestion/feedback`) and kind-specific categories; new public `/feedback` page; new public `/updates` "Website updates / What's new" page (`updates-list.tsx`); owner `/owner/updates` manager (draft/publish, kind, linked report, edit/delete) + nav entry (Megaphone); owner `/owner/issues` kind filter + kind badges + link to updates.
- [x] Entry points: landing footer (`/feedback`, `/updates`), login links, user menu links; i18n en/te/hi keys for all feedback/update UI + `nav.updates`.
- [x] Error boundaries `src/app/error.tsx` + `src/app/global-error.tsx` with prefilled report link.
- [x] `npx tsc --noEmit` clean, `npm run lint` clean, `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS.
- [x] Local prod server (`NEXT_PUBLIC_DATA_BACKEND=neon PORT=3100`) API verification: anon suggestion 201, mismatched category 422 VALIDATION, signed-in feedback 201 with reporter profile, owner kind-filtered list 200, anon update save 401, owner draft/publish 201/200 with `publishedAt` + linked `issueReference`, public list hides drafts/shows published, student owner-scope 403, owner delete 200; temp rows cleaned from Neon.
- [x] Local smoke `node scripts/smoke.mjs http://localhost:3100` → **34/34 PASS**.
- [x] Docs synced (PROJECT_STATUS, SESSION_HANDOFF, RELEASE_NOTES, KNOWN_ISSUES, DECISIONS D-022/D-023, FEATURE_REGISTRY, API_DOCUMENTATION, README).

## Done — earlier phases (history)
- [x] Phase 0 docs (23 docs + AGENTS.md) — committed on `develop`/`main`
- [x] Domain phase 2/3: geofence, emergency lifecycle, expanded reasons, settings, responsibilities, date ranges, owner intelligence, range analytics, 9 report kinds, PDF; commits `fc28263`, `37b9fc8`, `671ae93`.
- [x] SQL backend phase 2/3: migrations 0001–0011, SQL tests 01–10; verified via Docker Postgres 17.
- [x] Full UI (Owner console, Warden Easy + Advanced, Student app), providers/hooks/UI primitives, i18n en/te/hi.
- [x] Vercel production deployment live — project `chavansrikars-projects/hostelos`, URL https://hostelos-kappa.vercel.app.

## Blockers
- Real email/SMS/push credentials absent → documented seams / no-op adapters.
- `NEON_AUTH_*` env values are placeholders ("provisioning") and unused (own auth).
- Live Neon DB currently holds the fictional ACE showcase seed/demo accounts; real onboarding tooling/privacy approval pending before real student data.

## Files changed (0.2.0-hardening)
- `playwright.config.ts`, `tests/e2e/{helpers,public-feedback.spec,owner-updates.spec,owner-issues.spec,authz.spec,responsive.spec,accessibility.spec}.ts`
- `.github/workflows/ci.yml`, `scripts/load-test.mjs`, `package.json`, `README.md`
- `src/components/shared/{notification-bell,report-form,updates-list,user-menu}.tsx`, `src/app/owner/{page.tsx,issues/page.tsx}`
- `docs/{PROJECT_STATUS,SESSION_HANDOFF,KNOWN_ISSUES,FEATURE_REGISTRY,DECISIONS,RELEASE_NOTES,DEPLOYMENT_GUIDE}.md`, `TASKS.md`, `AGENTS.md` (Next.js auto-generated agent rules block)

## Files changed (v2)
- `db/migrations/0011_feedback_updates.sql`, `db/tests/{09_issue_reports,10_feedback_updates}.sql`, `scripts/test-sql.sh`, `scripts/smoke.mjs`
- `src/lib/issues/{types,validation,demo-store}.ts`, `src/lib/issues/__tests__/issues.test.ts`, `src/app/api/issues/route.ts`, `src/app/api/updates/route.ts`
- `src/components/shared/{report-form,updates-list,user-menu,shell}.tsx`, `src/app/{feedback,updates,owner/updates,owner/issues,login,page}.tsx` (+ new pages), `src/app/{error,global-error}.tsx`, `src/i18n/{en,te,hi}.ts`
- Docs + `TASKS.md`
