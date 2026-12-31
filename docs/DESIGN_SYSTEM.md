# HOSTELOS — Design System

> **Current direction (2026-12-31, D-038 + D-040 + D-041): plain ACE campus
> UI.** HOSTELOS should look like an ordinary, well-built college portal:
> quiet surfaces, clear type, solid buttons, bordered cards, plain-English
> labels and no decorative effects. The earlier NEXUS
> "cinematic/command-deck" styling was removed from the product and its
> CSS/classes deleted. The landing page is a clean single-column hero — no
> Warden preview card and no preview tiles (D-039/D-040) — and its header
> carries the official ACE college logo beside the HOSTELOS logo under the
> gold ACE notice strip. D-041 replaced the door glyph with a blue
> hostel-building mark and trimmed the landing to a focused, professional
> overview (profession overview pitch, demo card, three role cards, ACE
> campus details, footer). Historical decisions live in
> `docs/DECISIONS.md` (D-026..D-030, D-038, D-039, D-040, D-041) and older
> release notes.

## 1. Brand

- **Name:** HOSTELOS · **Mark:** a flat rounded-square ACE-blue tile with the
  white **hostel-building mark** (`HostelMark` in
  `src/components/shared/logo.tsx`, `hos-logo-mark`): arched dome over a
  pitched roof, a two-storey hostel block with four upper windows, balcony
  ledge, central double doors with side windows, plinth and three entry steps,
  drawn in `currentColor` so it adapts to light/dark/high-contrast/inverted
  surfaces. The same mark is used for the PWA icons
  (`public/icons/{icon-192,icon-512,icon-maskable-512,apple-touch-icon}.png`),
  the favicon (`src/app/favicon.ico`, 16/32/48) and the offline notice
  (`public/offline.html`), all on a flat `#0a47a9` ACE-blue tile. The wordmark
  has an ACE-blue accent (`hos-logo-accent`). No glow, no gradient, no orbit
  rings.
- **Voice:** plain, calm and human. Short sentences, no technical slang, no
  all-caps jargon. Overdue is factual ("Late — expected back 8:30 PM"), never
  an accusation.
- **Demo marking:** every authenticated/demo screen shows a small `DEMO DATA`
  pill (`role="status"`); demo data is never presented as live.
- **Labels:** normal sentence-case headings and small semibold captions.
  No mono uppercase eyebrows, `//` labels, chips, pulse dots or telemetry copy.
- **Campus identity:** real ACE Engineering College details in the footer and
  landing page (Ankushapur, Ghatkesar Mandal, Medchal District, Telangana –
  501301; `admissions@aceec.ac.in`; `+91 8712225044`; Mon–Sat 09:30–16:30) with
  the official site link (`https://www.aceec.ac.in`). The landing header shows
  the official ACE college logo (`public/ace-logo.svg`, self-hosted from the
  college website, `data-testid="ace-header-logo"`) inside a plain white tile
  beside the HOSTELOS logo so it stays legible in light and dark themes. The
  landing page is clear that HOSTELOS is an independent project from ACE
  students.

## 2. Colour tokens

Semantic CSS variables in `src/app/globals.css` (Tailwind v4 `@theme inline`).
Light is the default; the night theme is opt-in and persisted
(`html[data-theme="dark"]`, `localStorage` `hostelos.theme.v1`); high contrast
is an accessibility preference (`html[data-high-contrast="true"]`).

| Token | Light | Night | Meaning |
| --- | --- | --- | --- |
| `--background` | `#f8f5f1` | `#0c1119` | App canvas (warm ACE cream / night) |
| `--surface` | `#ffffff` | `#141c28` | Cards, sheets |
| `--surface-2` | `#f2ece4` | `#1c2635` | Subtle fills / table header |
| `--foreground` | `#141414` | `#f6f3ee` | Primary ink |
| `--muted-foreground` | `#57514a` | `#b7c0cd` | Secondary text (AA on surface) |
| `--border` | `#e4dacd` | `#2a3648` | 1px borders (`--border-strong` stronger) |
| `--brand` | `#0a47a9` | `#8dbcff` | Links, focus, selected navigation, accents |
| `--primary` | `#0a47a9` | `#2f6fd6` | Solid button fills, logo tile, FAB |
| `--primary-hover` | `#083a8a` | `#255bb8` | Button hover/pressed |
| `--on-primary` | `#ffffff` | `#ffffff` | Text/icon on `--primary` |
| `--success` | `#0b6b43` | `#7fe0b4` | Approved, returned, inside |
| `--warning` | `#8a5200` | `#ffd27a` | Pending, clarification |
| `--danger` | `#b3261e` | `#ffaaa2` | Overdue, reject, errors |
| `--info` | `#0a5c78` | `#7ad4f0` | Outside, informational |
| `--violet` | `#5b3a9c` | `#c5adff` | Assistant-monitor accents |
| `--ring` | `#0a47a9` | `#8dbcff` | 3px focus outline |
| `--overlay` | `rgb(20 18 16 / 0.55)` | `rgb(2 6 14 / 0.72)` | Modal scrim (no blur) |

