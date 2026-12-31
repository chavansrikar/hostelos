# HOSTELOS — Architecture & Product Decisions (ADR log)

Each entry: decision · reason · alternatives considered · consequences ·
date · status. Future models must read this before changing architecture.

---

### D-001 — One Next.js App Router application with role route groups
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** All three experiences live in one Next.js 16 app under route
  groups: landing/login, `/owner/*`, `/warden/*`, `/student/*`. Shared domain,
  design system, i18n and data adapters.
- **Reason:** One deploy target (Vercel), one domain model, no duplicated auth
  or schema logic; role layouts enforce different UX shells.
- **Alternatives:** Separate apps per role (3 deploys, shared package
  overhead); single dashboard with role toggles (worse UX isolation).
- **Consequences:** Must keep route-group bundles lean (charts only in owner
  routes); guards are UX-only, real security in backend.

### D-002 — Explicit swappable data backend: `demo` (default) vs `supabase`
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `NEXT_PUBLIC_DATA_BACKEND=demo` uses a deterministic seed +
  pure command reducers + localStorage store, with a persistent `DEMO DATA`
  banner. `supabase` mode uses Supabase Auth, RLS-scoped selects and RPCs.
- **Reason:** Allows a complete, testable Phase 1 prototype without hosted
  credentials while the production backend contract (SQL) is built and
  verified independently; adapter swap does not touch UI.
- **Alternatives:** Fake API route handlers mimicking REST (extra layer, still
  fake); in-memory only (loses state on reload, poor demo).
- **Consequences:** Demo authorization is client-side only (documented);
  demo data must never be presented as live; seed version bumps reset state.

### D-003 — Workflow writes only through security-definer RPCs + RLS
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `authenticated` role has SELECT-only access to workflow
  tables. Every mutation is a `security definer` PostgreSQL function in
  `public` with `set search_path = ''`, explicit actor/hostel/state/version
  checks, and transactional audit + event + notification inserts. RLS is
  deny-by-default on every table.
- **Reason:** Single enforcement point, immune to client tampering, enables
  atomic multi-table state changes and consistent error codes.
- **Alternatives:** Direct table writes with RLS only (cannot enforce
  transition logic or multi-table invariants atomically); Next.js API routes
  with service-role key (more moving parts, secret handling risk).
- **Consequences:** New workflow actions require SQL functions + adapter
  mapping; SQL tests are mandatory; RPC errors map to UI codes.

### D-004 — One canonical state machine, mirrored in TypeScript and SQL
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** States `DRAFT, PENDING, NEEDS_CLARIFICATION, APPROVED,
  REJECTED, CANCELLED, EXIT_VERIFIED, RETURN_PENDING, RETURNED, OVERDUE`.
  Physical departure (`EXIT_VERIFIED` event) and verified return
  (`RETURN_VERIFIED` event) are separate actions from approval and student
  return confirmation. Direct warden return verification from
  `EXIT_VERIFIED`/`OVERDUE` is allowed (student may not have a phone).
- **Reason:** Matches real gate operations; approval ≠ exit; prevents false
  "returned" records.
- **Alternatives:** Single "approved = left" flag (unsafe); forbidding direct
  verification (unworkable for students without phones).
- **Consequences:** Two implementation points (TS `workflow.ts`,
  SQL RPCs) — exhaustive tests on both; doc table is canonical.

### D-005 — Warden Easy Mode is the default and a separate layout, not a skin
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Wardens land on `/warden` Easy Mode (4 giant actions, no
  sidebar, base 18px text, ≥64px targets). Advanced mode is an opt-in
  alternative layout under `/warden/overview` etc., switched in settings.
- **Reason:** Target persona has low digital confidence/limited English;
  hiding Easy Mode behind settings would defeat the purpose.
- **Consequences:** Two warden shells; both share data/actions; E2E covers
  both; preferences persist `warden_mode`.

### D-006 — Custom typed i18n dictionary (en/te/hi), no runtime i18n library
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `src/i18n/{en,te,hi}.ts` typed against the English keys,
  `translate(lang, key, vars)` with fallback; persisted language preference.
- **Reason:** Zero runtime dependency, compile-time missing-key detection
  between locales, trivially testable completeness, works in client
  components/providers.
- **Alternatives:** next-intl / i18next (URL routing/plurals not needed for a
  role-gated app; extra config).
- **Consequences:** Must maintain three files; tests assert key parity;
  translations are engineering drafts requiring institutional review.

### D-007 — Deterministic voice intents; confirm gate; no LLM in privileged paths
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Voice assistant parses en/te/hi phrases with a rule-based
  parser returning typed intents; UI displays "I understood: …". Mutation
  intents only navigate/open a confirmation sheet requiring a tap. Speech
  recognition/synthesis use Web Speech API with graceful fallbacks.
- **Reason:** Safety, predictability, privacy, offline-capable, testable.
- **Alternatives:** LLM function-calling (non-deterministic, privacy risk,
  cannot execute DB ops anyway); server STT (cost/complexity; deferred).
- **Consequences:** Vocabulary limited; suggestion chips and typed input
  cover unknown phrases; Phase 3 can add optional server STT behind an adapter.

### D-008 — Tailwind CSS v4 CSS-first tokens + Radix primitives (shadcn-style)
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Tailwind v4 via `@tailwindcss/postcss`, semantic tokens as CSS
  variables in `globals.css` with `@theme inline`, data-attribute themes for
  large text, high contrast and reduced motion. UI primitives in
  `src/components/ui` built with Radix (Dialog, Tabs, Switch, Slot) and
  `class-variance-authority`.
- **Reason:** Accessible primitives without heavy UI kits; consistent tokens
  across three experiences; no tailwind.config.js.
- **Alternatives:** shadcn CLI (network-dependent generation, still same
  primitives); MUI/Chakra (heavier, opinionated visual language).
- **Consequences:** We own small primitive code; must keep focus management
  and ARIA right (covered by axe/keyboard E2E).

### D-009 — Demo seed is relative to "now" and deterministic per version
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `generateDemoDb(now)` uses a mulberry32 PRNG with fixed seed
  and offsets from `now` so dashboards always show today's activity, pending
  requests, outside/overdue students. `DEMO_DB_VERSION` guards localStorage
  shape changes.
- **Reason:** Static dated fixtures look dead within days and break demos;
  randomness breaks tests.
- **Consequences:** E2E asserts deltas/relationships, not absolute counts or
  dates; unit tests pass fixed `now`.

