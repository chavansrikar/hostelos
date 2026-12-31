# HOSTELOS — Release Notes

## 0.2.0-landing3 — 2026-12-31 (blue hostel-building logo mark, refined landing content)

**Focus:** replace the old door glyph with a blue hostel-building logo mark adapted to the ACE college context (D-041) and refine the landing page into a clear, professional overview without duplicate cards, CTAs, notices or labels.

### Changed
- **Building logo mark (`src/components/shared/logo.tsx`):** `HostelMark` replaces the `DoorOpen` glyph inside `LogoMark` — arched dome over a pitched roof, two-storey hostel block with four upper windows, balcony ledge, central double doors with side windows, plinth and three entry steps, drawn in `currentColor` as white on the flat ACE-blue `--primary` tile (light `#0a47a9`, dark `#2f6fd6`, high-contrast `#0a47a9`). Glyph sizes bumped in `Logo` (`sm/md/lg` → `size-5/size-6/size-7`) and `shell.tsx` call sites (`size-8` tile → `size-5` icon, `size-9` tile → `size-6` icon).
- **PWA icons, favicon, offline notice:** `scripts/generate-pwa-icons.py` now renders the building mark on a flat `#0a47a9` background (no gradients) and also writes a 16/32/48 `src/app/favicon.ico`; regenerated `public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png` and `src/app/favicon.ico`. `public/offline.html` shows the building mark on a flat blue tile. `public/sw.js` cache bumped `hostelos-pwa-v1` → `hostelos-pwa-v2` so returning PWAs discard the old cached door/favicon assets.
- **Landing content (`src/app/page.tsx`):** header keeps the official ACE logo (`ace-header-logo`) + HOSTELOS lockup, gold `AceNoticeStrip`, theme toggle and sign-in; nav trimmed to `#roles` / `/updates` / `/feedback` / `#campus` (`xl+`); header `DemoPill` removed. Hero keeps the ACE chip, rewritten professional headline/sub, primary "Sign in to the demo" (`landing-login-link`), secondary "See how it works" → `#roles`, `InstallAppButton` (`pwa-install`) and a compact inline language row (`lang-en/te/hi`); second hero badge removed. Demo honesty is a single compact card (`landing.demoTitle`/`landing.demoBody` + the single `DemoPill`; `DemoBanner` no longer rendered on landing, still used on `/login`). Roles section `#roles` ("Who it's for" / "One platform, three focused experiences") has three cards without per-card sign-in links. Feature pillars, CTA band, repeated campus yellow notice and footer demo pill removed. ACE campus section keeps `ace-campus-section`, `ace-official-link` and all required details (email, phone, `10-acre campus`, `5,130 students`, `Monday–Saturday`); footer keeps report/feedback/updates/GitHub links.
- **i18n:** rewrote `landing.headline`/`sub`/`rolesEyebrow`/`rolesTitle`/`roleOwnerBody`/`roleWardenBody`/`roleStudentBody` in `en`/`te`/`hi`; deleted 14 dead landing keys (`landing.badge`, `landing.pillar1Title`..`pillar4Body`, `landing.platformEyebrow`, `landing.platformTitle`, `landing.ctaBandTitle`, `landing.ctaBandBody`, `landing.footer`). Dictionaries now **1921 keys** each (`BRAND_ALLOWLIST` remains only `app.name`; all `CRITICAL_KEYS` landing entries preserved).
- **Tests:** `tests/e2e/theme.spec.ts` landing regression now also asserts the building-mark SVG path in the header HOSTELOS link, a single visible `demo-pill` with no `demo-banner`, three `#roles` cards and no duplicate `landing-cta-login`. `tests/e2e/pwa.spec.ts` cache name updated to `hostelos-pwa-v2`. E2E total stays **49**.

### Verification (local, 2026-12-31)
- `npx tsc --noEmit` clean · `npm run lint` clean · `npx vitest run` **241/241 PASS** (21 files; 1921-key i18n guards) · `npm run test:sql` **36/36 PASS** (`/tmp/opencode/sql-landing3.log`).
- Focused Playwright (`theme`, `responsive`, `accessibility`, `localization`, `pwa`) **25/25 PASS** (`/tmp/opencode/e2e-landing3-focused.log`); full `NODE_OPTIONS=--dns-result-order=ipv4first npx playwright test` **49/49 PASS** (`/tmp/opencode/e2e-landing3-full.log`, ~2.3 min) + post-SW-bump `pwa.spec.ts` **2/2 PASS** (`/tmp/opencode/e2e-landing3-pwa.log`) and `pwa.test.ts` **3/3 PASS**.
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS (`/tmp/opencode/neon-build-landing3.log`) · demo build PASS (`/tmp/opencode/demo-build-landing3.log`) · local production smoke **41/41 PASS** (`/tmp/opencode/smoke-local-landing3.log`). Local landing HTML: `ace-logo.svg` 2 refs, `ace-header-logo` 1, `ace-notice-strip` 1, `hos-logo-mark` 3, `landing-title` 1, `demo-pill` 1, building path 3, zero `demo-banner`, zero `landing-small-boxes`, zero `landing-cta-login`, zero "Warden Easy Mode", zero old door path.
- Visual QA at 320/360/390/768/1024/1280 light + 360/1280 dark + te/hi 1280: `scrollWidth == clientWidth` at every width, no overlapping header children, ACE logo 85×28 mobile / 104×36 `sm+`, nav visible only at `xl+` (1280), single demo pill visible, 3 role cards; screenshots `/tmp/opencode/shots/landing-v3-{320,360,390,768,1024,1280}.png`, `landing-v3-{360,1280}-dark.png`, `landing-v3-{1280-te,1280-hi}.png`.