ACE accent constants (used by the brand strip/footer and theme tests):
`--ace-orange #f06135`, `--ace-orange-strong #b8421a`, `--ace-gold #e09900`,
`--ace-charcoal #151515` (sidebar rail), `--ace-cream #f8f5f1`.

Each status renders `icon + label + tone` (never colour alone):

| State | Icon | Label (en) | Tone |
| --- | --- | --- | --- |
| DRAFT | FilePen | Draft | neutral |
| PENDING | Hourglass | Waiting for approval | warning |
| NEEDS_CLARIFICATION | MessageCircleQuestion | Warden asked a question | warning |
| APPROVED | BadgeCheck | Approved — not yet left | info |
| REJECTED | XCircle | Rejected | danger |
| CANCELLED | Ban | Cancelled | neutral |
| EXIT_VERIFIED | DoorOpen | Outside hostel | info |
| RETURN_PENDING | Undo2 | Returned — waiting for warden to confirm | warning |
| OVERDUE | AlarmClock | Late — return overdue | danger |
| RETURNED | CheckCircle2 | Returned and verified | success |

## 3. Typography

- **Families (`next/font`, self-hosted at build):**
  - `Poppins` → `--font-display` (headings, KPI numbers, brand wordmark).
  - `Inter` → body UI.
  - `JetBrains Mono` → `--font-mono` **only** for functional codes/references
    (issue references, canteen/print codes, hostel/staff IDs, page URLs,
    annotation indices, error details).
  - `Noto Sans Telugu` / `Noto Sans Devanagari` → Telugu/Hindi.
- **Scale:** page title `font-display text-2xl sm:text-4xl font-bold
  tracking-tight`; section `font-display text-lg font-semibold`; plain section
  eyebrow `text-xs/sm font-semibold text-muted-foreground` or `text-brand`;
  body `text-sm` (admin) / `text-base` (student) / Easy Mode base 18px with
  large buttons; captions `text-xs text-muted-foreground`; KPI numbers
  `font-display text-2xl/3xl font-bold tabular-nums`.
- **Large-text mode:** root font-size 112.5% (18px); Easy Mode + large text
  125%. Easy Mode components scale from rem.
- **Telugu/Hindi:** `leading-relaxed` body (`te` 1.75, `hi` 1.7), heading
  line-height 1.42, `letter-spacing: normal !important` so matras shape
  correctly.
- No gradient text, no oversized cinematic display headings.

## 4. Spacing, radius, elevation

- 4px base grid. Cards `rounded-2xl` (panels/hero cards may use `rounded-3xl`),
  dialogs `rounded-3xl`, inputs/buttons `rounded-xl`, tiles/stat cards
  `rounded-2xl`, pills `rounded-full`.
- **Cards:** flat white/cream `bg-surface` with `1px solid var(--border)` and a
  light `shadow-card` (1–3px ambient, no glass, no glow). Hover states change
  border/background only — **no hover shadow, lift, scale or slide animations**.
- `.hos-panel` is the shared plain card helper (surface + 1px border +
  `--shadow-card`).
- `.hos-cosmos` remains as the plain public-page scope name (landing, login,
  report, feedback, updates, report status); it only sets background/foreground
  and link colour — there are no orbs, grids, orbit rings or deep-space
  overrides.
- Max content widths: owner workspace `max-w-[1400px]`; public reading/form
  `max-w-3xl`; landing/login `max-w-6xl`; student frame `max-w-[480px]`
  centered on a plain `--surface-2` desktop stage.

## 5. Layout shells

### Owner console (`/owner/*`) & Warden Advanced
- **Sidebar rail** (`aside.hos-rail`, `w-64`, hidden below `lg`; mobile uses
  the header sheet): solid ACE charcoal `#151515` with light text, plain role
  caption, nav items with an active white overlay + gold left bar, footer
  `HOSTELOS · ACE Campus` and demo notice. Yellow focus outline on the rail.
- **Header:** sticky, solid `bg-surface/95` with `pt-[env(safe-area-inset-top)]`,
  no blur/translucency effects; wraps on narrow screens (`min-h-16 flex-wrap`)
  so the breadcrumb and right cluster (sync, demo pill, language, preferences,
  bell, user menu) never overflow.