### D-010 — Timezone: store UTC, display institution timezone (default Asia/Kolkata)
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** All timestamps ISO-8601 UTC / `timestamptz`. Date+time inputs
  are interpreted in `institutions.timezone`; helpers convert using
  `Intl.DateTimeFormat` offset math (no date library).
- **Reason:** Correct DST-safe conversion without dependency; institution
  configuration rather than hard-coded IST.
- **Consequences:** "Today" KPIs and date filters computed with timezone-aware
  boundaries; unit tests cover boundary cases.

### D-011 — Demo photo evidence stays in memory; no upload
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Camera capture uses `getUserMedia` only after an explicit tap;
  preview/retake/remove; demo stores only `hasPhotoEvidence=true` plus a
  session object URL (not persisted); no face recognition. Production storage
  (private bucket + signed URLs) is Phase 3.
- **Reason:** Privacy by design + no storage infrastructure in demo.
- **Consequences:** Photo lost on reload in demo (documented); production
  upload adapter needed before enabling in prod.

### D-012 — PDF export via print stylesheet, CSV client-side
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Reports export CSV via Blob download and PDF via a print-optimised
  report view (`window.print()`).
- **Reason:** No heavy PDF dependency; browser print-to-PDF is reliable; CSV is
  exact and testable.
- **Consequences:** PDF layout depends on browser print engine (manual check
  M-04); server-side PDF generation is a future option.

### D-013 — SQL verified on Postgres 17 with an auth shim; hosted Supabase pending credentials
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `scripts/test-sql.sh` runs migrations and SQL tests in Docker
  `postgres:17-alpine` with `supabase/tests/00_auth_shim.sql` emulating
  Supabase's `auth` schema, roles and `auth.uid()`. Hosted Supabase wiring is
  documented and switched by env vars.
- **Reason:** No hosted Supabase credentials available in this environment;
  verifying SQL on real Postgres is still meaningful and catches RLS/RPC bugs.
- **Consequences:** Must keep the shim aligned with Supabase semantics
  (`request.jwt.claims`); hosted integration test remains a tracked task.

### D-014 — Free-text explanation is required for every category
- **Date:** 2026-12-28 · **Status:** Provisional (open decision O-01)
- **Decision:** `reasonText` (3–1000 chars) is mandatory regardless of
  category, so wardens always have context; category is structured metadata.
- **Reason:** Warden persona needs a human reason; "Other" is not the only case
  needing explanation.
- **Consequences:** Slightly higher student effort; mitigated by voice input
  and short text; institution can relax via policy later.

### D-015 — Overdue is a factual flag, never a disciplinary score
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `OVERDUE` state + `OVERDUE_FLAGGED` event + `overdueFlaggedAt`
  timestamp only. No risk scoring, no automated accusations, no punitive copy.
- **Reason:** Product principle + privacy-by-design; institutional due process
  stays human.
- **Consequences:** Analytics report late-return counts factually; copy avoids
  judgmental language (verified in E2E text).

### D-016 — Super admin is read-all but excluded from workflow decisions
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Owner cannot approve/reject/verify/cancel requests; corrections
  only via the correction workflow; all admin changes audited.
- **Reason:** Separation of duties, trustworthy event attribution, protects
  wardens and students.
- **Consequences:** Owner sees "no actions available" hints; support scenarios
  use warden accounts or documented admin procedures.

### D-017 — Demo mode stores state in localStorage under versioned key
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `hostelos.demo.db.v1` + `hostelos.demo.session.v1`; store
  created from seed on first load, reset via login page "Reset demo data".
- **Reason:** Persistent demo across reloads/pages; easy reset for testing.
- **Consequences:** Multi-tab sync via `storage` event is optional; E2E clears
  storage before each test.

### D-018 — CI on GitHub Actions + Vercel Git integration
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** `.github/workflows/ci.yml` runs quality (lint/typecheck/unit/
  build), e2e (Playwright) and sql (Postgres 17 service) jobs. Vercel deploys
  previews/production from GitHub. Manual CLI deploy allowed for initial setup.
- **Reason:** Standard, auditable gates; avoids storing deployment tokens when
  Git integration is available.
- **Consequences:** CI runtime ~5–8 min; e2e needs Playwright browsers install.

### D-019 — Public GitHub repository with branch protection on main
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Repository `chavansrikar/hostelos` (public), `main` protected
  (PR + checks, admins may merge hotfixes), `develop` integration branch,
  features merged via `--no-ff` merges.
- **Reason:** Public repo enables free branch protection and portfolio
  visibility; no secrets or real student data are ever committed.
- **Consequences:** Must ensure no demo secrets/PII beyond invented demo
  identities; `.env*` ignored.

### D-020 — Seed identities are fictional; translations flagged for review
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** All demo names/institutions/phone numbers are invented (phone
  numbers use non-real-looking patterns). Telugu/Hindi strings are engineering
  drafts marked for native/institutional review before production.
- **Reason:** Privacy and honesty.
- **Consequences:** Documented in KNOWN_ISSUES; review checklist in
  `ACCESSIBILITY_GUIDELINES.md`.

### D-021 — First production deployment on Vercel uses the demo backend
- **Date:** 2026-12-28 · **Status:** Accepted
- **Decision:** Deploy the Next.js app to Vercel project
  `chavansrikars-projects/hostelos` (production URL
  `https://hostelos-kappa.vercel.app`) with `NEXT_PUBLIC_DATA_BACKEND`
  unset (defaults to `demo`) so the complete product is usable immediately
  with the visible `DEMO DATA` label. `metadataBase` resolves from
  `NEXT_PUBLIC_SITE_URL`, then `VERCEL_PROJECT_PRODUCTION_URL`/`VERCEL_URL`,
  then localhost.
- **Reason:** No hosted Supabase credentials exist in the build environment
  and the Supabase client adapter (F-056) is not written yet; shipping the
  demo backend gives a working, honestly-labelled live product without
  pretending demo data is institutional data.
