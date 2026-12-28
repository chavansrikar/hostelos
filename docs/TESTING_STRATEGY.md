# HOSTELOS — Testing Strategy

## 1. Test pyramid

| Layer | Tool | Location | What it proves |
| --- | --- | --- | --- |
| Unit (domain) | Vitest | `src/lib/**/__tests__/*.test.ts` | State machine, policies, validation, timezone, analytics, CSV, voice intent parser, report builder |
| Unit (commands) | Vitest | `src/lib/data/__tests__/*.test.ts` | Demo seed invariants, every command, authorization, duplicate prevention, version conflicts, audit/event ordering |
| SQL / RLS | psql + Postgres 17 (Docker) | `supabase/tests/*.sql` | Schema integrity, RLS isolation, RPC transition guards, concurrency, append-only triggers, corrections, deactivated users |
| Component (optional) | Vitest + Testing Library | `src/components/**/__tests__` | Behaviour of complex widgets (tutorial steps, assistant parser UI) |
| End-to-end | Playwright (Chromium) | `tests/e2e/*.spec.ts` | Real user journeys across roles, persistence, i18n, responsive matrix, a11y (axe), exports |
| Build/static | tsc, ESLint, next build | CI | Type safety, lint rules, production bundle |
| Manual | Checklist | `docs/TEST_CASES.md` | Screen readers, real devices, Safari/Firefox voice behaviour, print output |

All tests must be deterministic: `now` is injected/clamped; demo seed is
generated relative to a fixed "now" in unit tests; E2E uses the live clock but
asserts state/relationships rather than absolute dates. Each E2E spec starts
from a clean `localStorage` (fresh seed) unless testing persistence.

## 2. Critical journeys that must always be covered

1. **Golden path (E2E `golden-journey.spec.ts`):** student signs in → submits
   exit request (category, destination, expected return) → warden signs in
   (Telugu Easy Mode) → approves with confirmation → "Confirm Student Went
   Outside" → owner dashboard shows outside count increased and audit trail →
   student sees "outside" status and confirms return → warden "Confirm Student
   Returned" → student sees returned; owner sees return; audit log contains the
   full ordered sequence; movement events are the three verification events.
2. **Reject & clarify loops** (unit + E2E): reject requires reason; clarify
   → student edits & resubmits → pending again.
3. **Duplicate prevention** (unit + SQL + E2E): second submit while active is
   blocked with explanation.
4. **Concurrency/version conflict** (unit + SQL): stale expectedVersion fails
   with `VERSION_CONFLICT`; double verification yields one event.
5. **Overdue** (unit + SQL + E2E with seeded overdue): sweep flips only
   eligible rows; overdue appears first to warden and owner; student confirm
   from overdue → return pending; verify → returned preserving late flag.
6. **Authorization** (unit + SQL + E2E): student cannot open another student's
   request; warden can't read/act on unassigned hostel; owner has no
   approve/verify/edit controls; deactivated accounts denied.
7. **Warden accessibility & i18n** (E2E): Easy Mode home has four primary
   actions; tutorial appears on first visit and can be replayed; language
   switch to Telugu persists and translates critical labels; giant buttons
   present; assistant shows interpreted command and requires confirmation.
8. **Voice fallbacks** (E2E/unit): unsupported browser or denied mic shows
   notice and typing still works; assistant parser handles en/te/hi + unknown;
   mutation intents flagged.
9. **Responsive matrix** (E2E): at widths 320, 360, 375, 390, 412, 430, 768,
   1024, 1440 on landing/login, warden home/going-out, student home/new
   request/request detail, owner overview/hostels/analytics: no horizontal
   overflow; key controls visible.
10. **Accessibility** (E2E + axe): zero serious/critical violations on key
    pages; keyboard-only warden approval flow works; focus visible; dialogs
    labelled.
11. **Reports/exports** (unit + E2E): CSV content matches computed rows;
    download fires; report summary totals are consistent.
