# HOSTELOS — User Journeys

Each journey lists the actor, preconditions, happy path, failure/edge paths,
and the acceptance checks that automated tests must mirror.

---

## J-01 — Student submits an exit request (happy path)

**Actor:** Arjun (student, Kaveri Boys Hostel, room A-204) · **Goal:** get
permission to leave for a medical appointment.

1. Arjun signs in on his phone → lands on Student Home showing "You are inside
   Kaveri Boys Hostel" and a large **Request Exit** button.
2. Taps **Request Exit** → new request screen (bottom sheet / page).
3. Picks reason category **Medical** (icon chip).
4. Dictates "City care clinic, Kothapet" with the microphone (Telugu or
   English); transcript appears as editable text (or he types it if
   unsupported/denied).
5. Sets expected return: date today, time 8:30 PM (or taps quick chip
   "Today 9:00 PM").
6. Optionally adds notes, optionally attaches a photo (camera prompt →
   preview → retake/remove) or skips.
7. Taps **Submit request** → confirmation screen + status timeline shows
   `PENDING` ("Waiting for warden Lakshmi Devi").
8. Student Home now shows the active request tracker; the **Request Exit**
   button is replaced by "View active request" (one active request rule).

**Edge/failure paths**
- Duplicate submit (button double tap / existing active request) → single
  request created; second attempt shows "You already have an active request".
- Expected return in the past → inline validation error (field-level +
  summary) — no request created.
- Missing reason/destination → inline errors.
- Camera denied → inline note, request still submittable without photo.
- Mic denied/unsupported → inline note, typing still works.
- Network/storage failure → error banner, input preserved.

**Automated checks:** E2E full journey (J-02 continues); unit tests for
validation, duplicate rule, workflow transitions.

---

## J-02 — Warden approves in Telugu Easy Mode (first-time tutorial)

**Actor:** Lakshmi Devi (warden, Kaveri Boys Hostel) · **Preconditions:**
Easy Mode default, language Telugu (or switched from pill).

1. Opens `/warden` → sees greeting, 4 big buttons. "Students Going Out" shows
   a badge with pending count.
2. Taps **Students Going Out** → first visit shows the 4-step illustrated
   tutorial (where pending requests are, how to view the reason, approve/reject,
   physical departure verification). She can skip or replay.
3. Sees Arjun's request card: name, room, "Medical" icon, destination,
   expected return, **Read aloud** button.
