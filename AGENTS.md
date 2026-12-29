# AGENTS.md — HOSTELOS permanent instructions for AI coding agents

> Read this file completely before touching the repository. It is the durable
> contract between every model, session and human who works on HOSTELOS.

## 1. What this product is

HOSTELOS is a Smart Hostel Operations Management System for colleges: a
centralised, role-based platform for **college owners (super admins)**,
**hostel wardens** and **students** covering hostel administration, exit/return
permissions, physical movement verification, notifications, reporting, audit
and accessibility-first warden workflows (Telugu / English / Hindi, voice
guidance, Easy Mode).

It is an institutional product, not a demo dashboard. Treat reliability,
privacy, accessibility and auditability as functional requirements.

## 2. Mandatory session start (do not skip)

A fresh model must be able to continue from the repository alone. Before any edit:

1. Read `README.md`.
2. Read `docs/PROJECT_STATUS.md`.
3. Read `docs/SESSION_HANDOFF.md` (exact next task lives there).
4. Read `docs/DECISIONS.md` and `docs/KNOWN_ISSUES.md`.
5. Scan `docs/FEATURE_REGISTRY.md` for the next `PLANNED`/`IN_PROGRESS` item.
6. Run `git status`, `git branch --show-current`, `git log --oneline -10`.
7. Inspect the files you are about to change before changing them.

Never rely on chat history from a previous model. If it is not in the repo, it
did not happen.

## 3. Session end (definition of done for a work session)

Before stopping or compacting:

1. Run the checks relevant to your change (see §6).
2. Update `docs/FEATURE_REGISTRY.md` — status changes only with evidence.
3. Update `docs/DECISIONS.md` for any architectural/product decision.
4. Update `docs/KNOWN_ISSUES.md` for new limitations.
5. Update `docs/PROJECT_STATUS.md` and `docs/SESSION_HANDOFF.md` (current
   branch, last commit, completed/in-progress/pending, files modified, DB
   changes, tests run + results, exact next task).
6. Commit on a focused branch with a conventional commit; push when remote
   credentials are available; open/merge a PR per §5.
7. Never claim `TESTED`/`DEPLOYED` without a command run / URL in evidence.

## 4. Non-negotiable product & engineering rules

- **Warden-first accessibility.** Warden Easy Mode is the default warden
  experience: max four primary actions, big buttons (≥ 64px tall), ≥ 20px body
  text, icons + short localized labels, no data tables, minimal typing. Do not
  bury it behind settings.
- **Multilingual.** Every user-facing critical action has `en`, `te`, `hi`
  copy through the typed `t()` dictionary. Never hard-code a critical label in
  one language. Machine-drafted translations must be marked for institutional
  review in docs; never present them as legally reviewed.
- **Voice is optional and constrained.** Voice guidance/speech recognition
  uses deterministic commands only. Never let an LLM or voice transcript alone
  approve/reject/verify anything — the UI must show the interpreted command and
  require an explicit on-screen confirmation tap. Always offer a typed fallback
  and handle unsupported browsers/mic denial.
- **No surveillance.** No face recognition, no continuous GPS/location
  tracking, no covert recording, no automated accusations or risk scores from
  movement data. Camera is opt-in, previewed, retakeable, skippable; raw audio
  is never uploaded or retained.
- **State machine is sacred.** `src/lib/domain/workflow.ts` and the SQL RPCs
  mirror one state machine:
  `DRAFT → PENDING → (NEEDS_CLARIFICATION ↔ PENDING) → APPROVED → EXIT_VERIFIED → RETURN_PENDING → RETURNED`
  with side exits `REJECTED`, `CANCELLED`, and system state `OVERDUE`
  (`EXIT_VERIFIED → OVERDUE → RETURN_PENDING/RETURNED`). Approval is **not**
  physical departure; a student's return confirmation is **not** verified
  entry. Each needs its own verified event.
- **Append-only history.** Verified movement events, audit logs and state
  transitions are never silently edited or deleted — not even by the owner.
  Corrections happen through `correction_requests` and an audited overlay.
- **Backend authority.** UI hides actions for UX, but authorization is always
  enforced in the domain layer (demo) and in RLS + security-definer RPCs
  (Supabase). Never put privileged operations in client-only code paths.
- **Role and hostel isolation.** Wardens only see/act on assigned hostels;
  students only see their own records; super admin has institutional read and
  explicitly enumerated configuration powers.
- **Honesty about demo data.** Demo mode must be visibly labelled `DEMO DATA`
  everywhere and must never be presented as live institutional information.
  No fake success, no placeholder pages behind primary navigation.
- **UTC storage, institution timezone display.** Store ISO UTC /
  `timestamptz`; format with the institution timezone (`Asia/Kolkata` default).
- **Security.** No secrets in source. Validate all input at the boundary. Use
  server-side checks. Do not add dependencies with known critical CVEs.

## 5. Branch, commit and merge strategy