### Deployment + live verification (2026-12-31)
- **Deployed live 2026-12-31** (commit `3d7536d`, deployment `dpl_FHL58C8SZ7ej8DFeSZ4THjoNRDZX` / `hostelos-rffsb6m3z-chavansrikars-projects.vercel.app`, aliased to https://hostelos-os.vercel.app).
- `GET /api/health` → `200` `status:"ok" backend:"neon" backendReady:true integrationApi:true`; `/ace-logo.svg` → `200 image/svg+xml` 41,703 bytes; `/favicon.ico` → `200 image/vnd.microsoft.icon` 4,201 bytes; `/icons/icon-512.png` 12,281 bytes, `/icons/icon-maskable-512.png` 6,357 bytes, `/icons/icon-192.png` 4,774 bytes, `/icons/apple-touch-icon.png` 2,690 bytes; `/sw.js` 200 with `hostelos-pwa-v2`; `/offline.html` has the building mark + flat `#0a47a9` tile; legacy `https://hostelos-kappa.vercel.app/` → `308` to canonical; canonical `/` returns 200 with CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`, COOP, Referrer-Policy, Permissions-Policy.
- Live landing HTML: `ace-logo.svg` (2 refs), `ace-header-logo` (1), `ace-notice-strip` (1), `hos-logo-mark` (3), `header-login-link` (1), `landing-title` (1), `data-testid="demo-pill"` (1), building path (3), `id="roles"` (1), new headline present; zero `demo-banner`, `landing-small-boxes`, `landing-cta-login`, `"Warden Easy Mode"` and old door path.
- **Live smoke: 41/41 PASS** (`SMOKE_BASE_URL=https://hostelos-os.vercel.app node scripts/smoke.mjs`, log `/tmp/opencode/smoke-live-landing3.log`) using a temporary untracked copy with Chromium IPv4 host-resolver mapping + raised timeouts, removed after the run; no host-specific changes committed.

---

## 0.2.0-landing2 — 2026-12-31 (remove all landing preview tiles, official ACE college logo in header)

**Focus:** finish the landing cleanup from user feedback — remove all four small preview boxes (not just the outer Warden card) and put the official ACE Engineering College logo in the header beside the HOSTELOS logo (D-040; supersedes the small-box part of D-039).

### Changed
- **Landing hero (`src/app/page.tsx`):** deleted `previewTiles` and the entire `landing-small-boxes` 2×2 grid; hero is now a single left-aligned column (`max-w-3xl`) with the headline, copy, CTAs, ACE campus chip and language buttons. Removed now-unused `Clock`, `DoorOpen`, `LogOut`, `Volume2` icon imports. No "Warden Easy Mode" card, no preview tiles, no tile labels.
- **Official college logo in header:** downloaded `https://www.aceec.ac.in/wp-content/uploads/2025/07/ACE-Logo.svg` (41,703 bytes, vector paths only) to `public/ace-logo.svg` and rendered it at the start of the landing header (`data-testid="ace-header-logo"`, `src="/ace-logo.svg"`, `alt` = localized `ace.campusTitle`, `width={1726}` `height={479}`) inside a plain white bordered tile beside the HOSTELOS `LogoMark`/`Logo` link. Height utilities use `!` (`h-7! sm:h-9!`) because the global `img { height: auto }` rule would override plain utilities; the header cluster is `shrink-0`. Logo is self-hosted (no hotlink, CSP-safe) and stays legible in light + dark themes. Gold `AceNoticeStrip`, theme toggle, `demo-pill` (`md+`) and sign-in stay.
- **Header nav breakpoint:** landing section nav links now appear at `xl+` (`hidden xl:flex`) so the added college logo cannot overlap nav items at 1024px; header remains a clean single line at 320–1280px in English/Telugu/Hindi.
- **i18n:** no new keys; still **1935 keys** each in `en`/`te`/`hi` (`alt` reuses `ace.campusTitle`).
- **Tests (`tests/e2e/theme.spec.ts`):** landing regression now asserts the header ACE logo is visible, has alt `"ACE Engineering College, Ankushapur"` and `src="/ace-logo.svg"`, and actually loads (`img.complete && img.naturalWidth > 0`); asserts no "Warden Easy Mode" heading/text, no `landing-small-boxes`, and none of the four tile labels ("Students Going Out", "Students Coming Back", "Students Currently Outside", "Help / Voice Assistant"). E2E total stays **49**.

### Verification (local, 2026-12-31)
- `npx tsc --noEmit` clean · `npm run lint` clean · `npx vitest run` **241/241 PASS** (21 files; 1935-key i18n guards) · `npm run test:sql` **36/36 PASS** (`/tmp/opencode/sql-landing2.log`).
- Focused Playwright (`theme`, `responsive`, `accessibility`, `localization`) **23/23 PASS** (`/tmp/opencode/e2e-landing2-focused.log`); full `NODE_OPTIONS=--dns-result-order=ipv4first npx playwright test` **49/49 PASS** (`/tmp/opencode/e2e-landing2-full.log`, ~2.1 min).
- `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS (`/tmp/opencode/neon-build-landing2.log`) · demo build PASS (`/tmp/opencode/demo-build-landing2.log`) · local production smoke **41/41 PASS** (`/tmp/opencode/smoke-local-landing2.log`); rendered local landing HTML has `ace-logo.svg`, `ace-header-logo` (1), `ace-notice-strip` (1), `hos-logo-mark` (3), zero `landing-small-boxes`, zero "Warden Easy Mode" and zero tile labels.
- Header geometry checked with Chromium at 320/360/390/768/1024/1280 in en/te/hi: no horizontal overflow (`scrollWidth == clientWidth`), no overlapping header children, ACE logo loaded at 85×28 mobile / 104×36 `sm+`, nav fits at 1280 (en 626px/te 537px/hi 431px with 75px+ spare). Visual QA screenshots at 1280/1024/768/390/360/320 light + 1280/360 dark (`/tmp/opencode/shots/landing-final-*.png`): official college logo + HOSTELOS lockup clean in both themes, no preview boxes.

### Deployment + live verification (2026-12-31)
- **Deployed live 2026-12-31** (commit `092441b`, deployment `dpl_7zgCPwVxgp2qHiS2WQkCcFYLuMTt` / `hostelos-olkgw9z9w-chavansrikars-projects.vercel.app`, aliased to https://hostelos-os.vercel.app).
- `GET /api/health` → `200` `status:"ok" backend:"neon" backendReady:true integrationApi:true`; legacy `https://hostelos-kappa.vercel.app/` → `308` to `https://hostelos-os.vercel.app/`; `/ace-logo.svg` → `200` `content-type: image/svg+xml`, `content-length: 41703`.
- Live landing HTML: `ace-logo.svg` present (2 refs incl. RSC payload), `ace-header-logo` (1), `ace-notice-strip` (1), `hos-logo-mark` (3), `header-login-link` (1); `landing-small-boxes` (0), `"Warden Easy Mode"` (0), tile labels (0).
- **Live smoke: 41/41 PASS** (`node scripts/smoke.mjs https://hostelos-os.vercel.app`, log `/tmp/opencode/smoke-live-landing2.log`) with temporary IPv4 host-resolver mapping + raised timeouts in an untracked copy removed after the run; no host-specific changes committed.

---

## 0.2.0-landing — 2026-12-31 (landing hero: remove Warden preview card, restore tinted small boxes)

**Focus:** apply user feedback on the D-038 landing hero — remove the complete Warden Easy Mode preview card box, bring back the earlier compact tinted small-box design that looked nicer, and keep the ACE branding/logo at the top of the header (D-039).

### Changed
- **Landing hero (`src/app/page.tsx`):** removed the outer white Warden Easy Mode preview card entirely — card wrapper/border/shadow, preview header (`Logo` + "Warden Easy Mode" label + `DemoPill`), neutral `surface-2` tiles, and the voice-confirm footer note. Restored the previous compact tile styling as a standalone 2×2 grid (`data-testid="landing-small-boxes"`, `aria-hidden="true"`) of four rounded tinted tiles (`border-brand/25 bg-brand-50/70`, `border-success/25 bg-success-50/70`, `border-info/25 bg-info-50/70`, `border-violet/25 bg-violet-50/70`) with gradient icon squares (Students Going Out, Students Coming Back, Students Currently Outside, Help / Voice Assistant). Removed the unused `CheckCircle2` import.
- **Header/ACE branding unchanged:** gold `AceNoticeStrip` above the sticky header, ACE logo mark (`LogoMark` on mobile, full `Logo` `sm+`), language buttons, theme toggle, header `demo-pill` (`md+`) and sign-in link all remain at the top of the landing page.
- **i18n:** deleted the now-unused `landing.easyMode` key from `en`/`te`/`hi`; dictionaries are now **1935 keys each** (`BRAND_ALLOWLIST` remains only `app.name`).
- **Tests:** added a Playwright regression test in `tests/e2e/theme.spec.ts` — ACE notice strip contains "ACE Engineering College", header HOSTELOS link is visible, no "Warden Easy Mode" heading/text exists, and the `landing-small-boxes` grid is visible with 4 tiles.

### Verification (local, 2026-12-31)
- `npx tsc --noEmit` clean · `npm run lint` clean · `npx vitest run` **241/241 PASS** (21 files; 1935-key i18n guards) · `npm run test:sql` **36/36 PASS** · `npx playwright test` **49/49 PASS** (`/tmp/opencode/e2e-landing-1.log`, ~2.2 min; includes new landing regression) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS (`/tmp/opencode/neon-build-landing.log`) · demo build PASS (`/tmp/opencode/demo-build-landing.log`) · local production smoke **41/41 PASS** (`/tmp/opencode/smoke-local-landing.log`; landing HTML has `landing-small-boxes` + `ace-notice-strip`, zero "Warden Easy Mode").
- Visual QA at 1280px/360px, light + dark (`/tmp/opencode/shots/landing-new-{1280,360,360-dark,1280-dark}.png`): preview card gone, four tinted small boxes standalone, ACE header strip/logo intact, no horizontal overflow (`scrollWidth = clientWidth = 1280` desktop).

### Deployment + live verification (2026-12-31)
- **Deployed live 2026-12-31** (commit `aaa6a7a`, deployment `dpl_5iAvxMoqZNqn6SDnF9gKTa8EVkXY` / `hostelos-22ab2rf1d-chavansrikars-projects.vercel.app`, aliased to https://hostelos-os.vercel.app).
- `GET /api/health` → `200` `status:"ok" backend:"neon" backendReady:true integrationApi:true`; legacy `https://hostelos-kappa.vercel.app/` → `308` to `https://hostelos-os.vercel.app/`; `/` returns 200 with CSP, HSTS, `nosniff`, `X-Frame-Options: DENY`, COOP, Referrer-Policy, Permissions-Policy.
- Live landing HTML contains `landing-small-boxes` (1), `ace-notice-strip` (1), `hos-logo-mark` (3), `header-login-link` (1); `"Warden Easy Mode"` is absent (0 matches).
- **Live smoke: 41/41 PASS** (`node scripts/smoke.mjs https://hostelos-os.vercel.app`, log `/tmp/opencode/smoke-live-landing.log`) — landing, public pages, security headers, PWA, owner/monitor/warden/student routes, modules/management, full request lifecycle, zero console/page errors. Temporary Chromium IPv4 `--host-resolver-rules` mapping + raised timeouts were used in an untracked temp copy on this dev host and removed after the run; no host-specific changes are committed.

---

## 0.2.0-ui — 2026-12-31 (plain ACE campus UI, mobile fit and stability fixes)

**Focus:** remove the AI-looking NEXUS ornaments and technical copy everywhere; make HOSTELOS look and feel like an ordinary, trustworthy ACE campus portal; make every shell fit small phones/WebViews; keep the codebase simple for humans to maintain and ready to mount into a unified ACE website/app later (D-038, `docs/DESIGN_SYSTEM.md`).

### Changed
- **Plain visual system (D-038):** deleted the NEXUS decorative CSS layer (orbs, grid fade, orbit rings, pulse dots, gradient text/buttons, glass panels/blur, command deck, mono uppercase eyebrows/chips, hover shadows/lifts). Cards are flat `--surface` with 1px `--border`; primary buttons/logo mark/FAB are solid ACE blue (`--primary #0a47a9` light, `#2f6fd6` night) with white `--on-primary`; secondary public scope `.hos-cosmos` is now only plain background/foreground/link tokens.
- **Landing, login and public pages:** landing rebuilt as a plain ACE page (notice strip, plain hero with `landing-title`, ACE campus chip, solid CTAs + `pwa-install`, Warden Easy Mode preview card with `demo-pill` visible `sm+`, five plain feature cards, three role cards, demo notice and ACE footer with official link and public links). Removed floating `GEOFENCE ±10 m return check`, `AUDIT STREAM Append-only · sealed`, `GATE NODE ONLINE`, `ACE // 01`; login/report/feedback/updates/status copy and layouts simplified. All existing `landing-*`, `ace-campus-*`, `demo-pill`, language, theme and form testids preserved.
- **App shells and pages:** owner/warden/student/monitor/modules shells now use solid sticky headers (`bg-surface/95 pt-[env(safe-area-inset-top)]`, no backdrop blur), wrapping `min-h-16` header rows with safe right clusters, plain sidebar footer (`HOSTELOS · ACE Campus`), plain table headers, overlay `var(--overlay)` without blur, safe-area-padded drawers, plain page eyebrows, and solid student bottom nav. Duplicate owner “Live operations”/“Historical analysis” eyebrows and the `LIVE` pill removed. Module card hover now changes border/background only (no shadow/translate).
- **i18n:** rewrote English/Telugu/Hindi copy for the plain UI and deleted **16 dead keys** (13 NEXUS keys + `owner.overview.liveEyebrow`/`liveBadge`/`historicalEyebrow`); dictionaries now **1936 keys each**; `BRAND_ALLOWLIST` is only `app.name`. `font-mono` is reserved for functional codes/references (issue references, canteen/print codes, IDs, URLs, annotation indices, error details).
- **Mobile/WebView fit:** body safe-area left/right padding, safe-area bottom on student nav/footer/drawers, `100dvh` with `100vh` fallbacks for older browsers, 16px form controls at `<=767px` (prevents iOS focus zoom), `overflow-wrap` and `min-w-0` wrapping, 320px public/owner/student/warden/modules coverage added to Playwright responsive matrix.
- **Maintainability/integration readiness:** documented the plain design system, mobile rules and sub-website structure in `docs/DESIGN_SYSTEM.md` §11 (route groups/shared shells, tokens + primitives as the only styling layer, `NEXT_PUBLIC_SITE_URL`/root-relative assets, data-driven nav, adapters/API seams, typed i18n dictionaries).

### Fixed
- **Sign-in landed mid-scroll on mobile:** global `html { scroll-behavior: smooth }` interrupted Next.js route scroll reset after tapping a demo account, leaving top content (greeting/heading) hidden under the sticky header. Removed global smooth scrolling; verified all demo roles land at `scrollY = 0` at 360px.
- **Remaining NEXUS class/CSS leftovers removed** from source and docs (`docs/DESIGN_SYSTEM.md` rewritten; historical NEXUS notes remain only in old release notes/decisions).
- **Smoke resilience:** `scripts/smoke.mjs` now self-heals non-cancelable active requests from interrupted runs (student geofence return confirm + warden verify return) before submitting a new request, in addition to canceling cancelable states.

### Verification (local, 2026-12-31)
- `npx tsc --noEmit` clean · `npm run lint` clean · `npx vitest run` **241/241 PASS** (21 files) · `npm run test:sql` **36/36 PASS** · `npx playwright test` **48/48 PASS** (`/tmp/opencode/e2e-ui-plain-2.log`; incl. 320px public/owner/student/warden + modules, theme/axe/localization/PWA/security/group/issues) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS · demo build PASS · local production smoke **41/41 PASS** (`/tmp/opencode/smoke-local-ui.log`).
- Visual inspection of plain landing/login/report/report status/updates/student/warden/owner at 360px and landing/owner at 1280px (`/tmp/opencode/shots/`): plain layout, no horizontal overflow, no ornaments; student sign-in lands at top (`scrollY 0`).

### Deployment + live verification (2026-12-31)
- **Deployed live 2026-12-31** (commit `01677af`, deployment `dpl_CJbMyjpj23XVu916CQuX4huG1BCF` / `hostelos-rnpmx9zad-chavansrikars-projects.vercel.app`, aliased to https://hostelos-os.vercel.app):
  - `GET /api/health` → `200` `{"status":"ok","service":"hostelos","version":"0.2.0","backend":"neon","backendReady":true,"database":"configured","demoData":true,"integrationApi":true,...}`; legacy `https://hostelos-kappa.vercel.app/` → `308` to `https://hostelos-os.vercel.app/` (bare `hostelos.vercel.app` remains owned by another team, `409`).
  - `/`, `/login`, `/report`, `/feedback`, `/report/status`, `/updates`, `/offline.html`, `/manifest.webmanifest`, `/sw.js` and `/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png` → `200` with expected content types; `/sw.js` sends `cache-control: no-cache, no-store, must-revalidate` + `service-worker-allowed: /`; `/` sends CSP, HSTS, `x-content-type-options: nosniff`, `x-frame-options: DENY`, COOP, Referrer-Policy and Permissions-Policy.
  - Plain UI live: hidden NEXUS strings (`GEOFENCE`, `AUDIT STREAM`, `GATE NODE`, `ACE // 01`) absent from live landing HTML; plain landing markers/testids present. API guards verified (`GET /api/issues/status?ref=HOS-BAD` → `422 VALIDATION`; unauthenticated `/api/exit-requests/mates` → `401 NOT_AUTHENTICATED`).
  - **Live smoke: 41/41 PASS** (`node scripts/smoke.mjs https://hostelos-os.vercel.app`, log `/tmp/opencode/smoke-live-ui.log`) — owner/monitor/warden/student routes, modules, full request lifecycle, PWA/security headers, zero console/page errors. This dev host needed a temporary Chromium IPv4 `--host-resolver-rules` mapping + raised timeouts; the patch was reverted before commit and is not in the repo.
  - **Self-heal verified on live data:** stranded `EXIT_VERIFIED` request `776efbed-dbeb-4daa-beb1-2b1376501b67` (`student@hostelos.demo`, roll `24CS042`, "City Central Library", created 2026-12-30 18:14 UTC) completed to `RETURNED` at `2026-12-31 04:56:31 UTC` via the student geofence + warden verify flow; smoke request `7da9db79-e08b-445e-91ae-336938758b8b` submitted and `RETURNED` at `04:57:36 UTC`; no active requests remain for that student.

---

## 0.2.0-resilience — 2026-12-30 (group exits, annotated issue screenshots + follow-ups, production hardening, installable PWA)

**Focus:** ship the four requested resilience/UX upgrades on the live ACE portal — group exit requests from one phone, crash-resistant API/DB path with load distribution, annotated issue reporting with post-resolution follow-up/deletion and public tracking, and an installable PWA with an API-safe service worker. Student points/stars is captured only as future backlog (D-037).

### Added
- **Group exit requests (F-096, D-033):** one lead can include up to 5 companions (max 6 incl. lead) on an exit request from the student app. Companions must be active students of the same hostel with no other active request participation; search via `search_exit_request_mates` / `GET /api/exit-requests/mates`. Shared single lifecycle and warden decision; companions read the request and receive mirrored notifications; only the lead mutates. Migration `0016_group_exit_requests.sql` (`exit_request_members`, triggers, RLS helpers, `save_exit_draft_v2`, `submit_exit_request_v3`, `resubmit_exit_request_v2`, `exit_request_members_view`, legacy wrappers), SQL test `15_group_exit_requests.sql`. Demo `DEMO_DB_VERSION = 4`, `student4@hostelos.demo` (`stu-131` Kiran Kumar). Group badges/member lists in student, warden (Easy/Advanced), owner, monitor and history views; picker max 6.
- **Production hardening & load resilience (F-097/F-100, D-034):**
  - DB pool bounded (`max 5`, connect 10s, query 15s, statement 12s, idle 15s), transient-error classification with exponential-jitter retries (`withDbRetry`), timeout helper (`withDbTimeout`), `/api/health` bounded 2.5s DB probe returning `503 degraded`, transient route failures → `503` + `Retry-After: 2`.
  - Distributed fixed-window rate limiting (`0017_rate_limits.sql`: private `api_rate_limit_windows` + atomic SECURITY DEFINER `consume_rate_limit` for `service_role`; `src/lib/rate-limit.ts`) with hashed keys and per-instance memory fallback; wired into login (IP + email), `/api/command`, `/api/exit-requests/mates`, `/api/issues` submit, `/api/issues/status` lookup and follow-up, `/api/issues/screenshot` delete (`429 RATE_LIMITED` + `Retry-After`). SQL test `16_rate_limits.sql`.
  - NeonStore: fetch timeouts/retries/backoff, queued-command idle wait, online/offline tracking with refresh on reconnect; `SyncIndicator` surfaces offline/syncing.
  - Strict production CSP/security headers in `next.config.ts` (self-only connect/script/style without `unsafe-eval`, `object-src 'none'`, `frame-ancestors 'none'`, HSTS, `nosniff`, `X-Frame-Options: DENY`, Referrer-Policy, Permissions-Policy, COOP, no framework banner); `tests/unit/security-headers.test.ts`, `tests/e2e/security.spec.ts`.
  - `scripts/db-migrate.sh` prefers `DATABASE_URL_UNPOOLED` for reliable DDL.
- **Issue screenshots, annotations, public status tracker & post-resolution follow-ups (F-098, D-035):**
  - `/report` supports one optional screenshot (PNG/JPEG/WebP ≤12 MB input, compressed client-side to max edge 1280 / JPEG quality ladder) with an annotation tool (arrow, pin, circle/region, comment text; normalized 0..1 coordinates; undo/clear/remove; max 40 annotations).
  - Migration `0018_issue_screenshots_followups.sql`: private `issue_report_screenshots` + `issue_report_followups` (no direct grants), `private.validate_issue_screenshot`, 10-arg `submit_issue_report`, public-safe `get_issue_report_status(reference)` (strips reporter identity/contact, UA, diagnostics, page URL, internal ids), `add_issue_followup` (only resolved/closed; `feedback` or `suggestion`; identity snapshot from verified session), super_admin-only `owner_delete_issue_screenshot` (only resolved/closed; audit `issue_report.delete_screenshot`). SQL test `17_issue_screenshots_followups.sql`.
  - Public tracker `/report/status` (lookup by `HOS-XXXXXXXX`, shows annotated screenshot, resolution note, follow-ups, and follow-up form once resolved/closed); owner `/owner/issues` shows screenshot/follow-up indicators, screenshot view/delete after resolution, follow-up list. Linked from report success (`report-track-link`).
  - Pure helpers `src/lib/issues/{screenshot,presentation}.ts`; 78 new i18n keys (dictionaries now **1952 keys** each en/te/hi).
- **Installable PWA & offline notice (F-099, D-036):** full manifest (standalone, 192/512/maskable icons, `/report` and `/report/status` shortcuts), root metadata (`manifest`, icons, apple-touch-icon, `appleWebApp`, legacy `apple-mobile-web-app-capable`), early `beforeinstallprompt` capture, `PwaBoot` + `InstallAppButton` (Chromium prompt / iOS Safari hint; landing hero CTA). `public/sw.js` (`hostelos-pwa-v1`) precaches offline notice/manifest/favicon/icons, never intercepts/caches `/api/*`, non-GET, cross-origin, range or `_rsc`; network-first navigations with trilingual self-contained `public/offline.html` fallback; cache-first only static assets; `/sw.js` served `no-store` + `Service-Worker-Allowed: /`; registration only production or `NEXT_PUBLIC_PWA_DEV=1`.
- **Tests:** `src/lib/__tests__/{rate-limit,pwa}.test.ts`, `src/lib/db/__tests__/resilience.test.ts`, `src/lib/domain/__tests__/group.test.ts`, `src/lib/data/__tests__/group-requests.test.ts`, `src/lib/issues/__tests__/screenshots.test.ts`, `tests/unit/security-headers.test.ts`, Playwright `tests/e2e/{group-exit,issue-screenshots,pwa,security}.spec.ts`; `tests/e2e/helpers.ts` now waits for hydrated `html[data-lang]`; hidden screenshot file input labelled for axe. `scripts/smoke.mjs` extended (+2 checks: security headers, PWA assets) → 41 checks.

### Fixed
- Strict Mode double auto-lookup on `/report/status` replaced with `autoLookupRef` keyed on initial reference.
- Hidden screenshot file input has accessible `aria-label` (axe `label` violation).
- Cold-compile E2E localization flake fixed by waiting for hydrated `html[data-lang]` in `gotoReady`.

### Future backlog (not implemented)
- **Student points/stars** captured as F-101 / D-037 only; requires consent/privacy/ethics review, no code/tables/fields in this release.

### Verification (local, 2026-12-30)
- `npx tsc --noEmit` clean · `npm run lint` clean (0 warnings) · `npx vitest run` **241/241 PASS** (21 files) · `npm run test:sql` **36/36 PASS** (migrations `0001..0018`, tests `00..17`) · `npx playwright test` **45/45 PASS** (`/tmp/opencode/e2e-full-3.log`) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` PASS (`/tmp/opencode/neon-build.log`) · local smoke **41/41 PASS** (`/tmp/opencode/smoke-local.log`).
- Live Neon migrations `0016`–`0018` applied via `scripts/db-migrate.sh` (unpooled); verified `schema_migrations` rows and new tables/RPCs (`exit_request_members`, `api_rate_limit_windows`, `issue_report_screenshots`, `issue_report_followups`; `search_exit_request_mates`, `exit_request_members_view`, `consume_rate_limit`, 10-arg `submit_issue_report`, `get_issue_report_status`, `add_issue_followup`, `owner_delete_issue_screenshot`).
- **Deployed live 2026-12-30** (commit `7fbc29b`, deployment `dpl_DVvZJJARyZU7Jqg8pVRDZW5hNEqd` / `hostelos-6fh58xng3-chavansrikars-projects.vercel.app`, aliased to https://hostelos-os.vercel.app): `GET /api/health` 200 `status:"ok" backend:"neon" backendReady:true integrationApi:true`; legacy `https://hostelos-kappa.vercel.app/` → `308` to `https://hostelos-os.vercel.app/`; `/sw.js` 200 with `cache-control: no-cache, no-store, must-revalidate` and `service-worker-allowed: /`; `/manifest.webmanifest`, `/offline.html`, `/icons/icon-192.png`, `/report/status` 200; CSP/HSTS/nosniff/X-Frame-Options present; new API route guards verified (`/api/issues/status` invalid ref 422, unknown ref 404, follow-up unknown 404; `/api/exit-requests/mates` and `DELETE /api/issues/screenshot` without session 401); live smoke: **35/41 PASS** on 2026-12-30 (6 failures from the stranded `EXIT_VERIFIED` request; superseded — the self-heal shipped in `01677af` completed it and the 2026-12-31 live smoke passed **41/41**, see 0.2.0-ui above).

---

## 0.2.0-ace — 2026-12-30 (ACE campus portal: theme, patterns/watchtower, assistant monitor, unified modules)

**Focus:** make HOSTELOS feel like ACE Engineering College's own portal and add the three requested capabilities — privacy-preserving productive-time/watchtower intelligence, an assistant monitor (semi-admin) who can set up hostels/wardens/staff, and one unified Canteen / Print-Xerox / Management experience for every role — plus an optional clear-correction field on reporting.

### Added
- **Optional clear-correction field** on `/report` and `/feedback` (≤2000 chars): shown in the owner inbox `/owner/issues`, stored in `issue_reports.correction` (migration `0013_correction_field.sql`, 9-arg `submit_issue_report`), demo + Neon + en/te/hi.
- **ACE campus theme & real details:** ACE blue `#0a47a9`, orange `#f06135`, white/cream surfaces, charcoal bars, gold strip `#e09900`; default **light** with persisted night mode (`data-theme`, `hostelos.theme.v1`, `hostelos:theme` event, inline head bootstrap). Real campus details: ACE Engineering College, Ankushapur, Ghatkesar Mandal, Medchal District, Telangana – 501301; `admissions@aceec.ac.in`; `+91 8712225044`; Mon–Sat 09:30–16:30; autonomous, founded 2007 by Prof. Y.V. Gopala Krishna Murthy; 10-acre campus; 5,130 students; official link `https://www.aceec.ac.in/`. New `AceCampusSection` + notice strip + `ThemeToggle`/`ThemeProvider`.
- **Productive-time patterns + watchtower:** pure domain module `src/lib/domain/patterns.ts` (aggregate completed-trip minutes in academic hours 08:00–18:00 local; hourly/weekday/reason/peak-2h/trend aggregates; localized insights) and per-active-hostel watchtower digest (aggregate counts only, sorted critical → attention → steady, factual `watchtower.alert.*` messages). Shared `src/components/shared/operations-intel.tsx` rendered on `/owner`, `/monitor`, and `/modules/management`. No student names, rankings, surveillance, accusations or punitive scores.
- **Assistant monitor (semi-admin):** `isManager`/`private.is_hostel_manager()` (owner + monitor) can create multiple named hostels, generate/assign wardens, and generate/add/update/assign staff; owner-only remains monitor create/toggle, student management, settings and correction review. New `staff_members` table + `manager_*`/`admin_create_monitor`/`admin_set_monitor_status` RPCs, RLS and audit (migration `0014_assistant_monitor.sql`); commands add `admin.createMonitor`, `admin.setMonitorStatus`, `admin.createStaff`, `admin.generateStaff`, `admin.updateStaff`, `admin.assignStaff`, `admin.generateWardens`.
- **Unified modules:** `/modules` hub + `/modules/canteen` (menu, cart, pre-order, live/counter queue, menu editor), `/modules/print` (live price estimate, job submit, queue), `/modules/management` (watchtower/patterns, monitors owner-only, hostels with wardens/staff). Migrations `0015_modules.sql`: `canteen_menu_items` (12 default items), `canteen_orders` (`CQ-1001…`), `print_jobs` (`PR-1001…`), sequences, RLS and `canteen_*`/`print_*` RPCs; server-side pricing/totals; any active user orders/prints, managers advance/cancel, owner/manager cancel own; audited. New `ModulesMemberShell` tabs for student/warden plus `home-modules` and `warden-modules` shortcuts.
- **i18n:** 290 new keys per language (1846 total in `en`/`te`/`hi`) for modules, management, canteen, print, watchtower, patterns, staff roles and audit actions; 360px mobile shell fix for module tabs.
- **Tests:** `src/lib/domain/__tests__/{patterns,modules}.test.ts`, `src/lib/data/__tests__/modules-commands.test.ts`, SQL `12_correction_field.sql`/`13_assistant_monitor.sql`/`14_modules.sql`, Playwright `tests/e2e/{modules,theme}.spec.ts` (9 + theme tests).

### Fixed
- Module member shell header no longer overflows at 360px: logo and sync indicator are hidden below `sm`, control cluster is right-aligned (`ms-auto`); DemoPill, ThemeToggle, LanguagePill and UserMenu stay visible.
- Staff activate/deactivate button accessible name includes visible label (`"<Activate|Deactivate> — <name>"`) fixing axe `label-content-name-mismatch`.
- Canteen/print status handlers narrowed to advance/cancel status unions (type-safe RPC arguments).

### Verification (local, 2026-12-30)
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **185/185 PASS** (14 files) · `npm run test:sql` **30/30 PASS** · `npx playwright test` **38/38 PASS** (1.8 min) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` with DB env blanked **PASS**.
- Live Neon migrations `0013`, `0014`, `0015` applied via `scripts/db-migrate.sh`; `schema_migrations` rows + 12 default menu items + all new RPCs verified.
- **Deployed live 2026-12-30** (commit `f963af5`, deployment `dpl_CAUMUhw5yjWXBhzKrn6d3vYXV5CQ` / `hostelos-bpg4h9so6-chavansrikars-projects.vercel.app`, aliased to https://hostelos-os.vercel.app): `/api/health` 200 `version:"0.2.0" backend:"neon" backendReady:true integrationApi:true`; `scripts/smoke.mjs` **39/39 PASS** (owner/monitor module routes + watchtower/patterns + student/warden lifecycle); migrations `0013–0015` already applied to Neon.

---

## 0.2.0-i18n — 2026-12-29 (complete Telugu/Hindi localization & Indic typography)

**Focus:** fix incomplete and misaligned Telugu/Hindi translations across all roles, reports, domain-generated copy and forms while preserving English defaults, routes, testids and high-contrast/accessibility behavior.

### Added
- **Full dictionary coverage:** `en`/`te`/`hi` each have **1556 keys**; removed the owner/report/correction English exemption. Only brand/proper strings remain identical (`app.name`, `landing.nodeCode`, `landing.nexusBrand`, `landing.heroLanguages`, `landing.previewNodeId`).
- **Domain localization API:** `hasTranslationKey`, `roleLabel`, `auditActionLabel`, `auditEntityLabel`, `reasonLabel`, `hostelTypeLabel`, `distributionLabel`; localized `formatDuration`, date/range spans & labels, `formatDelta`, `getTrendSeries`, `computeAlerts`, `buildOwnerIntelligence`, `buildGenericReport` (incl. CSV/PDF) with English defaults preserved.
- **Localized auth/validation errors:** login maps invalid credentials/locked/inactive/too-many-attempts to dictionary keys; report form field and rate-limit errors are localized; owner issues/updates use localized fallback errors.
- **Indic typography:** Noto Sans Telugu/Devanagari fallbacks in font stacks, `te` body line-height 1.75 / `hi` 1.7, `overflow-wrap: break-word`, `letter-spacing: normal` for Indic text, balanced headings at 1.42, controls 1.55. CSS lives in `src/app/globals.css`.
- **Regression tests:** `src/i18n/__tests__/i18n.test.ts` non-brand coverage + placeholder parity guards; `src/lib/domain/__tests__/localization.test.ts` (7 tests); `tests/e2e/localization.spec.ts` (4 tests: Indic typography/no 360px overflow, Telugu report validation, Hindi login error, Telugu owner analytics at 390px).

### Fixed
- Telugu/Hindi owner console, reports, audit, corrections, dashboard alerts/insights, range filters, student/warden detail labels and shared UI chrome now translate instead of falling back to English.
- Indic matras/conjuncts no longer receive wide/negative Latin letter-spacing; tight line-heights and long words no longer clip/overflow Indic text.
- `Card` base class adds `min-w-0`, fixing Telugu `/owner/analytics` horizontal overflow at 390px caused by grid min-content expansion (charts/tables scroll inside cards).
- `minutesLateLabel` now uses localized `formatDuration`.

### Verification (local, 2026-12-29)
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **145/145 PASS** (11 files) · `npm run test:sql` **24/24 PASS** · Neon-mode `npm run build` without DB env/`.env.local` **PASS** · `npx playwright test` **25/25 PASS** (incl. axe 6/6, responsive 5/5, localization 4/4).
- Visual language audit `/tmp/opencode/lang-audit.mjs`: **49 page/viewport checks** (landing/login/owner/warden/student/monitor in te/hi incl. 390px) → **0 horizontal overflow, 0 page/console errors**; screenshots `/tmp/opencode/shots/`. Screens retained for native review (KI-002).
- **Deployed live 2026-12-29** (commit `2138897`, deployment `dpl_GisVKsjfHoPuFAyY6ERdUf4RYW8u` / `hostelos-ew6p57e46-...`, aliased to https://hostelos-os.vercel.app): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; live JS bundle contains the new te/hi strings; `scripts/smoke.mjs` **34/34 PASS**; live Indic audit `/tmp/opencode/lang-audit-live.mjs` **20/20 checks, 0 horizontal overflow, 0 page/console errors** across landing te/hi (1280/820/390/360), login hi (1280/390), owner te overview/analytics/reports/audit (1280 + overview/analytics 390), owner hi (1280/390), warden te + warden2 hi (1280/390); screenshots `/tmp/opencode/shots-live-i18n/`.

---

## 0.2.0-nexus — 2026-12-29 (HOSTELOS // NEXUS visual redesign)

**Direction:** deep-space public/brand surfaces + porcelain-glass operational app with an obsidian navigation rail, gradient actions, command-deck owner overview, and Space Grotesk / JetBrains Mono typography. No route, testid, workflow, API, schema or i18n key was removed.

### Added
- **Deep-space public scope (`.hos-cosmos`)** overriding semantic CSS variables to a dark palette (`#050711` base, indigo/cyan/violet radial glows, fixed grid overlay) — used across `/`, `/login`, `/report`, `/feedback`, `/updates`. Glass `.hos-panel` cards, `.hos-chip` mono pills, gradient `.hos-gradient-text` headlines, `.hos-icon-tile` hero tiles, `.hos-orb*`/`.hos-grid-fade`/`.hos-orbit-ring`/`.hos-pulse-dot` decoration.
- **New typography:** `Space Grotesk` (`--font-display`) for headings, KPI numbers and brand moments; `JetBrains Mono` (`--font-mono`) for uppercase technical eyebrows/chips/references; Inter and Noto Telugu/Devanagari retained.
- **Obsidian app rail** (`.hos-rail`) with inverted logo, active-item gradient pill + cyan indicator bar, `HOSTELOS // NEXUS` footer status; glass `.hos-topbar` with gradient hairline; `.hos-student-backdrop` cosmos stage behind the mobile student frame; gradient `.hos-fab`.
- **Owner “Live operations” command deck** (`.hos-command`): 4 dark `StatCard variant="command"` KPIs (inside/outside/pending/overdue) with tone accent lines, dark Alerts + Quick links panels (`.hos-cmd-panel`, `.hos-cmd-alert`, `.hos-cmd-link`), followed by 11 porcelain `variant="compact"` KPI cards, hostel activity, recent audit and historical range analysis.
- **Tone-driven cards:** `.hos-stat` porcelain accent/glow, `.hos-easy-tile` warden Easy Mode tiles (`data-tone` brand/success/info/danger/violet), `.hos-student-status` student status/emergency/help cards.
- **i18n:** 5 new landing keys in `en`/`te`/`hi` (`landing.platformEyebrow`, `landing.platformTitle`, `landing.rolesEyebrow`, `landing.ctaBandTitle`, `landing.ctaBandBody`); Telugu/Hindi remain drafts under KI-002.
- **Docs:** `docs/DESIGN_SYSTEM.md` rewritten for NEXUS; decision D-026 recorded.

### Changed
- Landing `/` rebuilt as a cinematic cosmos page with telemetry chips, role grid, platform story and CTA band; login `/login` as split cosmos auth + 7 role-coloured demo account cards; report/feedback/updates restyled inside `.hos-cosmos` (dark inputs/selects, glass success panel, timeline update cards).
- UI primitives refreshed: gradient `.hos-btn-primary`, display titles + hover `shadow-pop` cards, updated form/table/tabs styling, `StatCard` variants `default | compact | command`, gradient logo mark with theme-aware accent.
- NEXUS token palette: indigo brand `#4338ca`, cool porcelain canvas `--background: #f3f5fb`, deep navy ink `#0b1020`.

### Fixed
- Invalid `to-orange-550` Tailwind class on landing corrected to `to-orange-500`.
- Narrow-grid KPI robustness: monitor grid `grid-cols-2 md:grid-cols-3 xl:grid-cols-4`; warden overview and hostel detail `grid-cols-2 sm:grid-cols-3 xl:grid-cols-5`; owner historical breakdown `grid-cols-2 xl:grid-cols-4`.
- `.hos-panel` no longer sets `position: relative` (it overrode Tailwind `absolute` on landing floating telemetry chips).

### Accessibility & high contrast
- `html[data-high-contrast="true"]` resets `.hos-cosmos`, `.hos-panel`, `.hos-chip`, `.hos-command`, `.hos-cmd-*`, `.hos-command-tile`, `.hos-easy-tile`, `.hos-stat`, `.hos-fab`, `.hos-icon-tile`, `.hos-student-backdrop` and `.hos-gradient-text` to opaque white/black tokens, hides `.hos-decor` and glow pseudo-elements; `.hos-rail` stays dark with explicit light hex text and yellow focus ring. Reduced-motion overrides continue to disable all animations/transitions.

### Verification (local, 2026-12-29)
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **131/131** · `npx playwright test` **21/21** (axe WCAG 2.1 A/AA 6/6, responsive 360/390/820/1280 5/5) · `NEXT_PUBLIC_DATA_BACKEND=neon npm run build` without DB env/`.env.local` **PASS** · `npm run test:sql` **24/24**.
- Visual QA: 19 desktop/mobile/tablet screenshots (`/tmp/opencode/shots-after/`); landing overflow 0 at 1440/820/390; high-contrast pass (`/tmp/opencode/high-contrast-check.mjs`) `data-high-contrast="true"`, 0 overflow and 0 page errors on `/owner/issues`, `/owner`, `/updates`, `/report`, `/`, screenshots `/tmp/opencode/shots-hc/`.
- **Deployed live 2026-12-29** (commit `741df79`, deployment `hostelos-nvefa0da3-...` / `dpl_2fajg8EnEBPBnD6CgYmBsRZqtztf`, aliased to https://hostelos-os.vercel.app): `/api/health` 200 `backend:"neon" backendReady:true integrationApi:true`; smoke **34/34 PASS**; live UI check **13 pages overflow 0** with 0 page/console errors (public 360px; owner 1440/390 including command deck 1 + 11 compact KPIs, `/owner/issues`, `/owner/updates`; warden 820/360; student 360); integration API no auth 401, Bearer health 200 `keyLabel:"ace"`, summary 200 (130 students, 4 hostels, 82 requests, 8 overdue); live screenshots `/tmp/opencode/shots-live/`.

---

## 0.2.0-hardening — 2026-12-29 (E2E/axe test suite, CI, load test, accessibility & responsive hardening)

**Live:** https://hostelos-os.vercel.app (Vercel production; Neon backend; `INTEGRATION_API_KEYS` active).

### Added
- **Playwright E2E suite (`tests/e2e/`, `playwright.config.ts`)** — 21 tests in demo mode on `127.0.0.1:3101` (no DB writes): public feedback/suggestions intake (3), owner website updates draft→publish→edit→delete with linked report (2), owner triage kind filters + dialog persistence (1), route guards for anonymous/student/monitor/owner (4), responsive overflow matrix at 360/390/820/1280px (5), axe WCAG 2.1 A/AA gate with zero serious/critical violations on public and owner pages (6). Config falls back to a cached Chromium executable; `E2E_BASE_URL` targets an existing server.
- **GitHub Actions CI (`.github/workflows/ci.yml`)** — `quality` (Node 22, npm ci, lint, typecheck, vitest, Neon-mode build without DB env), `sql` (postgres:17-alpine service, `TEST_DATABASE_URL`, all migrations `0001..0012` + SQL tests 24/24), `e2e` (Playwright Chromium install, 1 worker, 1 retry, artifact upload on failure).
- **Load test CLI (`scripts/load-test.mjs`, `npm run test:load`)** — dependency-free concurrent HTTP load test with p50/p95/p99 latency, status histogram, error rate and configurable thresholds (`LOAD_PATH`, `LOAD_CONCURRENCY`, `LOAD_DURATION_SECONDS`, `LOAD_API_KEY`).

### Fixed
- Public report/feedback/updates headers now wrap at 360px (no horizontal overflow).
- Owner overview insight cards use `min-w-0` so wide comparison tables scroll inside the card instead of overflowing at 390px.
- Notification bell and user menu accessible names now include visible text (WCAG 2.5.3 label-in-name) — bell uses an `sr-only` unread label with the visible badge `aria-hidden`; user menu exposes name via `sr-only` text; axe 6/6.
- Owner issue triage dialog closes after a successful save.

### Verification
- `npm run lint` clean · `npx tsc --noEmit` clean · `npx vitest run` **131/131** · `npm run test:sql` **24/24** · Neon-mode production build without DB env **PASS** · `npx playwright test` **21/21** · `npm run test:load` **PASS** (local `/api/health`, concurrency 5, 2s, warm run 33 requests, 0 errors, p50 295.8ms, p95 498.4ms).
- GitHub Actions run [52477054873](https://github.com/chavansrikar/hostelos/actions/runs/52477054873) on commit `2eb2aa8` — **all green**: quality 1m06s, SQL 27s, E2E 3m43s (only a Node 20 actions deprecation annotation).
- **Deployed live 2026-12-29** (commit `2eb2aa8`, deployment `hostelos-51y3eycha-...`): `GET /api/health` 200 `backend:"neon"`, `backendReady:true`, `integrationApi:true`; `scripts/smoke.mjs` **34/34 PASS**; live UI overflow check **8/8** (public `/`, `/login`, `/report`, `/feedback`, `/updates` at 360px; owner `/owner`, `/owner/issues`, `/owner/updates` at 390px — `scrollWidth === clientWidth`); integration API health/summary 200 (130 students, 4 hostels, 80 requests, 3 overdue), no auth 401, `limit=0` 422 `VALIDATION`.

### Known limitations at this release
- Integration API rate limit is in-memory per warm server instance; API keys rotate via env + redeploy.
- Playwright E2E runs in demo mode (localStorage); Neon/RPC paths are covered by SQL tests, live smoke and live integration API checks.
- Telugu/Hindi translations are engineering drafts pending native review; real email/SMS/push credentials absent.

---

## 0.2.0 — 2026-12-29 (Neon live backend, issue reporting, feedback & website updates)

**Live:** https://hostelos-os.vercel.app (Vercel production; `NEXT_PUBLIC_DATA_BACKEND=neon`).

### Added
- **Neon Postgres live backend** with own auth (scrypt password hashing, `hostelos_session` cookie, lockout) and pg Pool (`withServiceDb` / `withUserContext` / `withSessionContext`). Migrations `0001..0011` applied to Neon; RLS enabled and RPC-only access.
- **Live issue reporting:** anyone (anonymous or signed in) can report bugs/errors/data/access/performance issues from `/report`; owner-only inbox `/owner/issues` with status (`open/triaged/resolved/closed`) + resolution note; triage audited (`issue_report.update`); public GitHub Issues link (`https://github.com/chavansrikar/hostelos/issues`).
- **Suggestions & feedback (v2):** unified report form supports kinds `issue | suggestion | feedback` with kind-specific categories; public `/feedback` page; owner inbox kind filter + kind badges; `issue_reports.kind` + 8-arg `submit_issue_report` + 2-arg `owner_list_issue_reports`.
- **Website updates / What's new (v2):** owner `/owner/updates` manager (draft/published, kind `fix|improvement|new`, optional linked report, publish/unpublish, edit, delete; audited `site_update.save` / `site_update.delete`) publishing to public `/updates`; new `site_updates` table + RPCs.
- **Profile photo upload** for all roles (`0009_profile_avatar.sql`); **Monitor (semi-admin) role** read-only across hostels except own profile photo (`0008_monitor_role.sql`); repeat-exit + home-visit intelligence.
- **Error boundaries:** `src/app/error.tsx` and `src/app/global-error.tsx` with retry + prefilled report link.
- **Read-only Integration API:** `/api/v1/integration/{health,students,requests,summary}` for ERP/SIS clients. API-key auth from server-only `INTEGRATION_API_KEYS` (`Authorization: Bearer` or `x-api-key`, SHA-256 constant-time compare, min 16 chars, 120 req/min per key label); errors `401 NOT_AUTHENTICATED`, `503 INTEGRATION_DISABLED` / `SERVICE_UNAVAILABLE`, `422 VALIDATION`, `429 RATE_LIMITED`. Backed by service-role-only SECURITY DEFINER RPCs in migration `0012_integration_api.sql` (`integration_students`, `integration_requests`, `integration_summary`) run via `withServiceRoleContext`. `/api/health` reports `integrationApi`.
- **API endpoints:** `/api/issues` (GET/POST/PATCH), `/api/updates` (GET public/owner, POST owner, DELETE owner), `/api/v1/integration/*` (GET), `/api/auth/login`, `/api/auth/logout`, `/api/state`, `/api/command`, `/api/health`.
- SQL tests extended to migration `0012` + `10_feedback_updates.sql` + `11_integration_api.sql` (**24/24 PASS**); unit tests **131/131 PASS** (10 files); smoke script extended for `/report`, `/feedback`, `/updates`, `/owner/issues`, `/owner/updates` (**34/34 PASS** local).

### Known limitations at this release
- Playwright E2E/axe suite, load test and GitHub Actions CI are still pending. Integration API rate limit is per warm server instance (in-memory).
- Neon latency on remote queries; real email/SMS/push credentials absent (no-op seams).
- Telugu/Hindi translations are engineering drafts pending native review.

---

## 0.1.0 — 2026-12-28 (first live deployment, demo backend)

**Live:** https://hostelos-os.vercel.app (Vercel production; `DEMO DATA` backend).

### Added
- Phase 0 blueprint: full documentation set (`docs/`), `AGENTS.md`, `.env.example`, `.gitignore`.
- Complete Next.js 16 web app with three role experiences on one codebase:
  - **Owner console** — overview KPIs + alerts, hostels (+ detail buildings/floors/rooms), students (+ detail, room assignment), wardens (assignments, training, deactivate, reset), read-only movement monitoring, analytics (Recharts with accessible table alternatives), reports (daily/weekly/monthly, CSV, print), correction review (audited overlay), audit log + sign-in history, institution/policy/holiday/announcement settings.
  - **Warden** — Easy Mode default (four large actions, no tables, big targets, voice guidance + audio feedback, tutorials, read-aloud) and Advanced Mode (tables, filters, detail, reports, notifications); deterministic voice assistant with interpretation + explicit confirmation; en/te/hi.
  - **Student mobile app** — submit request with reason categories, quick return presets, voice-to-text, optional camera evidence (no face recognition), drafts, clarification resubmit, tracking, cancel, return confirmation, correction requests, history, notifications, emergency report, help.
- Domain layer: canonical workflow state machine, RBAC policies, zod validation, timezone helpers (UTC storage, Asia/Kolkata display), analytics, reports, CSV; 78 vitest unit tests.
- Demo backend: deterministic relative-to-now seed, localStorage persistence, full command reducer (requests, movements, corrections, emergency, admin), audit + append-only movement events.
- Supabase SQL backend: schema, security-definer RPCs, deny-by-default RLS, append-only triggers, concurrency/version guards; SQL test suite (`npm run test:sql` 10/10 on Postgres 17 Docker).
- `/api/health`, PWA manifest, `scripts/smoke.mjs` lifecycle smoke (30/30 PASS on live URL).

### Known limitations at this release
- Live Vercel deployment uses the **demo** backend: data stays in each visitor's browser (`localStorage`) and is labelled `DEMO DATA`. Multi-user production persistence requires the Supabase adapter (F-056) and a hosted Supabase project.
- Telugu/Hindi translations are engineering drafts pending native review.
- Playwright E2E suite, axe checks and GitHub Actions CI are pending; `scripts/smoke.mjs` is the current automated browser verification.
