# HOSTELOS — Security Policy

Security is a product requirement, not a phase. This document states the
controls, where they are implemented, and how they are verified.

## 1. Principles

1. **Least privilege** — students own-only, wardens assigned-hostel-only,
   super admin reads broadly but mutates only enumerated configuration.
2. **Separation of duties** — the owner cannot approve/reject/verify movement
   or edit history; only wardens verify, only students request/confirm.
3. **Deny by default** — RLS enabled on every table with no permissive
   fallback; every workflow write goes through a security-definer RPC with
   explicit actor checks.
4. **Append-only accountability** — movement events and audit logs cannot be
   updated or deleted; corrections are separate, attributed records.
5. **Minimal collection** — no location tracking, no biometrics, no covert
   capture, no raw audio retention.
6. **Honest demo** — demo mode is visibly labelled and never represents live
   institutional data.

## 2. Authentication & sessions

| Control | Implementation |
| --- | --- |
| Password/identity | Own Neon auth (`db/migrations/0005_platform.sql`): scrypt password hashes in `profiles`; email lookup server-side. (A Supabase adapter was planned, never built.) |
| Session tokens | Opaque random session tokens hashed at rest in `sessions`; `hostelos_session` HttpOnly/SameSite cookie set by `/api/auth/login`; expiry enforced server-side. |
| Profile linkage | Server resolves `profiles` / `students` from the verified session; role/scope never trusted from the client. |
| Account status | `profiles.status = 'inactive'` blocks sessions and RLS reads/writes via `private.is_active_user()` checks in helper functions and policies. |
| Deactivation | Immediate; existing sessions no longer yield data; login attempts are rejected. |
| Warden reset access | Audited admin action (`manager_reset_warden_access`); new password shown once to owner, never retrievable. |
| Demo sign-in | Explicitly labelled role quick-login, no credential claims; demo session stored client-side only. |
| Brute force | Login rate-limited per IP and per email via the distributed rate limiter (`0017_rate_limits.sql`), hashed keys; account lockout after repeated failures; generic error messages. |

## 3. Authorization

- RLS + RPC checks are the authority (see `AUTHORIZATION_MATRIX.md` and
  `db/migrations/0003_rls.sql`, plus later migrations).
- `private` schema holds helper functions; `USAGE` granted to `authenticated`,
  `EXECUTE` granted explicitly per function; helpers are `security definer`
  with `set search_path = ''` and fully qualified object names.
- Database credentials and `service_role` context are server-only; the browser
  only holds an opaque session cookie. `NEXT_PUBLIC_*` variables carry no
  secrets.
- Optimistic concurrency (`version`) prevents stale/duplicate transitions;
  `SELECT … FOR UPDATE` serialises concurrent RPCs on the same row.

## 4. Input validation & injection prevention

- Client + domain validation with zod schemas (`src/lib/domain/validation.ts`,
  `src/lib/issues/validation.ts`).
- DB CHECK constraints and enum types as the last line of defence; the same
  screenshot/annotation rules are mirrored in SQL
  (`private.validate_issue_screenshot`, migration `0018`).
- All queries parameterised (`pg` placeholders / RPC arguments only — no
  string-built SQL).
- Output escaped by React; no `dangerouslySetInnerHTML` with user content.
- URL/`link` fields in notifications rendered only through internal router
  paths (`/student/...`, `/warden/...`), never external redirects.
- Issue screenshots: data URL restricted to
  `data:image/(png|jpeg|webp);base64,...`, ≤1.4M chars, dimensions 1..10000,
  ≤40 annotations (normalized 0..1 coordinates, comment ≤200 chars); one
  screenshot per report; owner deletion only after resolution/closure, audited
  (`issue_report.delete_screenshot`). Screenshots are inline in a private table
  (no direct grants); future object storage should use signed URLs, 5 MB max,
  EXIF strip, private bucket.
- Public report status tracker (`get_issue_report_status`) strips reporter
  identity/contact, user agent, diagnostics, page URL and internal ids.

## 5. Append-only & audit integrity

- `movement_events` and `administrative_audit_logs` have BEFORE UPDATE/DELETE
  triggers raising `APPEND_ONLY_VIOLATION`; `authenticated` has no
  INSERT/UPDATE/DELETE grants.
- Audit rows capture actor profile, role, actor name, action, entity, summary,
  before/after state and metadata; written inside the same transaction as the
  state change.