- `main` — production-ready only; protected; deploys to production.
- `develop` — integration branch; preview deployments.
- Feature branches off `develop`, named `feature/<slug>`, `fix/<slug>`,
  `docs/<slug>`, `security/<slug>`, `test/<slug>`.
- Conventional commits: `feat:`, `fix:`, `docs:`, `test:`, `refactor:`,
  `chore:`, `security:`, `ci:`.
- Never experiment directly on `main`. Keep branches focused. Run checks
  before committing. Merge into `develop` first, then promote to `main` once
  verified. Never commit unverified security-sensitive changes.

## 6. Commands (all must stay working)

| Purpose | Command |
| --- | --- |
| Dev server | `npm run dev` |
| Typecheck | `npm run typecheck` |
| Lint | `npm run lint` |
| Unit tests (vitest) | `npm test` |
| Production build | `npm run build` |
| E2E (playwright) | `npm run test:e2e` |
| SQL/RLS tests (Docker Postgres 17) | `npm run test:sql` |
| All local gates | `npm run verify` |

A change is not done while any gate that exercised it fails.

## 7. Architecture map (where things live)

- `src/app/` — Next.js App Router. Route groups per experience:
  `(marketing)` `/`, `(auth)` `/login`, `owner/`, `warden/`, `student/`.
  API route handlers in `src/app/api/` (health only today).
- `src/lib/domain/` — pure TypeScript: types, state machine, authorization
  policies, zod validation, time/timezone, analytics, CSV. No React/DOM.
- `src/lib/data/` — deterministic demo seed + command handlers (pure reducers
  over `DemoDb`, testable) and the browser store wrapper.
- `src/lib/supabase/` — Supabase browser/server clients + backend adapter
  (same domain types). Enabled when env vars are configured.
- `src/components/` — `ui/` primitives (shadcn-style, Radix-based), feature
  components grouped by role (`warden/`, `student/`, `owner/`, `shared/`).
- `src/i18n/` — typed dictionaries `en`, `te`, `hi` + helpers.
- `supabase/migrations/` — SQL schema, RPCs, RLS, triggers (source of truth for
  the backend). `supabase/tests/` — SQL assertions executed by
  `scripts/test-sql.sh`.
- `docs/` — product, architecture, security, accessibility, testing docs.
  `TASKS.md` — working ledger for the current build (optional, short-lived).

## 8. Data mode and environment

- Default is `NEXT_PUBLIC_DATA_BACKEND=demo`: data is generated
  deterministically in the browser and persisted in `localStorage` under
  `hostelos.demo.db.v1`. Every screen shows the demo banner.
- `NEXT_PUBLIC_DATA_BACKEND=supabase` (plus `NEXT_PUBLIC_SUPABASE_URL`,
  `NEXT_PUBLIC_SUPABASE_ANON_KEY`) switches auth/data to Supabase. Never use a
  service-role key in client code or commit `.env*` files.
- Demo accounts (see README) are for the demo adapter only and must never be
  seeded into a production database.

## 9. Testing expectations

- Pure logic (state machine, policies, analytics, commands) → vitest in
  `src/lib/**/__tests__` or `tests/unit`. Keep fast and deterministic; inject
  `now`.
- Backend SQL → `supabase/tests/*.sql` run against real Postgres 17 with a
  minimal `auth` shim; cover RLS isolation, transition guards, concurrency,
  append-only triggers, duplicate-request prevention.
- Critical UI journeys → Playwright in `tests/e2e`: student submits → warden
  (Telugu Easy Mode) approves → confirms departure → owner dashboard updates →
  student confirms return → warden verifies → audit trail complete; plus
  authorization guards, viewport matrix (320–1440), language switch, voice
  fallback, accessibility (axe).
- When fixing a bug, add a regression test that fails without the fix.

## 10. Token-budget discipline

- Prefer a smaller finished, verified change over a large unfinished one.
- Commit frequently in logical units; never leave the tree unbuildable at the
  end of a session.
- When context is running low: stop adding features, finish or isolate the
  current change, run checks, update `docs/SESSION_HANDOFF.md`, commit.

## 11. Known traps (update when discovered)

- Next.js 16: `params`/`searchParams`/`cookies()`/`headers()` are async;
  middleware convention is `proxy.ts`; `next lint` is removed (use ESLint CLI).
- Tailwind CSS v4 is CSS-first (`@import "tailwindcss"`, `@theme`), no
  `tailwind.config.js`; PostCSS plugin is `@tailwindcss/postcss`.
- Radix + React 19 works; avoid re-creating dialog focus traps by hand.
- Playwright Chromium build in this environment is 1255 → use `@playwright/test@1.66.x`.
- Seed data uses relative timestamps so "today" is never empty; tests must
  inject/clamp time instead of asserting hard-coded dates.
- `localStorage` persistence: bump `DEMO_DB_VERSION` when seed shape changes
  so stale client state is discarded instead of crashing.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