- **Consequences:** The live URL is a full interactive prototype/demo, not a
  shared multi-user database (KI-004, KI-010). Production mode requires F-056
  plus Supabase env vars (`NEXT_PUBLIC_DATA_BACKEND=supabase`,
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`) configured in
  Vercel. `scripts/smoke.mjs` is the reproducible live verification (30/30).

### D-022 — Neon Postgres + own auth replaces the planned Supabase adapter
- **Date:** 2026-12-29 · **Status:** Accepted
- **Decision:** Use Vercel-provisioned Neon Postgres (`DATABASE_URL` pooled)
  through a server-side `pg` Pool with three access paths: `withServiceDb`
  (public/service RPCs only), `withUserContext` (command RPCs with JWT-like
  claims), and `withSessionContext` (cookie session token → claims). Own auth:
  scrypt password hashes, `hostelos_session` httpOnly cookie (7-day TTL),
  sign-in lockout, and role guards. No direct table privileges for `anon` /
  `authenticated`; all mutations go through SECURITY DEFINER RPCs with RLS
  enabled as a backstop. `NEXT_PUBLIC_DATA_BACKEND=neon` selects Neon; unset
  stays demo/localStorage.
- **Reason:** Vercel provisioned Neon directly; Supabase was never hosted and
  the adapter (F-056) was not written. Server-side pg + own auth avoids
  exposing a public anon key path while preserving the SQL/RLS/RPC design.
- **Consequences:** Supabase adapter is superseded. Database credentials stay
  server-only (never `NEXT_PUBLIC_*`). `net.setDefaultAutoSelectFamilyAttemptTimeout(3000)`
  needed in `src/lib/db/client.ts` for reliable Neon connectivity.

### D-023 — Unified issue/suggestion/feedback kinds + owner-published site updates
- **Date:** 2026-12-29 · **Status:** Accepted
- **Decision:** Extend `issue_reports` with `kind in ('issue','suggestion','feedback')`
  and kind-specific category allow-lists (validated in SQL RPC and zod). Replace
  the 7-arg `submit_issue_report` with an 8-arg function whose `p_kind` defaults
  to `'issue'` (drop the old 7-arg signature so calls with 7 args resolve via
  defaults; update tests' `has_function_privilege` to the 8-arg signature).
  Replace 1-arg `owner_list_issue_reports(p_status)` with 2-arg
  `(p_status default null, p_kind default null)`. Add `public.site_updates`
  (title, body, kind `fix|improvement|new`, status `draft|published`, optional
  linked `issue_id`, `published_at`) with RPCs `list_published_site_updates`
  (public, only published), `owner_list_site_updates`, `owner_save_site_update`
  (sets `published_at` on first publish, clears it on draft), and
  `owner_delete_site_update`, all audited (`site_update.save|delete`). Public
  `/feedback` and `/updates` pages complete the feedback loop; owner manages
  entries from `/owner/updates`.
- **Reason:** User asked for a suggestions & feedback section and a way for
  students/staff to send website improvement input and see what changed.
- **Consequences:** Deleting an old function signature breaks queries that name
  the exact argument list (`has_function_privilege`, `to_regprocedure`) — tests
  were updated accordingly. Existing 7-arg calls, existing issue data, and
  legacy demo localStorage records (normalized to `kind: "issue"`) remain
  compatible.

### D-024 — Integration API uses API keys + service_role RPCs (read-only)
- **Date:** 2026-12-29 · **Status:** Accepted
- **Decision:** Implement `/api/v1/integration/{health,students,requests,summary}`
  as read-only exports. API keys are configured server-side via comma-separated
  `INTEGRATION_API_KEYS` (`label=key` or raw, min 16 chars), sent as
  `Authorization: Bearer` or `x-api-key`, compared in constant time via
  SHA-256 digests, and rate-limited in-memory at 120/min per key label. Handlers
  run inside `withServiceRoleContext` (`set local role service_role`) and call
  three new service-role-only SECURITY DEFINER RPCs in migration
  `0012_integration_api.sql` (`integration_students`, `integration_requests`,
  `integration_summary`). No direct table access is granted to `service_role`;
  all exports use explicit whitelisted fields and bounded pagination (limit
  1..500).
- **Reason:** ERP/SIS integration requirement; keeps key material server-only
  and reuses the RLS/RPC authority model with a separate least-privilege role.
- **Consequences:** Keys are static env values (rotate by updating
  `INTEGRATION_API_KEYS` and redeploying); rate limit is per warm server
  instance, not a distributed quota (documented limitation). When no usable
  keys are configured the API returns `503 INTEGRATION_DISABLED` and
  `/api/health` reports `integrationApi: false`. Demo mode returns `503
  SERVICE_UNAVAILABLE`.

### D-025 — Hermetic demo-mode Playwright E2E + axe gate, CI, dependency-free load test
- **Date:** 2026-12-29 · **Status:** Accepted
- **Decision:** Playwright E2E (`tests/e2e/`, `playwright.config.ts`) runs
  against a demo-mode Next dev server on `127.0.0.1:3101` (localStorage
  backend, no database, one browser context per test) unless `E2E_BASE_URL`
  targets an existing server. Suites cover public feedback/suggestions,
  owner website updates (draft → publish → edit → delete + linked report),
  owner triage (kind filters, triage dialog, persistence), route guards,
  responsive overflow at 360/390/820/1280px, and axe WCAG 2.1 A/AA
  (`wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`) failing the build on any
  `serious` or `critical` violation across public + owner pages. The config
  discovers a cached `chromium-*` executable automatically (local runs) while
  CI installs Playwright Chromium. `.github/workflows/ci.yml` adds `quality`
  (lint, typecheck, unit, Neon-mode build without DB env), `sql`
  (postgres:17-alpine service + `TEST_DATABASE_URL`) and `e2e` jobs.
  `scripts/load-test.mjs` (`npm run test:load`) is a dependency-free HTTP
  load test with latency percentiles and p95/error-rate thresholds.
- **Reason:** Live Neon data must not be mutated by UI tests; hermetic demo
  E2E catches a11y, responsive and workflow regressions in CI without
  credentials, while `scripts/smoke.mjs` + integration API checks cover the
  live deployment.
- **Consequences:** E2E does not exercise Neon/RPCs (SQL tests + live smoke do).
  The axe gate blocks serious/critical violations only; moderate/minor issues
  remain advisory. In CI the demo dev server compiles pages on first hit, so
  the `e2e` job takes a few minutes; 1 worker + 1 retry are used. GitHub
  Actions run 52477054873 on commit `2eb2aa8` confirmed all three jobs green
  (quality 1m06s, SQL 27s, E2E 3m43s; only a Node 20 actions annotation).

### D-026 — HOSTELOS // NEXUS visual language (dual-surface design system)
- **Date:** 2026-12-29 · **Status:** Accepted
- **Decision:** Adopt a dual-surface visual system scoped by CSS class rather than
  per-page overrides. Public/brand surfaces (`/`, `/login`, `/report`, `/feedback`,
  `/updates`) render inside `.hos-cosmos`, which overrides the semantic CSS
  variables to a deep-space palette (`#050711` base, indigo/cyan/violet glows,
  glass `.hos-panel` cards, gradient `.hos-gradient-text` headlines, mono
  `.hos-chip`/`.hos-eyebrow` labels). The authenticated operational app keeps the
  porcelain light token set with a dark obsidian `.hos-rail` sidebar, glass
  `.hos-topbar`, gradient primary buttons (`.hos-btn-primary`), and a dark
  `.hos-command` “Live operations” deck on `/owner` (4 `StatCard variant="command"`
  + `.hos-cmd-panel` alerts/quick links) above 11 porcelain `StatCard
  variant="compact"` KPIs. Typography adds `Space Grotesk` (`--font-display`) for
  headings/KPIs and `JetBrains Mono` (`--font-mono`) for technical labels; Inter
  and Noto Telugu/Devanagari remain for body/translations. All decorations are
  `aria-hidden`, `pointer-events-none`, and disabled under
  `html[data-high-contrast="true"]`, which resets `.hos-cosmos` and command panels
  to white/black tokens; `.hos-rail` intentionally stays dark with explicit light
  text colours and a yellow focus ring. All existing routes, data-testids, flows
  and i18n keys are preserved (5 new `landing.*` keys added in en/te/hi).
