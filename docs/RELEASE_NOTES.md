# HOSTELOS — Release Notes

## 0.2.0-ace — 2026-12-30 (ACE campus portal: theme, patterns/watchtower, assistant monitor, unified modules)

**Focus:** make HOSTELOS feel like ACE Engineering College's own portal and add the three requested capabilities — privacy-preserving productive-time/watchtower intelligence, an assistant monitor (semi-admin) who can set up hostels/wardens/staff, and one unified Canteen / Print-Xerox / Management experience for every role — plus an optional clear-correction field on reporting.

### Added
- **Optional clear-correction field** on `/report` and `/feedback` (≤2000 chars): shown in the owner inbox `/owner/issues`, stored in `issue_reports.correction` (migration `0013_correction_field.sql`, 9-arg `submit_issue_report`), demo + Neon + en/te/hi.
- **ACE campus theme & real details:** ACE blue `#0a47a9`, orange `#f06135`, white/cream surfaces, charcoal bars, gold strip `#e09900`; default **light** with persisted night mode (`data-theme`, `hostelos.theme.v1`, `hostelos:theme` event, inline head bootstrap). Real campus details: ACE Engineering College, Ankushapur, Ghatkesar Mandal, Medchal District, Telangana – 501301; `admissions@aceec.ac.in`; `+91 8712225044`; Mon–Sat 09:30–16:30; autonomous, founded 2007 by Prof. Y.V. Gopala Krishna Murthy; 10-acre campus; 5,130 students; official link `https://www.aceec.ac.in/`. New `AceCampusSection` + notice strip + `ThemeToggle`/`ThemeProvider`.
- **Productive-time patterns + watchtower:** pure domain module `src/lib/domain/patterns.ts` (aggregate completed-trip minutes in academic hours 08:00–18:00 local; hourly/weekday/reason/peak-2h/trend aggregates; localized insights) and per-active-hostel watchtower digest (aggregate counts only, sorted critical → attention → steady, factual `watchtower.alert.*` messages). Shared `src/components/shared/operations-intel.tsx` rendered on `/owner`, `/monitor`, and `/modules/management`. No student names, rankings, surveillance, accusations or punitive scores.
- **Assistant monitor (semi-admin):** `isManager`/`private.is_hostel_manager()` (owner + monitor) can create multiple named hostels, generate/assign wardens, and generate/add/update/assign staff; owner-only remains monitor create/toggle, student management, settings and correction review. New `staff_members` table + `manager_*`/`admin_create_monitor`/`admin_set_monitor_status` RPCs, RLS and audit (migration `0014_assistant_monitor.sql`); commands add `admin.createMonitor`, `admin.setMonitorStatus`, `admin.createStaff`, `admin.generateStaff`, `admin.updateStaff`, `admin.assignStaff`, `admin.generateWardens`.
- **Unified modules:** `/modules` hub + `/modules/canteen` (menu, cart, pre-order, live/counter queue, menu editor), `/modules/print` (live price estimate, job submit, queue), `/modules/management` (watchtower/patterns, monitors owner-only, hostels with wardens/staff). Migrations `0015_modules.sql`: `canteen_menu_items` (12 default items), `canteen_orders` (`CQ-1001…`), `print_jobs` (`PR-1001…`), sequences, RLS and `canteen_*`/`print_*` RPCs; server-side pricing/totals; any active user orders/prints, managers advance/cancel, owner/manager cancel own; audited. New `ModulesMemberShell` tabs for student/warden plus `home-modules` and `warden-modules` shortcuts.
- **i18n:** 290 new keys per language (1846 total in `en`/`te`/`hi`) for modules, management, canteen, print, watchtower, patterns, staff roles and audit actions; 360px mobile shell fix for module tabs.
- **Tests:** `src/lib/domain/__tests__/{patterns,modules}.test.ts`, `src/lib/data/__tests__/modules-commands.test.ts`, SQL `12_correction_field.sql`/`13_assistant_monitor.sql`/`14_modules.sql`, Playwright `tests/e2e/{modules,theme}.spec.ts` (9 + theme tests).

