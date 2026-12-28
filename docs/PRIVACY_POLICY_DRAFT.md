# HOSTELOS — Privacy Policy (DRAFT)

> **DRAFT — NOT LEGAL ADVICE.** This document is an engineering draft to guide
> the institution's own privacy notice and consent design. Before production
> use, the institution must have this reviewed by qualified counsel and must
> issue its own notice under applicable Indian law, including the Digital
> Personal Data Protection Act, 2023 and rules made thereunder. Critical
> notices and translations must be professionally reviewed (no unverified
> machine translation).

## 1. Who is responsible

For institutional hostel operations, the **college/institution** operating
HOSTELOS is the data fiduciary (or equivalent controller) that determines the
purposes and means of processing student and staff personal data. HOSTELOS is
the software platform used by the institution. The institution is responsible
for lawful basis/consent, notice, retention decisions, access/correction
handling and grievance redressal.

## 2. What data we process

| Category | Data | Source | Purpose |
| --- | --- | --- | --- |
| Identity & academic | Name, roll number, department, academic year, college email, phone | Institution records / student profile | Account, hostel administration |
| Hostel records | Hostel, room/building, warden assignment, student status | Institution records | Room allocation, security, verification |
| Movement records | Exit requests: destination, reason category, student-provided explanation, expected return, notes; warden decisions and notes; timestamps of approvals, physical departures and returns; overdue flags; who verified | Student, warden, system | Permission and safety workflow, accountability, audit |
| Optional evidence | A photo the student chooses to attach as supporting information (e.g., appointment slip) | Student (optional) | Helps the warden review the request. Never used for face recognition or identity tracking. |
| Emergency report | Short text note (no location data collected) | Student | Alerting hostel wardens to an assistance request |
| Account & security | Login events, actions in audit logs, role, account status | System | Security, accountability, dispute resolution |
| Preferences | Language, accessibility settings, warden mode, tutorial completion | User | Accessibility and personalisation |
| Communications | In-app notifications; guardian contact details where institutional policy permits | System / institution | Updates about request status |

**Not collected:** continuous or background location/GPS; biometric
identifiers; face images for recognition; raw audio recordings; contacts,
photos, or files from the device; advertising identifiers.

## 3. Voice, camera and optional evidence

- **Speech-to-text** runs through the device/browser's speech service when
  available. HOSTELOS does not record, upload or retain raw audio. The
  transcript is inserted into an editable field and reviewed by the user
  before submission. If the browser's speech service is unavailable or the
  microphone is denied, the user can type everything instead.
- **Camera** is activated only when the student explicitly taps "Add photo"
  and grants browser permission. A preview is shown with retake/remove/skip
  options. Photos are optional; the request can be submitted without one. In
  demo mode the image never leaves the browser session.
- **No biometric processing** is performed on photos. Face recognition is
  prohibited by design.

## 4. Why we process data (purposes)

1. Administering hostel exit permissions and verifying physical departures
   and returns for student safety.
2. Providing wardens and the institution's authorised administration with
   operational visibility (who is outside, overdue, pending).
3. Maintaining auditable institutional records to resolve disputes and meet
   lawful institutional obligations.
4. Accessibility and localisation of the service.
5. Security and misuse prevention of the platform.

Movement data is **not** used to automatically accuse, score, discipline or
profile students. Overdue status is a factual timing flag presented to wardens
and administration; any disciplinary or welfare action follows the
institution's own human due process.

## 5. Legal basis / consent (to be confirmed by institution counsel)

Depending on the institution's legal analysis, processing may rely on
legitimate uses / consent / contractual necessity under applicable law. The
institution should obtain student and staff acceptance of its hostel policies
and privacy notice at admission/onboarding and should provide a clear
withdrawal/grievance path (withdrawal may limit hostel-permission services).

## 6. Who can access data

| Actor | Access |
| --- | --- |
| Student | Own profile, own requests, own movement history, own notifications and preferences |
| Hostel warden | Students, requests, movement events and reports of **assigned hostels only** |
| Super admin (institution administration) | Institution-wide operational data, audit logs, settings, guardian contact where authorised |
| Other students / other hostels' wardens | No access (enforced by row level security) |
| Service providers (hosting, database, messaging) | Only as processors under contract with the institution; Vercel/Supabase hosting with industry-standard safeguards |
| Parents/guardians | No account in v1; may receive notifications only if the institution enables a channel and the student/guardian consent exists |

## 7. Retention

Default retention is configured in `system_settings.retention_days` (default
1095 days for movement records after closure) with audit logs retained for 5
years; notifications 180 days; evidence photos (if enabled) 90 days after
closure. See `DATA_RETENTION_POLICY.md`. The institution must confirm
retention periods with counsel.

## 8. Security

Row level security and server-side authorisation, least privilege, append-only
movement events and audit logs, TLS in transit, encryption at rest, separation
of duties (owner cannot alter movement records), no secrets in client code.
Details in `SECURITY_POLICY.md`.

## 9. Rights and grievances

The institution's notice must explain how students/staff can: access their
data (profile, movement history), request correction (via
`correction_requests`, which never silently rewrite history), raise a
grievance, and contact the Data Protection Officer / Grievance Officer
appointed by the institution (details to be inserted by the institution).
Users can also withdraw consent for optional features (photo, voice) without
losing core access — those features are always optional.

## 10. Children's data

Hostel residents are typically 17+; if any resident is a minor, the institution
must ensure appropriate parental/guardian consent and safeguards per
applicable law.

## 11. Cross-border transfers

Hosting providers may store data in regions outside India. The institution
must select Supabase/Vercel regions consistent with its legal obligations and
document transfers in its notice.

## 12. Changes

Material changes require a new notice version, institutional approval and
communication to users; version history tracked in `docs/DECISIONS.md` /
`RELEASE_NOTES.md`.

## 13. Institution responsibilities checklist (for policy approval)

- [ ] Approve privacy notice text and translations (Telugu/Hindi/English).
- [ ] Confirm legal basis for processing and consent capture at admission.
- [ ] Nominate Data Protection / Grievance Officer and contact channel.
- [ ] Confirm retention periods (movement records, audit logs, photos).
- [ ] Approve whether optional photo evidence is enabled.
- [ ] Approve guardian contact use and notification channels.
- [ ] Approve incident response and breach notification procedure.
- [ ] Confirm Supabase/Vercel hosting region and vendor agreements.
- [ ] Conduct DPIA-style review before enabling any biometric/RFID integration.
