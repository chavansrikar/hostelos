# HOSTELOS — Test Cases

Test IDs map to automated tests where implemented. Status column is updated
with evidence in `docs/PROJECT_STATUS.md` / final handoff. (`AUTO` = automated,
`MANUAL` = manual checklist.)

## Workflow domain (unit — `src/lib/domain/__tests__/workflow.test.ts`)

| ID | Case | Expected | Type |
| --- | --- | --- | --- |
| WF-01 | DRAFT + submit → PENDING | allowed | AUTO |
| WF-02 | PENDING + approve/reject/clarify → APPROVED/REJECTED/NEEDS_CLARIFICATION | allowed | AUTO |
| WF-03 | NEEDS_CLARIFICATION + resubmit → PENDING | allowed | AUTO |
| WF-04 | APPROVED + verifyExit → EXIT_VERIFIED | allowed | AUTO |
| WF-05 | APPROVED + confirmReturn → rejected | INVALID_TRANSITION | AUTO |
| WF-06 | EXIT_VERIFIED + confirmReturn → RETURN_PENDING | allowed | AUTO |
| WF-07 | EXIT_VERIFIED + verifyReturn (direct) → RETURNED | allowed | AUTO |
| WF-08 | OVERDUE + confirmReturn → RETURN_PENDING | allowed | AUTO |
| WF-09 | OVERDUE + verifyReturn → RETURNED | allowed | AUTO |
| WF-10 | RETURN_PENDING + verifyReturn → RETURNED | allowed | AUTO |
| WF-11 | RETURNED/REJECTED/CANCELLED + any action | rejected | AUTO |
| WF-12 | PENDING/NEEDS_CLARIFICATION/APPROVED/DRAFT + cancel → CANCELLED | allowed | AUTO |
| WF-13 | EXIT_VERIFIED/OVERDUE/RETURN_PENDING/RETURNED + cancel | rejected | AUTO |
| WF-14 | APPROVED + reject | rejected (must be PENDING) | AUTO |
| WF-15 | EXIT_VERIFIED + sweep(true) → OVERDUE; sweep(false) → no change | conditional | AUTO |
| WF-16 | Exhaustive: every state × every action matches allowed table | matrix | AUTO |
| WF-17 | Active states set = all except RETURNED/REJECTED/CANCELLED | exact | AUTO |
| WF-18 | Role allowed for each action (approve/verify = warden; confirmReturn/cancel = student) | exact | AUTO |

## Policies / authorization (unit — `policies.test.ts`)

| ID | Case | Expected | Type |
| --- | --- | --- | --- |
| AU-01 | Student creates request only for self | allowed self, denied others | AUTO |
| AU-02 | Student reads only own request | denied other's | AUTO |
| AU-03 | Warden approves/verifies only assigned hostel | allowed assigned, denied unassigned | AUTO |
| AU-04 | Warden with two hostels allowed for both | allowed | AUTO |
| AU-05 | Super admin cannot approve/reject/verify/cancel | denied | AUTO |
| AU-06 | Student cannot approve/verify | denied | AUTO |
| AU-07 | Warden cannot create requests or confirm return for student | denied | AUTO |
| AU-08 | Super admin manages hostels/wardens/students/settings; others denied | exact | AUTO |
| AU-09 | Inactive warden denied verify/approve | denied | AUTO |
| AU-10 | Correction review super admin only; warden/owner-student can request for scope | exact | AUTO |

## Commands / demo backend (unit — `commands.test.ts`)