### Fixed
- Module member shell header no longer overflows at 360px: logo and sync indicator are hidden below `sm`, control cluster is right-aligned (`ms-auto`); DemoPill, ThemeToggle, LanguagePill and UserMenu stay visible.
- Staff activate/deactivate button accessible name includes visible label (`"<Activate|Deactivate> — <name>"`) fixing axe `label-content-name-mismatch`.
- Canteen/print status handlers narrowed to advance/cancel status unions (type-safe RPC arguments).

### Verification (local, 2026-12-30)
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **185/185 PASS** (14 files) · `npm run test:sql` **30/30 PASS** · `npx playwright test` **38/38 PASS** (1.8 min) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` with DB env blanked **PASS**.
- Live Neon migrations `0013`, `0014`, `0015` applied via `scripts/db-migrate.sh`; `schema_migrations` rows + 12 default menu items + all new RPCs verified.
- **Deployed live 2026-12-30** (commit `f963af5`, deployment `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ` / `hostelos-bpg4h9so6-chavansrikars-projects.vercel.app`, aliased to https://hostelos-kappa.vercel.app): `/api/health` 200 `version:"0.2.0" backend:"neon" backendReady:true integrationApi:true`; `scripts/smoke.mjs` **39/39 PASS** (owner/monitor module routes + watchtower/patterns + student/warden lifecycle); migrations `0013–0015` already applied to Neon.

---

## 0.2.0-i18n — 2026-12-29 (complete Telugu/Hindi localization & Indic typography)

**Focus:** fix incomplete and misaligned Telugu/Hindi translations across all roles, reports, domain-generated copy and forms while preserving English defaults, routes, testids and high-contrast/accessibility behavior.

### Added
- **Full dictionary coverage:** `en`/`te`/`hi` each have **1556 keys**; removed the owner/report/correction English exemption. Only brand/proper strings remain identical (`app.name`, `landing.nodeCode`, `landing.nexusBrand`, `landing.heroLanguages`, `landing.previewNodeId`).
- **Domain localization API:** `hasTranslationKey`, `roleLabel`, `auditActionLabel`, `auditEntityLabel`, `reasonLabel`, `hostelTypeLabel`, `distributionLabel`; localized `formatDuration`, date/range spans & labels, `formatDelta`, `getTrendSeries`, `computeAlerts`, `buildOwnerIntelligence`, `buildGenericReport` (incl. CSV/PDF) with English defaults preserved.
- **Localized auth/validation errors:** login maps invalid credentials/locked/inactive/too-many-attempts to dictionary keys; report form field and rate-limit errors are localized; owner issues/updates use localized fallback errors.
- **Indic typography:** Noto Sans Telugu/Devanagari fallbacks in font stacks, `te` body line-height 1.75 / `hi` 1.7, `overflow-wrap: break-word`, `letter-spacing: normal` for Indic text, balanced headings at 1.42, controls 1.55. CSS lives in `src/app/globals.css`.
- **Regression tests:** `src/i18n/__tests__/i18n.test.ts` non-brand coverage + placeholder parity guards; `src/lib/domain/__tests__/localization.test.ts` (7 tests); `tests/e2e/localization.spec.ts` (4 tests: Indic typography/no 360px overflow, Telugu report validation, Hindi login error, Telugu owner analytics at 390px).

### Fixed
- Telugu/Hindi owner console, reports, audit, corrections, dashboard alerts/insights, range filters, student/warden detail labels and shared UI chrome now translate instead of falling back to English.
- Indic matras/conjuncts no longer receive wide/negative Latin letter-spacing; tight line-heights and long words no longer clip/overflow Indic text.
- `Card` base class adds `min-w-0`, fixing Telugu `/owner/analytics` horizontal overflow at 390px caused by grid min-content expansion (charts/tables scroll inside cards).
- `minutesLateLabel` now uses localized `formatDuration`.

### Verification (local, 2026-12-29)
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **145/145 PASS** (11 files) · `npm run test:sql` **24/24 PASS** · Neon-mode `npm run build` without DB env/`.env.local` **PASS** · `npx playwright test` **25/25 PASS** (incl. axe 6/6, responsive 5/5, localization 4/4).
- Visual language audit `/tmp/opencode/lang-audit.mjs`: **49 page/viewport checks** (landing/login/owner/warden/student/monitor in te/hi incl. 390px) → **0 horizontal overflow, 0 page/console errors**; screenshots `/tmp/opencode/shots/`. Screens retained for native review (KI-002).
- **Deployed live 2026-12-29** (commit `2138897`, deployment `dpl_GisVKsjfHoPuFAyY6ERdUf4RYW8u` / `hostelos-ew6p57e46-...`, aliased to https://hostelos-kappa.vercel.app): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; live JS bundle contains the new te/hi strings; `scripts/smoke.mjs` **34/34 PASS**; live Indic audit `/tmp/opencode/lang-audit-live.mjs` **20/20 checks, 0 horizontal overflow, 0 page/console errors** across landing te/hi (1280/820/390/360), login hi (1280/390), owner te overview/analytics/reports/audit (1280 + overview/analytics 390), owner hi (1280/390), warden te + warden2 hi (1280/390); screenshots `/tmp/opencode/shots-live-i18n/`.

---

## 0.2.0-nexus — 2026-12-29 (HOSTELOS // NEXUS visual redesign)

**Direction:** deep-space public/brand surfaces + porcelain-glass operational app with an obsidian navigation rail, gradient actions, command-deck owner overview, and Space Grotesk / JetBrains Mono typography. No route, testid, workflow, API, schema or i18n key was removed.

### Added
- **Deep-space public scope (`.hos-cosmos`)** overriding semantic CSS variables to a dark palette (`#050711` base, indigo/cyan/violet radial glows, fixed grid overlay) — used across `/`, `/login`, `/report`, `/feedback`, `/updates`. Glass `.hos-panel` cards, `.hos-chip` mono pills, gradient `.hos-gradient-text` headlines, `.hos-icon-tile` hero tiles, `.hos-orb*`/`.hos-grid-fade`/`.hos-orbit-ring`/`.hos-pulse-dot` decoration.
- **New typography:** `Space Grotesk` (`--font-display`) for headings, KPI numbers and brand moments; `JetBrains Mono` (`--font-mono`) for uppercase technical eyebrows/chips/references; Inter and Noto Telugu/Devanagari retained.
- **Obsidian app rail** (`.hos-rail`) with inverted logo, active-item gradient pill + cyan indicator bar, `HOSTELOS // NEXUS` footer status; glass `.hos-topbar` with gradient hairline; `.hos-student-backdrop` cosmos stage behind the mobile student frame; gradient `.hos-fab`.
- **Owner “Live operations” command deck** (`.hos-command`): 4 dark `StatCard variant="command"` KPIs (inside/outside/pending/overdue) with tone accent lines, dark Alerts + Quick links panels (`.hos-cmd-panel`, `.hos-cmd-alert`, `.hos-cmd-link`), followed by 11 porcelain `variant="compact"` KPI cards, hostel activity, recent audit and historical range analysis.
- **Tone-driven cards:** `.hos-stat` porcelain accent/glow, `.hos-easy-tile` warden Easy Mode tiles (`data-tone` brand/success/info/danger/violet), `.hos-student-status` student status/emergency/help cards.
- **i18n:** 5 new landing keys in `en`/`te`/`hi` (`landing.platformEyebrow`, `landing.platformTitle`, `landing.rolesEyebrow`, `landing.ctaBandTitle`, `landing.ctaBandBody`); Telugu/Hindi remain drafts under KI-002.
- **Docs:** `docs/DESIGN_SYSTEM.md` rewritten for NEXUS; decision D-026 recorded.