- Corrections merge only allow-listed overlay fields (`destination`,
  `reason_text`, `expected_return_at`, `notes`) into `corrected_fields` and
  never mutate `state`, timestamps, actor columns, `movement_events` or
  `administrative_audit_logs`.

## 6. Data protection in transit & at rest

- HTTPS/TLS everywhere (Vercel + Neon managed certificates), HSTS in
  production (`next.config.ts`).
- Neon encrypts data at rest; backups encrypted.
- Security headers/CSP in production: `default-src 'self'`, self-only
  `script-src`/`style-src`/`connect-src`/`img-src`/`font-src` with no
  `unsafe-eval` (dev relaxes eval/HMR only), `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`,
  `upgrade-insecure-requests`, `X-Content-Type-Options: nosniff`,
  `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`,
  `Cross-Origin-Opener-Policy`, `poweredByHeader: false`; verified by
  `tests/unit/security-headers.test.ts` and `tests/e2e/security.spec.ts`.
- Service worker (`public/sw.js`) caches only static assets + the offline
  notice; it never intercepts or caches `/api/*`, non-GET, cross-origin, range
  or `_rsc` requests, so authenticated data is not persisted in Cache Storage.
- Client storage: demo stores only demo data + preferences. Production stores
  only the opaque `hostelos_session` cookie; no credentials in localStorage.
- Evidence photos are never stored in demo mode; production uses a private
  bucket with retention lifecycle. Issue screenshots are inline base64 in the
  private `issue_report_screenshots` table until the owner deletes them after
  resolution (KI-014).

## 7. Secrets management

- `.env*` ignored by git; only `.env.example` with empty placeholders is
  committed.
- Vercel environment variables per environment (Development, Preview,
  Production); GitHub Actions secrets for CI/deploy tokens.
- Neon `DATABASE_URL`/`DATABASE_URL_UNPOOLED`, integration API keys and any
  service credentials are server/CI-only — never `NEXT_PUBLIC_*`.
- Rotation runbook in `DEPLOYMENT_GUIDE.md`; no secrets printed in logs or
  error messages.

## 8. Privacy controls

See `PRIVACY_POLICY_DRAFT.md` and `DATA_RETENTION_POLICY.md`. Key technical
controls:
- Guardian contact readable only by super admin and the student themself.
- No student access to another student's profile/requests (negative SQL tests).
- No face recognition, no continuous location, no covert recording, no raw
  audio upload; camera/mic only after explicit user gesture and browser
  permission; everything works without them.
- No automated disciplinary scoring/accusation logic — overdue is a factual
  timestamp flag.

## 9. Rate limiting & abuse resistance

- **Distributed fixed-window limiter** (`db/migrations/0017_rate_limits.sql`
  + `src/lib/rate-limit.ts`): private `api_rate_limit_windows` table, atomic
  SECURITY DEFINER `consume_rate_limit` executable only by `service_role`;
  bucket keys are SHA-256 hashed (no raw IP/email/session stored). Falls back
  to in-memory per-instance counters if Postgres is unreachable. Over-limit
  returns `429 RATE_LIMITED` + `Retry-After`.
- Wired buckets: login (per IP + per email), `/api/command`, group mate search,
  `/api/issues` submit, `/api/issues/status` lookup and follow-up,
  `/api/issues/screenshot` delete.
- Auth: server-side lockout after repeated failures plus distributed login
  rate limits; generic failure messages.
- Request submission: partial unique index (one active request per student) +
  UI double-submit guard.
- RPC mutations: version check makes retries safe; duplicate verify attempts
  fail with `VERSION_CONFLICT`/`INVALID_TRANSITION`.
- `/api/health`: no secrets; bounded 2.5s DB readiness probe; returns `503
  degraded` when Neon is unreachable.
- Integration API (`/api/v1/integration/*`): 120 req/min per key label in
  memory per warm instance (KI-013).
- Future: Upstash/edge limiter for integration API; Vercel WAF.

## 10. Error handling & monitoring

- Stable error codes (see `API_DOCUMENTATION.md`); no stack traces or DB
  details shown to users; no PII echoed in logs. Transient DB/network failures
  map to `503` + `Retry-After: 2` (bounded retries/backoff on the server and
  in the client NeonStore, which also tracks online/offline state).
