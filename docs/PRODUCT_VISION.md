# HOSTELOS — Product Vision

## 1. One-line vision

**HOSTELOS is the digital operating system for hostel life in Indian colleges:
every student movement is permitted, verified, visible and accountable — in the
warden's own language, with interfaces simple enough for anyone to use.**

## 2. The problem

Hostel operations in most colleges still run on fragmented paper registers,
WhatsApp messages and verbal permissions:

- **Wardens** juggle a gate register, a request notebook and phone calls. Exit
  permissions are granted verbally and recorded later, if at all. Many wardens
  are comfortable in Telugu or Hindi, not English; some have limited reading
  proficiency or low digital confidence. Existing "college ERP" screens are
  built for English-speaking administrators, not for the person at the gate at
  10 pm.
- **Students** wait at the warden's office for a signature, repeat their reason
  to three people, and have no record of what they submitted or when they are
  expected back.
- **Owners / college management** get numbers only at month-end, if at all.
  There is no reliable view of who is outside right now, who is late, which
  hostel is overloaded, or whether approvals are being delayed — and no audit
  trail when a record is disputed.
- **Institutional risk**: manual registers are editable by anyone, easily lost,
  and provide no privacy boundary between hostels or between students.

## 3. The product

One platform with three first-class experiences:

| Experience | User | Promise |
| --- | --- | --- |
| **Owner Console** | College owner / dean / super admin | Institutional truth: occupancy, live movement, overdue students, hostel & department comparisons, reports, audit, secure administration. |
| **Warden Easy Mode (default) + Advanced Mode** | Hostel wardens | Four giant actions on a phone or tablet, in Telugu/English/Hindi, with voice help: see who wants to go out, approve with one tap, confirm at the gate that they actually left, confirm when they actually returned. Zero tables, zero jargon. |
| **Student App** | Hostel residents | A premium mobile experience: request an exit in under 30 seconds (voice, categories, optional photo), track status live, confirm return, see personal history. |

## 4. Core workflow we make trustworthy

```
Student drafts & submits ─► Warden approves / rejects / asks clarification
        │                                   │
        │                                   ▼
        │                    APPROVED (permission only — not proof of leaving)
        │                                   │
        │                    Warden at gate: "Confirm Went Outside"
        │                                   ▼
        │                    EXIT_VERIFIED ──(expected return passes)──► OVERDUE
        │                                   │                              │
        │                    Student: "I have returned" (not proof)        │
        │                                   ▼                              ▼
        │                    RETURN_PENDING ──────────────────────────────┘
        │                                   │
        │                    Warden at gate: "Confirm Returned"
        │                                   ▼
        │                             RETURNED (append-only event + audit)
```

Every step is a separate, attributed event (who, what, when, from which role),
immutable once written, with corrections only through an audited correction
request. Approval is never confused with physical departure; a student's
return tap is never confused with verified entry.

## 5. Human-centred principles

1. **Warden dignity first.** We do not treat low digital literacy as
   incapability. Easy Mode uses large targets, icons, colour + text + voice,
   familiar words and minimal choices. A warden can complete the daily
   approval → departure → return loop without reading English or typing.
2. **Voice is an assistant, not an authority.** Voice can read, explain,
   navigate and pre-fill. It can never approve, reject or verify without an
   explicit confirmation tap on screen.
3. **Local language by default where the user prefers it.** Telugu, Hindi and
   English with a prominent selector that remembers the choice.
4. **Accessible by construction.** Large text, high contrast, reduced motion,
   audio feedback, full keyboard support and semantic HTML/ARIA.
5. **Privacy by design.** Collect the minimum (no continuous GPS, no face
   recognition, no covert recording, no raw audio retention). Guardian contact
   is visible only where the institution authorises it. Movement data is never
   converted into accusations or disciplinary risk scores.
6. **Institutional accountability.** Nobody — including the owner — can
   silently rewrite history. Every administrative action lands in an audit log.

## 6. Tenets and anti-goals

**Tenets**
- Configuration over hard-coding: hostels, capacity, policies (grace periods,
  max active requests), departments, academic years and holidays are data.
- Multi-hostel, multi-campus, multi-warden from day one; strict isolation.
- Demo is explicitly labelled and deterministic; production is the same domain
  model backed by PostgreSQL + Row Level Security.
- Extend through stable seams: CSV imports, ERP/SIS, RFID/access-control and
  native clients are adapters, never rewrites.

**Anti-goals (for v1)**
- Not a disciplinary surveillance system, not a biometric attendance system,
  not a social network, not a fee/payroll ERP.
- Not a chat app between wardens and students.
- Not an LLM that executes privileged operations.
- Not a generic hostel "dashboard" with fake numbers.

## 7. Who it serves

- **Primary end users:** hostel wardens (including low digital-literacy and
  non-English-preferring users) and hostel students.
- **Primary buyer / operator:** college owner, dean of student affairs,
  hostel office administrators.
- **Secondary:** security desk staff at hostel gates, parents/guardians
  (notifications only, no direct account in v1), IT staff (deployment, SSO).

## 8. Success measures

| Dimension | Measure |
| --- | --- |
| Student friction | Median exit request submission < 30 seconds; zero physical visits needed until the gate. |
| Warden usability | A first-time warden completes approve → departure → return verification in Easy Mode without English or manual help; task success ≥ 95% in moderated tests. |
| Operational truth | Live "students outside" count reconciles with gate register; 100% of verified movements have an attributed event within 60 s. |
| Safety | Overdue returns surfaced to wardens and owner within one sweep interval; pending requests never older than the configured SLA without escalation. |
| Accountability | 100% of administrative actions and state changes in the append-only audit log; corrections traceable to requester, approver and reason. |
| Privacy & security | RLS isolation tests pass; no student can read another student's data; no warden can read an unassigned hostel. |
| Accessibility | WCAG 2.2 AA on critical warden and student journeys; works at 320px width with no horizontal overflow. |

## 9. Scope of the first release

**Essential MVP (shipped in this build):** three experiences, full exit/return
workflow with physical verification, overdue handling, warden Easy Mode with
Telugu/English/Hindi + voice + tutorials, accessibility settings, student
request/tracking/return, owner live overview, hostel/student/warden
administration, audit log, corrections, analytics, reports (CSV + print PDF),
notifications, demo data layer + verified Supabase schema/RLS/RPCs.

**Next (documented, not in MVP):** visitor/guest register UI, complaints,
maintenance, lost & found UI (schema planned), group exits, recurring passes,
SMS/email/WhatsApp/push delivery, CSV bulk import UI, native apps, SSO/ERP/RFID
integrations. See `FEATURE_ROADMAP.md` and `FEATURE_REGISTRY.md`.