### Changed
- Landing `/` rebuilt as a cinematic cosmos page with telemetry chips, role grid, platform story and CTA band; login `/login` as split cosmos auth + 7 role-coloured demo account cards; report/feedback/updates restyled inside `.hos-cosmos` (dark inputs/selects, glass success panel, timeline update cards).
- UI primitives refreshed: gradient `.hos-btn-primary`, display titles + hover `shadow-pop` cards, updated form/table/tabs styling, `StatCard` variants `default | compact | command`, gradient logo mark with theme-aware accent.
- NEXUS token palette: indigo brand `#4338ca`, cool porcelain canvas `--background: #f3f5fb`, deep navy ink `#0b1020`.

### Fixed
- Invalid `to-orange-550` Tailwind class on landing corrected to `to-orange-500`.
- Narrow-grid KPI robustness: monitor grid `grid-cols-2 md:grid-cols-3 xl:grid-cols-4`; warden overview and hostel detail `grid-cols-2 sm:grid-cols-3 xl:grid-cols-5`; owner historical breakdown `grid-cols-2 xl:grid-cols-4`.
- `.hos-panel` no longer sets `position: relative` (it overrode Tailwind `absolute` on landing floating telemetry chips).

### Accessibility & high contrast
- `html[data-high-contrast="true"]` resets `.hos-cosmos`, `.hos-panel`, `.hos-chip`, `.hos-command`, `.hos-cmd-*`, `.hos-command-tile`, `.hos-easy-tile`, `.hos-stat`, `.hos-fab`, `.hos-icon-tile`, `.hos-student-backdrop` and `.hos-gradient-text` to opaque white/black tokens, hides `.hos-decor` and glow pseudo-elements; `.hos-rail` stays dark with explicit light hex text and yellow focus ring. Reduced-motion overrides continue to disable all animations/transitions.