- **Reason:** The user asked for a bold, era-appropriate visual redesign with
  strong impact. A scoped variable-override approach delivers that without
  breaking demo/Neon behavior, RLS authority, WCAG AA contrast, Easy Mode
  legibility (≥ 20px text, ≥ 64px targets, no tables), or high-contrast mode.
- **Consequences:** New public surfaces should use `.hos-cosmos` helpers and stay
  dark unless `data-high-contrast` is on; light app surfaces must not use
  `.hos-eyebrow` (light cyan) but explicit `font-mono ... text-brand`. `.hos-panel`
  must not declare `position: relative` (clobbers Tailwind `absolute` on floating
  chips). Any new custom cosmetic class needs an
  `html[data-high-contrast="true"]` reset. The Telugu/Hindi `landing.*` strings are
  engineering drafts under the existing KI-002 native-review item.

### D-027 — Complete Telugu/Hindi localization, domain localization API, Indic typography
- **Date:** 2026-12-29 · **Status:** Accepted
- **Decision:** Remove the Tier 3 English exemption. Every non-brand key
  (1556) exists in `en`, `te` and `hi`; only brand/proper strings may be
  identical across languages (`app.name`, `landing.nodeCode`,
  `landing.nexusBrand`, `landing.heroLanguages`, `landing.previewNodeId`).
  `src/i18n/__tests__/i18n.test.ts` enforces full non-brand coverage and
  placeholder parity. Domain output localizes through helper APIs
  (`hasTranslationKey`, `roleLabel`, `auditActionLabel`, `auditEntityLabel`,
  `reasonLabel`, `hostelTypeLabel`, `distributionLabel`) and optional `lang`/`t`
  parameters on date/duration/range formatting, `formatDelta`,
  `getTrendSeries`, `computeAlerts`, `buildOwnerIntelligence` and
  `buildGenericReport`/CSV while preserving English defaults and signatures.
  Recorded authored content (names, reasons, notes, stored audit summaries,
  notifications) stays as authored; codes map to localized display labels.
  Login/validation errors map to localized dictionary keys instead of raw
  English/server messages. Indic typography adds Noto font-stack fallbacks,
  `html[lang="te"] body` line-height 1.75, `hi` 1.7, `overflow-wrap: break-word`,
  `letter-spacing: normal !important` for Indic text, heading line-height 1.42
  with balanced wrapping, and control line-height 1.55. `Card` gets `min-w-0`
  so tables/charts in CSS grids scroll inside cards instead of widening the
  page at 390px.
- **Reason:** Users reported Telugu/Hindi text incomplete and visually
  misaligned. English owner/report/domain copy, letterspaced uppercase labels
  over Indic matras, tight line-heights and grid min-content expansion made
  translations look broken even where keys existed.
- **Consequences:** Native review is still required before institutional
  production use (KI-002; these remain engineering drafts). Any new card that
  hosts a table/chart in a grid must keep `min-w-0`. English defaults remain
  unchanged for existing unit/E2E contracts. Localized domain and E2E
  localization specs are now regression gates (vitest 145/145, Playwright
  25/25, visual audit 49 page/viewport checks with 0 horizontal overflow and 0
  console/page errors).

### D-028 — Optional clear-correction field on issue/suggestion/feedback reporting
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Add an optional free-text `correction` field (≤2000 chars) to
  the unified `/report` + `/feedback` form (`kind = issue|suggestion|feedback`),
  persisted in `issue_reports.correction` (migration
  `0013_correction_field.sql`), returned to the owner triage inbox
  (`/owner/issues`) and exposed in `POST /api/issues`. `submit_issue_report`
  is replaced by a 9-arg version (old 8-arg dropped, new arg defaulted) so
  existing 7/8-arg named-arg calls remain compatible; `private.issue_report_json`
  returns `correction` in the JSON payload. Demo mode stores it in
  `hostelos.issues.v1`.
- **Reason:** Reporters asked for a clear, optional way to supply the correction
  or clarification they want, without turning the issue tracker into a comment
  thread.
- **Consequences:** Field is optional and absent/empty stays `NULL`; the owner
  inbox and i18n (`issues.correction*`) show it when present. No new permissions
  or notifications.