| ID | Case | Expected | Type |
| --- | --- | --- | --- |
| CM-01 | Seed invariants: one active request per student, events for every exited/returned request, audit references valid ids | pass | AUTO |
| CM-02 | Submit creates PENDING request, audit `request.submit`, notification to wardens of that hostel only | pass | AUTO |
| CM-03 | Submit while active request exists → `DUPLICATE_ACTIVE_REQUEST` | error | AUTO |
| CM-04 | Submit with past expected return / empty destination / short reason → `VALIDATION` | error | AUTO |
| CM-05 | Approve sets APPROVED, version+1, audit, student notification, **no movement event** | pass | AUTO |
| CM-06 | Approve with stale version → `VERSION_CONFLICT`; state unchanged | error | AUTO |
| CM-07 | Warden unassigned approves → `FORBIDDEN` | error | AUTO |
| CM-08 | Reject without note → `VALIDATION`; with note → REJECTED + notification | both | AUTO |
| CM-09 | Clarify requires note → NEEDS_CLARIFICATION; resubmit updates fields → PENDING | pass | AUTO |
| CM-10 | Cancel from PENDING/APPROVED → CANCELLED; cancel after EXIT_VERIFIED → rejected | pass/error | AUTO |
| CM-11 | Verify exit only from APPROVED; creates EXIT_VERIFIED event with actor/time; sets exitedAt; notifies student + owner | pass | AUTO |
| CM-12 | Confirm return only from EXIT_VERIFIED/OVERDUE; state RETURN_PENDING not RETURNED; event RETURN_CONFIRMED; late flag from OVERDUE | pass | AUTO |
| CM-13 | Verify return from RETURN_PENDING/EXIT_VERIFIED/OVERDUE → RETURNED; event metadata earlyReturn/lateReturn; returnedAt ≥ exitedAt | pass | AUTO |
| CM-14 | Double verify return (second with old version) → `VERSION_CONFLICT`, only one event | error | AUTO |
| CM-15 | Sweep overdue flips only EXIT_VERIFIED requests past expectedReturnAt; idempotent second run = 0 | pass | AUTO |
| CM-16 | Overdue then confirm → verify: returned request keeps overdueFlaggedAt | pass | AUTO |
| CM-17 | Correction request: allow-listed fields only (state/destination? reject unknown keys), then approve merges overlay, original fields kept, audit rows; student/warden cannot review | pass/error | AUTO |
| CM-18 | Admin: create hostel (code unique), update, archive (students remain, history kept), create warden, assign hostels, deactivate warden → warden's commands forbidden | pass | AUTO |
| CM-19 | Admin: assign room updates occupancy; invalid room/hostel mismatch validation | pass | AUTO |
| CM-20 | Settings update audited; max active request / grace respected by stats | pass | AUTO |
| CM-21 | Events and audit entries are never mutated by any command (same ids persist, count monotonic) | pass | AUTO |
| CM-22 | Sign-in/sign-out/session; deactivated user cannot sign in | pass | AUTO |
| CM-23 | Mark notification read / mark all read affects only own notifications | pass | AUTO |
| CM-24 | Emergency report creates emergency notification to assigned wardens + audit | pass | AUTO |

## Time, analytics, reports, i18n, voice (unit)

| ID | Case | Expected | Type |
| --- | --- | --- | --- |
| AN-01 | IST↔UTC conversion round-trip incl. date boundary (00:30 IST = prev day 19:00 UTC) | exact | AUTO |
| AN-02 | "Today" boundary uses institution timezone | exact | AUTO |
| AN-03 | KPI counts: inside = active students − outside; outside = EXIT_VERIFIED+OVERDUE+RETURN_PENDING? (outside until verified returned) | exact | AUTO |
| AN-04 | Pending/overdue/today's departures & returns computed from events/timezone | exact | AUTO |
| AN-05 | Hostel comparison rows cover all active hostels; occupancy = occupied/capacity rooms | exact | AUTO |
| AN-06 | Reason distribution sums to requests in range; approval rate & avg approval time (decidedAt−submittedAt) correct on fixture | exact | AUTO |
| AN-07 | Report builder daily/weekly/monthly totals consistent with KPIs | exact | AUTO |
| AN-08 | CSV export escapes commas/quotes/newlines; header row correct | exact | AUTO |
| I18N-01 | All keys present in en exist in te and hi with non-empty values | pass | AUTO |
| I18N-02 | Critical keys translated (not identical fallback for te/hi) | pass | AUTO |
| VOI-01 | Parser: "show pending requests" → intent navigate going-out | pass | AUTO |
| VOI-02 | Parser Telugu "పెండింగ్ రిక్వెస్ట్‌లు చూపించు" → same intent | pass | AUTO |
| VOI-03 | "find Arjun" → find_student with name | pass | AUTO |
| VOI-04 | "confirm student returned" → mutation intent flagged isMutation=true, never executed without confirm | pass | AUTO |
| VOI-05 | Unknown phrase → help intent, no crash | pass | AUTO |
| VOI-06 | "explain this button"/"help" → help | pass | AUTO |

## SQL / RLS (Postgres 17, `supabase/tests/`)