- **Overview deck:** plain `Live operations` section heading, four compact
  `StatCard`s (inside / outside / pending / overdue) as plain bordered cards,
  plain Alerts and Quick links, then 11 secondary KPI cards
  (`owner-secondary-kpis`), hostel activity and recent audit tables, then the
  historical range section (`Historical analysis`).

### Warden Easy Mode (`/warden`, `/warden/going-out`, ...)
- No sidebar/tables. Top bar: logo + hostel, language pill, settings, help.
  Content max-w-3xl centered. Home: plain "Warden Easy Mode" caption, greeting,
  2×2 grid of large action tiles (`.hos-easy-tile`, 1 column under 380px, 2
  above) with tone-coded border/icon background, `data-tone` retained for
  tests, 48–56px icon, title and count badge. Below: three `.hos-stat` status
  cards (outside / late / pending) and a status strip linking to screens.
- Sub-screens: back button (≥ 48px), big page title, section headings, large
  cards. Body text ≥ 20px in Easy Mode.

### Warden Advanced Mode (`/warden/overview`, ...)
- Same rail/header structure as owner, warden-scoped nav. KPI grid
  `grid-cols-2 sm:grid-cols-3 xl:grid-cols-5` with compact plain cards.

### Student app (`/student/*`)
- Mobile-native frame over a plain `.hos-student-backdrop` (flat `--surface-2`
  stage on desktop). Header: mark below `sm`, full logo `sm+`, circular count
  badge kept; plain greeting, `.hos-student-status` status card with a
  tone-tinted left border (no radial glow), active request card, 2-up
  emergency/help cards, fixed solid bottom nav with 5 items and a center solid
  ACE-blue `.hos-fab` "+ Request" button. Bottom sheets for confirmations.
  Bottom nav pads for `env(safe-area-inset-bottom)`.