### D-029 — ACE Engineering College campus theme (default light + persisted night mode)
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Adopt the real ACE Engineering College palette
  (https://www.aceec.ac.in): white/cream surfaces, ACE blue `#0a47a9`, orange
  `#f06135`, charcoal bars/footer, gold strip `#e09900`, with real campus
  details (Ankushapur, Ghatkesar Mandal, Medchal District, Telangana – 501301;
  `admissions@aceec.ac.in`; `+91 8712225044`; Mon–Sat 09:30–16:30; autonomous,
  founded 2007 by Prof. Y.V. Gopala Krishna Murthy; 10-acre campus; 5,130
  students; official link `https://www.aceec.ac.in/`). The default theme is
  **light**; a persisted night-time dark option (`data-theme="dark"` on
  `<html>`, `localStorage` key `hostelos.theme.v1`, custom event
  `hostelos:theme`) is available from the theme toggle. This supersedes D-026's
  dark default for standard surfaces while retaining NEXUS structure (rail,
  command deck, typography, high-contrast resets).
- **Reason:** The portal is for ACE Engineering College and should match its
  public identity; users also asked for a comfortable night mode.
- **Consequences:** All semantic tokens live in `src/app/globals.css` under
  `:root` (ACE light), `html[data-theme="dark"]`, and
  `html[data-high-contrast="true"]`. Theme bootstrap is inline in
  `src/app/layout.tsx` to avoid flash; `ThemeToggle` and `ThemeProvider`
  (in `src/components/shared/theme.tsx`) keep the DOM and storage in sync.
  Existing accessibility/responsive gates remain authoritative.

### D-030 — Aggregate-only productive-time patterns, factual watchtower, and assistant monitor (semi-admin)
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Add two privacy-preserving oversight surfaces backed by pure
  domain logic in `src/lib/domain/patterns.ts`: (1) productive-time patterns
  from aggregate completed-trip minutes inside academic hours (08:00–18:00
  local; hourly/weekday/reason/peak-2h distributions, trend vs prior window,
  localized insights); (2) per-active-hostel watchtower digest sorted
  critical → attention → steady with factual counts only (`watchtower.alert.*`).
  No student names, rankings, surveillance, accusations or punitive scores.
  Extend the `monitor` role into an **assistant monitor (semi-admin)**:
  `isManager` / `private.is_hostel_manager()` cover owner + monitor for hostel
  creation, warden generation/assignment, staff management and Canteen/Print
  operations. Owner-only (`OWNER_ACTIONS` / `require_super_admin()`): creating
  and toggling monitors, student management, settings, correction review.
  Monitor creation/status RPCs are `admin_create_monitor` /
  `admin_set_monitor_status`; manager hostel/warden/staff RPCs are
  `manager_*` with owner-only RPCs unchanged. `Role` values are unchanged;
  `src/lib/ui-helpers.ts` `isManagerRole` mirrors `policies.isManager` for UI
  visibility only.
- **Reason:** Owner/monitor asked for factual, at-a-glance operational patterns
  and watchtower alerts, plus a trustworthy delegate who can run hostel setup
  and daily modules without receiving owner-only governance powers.
- **Consequences:** Monitor console remains scoped to `/monitor` + `/modules`
  (never links `/owner`, `/warden`, `/student`). Aggregate-only guarantee is
  enforced by the domain API shape and asserted in tests/E2E. Staff get a
  dedicated `staff_members` table + RPCs (`admin_create_staff`,
  `admin_generate_staff`, `admin_update_staff`, `admin_assign_staff`, and
  manager equivalents) with audited actions. Generated wardens are created one
  per click with unique placeholder emails
  `warden.<lowercode>.<n>@hostelos.demo` and employee IDs `W-…`/`S-…`.

### D-031 — Unified Canteen, Print/Xerox and Management modules for web/app
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Deliver Canteen, Print/Xerox and Management as one route group
  (`/modules`, `/modules/canteen`, `/modules/print`, `/modules/management`) with
  role-aware shells: owner/monitor use the sidebar shells and member roles
  (student/warden) use `ModulesMemberShell` with module tabs. Any active signed-in
  user can place a canteen order or submit a print job; managers advance status
  strictly along the state machine
  (`placed → preparing → ready → completed`, `submitted → printing → ready →
  collected`) and managers or the owning actor can cancel while non-terminal.
  Prices and totals are computed server-side in RPCs (`canteen_place_order`,
  `print_submit_job`); `hostelId` is derived from the student actor or null;
  every mutation audits. Migrations `0015_modules.sql` add
  `canteen_menu_items` (12 default items), `canteen_orders` (codes `CQ-1001…`)
  and `print_jobs` (codes `PR-1001…`) with RLS (menu readable by active users,
  orders/jobs own-or-manager) and security-definer RPCs. No new notification
  types are introduced. On narrow screens `ModulesMemberShell` hides the logo
  and sync indicator below `sm` and right-aligns the control cluster (`ms-auto`)
  so DemoPill/ThemeToggle/LanguagePill/UserMenu fit at 360px; the staff
  activate/deactivate button's accessible name includes its visible label
  (`"<Activate|Deactivate> — <name>"`) for axe label-content-name-mismatch.
- **Reason:** Users asked for one app that serves canteen pre-orders, print/
  xerox queues and hostel management for all roles rather than separate apps.
- **Consequences:** Demo seed bumps to `DEMO_DB_VERSION = 3`; existing routes
  and testids are preserved and new module testids are additive. Print pricing
  is deterministic (₹/page by colour mode, double-sided ×1 page count, copies
  multiplier) exposed by `src/lib/domain/modules.ts`. Module routes are covered
  by axe + te/hi + 360px E2E checks. Live Neon requires migrations 0014/0015
  before deploying code whose snapshot reads the new tables.

### D-032 — Canonical production URL `hostelos-os.vercel.app`; legacy `hostelos-kappa` redirects
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Use `https://hostelos-os.vercel.app` as the single canonical
  HOSTELOS production origin. Set Vercel env
  `NEXT_PUBLIC_SITE_URL=https://hostelos-os.vercel.app` (production, preview,
  development) so metadata resolves against the clean brand URL, and configure
  the legacy `hostelos-kappa.vercel.app` domain as a Vercel `308` redirect to
  `hostelos-os.vercel.app`. The bare `hostelos.vercel.app` cannot be claimed by
  this project (`409 owned-on-other-team` — an unrelated Spanish-language
  HostelOS PMS owns it).
- **Reason:** Users asked for a clean HOSTELOS URL without the Vercel
  auto-generated `-kappa` suffix.
- **Consequences:** All docs, smoke commands and release evidence point to
  `https://hostelos-os.vercel.app`; old links keep working via the `308`. A
  truly bare `hostelos` hostname (e.g. `hostelos.in` / a custom institutional
  domain) requires owning a custom domain and attaching it to the Vercel
  project.

### D-033 — Group exit requests: one lead, up to five companions, one lifecycle
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Students can include up to five companions (max group size 6
  including the lead) when creating/resubmitting an exit request. Companions
  are existing active students of the same hostel with no other active request
  participation; each companion is stored in `public.exit_request_members`
  (migration `0016_group_exit_requests.sql`: lead seed trigger, 6-member cap
  trigger, RLS helpers `private.is_exit_request_member` /
  `private.can_read_exit_request`, mate search validated server-side). The
  group shares one request lifecycle, one warden decision/verification and one
  audit trail; only the lead (request owner) can edit, cancel, confirm return
  or apply corrections. Companions can read the request and receive
  notifications mirrored to all members by trigger (`notify_request_members` /
  `mirror_request_notification`). RPCs `save_exit_draft_v2`,
  `submit_exit_request_v3`, `resubmit_exit_request_v2` accept `p_member_ids`;
  legacy wrappers (`save_exit_draft`, `submit_exit_request_v2`,
  `resubmit_exit_request`) remain for compatibility. Warden/owner/student UI
  shows group badges and member lists (`GroupMembers`); demo seed bumps to
  `DEMO_DB_VERSION = 4` adding `stu-131` Kiran Kumar and `student4@hostelos.demo`.
- **Reason:** Students asked to request permission for 3–4+ friends from one
  phone; separate requests duplicated warden work and split the physical
  movement record.
- **Consequences:** Companion membership is membership-aware in queries
  (`exit_request_members_view()`); a companion cannot be added to two active
  requests (`DUPLICATE_ACTIVE_REQUEST`/validation), and only the lead mutates.
  `exit_request_members` is select-granted to authenticated under RLS; live
  Neon requires migration `0016` before deploying group UI.

### D-034 — Production hardening: resilient DB access, distributed rate limits, CSP and timeouts
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Harden the live API/DB path in four layers: (1) PostgreSQL
  pool with bounded sizes/timeouts (`max 5`, connect 10s, query 15s, statement
  12s, idle 15s), transient-error classification with exponential-jitter
  retries (`withDbRetry`) and bounded timeouts (`withDbTimeout`), health probe
  with a 2.5s timeout returning `503 degraded`, and `503` + `Retry-After: 2`
  for transient DB failures; (2) distributed fixed-window rate limiting for
  login (IP + email), commands, mate search, issue submit, status lookups,
  follow-ups and screenshot deletion via the private
  `public.api_rate_limit_windows` table + atomic `consume_rate_limit` RPC
  (migration `0017_rate_limits.sql`, service_role only: no direct table
  grants) with a per-instance memory fallback when DB is unavailable
  (`src/lib/rate-limit.ts`); (3) browser/NeonStore resilience: fetch
  AbortController timeouts, bounded retry/backoff, queued-command idle wait,
  online/offline tracking and reconnect refresh (`src/lib/data/neon-store.ts`);
  (4) strict production security headers/CSP in `next.config.ts` (self-only
  connect/script/style with no `unsafe-eval`; HSTS; `nosniff`;
  `X-Frame-Options: DENY`; referrer/permissions/COOP policies; no framework
  banner) and `/sw.js` `no-store` + `Service-Worker-Allowed: /`. The migrate
  script prefers `DATABASE_URL_UNPOOLED` for DDL.
- **Reason:** The app must survive cold Neon connections, transient network
  failures and bursty traffic without crashing or hanging; limits must hold
  across serverless instances, not just one warm process.
- **Consequences:** Rate-limit buckets are hashed (no raw IP/email/session in
  DB keys); the limiter deliberately degrades to in-memory rather than
  blocking all requests if Postgres is unreachable. Integration API keys keep
  their existing per-instance limiter (tracked in KNOWN_ISSUES). New routes
  must consume `consumeRateLimit` and use `withDbRetry`; transient DB errors
  surface as `503` with `Retry-After`.

### D-035 — Issue screenshots with normalized annotations, public status tracking and post-resolution follow-ups
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Extend issue/suggestion/feedback reports with one optional
  annotated screenshot (`imageData` base64 PNG/JPEG/WebP ≤ 1.4M chars,
  `width`/`height` 1..10000, ≤ 40 annotations with normalized 0..1
  coordinates: `arrow`, `pin`, `circle`, `comment` ≤200 chars). Validation is
  shared between zod (`src/lib/issues/validation.ts`) and SQL
  (`private.validate_issue_screenshot`, migration
  `0018_issue_screenshots_followups.sql`); data lives in private
  `issue_report_screenshots` and `issue_report_followups` tables (RLS enabled,
  no direct grants) and is only accessible through SECURITY DEFINER RPCs:
  10-arg `submit_issue_report`, public-safe
  `get_issue_report_status(reference)` (strips reporter identity, contact,
  user agent, diagnostics, page URL, internal ids), `add_issue_followup`
  (allowed only when status is `resolved`/`closed`; kinds `feedback` or
  `suggestion`, body 3..1200 chars; identity snapshot captured when signed
  in), and super_admin-only `owner_delete_issue_screenshot` (allowed only
  after resolution/closure; audited `issue_report.delete_screenshot`).
  Owner list/update JSON includes `screenshot` and `followups`. Client
  annotation tools live in `src/components/shared/screenshot-annotator.tsx`
  (canvas compression max edge 1280, JPEG quality ladder until under limit);
  public tracker at `/report/status?reference=HOS-XXXXXXXX`; owner controls
  at `/owner/issues`.
- **Reason:** Users need to point at the exact UI problem with arrows/pins/
  circles/comments, track a report without signing in, and give feedback on
  the specific fix; resolved screenshots should be removable for privacy.
- **Consequences:** Demo parity in `src/lib/issues/demo-store.ts` (legacy
  normalization, quota fallback drops older screenshots then all screenshots,
  never fails report creation). New issue API routes are rate-limited;
  status lookup and follow-up share `RATE_LIMITS`. Screenshots are stored
  inline in Postgres (1.4M chars max each) — object storage/retention is a
  future backlog item (KI-014). Public status responses must never expose
  reporter PII; tested in `screenshots.test.ts` and SQL 17.

### D-036 — Installable PWA with a narrow, API-safe service worker
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Ship HOSTELOS as an installable PWA: full web app manifest
  (`id`/`start_url`/`scope` `/`, standalone display, 192/512 any + 512
  maskable icons generated from the door mark by
  `scripts/generate-pwa-icons.py`, shortcuts `/report` and `/report/status`),
  root metadata (`manifest`, icons, apple-touch-icon, `appleWebApp`,
  legacy `apple-mobile-web-app-capable`), install UI
  (`InstallAppButton` in `src/components/shared/pwa.tsx`: Chromium deferred
  `beforeinstallprompt` captured early by an inline head script + external
  store; iOS Safari Add-to-Home-Screen hint; renders nothing otherwise) and
  landing hero CTA. Service worker `public/sw.js` (`hostelos-pwa-v1`) uses a
  deliberately narrow cache policy: precache `/offline.html` (self-contained
  trilingual notice), manifest, favicon, icons; never intercept/cache
  `/api/*`, non-GET, cross-origin, range or `_rsc` requests; navigations are
  network-first with offline-notice fallback; cache-first only for
  `/_next/static/`, `/icons/`, `/favicon.ico`; activates prune old
  `hostelos-pwa-*` caches and claim clients. Registration only in production
  or when `NEXT_PUBLIC_PWA_DEV=1` (set in Playwright dev webServer so E2E
  exercises it). `/sw.js` served `no-store` with
  `Service-Worker-Allowed: /`.
- **Reason:** Mobile-first wardens/students need an app-like installable
  experience and a graceful offline notice, without ever serving stale live
  hostel data or leaking cached API responses.
- **Consequences:** Live data always requires network; offline shows the
  static notice (KI-015). Bump `CACHE_NAME` when the precache list or caching
  strategy changes. Web push remains a documented seam (no credentials).

### D-037 — Student points/stars deferred to future backlog
- **Date:** 2026-12-30 · **Status:** Accepted
- **Decision:** Do not implement student points/stars or any gamified ranking
  now. Capture it only as a future backlog item (FEATURE_REGISTRY planned
  F-101 / FEATURE_ROADMAP) with a note that any future design requires
  explicit product opt-in and privacy/ethics review to avoid punitive scoring
  or surveillance pressure (consistent with D-030).
- **Reason:** Requested as a future idea; current release scope is resilience,
  group exits, issue reporting and PWA, and the platform's no-surveillance
  rules make gamified scoring sensitive.
- **Consequences:** No points/stars tables, fields, UI or tests exist in this
  release; adding them later requires a migration, domain rules, consent
  design and tests.

### D-038 — Plain ACE campus UI, mobile-safe shells and sub-website structure
- **Date:** 2026-12-31 · **Status:** Accepted
- **Decision:** Replace the NEXUS "cinematic/command-deck" presentation with a
  plain, human-looking ACE campus interface across every surface. Remove
  decorative ornaments and copy (floating `GEOFENCE ±10 m return check`,
  `AUDIT STREAM Append-only · sealed`, `GATE NODE ONLINE`, `ACE // 01`, orbit
  rings, grid/orb decorations, mono uppercase eyebrows/chips, gradient
  text/buttons, hover shadows/translations, glow panels, pulse dots, `//`
  labels). Use flat `surface` cards with 1px borders, solid `--primary`
  buttons (`#0a47a9` light / `#2f6fd6` night, white text via `--on-primary`),
  the flat `hos-logo-mark`, plain sentence-case labels, solid stuck headers
  (`bg-surface/95 pt-[env(safe-area-inset-top)]`, no backdrop blur) and plain
  page sections. Delete dead NEXUS CSS and i18n keys. Make every shell
  mobile-safe: body safe-area padding, fixed bottom nav/footer/dialog safe
  areas, `dvh` with `100vh` fallbacks, 16px inputs at `<=767px` to prevent iOS
  zoom, wrapping header clusters, 320px viewport coverage in Playwright.
  Keep HOSTELOS a self-contained sub-website (shared primitives/tokens/route
  groups, root-relative assets, `NEXT_PUBLIC_SITE_URL`, data-driven nav,
  adapters/API seams) so it can later be mounted into a unified ACE
  website/app without visual or architectural rewrites.
- **Reason:** The previous design looked machine-generated and technical to
  campus users, clipped on small phones/WebViews, and its bespoke CSS/dead
  keys made hand maintenance harder. A plain campus portal is easier to trust,
  localize and maintain.
- **Consequences:** Tokens and classes in `src/app/globals.css` are the single
  styling layer; `docs/DESIGN_SYSTEM.md` was rewritten around the plain
  system. `font-mono` remains only for functional codes/references. i18n
  dictionaries shrink to **1936 keys** each (`en`/`te`/`hi`) after deleting 16
  dead keys; `BRAND_ALLOWLIST` is only `app.name`. All existing functionality,
  testids, roles, RLS/SQL rules and `DEMO DATA` honesty labels are unchanged.
  Historical NEXUS notes remain only in earlier release notes/decisions.

### D-039 — Landing: standalone tinted small boxes, no Warden preview card
- **Date:** 2026-12-31 · **Status:** Accepted
- **Decision:** Remove the outer Warden Easy Mode preview card from the landing
  hero (its white card wrapper, preview header with logo/`DemoPill`,
  `landing.easyMode` label and voice-confirm footer) and restore the earlier
  compact tinted tile style: a standalone 2×2 grid
  (`data-testid="landing-small-boxes"`, `aria-hidden="true"`) of four rounded
  tiles with `border-brand/25 bg-brand-50/70` (etc.) tints and gradient icon
  squares. Keep the gold ACE notice strip and header branding unchanged
  (`LogoMark` on mobile, full `Logo` `sm+`, `demo-pill` in the header `md+`).
  Delete the now-unused `landing.easyMode` key from `en`/`te`/`hi`
  (dictionaries **1935 keys** each); no functionality, routes,
  authorization or other testids change.
- **Reason:** User feedback that the preview card box should be removed
  entirely while the earlier smaller tinted boxes looked nicer and the ACE
  header logo should stay.
- **Consequences:** Landing HTML no longer contains a "Warden Easy Mode"
  preview card/heading; `landing-small-boxes` is covered by a new Playwright
  regression test in `tests/e2e/theme.spec.ts` (49 E2E tests total). If the
  four small boxes themselves are later unwanted, removing the grid +
  `previewTiles` is a small follow-up. No official ACE logo asset exists in
  the repo; header branding remains the flat ACE-blue door mark + wordmark.
- **Superseded by D-040 (2026-12-31):** the four small boxes were removed and
  the official ACE college logo was added to the landing header.

### D-040 — Landing: remove all preview tiles; official ACE college logo in header
- **Date:** 2026-12-31 · **Status:** Accepted (supersedes the small-box part
  of D-039)
- **Decision:** Remove the remaining `landing-small-boxes` 2×2 grid and its
  `previewTiles` array/imports from the landing hero entirely; the hero is now
  a single left-aligned column (`max-w-3xl`) with no preview card, no tiles
  and no placeholder icons (D-039's Warden card removal stays). Add the
  official ACE Engineering College logo to the landing header immediately
  before the HOSTELOS logo link: download the college's vector logo
  (`https://www.aceec.ac.in/wp-content/uploads/2025/07/ACE-Logo.svg`,
  41,703 bytes, pure paths with no scripts/external references) to
  `public/ace-logo.svg` and render it as
  `<img data-testid="ace-header-logo" src="/ace-logo.svg" alt={t("ace.campusTitle")}
  width={1726} height={479}>` inside a plain white bordered tile. Keep height
  utilities important (`h-7! sm:h-9!`) because the global unlayered
  `img { height: auto }` rule would otherwise override them, and use
  `shrink-0` so the header cluster cannot collapse and overlap. Reuse the
  existing localized `ace.campusTitle` alt string (no new i18n keys;
  dictionaries stay **1935 keys** each). Move the landing section nav to
  `xl:flex` so the added logo never overlaps nav links at 1024px. The gold
  `AceNoticeStrip`, `LogoMark`/`Logo` lockup, `demo-pill` (`md+`), theme
  toggle and sign-in stay.
- **Reason:** User feedback asked to remove all four small preview boxes from
  the landing hero (not only the outer card) and to keep the college logo at
  the header beside the HOSTELOS logo.
- **Consequences:** Landing HTML has zero `landing-small-boxes`, zero
  "Warden Easy Mode" text and zero tile labels, and contains the self-hosted
  official ACE logo (`ace-logo.svg`) with a localized alt. `tests/e2e/theme.spec.ts`
  regression asserts the college logo loads (`complete && naturalWidth > 0`),
  its alt/src, absence of all preview tiles/Warden card and ACE notice strip;
  E2E total stays **49**. The logo sits on a white tile so it stays legible in
  night mode; it is self-hosted (no hotlink) so CSP `img-src 'self'` holds.
  Header at 320px in en/te/hi fits with no horizontal overflow; screenshots
  recorded at 320/360/390/768/1024/1280 light and 1280/360 dark.

### D-041 — Blue hostel-building logo mark; refined, professional landing content
- **Date:** 2026-12-31 · **Status:** Accepted
- **Decision:** Replace the old `DoorOpen` glyph in `LogoMark` with a custom
  inline **hostel-building mark** (`HostelMark` in
  `src/components/shared/logo.tsx`, `viewBox="0 0 40 40"`): arched dome over a
  pitched roof, a two-storey hostel block with four upper windows, balcony
  ledge, central double doors with side windows, plinth and three entry steps,
  drawn in `currentColor` as white on the flat ACE-blue `--primary` tile
  (light `#0a47a9`, dark `#2f6fd6`, high-contrast `#0a47a9`). Update
  `scripts/generate-pwa-icons.py` to render the same mark on a flat `#0a47a9`
  background (no gradients) for `public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png`
  plus a 16/32/48 `src/app/favicon.ico`, and update `public/offline.html` to
  the building mark. On the landing page (`src/app/page.tsx`), keep the
  official ACE college logo + HOSTELOS lockup, gold `AceNoticeStrip`, theme
  toggle and sign-in, but refine the content into a professional overview:
  remove the second hero badge, remove the four feature pillars, remove the
  three duplicate per-role "Sign in to the demo" links, remove the CTA band,
  remove the repeated yellow notice box in the campus section and remove the
  footer demo pill; move the single `DemoPill` into a compact demo-honesty
  card next to the hero (drop `DemoBanner` from landing — it stays on
  `/login`); compact the language row inline; trim the header nav to
  `#roles` / `/updates` / `/feedback` / `#campus`; drop the header demo pill.
  Rewrite `landing.headline`, `landing.sub`, `landing.rolesEyebrow`,
  `landing.rolesTitle`, `landing.roleOwnerBody`, `landing.roleWardenBody`,
  `landing.roleStudentBody` in `en`/`te`/`hi`; delete 14 now-unused landing
  keys (`landing.badge`, `landing.pillar1Title`..`pillar4Body`,
  `landing.platformEyebrow`, `landing.platformTitle`,
  `landing.ctaBandTitle`, `landing.ctaBandBody`, `landing.footer`).
  Dictionaries are **1921 keys** each (`BRAND_ALLOWLIST` remains only
  `app.name`); `CRITICAL_KEYS` landing entries are unchanged and all kept.
- **Reason:** User feedback asked for a blue hostel-building logo adapted to
  the ACE college context (replacing the door glyph) and for the landing copy
  to describe what HOSTELOS is clearly and professionally without duplicate
  cards, CTAs, notices or labels.
- **Consequences:** The building mark reads clearly from 16px favicon to
  large lockups and matches the ACE-blue brand tile; PWA icons/favicon/offline
  notice are consistent. Landing structure is Header → Hero → compact demo
  card → `#roles` (3 cards) → ACE campus details → footer. Removed UI is
  gone from landing HTML (zero `landing-small-boxes`, zero `landing-cta-login`,
  zero `demo-banner`, zero pillars/CTA band/footer demo pill) while all
  required testids/strings stay (`ace-campus-chip`, `ace-campus-section`
  including email/phone/`10-acre campus`/`5,130 students`/`Monday–Saturday`,
  `ace-official-link`, `ace-campus-footer`, `landing-title`, `lang-en/te/hi`,
  `demo-pill`, footer links). `tests/e2e/theme.spec.ts` asserts the new
  building-mark SVG path in the header, the single demo pill (no
  `demo-banner`), three role cards and no duplicate CTA band. Playwright stays
  **49** tests. No SQL, auth, RLS or API changes.
- **Evidence:** committed as `3d7536d` (`feat(ui): blue hostel-building logo
  mark and refined landing content`), deployed as
  `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX` (aliased to
  https://hostelos-os.vercel.app) on 2026-12-31. Local gates: tsc/lint clean,
  vitest **241/241**, SQL **36/36**, focused Playwright **25/25**, full
  Playwright **49/49** (+ PWA spec 2/2 after the SW cache bump), Neon + demo
  builds PASS, local prod smoke **41/41**. Live: health 200 neon,
  `/favicon.ico` 4,201 bytes, `/icons/*` regenerated sizes, `/offline.html`
  building mark on flat `#0a47a9`, landing HTML has building path (3) + single
  `demo-pill` with zero `demo-banner`/old door path/`landing-small-boxes`/
  `landing-cta-login`, live smoke **41/41** (`/tmp/opencode/smoke-live-landing3.log`).