- `/api/health` for availability checks (503 when degraded). Production:
  Vercel analytics/logs + optional Sentry (Phase 4) with PII scrubbing; audit
  log as business-level observability.
- Failed authorization attempts surfaced in SQL tests; UI shows generic
  not-authorised messages.
- Error boundaries `src/app/error.tsx` / `global-error.tsx` with retry +
  prefilled report link.

## 11. Backups & recovery

- Neon managed backups/PITR (plan-dependent); documented restore drill in
  Phase 4.
- Rollback: Vercel instant rollback to previous deployment; migrations are
  forward-only with additive changes (expand/contract); DB restore procedure
  in `DEPLOYMENT_GUIDE.md`. `scripts/db-migrate.sh` prefers
  `DATABASE_URL_UNPOOLED` for DDL.

## 12. Supply chain

- Lockfile committed (`package-lock.json`); `npm ci` in CI.
- Runtime dependencies kept minimal (`next`, `react`, `@supabase/supabase-js`,
  `@supabase/ssr`, Radix primitives, `lucide-react`, `recharts`, `motion`,
  `zod`, `clsx`, `tailwind-merge`, `class-variance-authority`).
- `npm audit` in Phase 4 gate; Dependabot enablement documented.
- No remote scripts, no eval, strict TypeScript.

## 13. Verification evidence

| Control | Test |
| --- | --- |
| Student isolation (requests, events, students, guardians) | `db/tests/03_rls_isolation.sql` |
| Warden hostel isolation & unassigned write denial | `03_rls_isolation.sql` |
| Deactivated warden/student denied | `03_rls_isolation.sql` |
| Invalid transitions / forged state rejected | `04_workflow_functions.sql` |
| Version conflict under concurrent actions | `04_workflow_functions.sql` |
| Duplicate active request blocked by index | `04_workflow_functions.sql` |
| Append-only events & audit (UPDATE/DELETE fail) | `05_append_only_audit.sql` |
| Correction cannot alter state/events | `06_corrections.sql` |
| Direct table writes denied to authenticated | `03_rls_isolation.sql`, `05_append_only_audit.sql` |
| Group membership RLS, max 6, lead-only mutation, mate search | `db/tests/15_group_exit_requests.sql` |
| Rate-limit table isolation, atomic fixed window, service_role only | `db/tests/16_rate_limits.sql` |
| Screenshot/follow-up table isolation, validation, public-safe projection, delete audit | `db/tests/17_issue_screenshots_followups.sql` |
| Security headers/CSP, `/sw.js` headers, `/api/*` never cached offline | `tests/unit/security-headers.test.ts`, `tests/e2e/security.spec.ts`, `tests/e2e/pwa.spec.ts` |
| Rate limiter hashing/fallback/reset math + DB resilience classification/retry | `src/lib/__tests__/rate-limit.test.ts`, `src/lib/db/__tests__/resilience.test.ts` |
| UI role guards / unassigned hostel screen | `tests/e2e/authorization.spec.ts` |
| No secrets in client bundle | build check + manual grep (no DB URL/`service_role` in `.next/static`) |

## 14. Incident response (lightweight)

1. Contain: deactivate affected profile(s) (`profiles.status = 'inactive'`),
   revoke sessions, rotate Neon credentials/integration keys if leaked, roll
   back Vercel deployment if caused by a release.
2. Assess: query `administrative_audit_logs` by actor/entity/time; Vercel and
   Neon logs.
3. Notify: institution data protection officer / principal as per policy.
4. Remediate: patch + regression SQL/E2E test; document in `KNOWN_ISSUES.md` /
   `RELEASE_NOTES.md`.
5. Post-incident: update this policy and `DECISIONS.md`.

## 15. Known limitations (documented, tracked)

- Live backend is Neon Postgres (migrations `0001..0018` applied); the planned
  Supabase adapter was never built. SQL migrations/RLS/RPCs are verified
  against PostgreSQL 17 in Docker with a Supabase-compatible `auth` shim plus
  live Neon verification of applied migrations/objects.
- Demo-mode role guards are client-side by design (prototype backend).
- Integration API rate limit remains in-memory per warm instance (KI-013);
  app routes use the distributed DB-backed limiter.
- Issue screenshots are stored inline in Postgres with no automatic retention
  job yet (KI-014); owner deletion after resolution/closure is audited.
- Dependency vulnerability scanning and penetration testing are Phase 4 items.