| ID | Case | Expected | File |
| --- | --- | --- | --- |
| DB-01 | Schema objects, constraints & indexes exist | pass | 01_schema.sql |
| DB-02 | RPC happy paths: submit → decide → verify_exit → confirm_return → verify_return | pass | 02_workflow.sql |
| DB-03 | Invalid transitions rejected (`INVALID_TRANSITION`) | error | 02_workflow.sql |
| DB-04 | Stale version rejected (`VERSION_CONFLICT`) | error | 02_workflow.sql |
| DB-05 | Duplicate active request rejected (`DUPLICATE_ACTIVE_REQUEST`) | error | 02_workflow.sql |
| DB-06 | Reject/clarify require note; reject/resubmit flows | pass/error | 02_workflow.sql |
| DB-07 | sweep_overdue only eligible; idempotent | pass | 02_workflow.sql |
| DB-08 | Student sees own requests/events/student row only | pass | 03_rls_isolation.sql |
| DB-09 | Student cannot read other's profile/guardian/notifications | denied/0 rows | 03_rls_isolation.sql |
| DB-10 | Warden sees only assigned hostel data; unassigned RPC → `FORBIDDEN` | pass/error | 03_rls_isolation.sql |
| DB-11 | Direct insert/update/delete on exit_requests/movement_events/audit by authenticated fails | error | 03_rls_isolation.sql |
| DB-12 | Deactivated warden denied read + RPC | denied/error | 03_rls_isolation.sql |
| DB-13 | Super admin can read all but cannot call decide/verify (FORBIDDEN) | error | 03_rls_isolation.sql |
| DB-14 | UPDATE/DELETE on movement_events & audit logs raises for any role incl. superuser | error | 05_append_only_audit.sql |
| DB-15 | Corrections: request + review; approve merges overlay only allowed fields; events untouched; non-admin review denied | pass/error | 06_corrections.sql |
| DB-16 | verify_exit by non-assigned warden → FORBIDDEN; by super admin → FORBIDDEN | error | 04_concurrency_authz.sql |
| DB-17 | confirm_return from APPROVED → INVALID_TRANSITION (approval ≠ exit) | error | 04_concurrency_authz.sql |
| DB-18 | Two sequential decide calls with same version: first succeeds, second VERSION_CONFLICT | pass/error | 04_concurrency_authz.sql |

## End-to-end (Playwright, `tests/e2e/`)

| ID | Case | Expected | Spec |
| --- | --- | --- | --- |
| E2E-01 | Landing loads, demo notice, language switch, navigate to login | no errors | landing.spec.ts |
| E2E-02 | Golden journey (student → warden Telugu Easy Mode → owner → return → audit) | complete | golden-journey.spec.ts |
| E2E-03 | Duplicate request blocked in student UI | message shown | exit-clarify-reject.spec.ts |
| E2E-04 | Reject requires reason; clarify → edit → resubmit → warden approves | complete | exit-clarify-reject.spec.ts |
| E2E-05 | Warden Easy Mode: four actions, tutorial first visit + replay, large buttons, Telugu labels | pass | warden-easy-mode.spec.ts |
| E2E-06 | Coming Back: overdue first, confirm returned; student confirm return path | pass | warden-easy-mode.spec.ts |
| E2E-07 | Voice assistant typed commands en/te; mutation requires confirmation; unsupported speech notice | pass | voice-assistant.spec.ts |
| E2E-08 | Student voice/camera unsupported notices + manual submit works; photo preview via fake camera (optional) | pass | student-new-request.spec.ts |
| E2E-09 | Preferences persist across reload (language, large text, high contrast, mode, reduced motion) | pass | preferences.spec.ts |
| E2E-10 | Owner admin: create hostel, edit, archive; create warden/assign; student room assign | pass | owner-admin.spec.ts |
| E2E-11 | Owner analytics & reports: charts/table render, CSV download content, print view report | pass | owner-reports.spec.ts |
| E2E-12 | Corrections: warden requests → owner approves → marker visible; no edit controls on movement | pass | corrections-audit.spec.ts |
| E2E-13 | Authorization guards: student can't open other's request; warden blocked on unassigned hostel student; role home redirects | pass | authorization.spec.ts |
| E2E-14 | Responsive matrix 320–1440 on key pages: no horizontal overflow | pass | responsive.spec.ts |
| E2E-15 | Accessibility: axe scan on key pages (0 serious/critical), keyboard-only warden approval | pass | accessibility.spec.ts |
| E2E-16 | Sign out clears session; sign in as another role lands on its home | pass | authorization.spec.ts |

## Manual checks (Phase 4)

| ID | Case | Expected | Type |
| --- | --- | --- | --- |
| M-01 | TalkBack/VoiceOver reads warden card + actions in order | usable | MANUAL |
| M-02 | iOS Safari speech recognition prefix (`webkitSpeechRecognition`), permission denial | graceful | MANUAL |
| M-03 | Telugu/Hindi TTS voices present/absent | graceful | MANUAL |
| M-04 | Print/PDF report layout | clean | MANUAL |
| M-05 | 200% browser zoom on owner overview & warden home | no clipping | MANUAL |
| M-06 | Offline during submit → error shown, data intact | graceful | MANUAL |