12. **Persistence** (E2E): preferences (language, large text, high contrast,
    mode) survive reload; demo data survives reload; sign-out clears session.
13. **SQL contract** (SQL tests): all RPCs, all RLS policies, append-only,
    partial unique index, corrections overlay.

## 3. Test data rules

- Demo seed (`generateDemoDb(now)`): 1 institution, 4 hostels, 5 wardens
  (1 inactive), ~110 students, ~45 exit requests across states including
  multiple overdue, seeded relative to `now`. Seed version constant
  `DEMO_DB_VERSION`; bump on shape change.
- E2E uses dedicated demo accounts shown on `/login`:
  - Owner: `owner@hostelos.demo`
  - Warden Kaveri (Telugu, Easy Mode): `warden@hostelos.demo`
  - Warden Godavari (English, Easy Mode): `warden2@hostelos.demo`
  - Student Kaveri (Arjun Reddy): `student@hostelos.demo`
  - Student Godavari (for isolation): `student2@hostelos.demo`
- Tests must not assume exact seed counts; compute from the UI/testids or
  compare before/after deltas.
- SQL tests build their own fixtures inside transactions (`begin; … rollback;`)
  using explicit UUIDs and `set local role authenticated` +
  `set local request.jwt.claims`.

## 4. How to run

```bash
npm run typecheck      # tsc --noEmit
npm run lint           # eslint .
npm test               # vitest run
npm run build          # next build
npm run test:e2e       # playwright test (starts next start/preview on :3100)
npm run test:sql       # scripts/test-sql.sh (Docker postgres:17-alpine)
npm run verify         # lint + typecheck + unit + build + sql (not e2e)
```

Playwright config: `playwright.config.ts`, `webServer` runs production build
on port 3100 (or `PLAYWRIGHT_BASE_URL` when set), Chromium project, trace on
first retry, screenshots on failure. CI runs the same commands.

## 5. SQL test harness

`scripts/test-sql.sh`:
1. `docker run --rm -d --name hostelos-pg-test -e POSTGRES_PASSWORD=postgres
   -p 55432:5432 postgres:17-alpine`.
2. Wait for `pg_isready`.
3. Apply `supabase/tests/00_auth_shim.sql` (creates `auth` schema, `auth.users`,
   roles `anon`/`authenticated`/`service_role`, `auth.uid()` reading
   `request.jwt.claims`, default privileges).
4. Apply migrations `0001_schema.sql`, `0002_functions.sql`, `0003_rls.sql`.
5. Run each `supabase/tests/0[1-9]_*.sql` with `psql -v ON_ERROR_STOP=1`; any
   failed assertion (`raise exception`) fails the run.
6. Remove container.

Assertion helper: `tests/assert_eq(actual, expected, label)` plpgsql function
created in the shim — `raise exception 'ASSERT % : expected %, got %'` on
mismatch. Expected-error assertions use `begin … exception when others then …`
blocks checking `sqlerrm` codes.

## 6. Coverage expectations

- Domain state machine: every (state × action) pair.
- Policies: every role × action in the authorization matrix.
- Commands: every command happy path + at least one denial/conflict path.
- SQL: every RPC + every RLS table group + append-only + corrections.
- E2E: at least the 12 critical journeys above.
- No coverage threshold is enforced in CI yet (Phase 4); gaps are tracked in
  `KNOWN_ISSUES.md`.

## 7. Manual / exploratory checklist (Phase 4 full pass)

- Screen reader: TalkBack (Android Chrome), VoiceOver (iOS Safari) on student
  request + warden approval.
- Real devices: low-end Android, iPhone, tablet; 200% zoom desktop.
- Firefox/Safari: voice unsupported fallback; speech synthesis availability.
- Network throttling/offline during submit/verify (no optimistic lies).
- Print to PDF from reports (layout, page breaks, no nav).
- Data retention job dry-run; backup restore drill.
