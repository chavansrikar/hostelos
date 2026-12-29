# HOSTELOS — Known Issues & Limitations

Updated at the end of every session (last: 2026-12-29). Severity: 🔴 high · 🟠 medium · 🟡 low.

| ID | Severity | Area | Issue | Impact | Workaround / next step |
| --- | --- | --- | --- | --- | --- |
| KI-001 | 🟢 | Backend | Supabase adapter (F-056) was never built; the live DB is Neon Postgres with own auth (migrations `db/migrations/0001..0012` applied to Neon). Some older docs still mention Supabase. | Doc drift only; live backend works. | Treat `db/` + `src/lib/db/` + `src/lib/data/*server*` as source of truth; retire stale Supabase wording in docs. |
| KI-002 | 🟠 | i18n | Telugu and Hindi translations are engineering drafts written for UX completeness, not reviewed by native/institutional translators (includes feedback/update keys and 5 new `landing.*` keys from the NEXUS redesign). | Terminology/legal notices may need wording changes before production. | Native review checklist (O-10); all strings centralised in `src/i18n/`. |
| KI-003 | 🟡 | Voice | Web Speech API support varies by browser/device (Firefox lacks speech recognition; some devices lack Telugu/Hindi TTS voices). | Voice features unavailable for some users. | Full typed/touch fallbacks; capability notices; optional server STT/TTS adapter later. |
| KI-004 | 🟠 | Demo | Demo mode stores data in browser localStorage and enforces authorization client-side only. | Not a security boundary or shared database — each browser has its own dataset. | Clearly labelled DEMO banner; production uses `NEXT_PUBLIC_DATA_BACKEND=neon` with RLS/RPCs. |
| KI-005 | 🟡 | Demo | Optional photo evidence in demo mode is kept in memory/session only and is not persisted across reloads. | Photo preview lost on refresh. | Production upload adapter (private bucket, later). |
| KI-006 | 🟡 | Reports | PDF export uses the browser print dialog (print-optimised view), not a server-rendered PDF. | Output depends on browser print engine. | Manual print check (M-04); server PDF optional later. |
| KI-007 | 🟡 | Mobile | Camera live preview on some iOS Safari versions requires HTTPS and user gesture; tested via fake camera device in CI (not a physical phone). | Real-device permissions untested in CI. | Manual device check (M-02) before production. |
| KI-008 | 🟡 | Phase 3 | Visitor register, complaints, maintenance, lost & found, announcements UI, group exits, recurring permissions, notification channels (SMS/email/WhatsApp/push), CSV import are planned/designed only. | Not available in MVP UI. | See `FEATURE_ROADMAP.md`. |
| KI-009 | 🟡 | Security | No external penetration test, dependency CVE scan or distributed rate-limit service yet (issue reports have an in-memory per-IP rate limit). | Production hardening incomplete. | Phase 4 backlog in `FEATURE_ROADMAP.md`. |
| KI-010 | 🟢 | Deployment | Live Vercel deployment runs Neon backend (`NEXT_PUBLIC_DATA_BACKEND=neon`) with persisted issue/suggestion/feedback reports and website updates. | — | Verified live 2026-12-29: health backend neon, pages 200, API flows + smoke 34/34 PASS. |
| KI-011 | 🟢 | Testing | Resolved 2026-12-29: Playwright E2E/axe/responsive suite, load test and `.github/workflows/ci.yml` are in the repo; GitHub Actions run `52477054873` (commit `2eb2aa8`) is green for quality, SQL and E2E. | None. | Maintain as regression gate; E2E runs in demo mode (Neon paths covered by SQL tests, live smoke, live integration API checks). |
| KI-012 | 🟡 | Performance | Neon queries are remote (us-east-1) and each request costs noticeable latency (~seconds on cold/networked calls). | Slower page data loads than local demo mode. | `net.setDefaultAutoSelectFamilyAttemptTimeout(3000)` in `src/lib/db/client.ts`; consider connection pooling tuning / region alignment. |
| KI-013 | 🟢 | Integrations | Integration API rate limit is in-memory per warm server instance (120/min per key label) and API keys are static env values (`INTEGRATION_API_KEYS`). | Not a distributed quota; rotation requires env update + redeploy. | Documented in D-024 + API_DOCUMENTATION §9; move limiter to shared store (Upstash/Postgres) when scale requires. |

_Implementation-session findings are appended as they are discovered._