### Verification (local, 2026-12-29)
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **131/131** · `npx playwright test` **21/21** (axe WCAG 2.1 A/AA 6/6, responsive 360/390/820/1280 5/5) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` without DB env/`.env.local` **PASS** · `npm run test:sql` **24/24**.
- Visual QA: 19 desktop/mobile/tablet screenshots (`/tmp/opencode/shots-after/`); landing overflow 0 at 1440/820/390; high-contrast pass (`/tmp/opencode/high-contrast-check.mjs`) `data-high-contrast="true"`, 0 overflow and 0 page errors on `/owner/issues`, `/owner`, `/updates`, `/report`, `/`, screenshots `/tmp/opencode/shots-hc/`.
- **Deployed live 2026-12-29** (commit `741df79`, deployment `hostelos-nvefa0da3-...` / `dpl_2fajg8EnEBPBnD6CgYmBsRZqtztf`, aliased to https://hostelos-kappa.vercel.app): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; smoke **34/34 PASS**; live UI check **13 pages overflow 0** with 0 page/console errors (public 360px; owner 1440/390 including command deck 1 + 11 compact KPIs, `/owner/issues`, `/owner/updates`; warden 820/360; student 360); integration API no auth 401, Bearer health 200 `keyLabel:"ace"`, summary 200 (130 students, 4 hostels, 82 requests, 8 overdue); live screenshots `/tmp/opencode/shots-live/`.

---

## 0.2.0-hardening — 2026-12-29 (E2E/axe test suite, CI, load test, accessibility & responsive hardening)

**Live:** https://hostelos-kappa.vercel.app (Vercel production; Neon backend; `INTEGRATION_API_KEYS` active).

### Added
- **Playwright E2E suite (`tests/e2e/`, `playwright.config.ts`)** — 21 tests in demo mode on `127.0.0.1:3101` (no DB writes): public feedback/suggestions intake (3), owner website updates draft→publish→edit→delete with linked report (2), owner triage kind filters + dialog persistence (1), route guards for anonymous/student/monitor/owner (4), responsive overflow matrix at 360/390/820/1280px (5), axe WCAG 2.1 A/AA gate with zero serious/critical violations on public and owner pages (6). Config falls back to a cached Chromium executable; `E2E_BASE_URL` targets an existing server.
- **GitHub Actions CI (`.github/workflows/ci.yml`)** — `quality` (Node 22, npm ci, lint, typecheck, vitest, Neon-mode build without DB env), `sql` (postgres:17-alpine service, `TEST_DATABASE_URL`, all migrations `0001..0012` + SQL tests 24/24), `e2e` (Playwright Chromium install, 1 worker, 1 retry, artifact upload on failure).
- **Load test CLI (`scripts/load-test.mjs`, `npm run test:load`)** — dependency-free concurrent HTTP load test with p50/p95/p99 latency, status histogram, error rate and configurable thresholds (`LOAD_PATH`, `LOAD_CONCURRENCY`, `LOAD_DURATION_SECONDS`, `LOAD_API_KEY`).

### Fixed
- Public report/feedback/updates headers now wrap at 360px (no horizontal overflow).
- Owner overview insight cards use `min-w-0` so wide comparison tables scroll inside the card instead of overflowing at 390px.
- Notification bell and user menu accessible names now include visible text (WCAG 2.5.3 label-in-name) — bell uses an `sr-only` unread label with the visible badge `aria-hidden`; user menu exposes name via `sr-only` text; axe 6/6.
- Owner issue triage dialog closes after a successful save.

### Verification
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **131/131** · `npm run test:sql` **24/24** · Neon-mode production build without DB env **PASS** · `npx playwright test` **21/21** · `npm run test:load` **PASS** (local `/api/health`, concurrency 5, 2s, warm run 33 requests, 0 errors, p50 295.8ms, p95 498.4ms).
- GitHub Actions run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873) on commit `2eb2aa8` — **all green**: quality 1m06s, SQL 27s, E2E 3m43s (only a Node 20 actions deprecation annotation).
- **Deployed live 2026-12-29** (commit `2eb2aa8`, deployment `hostelos-51y3eycha-...`): `GET /api/health` 200 `backend:"neon"`, `backendReady:true`, `integrationApi:true`; `scripts/smoke.mjs` **34/34 PASS**; live UI overflow check **8/8** (public `/`, `/login`, `/report`, `/feedback`, `/updates` at 360px; owner `/owner`, `/owner/issues`, `/owner/updates` at 390px — `scrollWidth === clientWidth`); integration API health/summary 200 (130 students, 4 hostels, 80 requests, 3 overdue), no auth 401, `limit=0` 422 `VALIDATION`.

### Known limitations at this release
- Integration API rate limit is in-memory per warm server instance; API keys rotate via env + redeploy.
- Playwright E2E runs in demo mode (localStorage); Neon/RPC paths are covered by SQL tests, live smoke and live integration API checks.
- Telugu/Hindi translations are engineering drafts pending native review; real email/SMS/push credentials absent.

---

## 0.2.0 — 2026-12-29 (Neon live backend, issue reporting, feedback & website updates)

**Live:** https://hostelos-kappa.vercel.app (Vercel production; `NEXT_PUBLIC_DATA_BACKEND=neon`).

### Added
- **Neon Postgres live backend** with own auth (scrypt password hashing, `hostelos_session` cookie, lockout) and pg Pool (`withServiceDb` / `withUserContext` / `withSessionContext`). Migrations `0001..0011` applied to Neon; RLS enabled and RPC-only access.
- **Live issue reporting:** anyone (anonymous or signed in) can report bugs/errors/data/access/performance issues from `/report`; owner-only inbox `/owner/issues` with status (`open/triaged/resolved/closed`) + resolution note; triage audited (`issue_report.update`); public GitHub Issues link (`https://github.com/chavansrikar/hostelos/issues`).
- **Suggestions & feedback (v2):** unified report form supports kinds `issue | suggestion | feedback` with kind-specific categories; public `/feedback` page; owner inbox kind filter + kind badges; `issue_reports.kind` + 8-arg `submit_issue_report` + 2-arg `owner_list_issue_reports`.
- **Website updates / What's new (v2):** owner `/owner/updates` manager (draft/published, kind `fix|improvement|new`, optional linked report, publish/unpublish, edit, delete; audited `site_update.save` / `site_update.delete`) publishing to public `/updates`; new `site_updates` table + RPCs.
- **Profile photo upload** for all roles (`0009_profile_avatar.sql`); **Monitor (semi-admin) role** read-only across hostels except own profile photo (`0008_monitor_role.sql`); repeat-exit + home-visit intelligence.
- **Error boundaries:** `src/app/error.tsx` and `src/app/global-error.tsx` with retry + prefilled report link.
- **Read-only Integration API:** `/api/v1/integration/{health,students,requests,summary}` for ERP/SIS clients. API-key auth from server-only `INTEGRATION_API_KEYS` (`Authorization: Bearer` or `x-api-key`, SHA-256 constant-time compare, min 16 chars, 120 req/min per key label); errors `401 NOT_AUTHENTICATED`, `503 INTEGRATION_DISABLED` / `SERVICE_UNAVAILABLE`, `422 VALIDATION`, `429 RATE_LIMITED`. Backed by service-role-only SECURITY DEFINER RPCs in migration `0012_integration_api.sql` (`integration_students`, `integration_requests`, `integration_summary`) run via `withServiceRoleContext`. `/api/health` reports `integrationApi`.
- **API endpoints:** `/api/issues` (GET/POST/PATCH), `/api/updates` (GET public/owner, POST owner, DELETE owner), `/api/v1/integration/*` (GET), `/api/auth/login`, `/api/auth/logout`, `/api/state`, `/api/command`, `/api/health`.
- SQL tests extended to migration `0012` + `10_feedback_updates.sql` + `11_integration_api.sql` (**24/24 PASS**); unit tests **131/131 PASS** (10 files); smoke script extended for `/report`, `/feedback`, `/updates`, `/owner/issues`, `/owner/updates` (**34/34 PASS** local).