### Auth / landing / public pages
- **Landing `/`**: plain cream page refined in D-041 to a professional,
  focused overview. Gold ACE notice strip (`ace-notice-strip`) and sticky
  header with the official ACE college logo (`ace-header-logo`,
  `/ace-logo.svg` in a white tile, `h-7! sm:h-9!`) followed by the HOSTELOS
  logo lockup (`LogoMark` with the building mark on mobile, full `Logo` `sm+`),
  a trimmed section nav at `xl+` (`#roles` "Who it's for", `/updates`,
  `/feedback`, `#campus`), theme toggle and sign-in button (no header demo
  pill). Hero is a single left-aligned column (`max-w-3xl`) with only the ACE
  campus chip (`ace-campus-chip`), `landing-title` headline, short overview
  copy, primary `landing-login-link` ("Sign in to the demo"), secondary
  "See how it works" anchor to `#roles`, `InstallAppButton` (`pwa-install`),
  and a compact inline language row (`landing.languageHint` +
  `LanguageButtons` `lang-en/te/hi`). Directly below is one compact demo
  honesty card (`landing.demoTitle` + `landing.demoBody` + the single
  `DemoPill`, no `DemoBanner` on landing). Then the `#roles` section ("Who
  it's for" / "One platform, three focused experiences") with three role
  cards (Owner, Warden, Student) and no per-card sign-in links, and the ACE
  campus details section (`ace-campus-section`, established/campus stats,
  address/contact/hours, `ace-official-link`, with no repeated yellow notice).
  Footer `AceCampusFooter` (`ace-campus-footer`) carries public links
  (`/report`, `/feedback`, `/updates`, GitHub) without a duplicate demo pill.
  Removed in D-041: second hero badge, four feature pillars, role-card CTA
  links, duplicate CTA band, campus yellow notice and footer demo pill. All
  required landing testids preserved. The header logo is
  decorative-plus-identity (`alt` uses localized `ace.campusTitle`) and loads
  from the self-hosted SVG (CSP `img-src 'self'`).
- **Login `/login`**: split layout — left sign-in card (welcome back, email +
  password, public links, demo banner/reset), right list of 7 plain demo
  account cards (`demo-account-*`) in 2 columns.
- **`/report` + `/feedback`**: plain header, page title, storage warning,
  bordered form card (or success panel with reference code, track link
  `report-track-link` and actions). `/report/status`: plain lookup card,
  public-safe status card, annotated screenshot view, follow-up form when
  resolved/closed. `/updates`: plain list of bordered update cards.

## 6. Component inventory (`src/components/ui`)

`Button` (variants: primary [solid `.hos-btn-primary`], secondary, outline,
ghost, success, danger, soft; sizes sm/md/lg/xl/easy), `Card` (plain bordered
surface, `overflow-hidden` not forced, no hover shadow), `Badge`/`StatusBadge`,
`Input`, `Textarea`, `Select`, `Label`/`Field`, `Switch`, `Dialog` (Radix;
overlay `var(--overlay)`, no blur; right drawer pads safe areas), `Sheet`
(Radix Dialog bottom sheet on mobile), `Tabs` (Radix), `Tooltip` (optional),
`EmptyState`, `Skeleton`, `Avatar` (initials), `Table` (primitives; header
`bg-surface-2 text-xs font-semibold`, plain uppercase-free), `Toast`/
`LiveRegion`, `SegmentedControl`, `StatCard`, `Alert`.

- `StatCard` variants: `default` (plain card, solid 4px left/top tone accent),
  `compact` (denser plain card for KPI grids). The old dark `command` variant
  was removed with the NEXUS deck.
- **Helper classes (`globals.css`):** `.hos-cosmos` (plain public scope),
  `.hos-panel`, `.hos-link`, `.hos-logo-mark`, `.hos-logo-accent`,
  `.hos-btn-primary`, `.hos-fab`, `.hos-rail`, `.hos-nav-item`, `.hos-stat`,
  `.hos-easy-tile`, `.hos-student-status`, `.hos-student-backdrop`,
  `.hos-scroll`, `.anim-fade-in`, `.anim-slide-up`, `.anim-scale-in`.
- Feature components: `DemoBanner`, `LanguageButtons`/`LanguagePill`,
  `PreferencesDialog`/`AccessibilityMenu`, `WardenTutorial`, `VoiceButton`/
  `ReadAloud`, `Waveform`/listening indicator, `RequestCard`, `ConfirmSheet`,
  `StatusTimeline`, `RequestForm`, `PhotoEvidence`, `VoiceAssistant`,
  `MiniBarChart`/`TrendChart` (Recharts wrappers with text summary),
  `ActivityFeed`, `DataTable` wrapper (sticky header, responsive scroll region
  with `role="region"` + `tabIndex`), `ExportButton`, `ScreenshotAnnotator`/
  `ScreenshotView`, `ReportStatusView`, `GroupMemberPicker`/`GroupMembers`,
  `PwaBoot`/`InstallAppButton`.

## 7. Motion

- Short purposeful feedback only (`160–220ms` ease-out entrances:
  `anim-fade-in`, `anim-slide-up`, `anim-scale-in`, dialog/sheet fades).
- No ambient/decorative motion (no pulse dots, floating chips, orbit rings,
  hover lift/translate). Hover transitions are limited to colour/border changes.
- All motion is disabled under `data-reduced-motion="true"` or
  `prefers-reduced-motion: reduce` (global CSS forces near-zero durations).

## 8. Mobile, WebView and cross-platform rules

- **No horizontal overflow** at 320, 360, 390, 820, 1280px (Playwright gate
  includes 320×568 for public, owner, student and warden/modules shells).
  Checked via `document.documentElement.scrollWidth <= clientWidth + 1`.
- **Safe areas:** body pads left/right `env(safe-area-inset-*)`; sticky app
  headers pad top; fixed student bottom nav and footer pad bottom; dialogs and
  the right drawer pad top/bottom.
- **Dynamic viewport units:** use `min-h-dvh` / `h-dvh` with `100vh` fallbacks
  via `@supports not (height: 100dvh)` (older iOS/Android WebViews).
- **iOS input zoom:** all mobile (`<=767px`) text inputs/selects/textareas are
  forced to 16px line-height 1.5 so focus never triggers auto-zoom.
- **Wrapping:** header right clusters use `flex-wrap min-w-0`; grids use
  responsive columns; tables/charts scroll inside cards.
- **Touch targets:** ≥ 44px for normal controls, ≥ 48px back buttons, Easy
  Mode actions ≥ 64px; `touch-action: manipulation` avoids double-tap zoom.
- **Older browsers:** no required `backdrop-filter`, `color-mix`, container
  queries or exotic selectors; plain CSS variables and standard grid/flex.
- **Dark mode:** only opt-in via theme toggle; all new components use tokens
  (`bg-surface`, `text-foreground`, `border-border`, `--primary`,
  `--on-primary`) rather than hard-coded light hexes, with dark overrides where
  white text sits on bright teal/amber fills.

## 9. High-contrast & accessibility rules (non-negotiable)

- `html[data-high-contrast="true"]` resets tokens to white/black, removes
  background imagery/shadows, and keeps `--brand` ACE blue readable.
- `.hos-rail` stays dark with explicit light text and yellow focus outline;
  `.hos-panel`/`.hos-btn-primary`/`.hos-fab`/`.hos-student-backdrop` get
  opaque high-contrast overrides.
- Every interactive control has a visible `:focus-visible` ring (`--ring`,
  3px, offset 2px), 44px+ touch target and semantic role/label. Landing, login,
  report, updates, status, owner and module pages pass axe WCAG 2.1 A/AA
  (zero serious/critical) in light and dark themes.
- Demo data is always labelled `DEMO DATA` (`DemoPill`/`DemoBanner`).
- All user-facing labels/actions are localized through `t()` (`en`/`te`/`hi`,
  1921 keys each); no hard-coded critical label in one language.
- Non-essential icons are `aria-hidden`; status always includes text.

## 10. Content & microcopy rules

- Action labels are verbs the warden recognises: "Approve exit", "Confirm
  student went outside", "Confirm student returned" — never "Submit",
  "Process", "Transition".
- Student-facing copy: calm, specific, second person; explain consequences
  ("Your warden will verify at the gate").
- Error copy: what happened + what to do next ("This request was already
  updated. Close this and refresh to see the latest.").
- Plain punctuation: avoid "//", "· sealed", "node", "telemetry", "grid",
  "stream" in user-facing labels. A single middle dot for real metadata joins
  is fine.
- Numbers: tabular numerals in KPIs/tables; dates `28 Dec 2026, 8:30 pm` in
  institution timezone.
- Translations: engineered drafts until native review (KI-002); same plain,
  non-technical tone across en/te/hi.

## 11. Scalability, maintainability & integration readiness

- HOSTELOS is structured as a self-contained sub-website so it can later be
  mounted under a unified ACE website/app:
  - Every route lives under the root layout but public/app surfaces are
    separated by route directories (`/`, `/login`, `/report*`, `/feedback`,
    `/updates`, `/owner/*`, `/warden/*`, `/student/*`, `/monitor`, `/modules/*`)
    and shared shells (`src/components/shared/shell.tsx`).
  - `NEXT_PUBLIC_SITE_URL` drives canonical/absolute URLs; no hard-coded
    production domains in components; asset links use root-relative paths that
    work behind a reverse proxy or base-path rewrite (service worker scope `/`).
  - Shared UI primitives (`src/components/ui`) and tokens (`globals.css`) are
    the only styling layer — pages compose primitives and Tailwind utility
    classes instead of bespoke CSS; there is no NEXUS/decorative CSS layer.
  - Role navigation is data-driven in `shell.tsx`; role access is enforced in
    domain/SQL layers, so a future unified app can embed these routes or call
    the same APIs without re-implementing authorization.
  - Data/adapters are isolated in `src/lib/data` + `src/lib/issues`; UI never
    talks to the DB directly. API routes are the integration seam
    (`/api/command`, `/api/v1/integration/*`, `/api/issues*`, `/api/health`).
  - Copy lives in typed dictionaries (`src/i18n`), so a future host app can
    supply its own provider or language switcher.
- **Maintainability rules for humans editing by hand:**
  - Prefer the plainest Tailwind utility that works; no animated hovers, no
    glassmorphism, no decorative wrappers.
  - Add a design token only when a real semantic need exists; reuse the
    existing colour/typography/spacing scale.
  - Keep components small and named after the user-facing concept; avoid
    generic "AI-coded" names or marketing copy in JSX.
  - Any new page must be checked at 320/390/1280px, in light+dark, and pass
    axe before merge.
  - If a visual change is purely decorative, don't ship it.

## 12. Implementation notes & traps

- Tailwind v4 CSS-first tokens in `globals.css` (`@theme inline` maps CSS
  variables to utilities such as `bg-surface`, `text-foreground`,
  `border-border`, `bg-brand`, `font-display`, `font-mono`).
- `font-mono` is reserved for functional codes/references, not headings or
  eyebrows.
- `Card` must include `min-w-0` (long Telugu words/table cells must not expand
  grids at 390px).
- `.hos-panel` has no `position: relative`; do not rely on it for positioning.
- Radix primitives: `@radix-ui/react-dialog`, `@radix-ui/react-tabs`,
  `@radix-ui/react-switch`, `@radix-ui/react-slot` for `asChild`; native
  `<select>` styled for reliability.
- Grid robustness: KPI grids use 2 columns at mobile, 3–4 at tablet/desktop,
  max 5 at xl — never pack 7 narrow cards in one row.
- Every component keeps visible focus, disabled and loading states, and
  `aria-*` labels; primary actions accept `data-testid` for E2E.
- i18n guard tests require te/hi parity and non-identical translations for
  every key except `app.name`; do not add identical English placeholders.
