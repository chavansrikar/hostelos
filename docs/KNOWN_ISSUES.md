# HOSTELOS — Known Issues & Limitations

Updated at the end of every session. Severity: 🔴 high · 🟠 medium · 🟡 low.

| ID | Severity | Area | Issue | Impact | Workaround / next step |
| --- | --- | --- | --- | --- | --- |
| KI-001 | 🟠 | Backend | No hosted Supabase project credentials in the build environment; Supabase adapter + migrations are verified on local Postgres 17 (auth shim) but not against a hosted Supabase instance. | Live production-mode integration untested end-to-end. | Follow `DEPLOYMENT_GUIDE.md` §5; run SQL tests against staging; verify `/login` with Supabase env vars. |
| KI-002 | 🟠 | i18n | Telugu and Hindi translations are engineering drafts written for UX completeness, not reviewed by native/institutional translators. | Institutional terminology/legal notices may need wording changes before production. | Native review checklist (O-10); all strings centralised in `src/i18n/`. |
| KI-003 | 🟡 | Voice | Web Speech API support varies by browser/device (Firefox lacks speech recognition; some devices lack Telugu/Hindi TTS voices). | Voice features unavailable for some users. | Full typed/touch fallbacks; capability notices; Phase 3 optional server STT/TTS adapter. |
| KI-004 | 🟡 | Demo | Demo mode stores data in browser localStorage and enforces authorization client-side only. | Not a security boundary — demo only. | Clearly labelled DEMO banner; production uses Supabase RLS/RPCs. |
| KI-005 | 🟡 | Demo | Optional photo evidence in demo mode is kept in memory/session only and is not persisted across reloads. | Photo preview lost on refresh. | Production upload adapter (private bucket, Phase 3). |
| KI-006 | 🟡 | Reports | PDF export uses the browser print dialog (print-optimised view), not a server-rendered PDF. | Output depends on browser print engine. | Manual print check (M-04); server PDF optional later. |
| KI-007 | 🟡 | Mobile | Camera live preview on some iOS Safari versions requires HTTPS and user gesture; tested via fake camera device in CI (not a physical phone). | Real-device permissions untested in CI. | Manual device check (M-02) before production. |
| KI-008 | 🟡 | Phase 3 | Visitor register, complaints, maintenance, lost & found, announcements UI, group exits, recurring permissions, notification channels (SMS/email/WhatsApp/push), CSV import are planned/designed only (schema or extension seams exist). | Not available in MVP UI. | See `FEATURE_ROADMAP.md` Phase 3. |
| KI-009 | 🟡 | Security | No external penetration test, dependency CVE scan or wired rate-limit service yet. | Production hardening incomplete. | Phase 4 backlog in `FEATURE_ROADMAP.md`. |

_Implementation-session findings are appended as they are discovered._
