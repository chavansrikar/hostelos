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
| Password/identity | Supabase Auth (email + password); future SSO (SAML/OIDC) via Supabase Auth without schema change. |
| Session tokens | Short-lived JWT access token + rotating refresh token managed by Supabase SSR helpers; `proxy.ts` refreshes cookies when Supabase mode is enabled. |
| Profile linkage | `profiles.id = auth.users.id`; role/scope resolved server-side from `profiles`, `students`, `wardens`, `hostel_wardens`. |
| Account status | `profiles.status = 'inactive'` blocks all RLS reads/writes via `private.is_active_user()` check in helper functions and policies. |
| Deactivation | Immediate; tokens no longer yield data. |
| Warden reset access | Audited admin action; production resets credentials through Supabase Auth admin API (no password viewing). |
| Demo sign-in | Explicitly labelled role quick-login, no credential claims; demo session stored client-side only. |
| Brute force | Supabase Auth rate limits + optional CAPTCHA; application-level cooldowns on request submit. |

## 3. Authorization

- RLS + RPC checks are the authority (see `AUTHORIZATION_MATRIX.md` and
  `supabase/migrations/0003_rls.sql`).
- `private` schema holds helper functions; `USAGE` granted to `authenticated`,
  `EXECUTE` granted explicitly per function; helpers are `security definer`
  with `set search_path = ''` and fully qualified object names.
- Client never receives the service-role key; only the anon key.
- Optimistic concurrency (`version`) prevents stale/duplicate transitions;
  `SELECT … FOR UPDATE` serialises concurrent RPCs on the same row.

## 4. Input validation & injection prevention

- Client + domain validation with zod schemas (`src/lib/domain/validation.ts`).
- DB CHECK constraints and enum types as the last line of defence.
- All Supabase queries parameterised (`supabase-js` / RPC arguments only — no
  string-built SQL).
- Output escaped by React; no `dangerouslySetInnerHTML` with user content.
- URL/`link` fields in notifications rendered only through internal router
  paths (`/student/...`, `/warden/...`), never external redirects.
- Uploads (Phase 3): MIME allow-list (`image/jpeg|png|webp`), 5 MB max, magic
  byte check, EXIF strip, private bucket + signed URLs.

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

- HTTPS/TLS everywhere (Vercel + Supabase managed certificates).
- Supabase encrypts data at rest; backups encrypted.
- Client storage: demo only stores demo data + preferences. Production stores
  only Supabase session tokens (managed cookies/localStorage by
  `@supabase/ssr`).
- Optional evidence photos are never stored in demo mode; production uses a
  private bucket with retention lifecycle.

## 7. Secrets management

- `.env*` ignored by git; only `.env.example` with empty placeholders is
  committed.
- Vercel environment variables per environment (Development, Preview,
  Production); GitHub Actions secrets for CI/deploy tokens.
- `SUPABASE_SERVICE_ROLE_KEY` and DB passwords are server/CI-only — never
  `NEXT_PUBLIC_*`.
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

- Auth: Supabase rate limits; client cooldown after 3 failed attempts
  (documented; server limits authoritative).
- Request submission: partial unique index (one active request per student) +
  UI double-submit guard.
- RPC mutations: version check makes retries safe; duplicate verify attempts
  fail with `VERSION_CONFLICT`/`INVALID_TRANSITION`.
- API route `/api/health`: static, no DB access, no secrets.
- Future: Upstash/edge rate limit on auth-adjacent endpoints; Vercel WAF.

## 10. Error handling & monitoring

- Stable error codes (see `API_DOCUMENTATION.md`); no stack traces or DB
  details shown to users; no PII echoed in logs.
- `/api/health` for availability checks. Production: Vercel analytics/logs +
  optional Sentry (Phase 4) with PII scrubbing; audit log as business-level
  observability.
- Failed authorization attempts surfaced in SQL tests; UI shows generic
  not-authorised messages.

## 11. Backups & recovery

- Supabase managed daily backups (PITR available on paid plans); retention per
  plan; documented restore drill in Phase 4.
- Rollback: Vercel instant rollback to previous deployment; migrations are
  forward-only with additive changes (expand/contract); DB restore procedure
  in `DEPLOYMENT_GUIDE.md`.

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
| Student isolation (requests, events, students, guardians) | `supabase/tests/03_rls_isolation.sql` |
| Warden hostel isolation & unassigned write denial | `03_rls_isolation.sql` |
| Deactivated warden/student denied | `03_rls_isolation.sql` |
| Invalid transitions / forged state rejected | `04_workflow_functions.sql` |
| Version conflict under concurrent actions | `04_workflow_functions.sql` |
| Duplicate active request blocked by index | `04_workflow_functions.sql` |
| Append-only events & audit (UPDATE/DELETE fail) | `05_append_only_audit.sql` |
| Correction cannot alter state/events | `06_corrections.sql` |
| Direct table writes denied to authenticated | `03_rls_isolation.sql`, `05_append_only_audit.sql` |
| UI role guards / unassigned hostel screen | `tests/e2e/authorization.spec.ts` |
| No secrets in client bundle | build check + manual grep (no `SERVICE_ROLE` in `.next/static`) |

## 14. Incident response (lightweight)

1. Contain: deactivate affected profile(s) (`profiles.status = 'inactive'`),
   rotate Supabase keys if leaked, roll back Vercel deployment if caused by a
   release.
2. Assess: query `administrative_audit_logs` by actor/entity/time; RLS logs in
   Supabase.
3. Notify: institution data protection officer / principal as per policy.
4. Remediate: patch + regression SQL/E2E test; document in `KNOWN_ISSUES.md` /
   `RELEASE_NOTES.md`.
5. Post-incident: update this policy and `DECISIONS.md`.

## 15. Known limitations (documented, tracked)

- Hosted Supabase integration is not exercised in this environment (no
  project credentials); SQL migrations/RLS/RPCs are verified against
  PostgreSQL 17 with a Supabase-compatible `auth` shim.
- Demo-mode role guards are client-side by design (prototype backend).
- No rate-limiting service wired yet (Supabase Auth built-ins only).
- Dependency vulnerability scanning and penetration testing are Phase 4 items.