### Known limitations at this release
- Playwright E2E/axe suite, load test and GitHub Actions CI are still pending. Integration API rate limit is per warm server instance (in-memory).
- Neon latency on remote queries; real email/SMS/push credentials absent (no-op seams).
- Telugu/Hindi translations are engineering drafts pending native review.

---

## 0.1.0 — 2026-12-28 (first live deployment, demo backend)

**Live:** https://hostelos-kappa.vercel.app (Vercel production; `DEMO DATA` backend).

### Added
- Phase 0 blueprint: full documentation set (`docs/`), `AGENTS.md`, `.env.example`, `.gitignore`.
- Complete Next.js 16 web app with three role experiences on one codebase:
  - **Owner console** — overview KPIs + alerts, hostels (+ detail buildings/floors/rooms), students (+ detail, room assignment), wardens (assignments, training, deactivate, reset), read-only movement monitoring, analytics (Recharts with accessible table alternatives), reports (daily/weekly/monthly, CSV, print), correction review (audited overlay), audit log + sign-in history, institution/policy/holiday/announcement settings.
  - **Warden** — Easy Mode default (four large actions, no tables, big targets, voice guidance + audio feedback, tutorials, read-aloud) and Advanced Mode (tables, filters, detail, reports, notifications); deterministic voice assistant with interpretation + explicit confirmation; en/te/hi.
  - **Student mobile app** — submit request with reason categories, quick return presets, voice-to-text, optional camera evidence (no face recognition), drafts, clarification resubmit, tracking, cancel, return confirmation, correction requests, history, notifications, emergency report, help.
- Domain layer: canonical workflow state machine, RBAC policies, zod validation, timezone helpers (UTC storage, Asia/Kolkata display), analytics, reports, CSV; 78 vitest unit tests.
- Demo backend: deterministic relative-to-now seed, localStorage persistence, full command reducer (requests, movements, corrections, emergency, admin), audit + append-only movement events.
- Supabase SQL backend: schema, security-definer RPCs, deny-by-default RLS, append-only triggers, concurrency/version guards; SQL test suite (`npm run test:sql` 10/10 on Postgres 17 Docker).
- `/api/health`, PWA manifest, `scripts/smoke.mjs` lifecycle smoke (30/30 PASS on live URL).

### Known limitations at this release
- Live Vercel deployment uses the **demo** backend: data stays in each visitor's browser (`localStorage`) and is labelled `DEMO DATA`. Multi-user production persistence requires the Supabase adapter (F-056) and a hosted Supabase project.
- Telugu/Hindi translations are engineering drafts pending native review.
- Playwright E2E suite, axe checks and GitHub Actions CI are pending; `scripts/smoke.mjs` is the current automated browser verification.