4. Taps **Approve** → large confirmation sheet repeats the summary ("Approve
   exit for Arjun Reddy? He will still need to be verified at the gate.") →
   confirms.
5. Success announcement (visual + aria-live + optional audio). Request moves
   to **Ready to Leave** section: **Confirm Student Went Outside**.
6. Offline/conflict case: if the request changed meanwhile
   (`VERSION_CONFLICT`), message "This request was just updated. Please reload"
   and no state change.

**Automated checks:** E2E (language, tutorial presence, approve → APPROVED,
audit + notification + no EXIT_VERIFIED yet); unit tests for policy/conflict.

---

## J-03 — Reject or ask for clarification

- **Reject:** warden taps Reject → must enter/select a short reason → confirms
  → state `REJECTED`; student notified with reason; request becomes read-only
  for the student; student may submit a new request (no active request now).
- **Clarify:** warden taps "Ask a question" → note required → state
  `NEEDS_CLARIFICATION`; student sees note, taps **Edit & resubmit**, edits
  fields, resubmits → `PENDING` again (version incremented); warden notified.
- **Student cancels:** student cancels a PENDING/APPROVED request → `CANCELLED`
  and warden's badge decreases.

**Automated checks:** unit + SQL tests for each transition, E2E for clarify
loop and reject reason requirement.

---

## J-04 — Physical departure verification at the gate

**Actor:** Lakshmi / gate warden · **Precondition:** request `APPROVED`.

1. Warden opens Going Out → "Ready to Leave" card for Arjun → taps **Confirm
   Student Went Outside**.
2. Confirmation shows name, room, destination, expected return, current time.
3. Confirms → request becomes `EXIT_VERIFIED`; append-only `EXIT_VERIFIED`
   movement event recorded with warden id + timestamp; student receives
   "You are marked as left the hostel"; owner dashboard outside count +1.
4. Duplicate tap / second device → one event only (`VERSION_CONFLICT` or
   `INVALID_TRANSITION`).
5. Student Home now shows "Outside — expected back by 8:30 PM" with **I have
   returned** disabled until back? (Button visible; tapping confirms return.)

**Automated checks:** E2E (owner dashboard reflects new outside student,
audit order), unit + SQL tests (event append-only, invalid transitions).

---

## J-05 — Return: student confirms, warden verifies

**Actor:** Arjun (student) then Lakshmi (warden).

1. Arjun returns and taps **I have returned** → confirmation sheet explains
   "Your warden will verify at the gate. This is not yet a verified return."
   → state `RETURN_PENDING`; event `RETURN_CONFIRMED` (not a verification);
   warden sees him in **Students Coming Back → Returned – please confirm**.
2. Lakshmi taps **Confirm Student Returned** → confirms at gate → state
   `RETURNED`; event `RETURN_VERIFIED`; request closed; student notified;
   movement history updated for both; owner today's returns +1.
3. Warden may also verify directly from EXIT_VERIFIED/OVERDUE (student did
   not tap) — same confirmation sheet.

**Variants**
- **Early return:** same flow; event metadata `earlyReturn: true`; no overdue.
- **Late return (overdue):** sweep flips `EXIT_VERIFIED → OVERDUE` when
  expected return passed; `OVERDUE_FLAGGED` event; warden sees late student at
  top of Coming Back and Outside lists; student sees "Late — please return and
  meet your warden" (factual, non-accusatory). Student confirmation →
  `RETURN_PENDING` with overdue preserved (`overdue_flagged_at` kept); warden
  verification → `RETURNED` with late flag.
- **Cancelled/rejected before exit:** cannot be verified out/in.
- **Failed verification:** no state change, error shown, nothing optimistic.

**Automated checks:** E2E full journey J-01→J-05 with audit order asserted;
unit tests for early/late/metadata; SQL tests for both RPCs + overdue sweep.

---

## J-06 — Overdue monitoring by owner

1. Owner signs in → Overview shows "Overdue returns" KPI and alert list with
   names, hostel, expected return, minutes late.
2. Owner opens Movement → sees overdue + outside lists; filter by hostel.
3. Owner cannot edit or close a request — only view; correction requests are
   the only change path.

**Automated checks:** E2E owner dashboard shows overdue seeded student; no edit
controls exist for movement records (assert absent).

---

## J-07 — Warden uses voice assistant (optional)

1. On `/warden/assistant`, warden taps the microphone and says (Telugu or
   English) "Show pending requests" / "పెండింగ్ రిక్వెస్ట్‌లు చూపించు".
2. Screen shows **"I understood: Show pending requests"** before doing anything.
3. Navigation intent → opens Going Out screen.
4. "Confirm student returned" → navigates to Coming Back with matching
   student highlighted and confirmation sheet requiring a tap; **never**
   verifies by voice alone.
5. Unsupported browser / denied mic / unknown phrase → typed command box,
   suggestion chips ("Show pending requests", "Show students outside", "Find
   a student", "Explain this screen") and help text remain usable.

**Automated checks:** unit tests for parser (en/te/hi, unknown, state-changing
flag), E2E typed-command path + confirm gate, voice-noop without mic.

---

## J-08 — Owner configures a hostel & warden

1. Owner → Hostels → **New hostel** → enters name, code, type, capacity,
   campus → created + audit logged.
2. Owner edits hostel capacity → audited.
3. Owner archives a hostel → status `archived` (not deleted); it disappears
   from assignment pickers but historical data remains.
4. Owner → Wardens → assign existing warden to hostel, deactivate warden →
   warden loses access immediately (session/redirect guarded by active status
   check on every request in SQL; demo guard on load).

**Automated checks:** unit tests for admin commands + audit; E2E create/edit
hostel; SQL test for deactivated warden access denial.

---

## J-09 — Data correction without rewriting history

1. Warden notices a request's expected return time was recorded wrong →
   opens request context → **Request correction** → describes the issue and
   proposed value.
2. Owner → Corrections → reviews → approves with note.
3. System stores the correction overlay on the request (`corrected_fields`)
   and writes audit rows for request + review; original movement events and
   timestamps are unchanged.
4. Student sees the corrected field with a "Corrected" marker.

**Automated checks:** unit + SQL tests (direct UPDATE of movement events and
audit logs fails; correction approval modifies only allowed fields).

---

## J-10 — Language & accessibility personalisation

1. Any user opens Settings/Preferences → selects తెలుగు → entire navigation
   and critical labels switch immediately; `<html lang="te">`.
2. Enables Large text, High contrast, Reduced motion, Voice guidance, Audio
   feedback → UI updates immediately and persists across reload/sign-out-in on
   the same browser profile (and in `user_preferences` in Supabase mode).
3. Warden switches Easy Mode → Advanced Mode → sidebar dashboard appears;
   switches back → four-action Easy home.

**Automated checks:** E2E language switch + persistence, viewport matrix with
no horizontal overflow, axe checks on key screens.

---

## J-11 — Owner reviews reports & exports

1. Owner → Reports → selects Weekly + date range → sees summary table
   (departures, returns, approvals, rejections, overdue, avg approval time,
   hostel breakdown).
2. **Export CSV** downloads a real file with data matching the table.
3. **Print / Save PDF** opens the browser print view with a clean report
   layout (no navigation chrome).

**Automated checks:** unit tests for report computation + CSV; E2E download
event + text match.

---

## J-12 — Session recovery / handoff

- Sign out clears demo session; signing in as another role lands on that
  role's home and no data from the previous role is displayed.
- Warden with two hostels sees combined data only for those hostels; a warden
  attempting `/warden/students/<other-hostel-student>` gets "Not authorised"
  state instead of data.
- Student attempting `/student/requests/<other-id>` gets "Not found / not
  authorised" without revealing content.
