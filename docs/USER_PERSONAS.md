# HOSTELOS — User Personas

These personas drive every UI and backend decision. They are based on typical
Indian degree-college hostel operations; institutional specifics remain open
decisions (see `DECISIONS.md`) until a partner college confirms them.

---

## P1 — Lakshmi Devi, 46, Hostel Warden (primary persona, Easy Mode)

- **Context:** Warden of Kaveri Boys Hostel (160 beds) for 9 years. Uses a
  mid-range Android phone; comfortable with WhatsApp voice notes and YouTube,
  not with English dashboards or typing long sentences.
- **Languages:** Telugu (primary), limited English reading, conversational
  Hindi.
- **Tech comfort:** Low-to-moderate. Reads icons and large labels; avoids
  forms with many fields; calls her son or a student when an app is confusing.
- **A day:** Wakes at 5:30 am, handles gate register, room issues, attendance
  calls from parents, approves 15–30 exits around lunch and evening, checks who
  is late after 9 pm.
- **Goals:** Know quickly who is asking to go out and why; approve or reject
  without typing; be sure who actually left and who actually came back; avoid
  arguments about "I told you yesterday".
- **Frustrations:** English-only screens, tiny grey text, 8-column tables,
  multi-step forms, having to scroll horizontally, apps that log her out, fear
  of pressing the wrong button.
- **What HOSTELOS gives her:** Easy Mode home with four giant picture buttons
  in Telugu; each request read aloud on tap; Approve/Reject as huge colour-
  coded buttons with spoken confirmation; a separate "Confirm Student Went
  Outside" at the gate; a "Students Currently Outside" list with late students
  on top; step-by-step illustrated tutorials she can replay; voice commands
  like "pending requests చూపించు" that always show what was understood before
  anything happens.
- **Design implication:** Warden Easy Mode is the *default*, not a setting she
  must find. Every label has an icon. Nothing destructive happens without a
  large confirmation.

---

## P2 — Arjun Reddy, 20, 3rd-year CSE Student (Student App)

- **Context:** Lives in Kaveri Boys Hostel room A-204. Spends evenings at the
  library, gym or city coaching; goes home to Warangal some weekends; visits a
  clinic across town occasionally.
- **Languages:** Telugu and English, reads both comfortably.
- **Tech comfort:** High; uses Swiggy, Instagram, UPI daily. Expects an app
  that feels like a modern consumer product.
- **Goals:** Get permission in seconds without walking to the warden's office;
  know whether it is approved before he reaches the gate; prove he came back
  on time; keep a record if there is a dispute.
- **Frustrations:** Paper slips, waiting for the warden, repeating his reason
  to the gate, not knowing whether his request was seen.
- **What HOSTELOS gives him:** A mobile-native app: tap "Request Exit", pick
  a reason category, dictate or type destination, set return time, optionally
  attach a photo, submit. A live status timeline (Submitted → Approved →
  Left → Returned). A "Confirm Return" button when he is back. Push-style
  in-app notifications. His own history, read-only.
- **Design implication:** Mobile-first at 360–430px, bottom navigation, bottom
  sheets, large touch targets, 16px+ inputs, safe-area support, optimistic
  but truthful status feedback, voice input with manual fallback.

---

## P3 — Dr. Rajeshwari Prasad, 54, College Owner / Dean of Student Affairs (Owner Console)

- **Context:** Institution-wide responsibility for student welfare and hostel
  administration across 4 hostels and ~430 residents. Works mostly on a laptop,
  sometimes checks her phone between meetings.
- **Languages:** English (primary), Telugu.
- **Tech comfort:** Moderate-to-high for email, Excel and ERP tools; expects
  professional, dense-but-clean enterprise software.
- **Goals:** At a glance: how many students are outside right now, how many are
  overdue, how many requests are pending and for how long, which hostel or
  department has unusual activity; monthly reports for management; confidence
  that wardens are acting and records cannot be tampered with; manage hostels,
  students, wardens and policy configuration.
- **Frustrations:** Numbers that don't reconcile between hostel and office;
  having to call every warden for a status; no audit trail when a parent
  disputes a late return; not knowing which warden is overloaded or untrained.
- **What HOSTELOS gives her:** A Linear/Stripe-grade console: KPI strip, live
  hostel-wise table, movement trend charts, overdue and pending alerts,
  detailed hostels/students/wardens administration, analytics with department
  and reason comparisons, exportable reports, correction workflow and a
  searchable append-only audit log. She cannot edit history — only request or
  review corrections.
- **Design implication:** Desktop-first responsive dashboard, collapsible
  sidebar, accessible data tables, filters, charts with text alternatives.

---

## P4 — Venkatesh, 23, Assistant Warden / Gate Desk (secondary warden persona)

- **Context:** Recent graduate working as assistant warden; covers evening gate
  duty across Kaveri blocks A and B. Comfortable with apps, uses Advanced Mode.
- **Goals:** Verify departures and returns quickly during the 6–8 pm rush;
  search a student by name or roll number; check history for a parent query;
  export the day's movement list.
- **What HOSTELOS gives him:** Optional Warden Advanced Mode with filters,
  search, expected-return list, overdue list, student profiles, daily reports
  and notifications — same permissions and same backend rules as Easy Mode.

---

## P5 — Srinivas Rao, 38, Warden of Godavari Boys Hostel (isolation persona)

- **Context:** Another hostel's warden, uses Hindi at home.
- **Guarantee:** He never sees Kaveri's students, requests, movements or
  reports. RLS and domain policies enforce by `hostel_id`; the UI shows only
  his assigned hostels.

---

## P6 — IT Administrator / Implementer (operational persona)

- **Goals:** Deploy on Vercel + Supabase, run migrations, configure policies,
  connect SSO later, verify backups and monitoring.
- **What HOSTELOS gives them:** Versioned SQL migrations with RLS + RPCs, a
  local SQL test harness, environment documentation, health endpoint, CI
  pipeline, demo/production separation, and a documented rollback path.

---

## P7 — Parent / Guardian (institutional stakeholder, no account in v1)

- **Interest:** Be informed when a ward requests an exit or is late.
- **v1 stance:** Guardian contact is stored only with institutional
  authorisation/consent, displayed only to authorised roles, and notification
  preferences are captured on the request. Automated SMS/email/WhatsApp
  delivery is designed as an integration seam (Phase 3) and is not simulated
  as if it were delivered.
