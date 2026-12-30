# HOSTELOS — Design System

> **2026-12-30 update — ACE Engineering College campus theme (D-029):** the default
> light theme now uses the real ACE palette (white/cream surfaces, ACE blue
> `#0a47a9`, orange `#f06135`, charcoal bars/footer, gold strip `#e09900`) with
> real campus details (Ankushapur, Ghatkesar Mandal, Medchal District, Telangana
> – 501301; `admissions@aceec.ac.in`; `+91 8712225044`; Mon–Sat 09:30–16:30).
> A persisted night option (`html[data-theme="dark"]`, `localStorage`
> `hostelos.theme.v1`) is available via the theme toggle. The NEXUS structure
> (rail, command deck, gradient CTAs, Space Grotesk/JetBrains Mono, high-contrast
> resets) is retained; the light token table below is superseded by the ACE
> values in `src/app/globals.css` `:root`.

**Direction: HOSTELOS // NEXUS + ACE campus theme.** A cinematic deep-space layer for public and brand
surfaces paired with a porcelain-glass operational app: obsidian navigation rail,
glass top bars, indigo→violet gradient actions, luminous bento/command panels and
JetBrains Mono technical labels. Calm institutional clarity underneath: owner
controls, warden Easy Mode large actions, warm mobile-native student surfaces.
Everything is token-driven (CSS variables, Tailwind v4 `@theme inline`) and
implemented in `src/app/globals.css`, `src/app/layout.tsx` and `src/components/ui`.

## 1. Brand

- **Name:** HOSTELOS · **Mark:** rounded square gradient tile with a stylised
  gate/arch icon; wordmark with an accent (`hos-logo-accent`) that shifts from
  indigo (`--brand`) in the app to electric cyan (`#67e8f9`) on dark cosmos surfaces.
- **Voice:** clear, calm, institutional, never alarmist. Overdue is factual
  ("Late — expected back 8:30 PM"), never an accusation.
- **Demo marking:** every authenticated screen shows a small `DEMO DATA` pill
  (`role="status"`) so mock records are never mistaken for live data.
- **Signature labels:** uppercase mono technical eyebrows/chips such as
  `HOSTELOS // NEXUS`, `LIVE OPERATIONS // REALTIME`, `EASY MODE // GATE NODE`,
  `SECURE ACCESS // NODE 01`, `PUBLIC // ISSUE TRACKER`, `CHANGELOG // PUBLIC FEED`.
  Decorative labels are `aria-hidden` where redundant; no critical information
  lives only in a decorative label.

## 2. Color tokens

Semantic CSS variables (switchable under `data-high-contrast="true"`), refreshed
for NEXUS:

| Token | Light value | Meaning |
| --- | --- | --- |
| `--background` | `#f3f5fb` | App canvas (soft cool porcelain) |
| `--surface` | `#ffffff` | Cards, sheets |
| `--surface-2` | `#eef2fa` | Subtle fills / table header |
| `--foreground` | `#0b1020` | Primary ink (deep navy) |
| `--muted-foreground` | `#52607a` | Secondary text (AA on white) |
| `--border` | `#dfe5f1` | Hairlines (`--border-strong` `#c3cde2`) |
| `--brand` | `#4338ca` | Primary actions, focus, links (indigo 700) |
| `--brand-600` | `#3730a3` | Hover/pressed |
| `--brand-50` | `#eef1ff` | Selected tints |
| `--success` | `#047857` / tint `#ecfdf5` | Approved, returned, inside |
| `--warning` | `#b45309` / tint `#fff7e6` | Pending, clarification, expected-soon |
| `--danger` | `#be123c` / tint `#fff1f2` | Overdue, reject, errors |
| `--info` | `#0e7490` / tint `#ecfeff` | Outside, informational |
| `--violet` | `#7c3aed` / tint `#f5f3ff` | Owner accents, analytics |
| `--ring` | `#4f46e5` | Focus outline (3px, offset 2px) |
| `--overlay` | `rgb(2 6 23 / 0.55)` | Modal scrim |

**Deep-space scope (`.hos-cosmos`)** overrides the same semantic variables so any
utility (`bg-surface`, `text-foreground`, `text-brand`, …) works inside it without
per-component overrides:

| Token | `.hos-cosmos` value |
| --- | --- |
| `--background` | `#050711` (fixed 56px grid + indigo/cyan/violet radial glows) |
| `--surface` | `#0c1228` · `--surface-2` `#141c38` |
| `--foreground` | `#f8fafc` · `--muted-foreground` `#aab7d8` |
| `--border` | `rgb(148 163 255 / 0.18)` · strong `0.36` |
| `--brand` | `#818cf8` · `--brand-600` `#a5b4fc` |
| `--success` | `#34d399` · `--warning` `#fbbf24` · `--danger` `#fda4af` · `--info` `#67e8f9` · `--violet` `#c4b5fd` |
| `--ring` | `#a5b4fc` |

Used by `/`, `/login`, `/report`, `/feedback`, `/updates` (header, form/success
panels and list cards all sit in `.hos-cosmos`; inputs get dark translucent fills).
Ambient decoration sits in a `pointer-events-none` wrapper marked `hos-decor` and
`aria-hidden` (orbs `.hos-orb` + `.hos-orb-{indigo,cyan,violet}`, `.hos-grid-fade`,
`.hos-orbit-ring`).

Warden Easy Mode keeps larger saturated action surfaces: **Approve** emerald 600
white text; **Reject** red 700 white text; **Confirm went out** brand blue 600;
**Confirm returned** emerald 700. High-contrast mode sets borders to `#0f172a`,
muted text to `#1f2937`, canvas to pure white, and removes background imagery.

Status colour mapping never stands alone: each status renders `icon + label + tone`:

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
  - `Space Grotesk` → `--font-display` (headings, KPI numbers, brand moments; falls
    back to Inter + Noto for Telugu/Hindi glyphs).
  - `Inter` → body UI.
  - `JetBrains Mono` → `--font-mono` (eyebrows, chips, references, technical metadata).
  - `Noto Sans Telugu` / `Noto Sans Devanagari` → Telugu/Hindi.
- **Scale (Tailwind classes):** display `font-display text-3xl/4xl font-semibold
  tracking-[-0.03em]`; page title `font-display text-2xl font-bold tracking-tight`;
  section `font-display text-lg font-semibold`; technical eyebrow
  `font-mono text-[10–11px] font-semibold uppercase tracking-[0.18–0.2em]`;
  body `text-sm` (admin) / `text-base` (student) / Easy Mode base 18px with
  buttons `text-xl`; caption `text-xs text-muted-foreground`; KPI number
  `font-display text-2xl/3xl font-bold tabular-nums`.
- **Large-text mode:** root font-size scales 112.5% (18px); Easy Mode + large
  text scales 125%. Easy Mode components scale from rem so everything grows.
- Telugu/Hindi text gets `leading-relaxed` / body line-height ≥ 1.65.
- **Gradient headline:** `.hos-gradient-text` (white → ice blue → sky → indigo →
  fuchsia, clipped text) is limited to public/hero H1s; under high contrast it is
  reset to solid `--foreground`.

## 4. Spacing, radius, elevation

- 4px base grid. Cards `rounded-2xl` (panels/hero cards `rounded-3xl`), dialogs
  `rounded-3xl`, inputs/buttons `rounded-xl`, tiles/stat cards `rounded-2xl`,
  pills `rounded-full`.
- **Porcelain cards:** `shadow-card` = `0 1px 2px rgb(15 23 42 / .04),
  0 18px 40px -26px rgb(30 41 99 / .35), inset 0 1px 0 rgb(255 255 255 / .75)`.
  **Hover pop:** `shadow-pop`. App body has a fixed, very soft radial indigo/cyan
  wash (`body` background-image) removed in high contrast.
- **Dark glass panels:** `.hos-panel` = translucent white gradient (9%→3%),
  `1px rgb(148 163 255 / .18)` border, deep drop shadow, `backdrop-blur(18px)`.
  `.hos-panel-glow` adds an indigo/cyan glow on hover. `.hos-chip` = mono pill.
  `.hos-icon-tile` = 135° indigo→violet gradient tile with glow.
- Max content widths: owner workspace `max-w-[1400px]`; public reading/form
  `max-w-3xl`; login/landing `max-w-6xl`; student frame `max-w-[480px]` centered
  on an obsidian grid stage (`.hos-student-backdrop`).

## 5. Layout shells

### Owner console (`/owner/*`)
- **Obsidian rail** (`aside.hos-rail`, `w-64`, hidden below `lg`, mobile uses the
  header sheet): deep `#070b1a` with indigo/cyan radial glows, inverted logo mark,
  role label in mono, nav items `.hos-nav-item` with active gradient pill + cyan
  left indicator bar and icon tint, footer `HOSTELOS // NEXUS` status line with
  `pulse-dot`. The rail intentionally stays dark in high-contrast mode (explicit
  light text hexes `#aab7d8`, `#9fb0d0`, `#7dd3fc`; yellow focus ring).
- **Glass top bar** (`hos-topbar`): sticky, `bg-surface/85 backdrop-blur-xl`,
  gradient hairline via `::after`; breadcrumb + demo pill on the left; sync
  indicator, language pill, accessibility/preferences, notification bell and user
  menu on the right.
- **Overview deck:** “Live operations” is a dark **command deck** (`.hos-command`,
  layered grid + indigo/cyan glows) containing 4 command-style `StatCard`s
  (inside / outside / pending / overdue), dark `.hos-cmd-panel` Alerts and Quick
  links (`.hos-cmd-alert`, `.hos-cmd-link`), then 11 porcelain `compact` KPI cards
  (`owner-secondary-kpis`), hostel activity and recent audit tables, then the
  historical range section with a mono `HISTORICAL // RANGE ANALYSIS` eyebrow.

### Warden Easy Mode (`/warden`, `/warden/going-out`, ...)
- No sidebar/table. Top bar: logo + hostel name, language pill, settings, help.
  Content max-w-3xl centered. Home: `EASY MODE // GATE NODE` mono eyebrow, greeting
  in display font, 2×2 grid of giant action tiles (`.hos-easy-tile`, 1 column under
  380px, 2 above) with tone-coded border/background, gradient radial corner glow
  (`data-tone="brand|success|info|danger|violet"`), 48–56px icon tile, display
  title and count badge. Below: three `.hos-stat` quick-status cards (outside / late
  / pending). Bottom: status strip linking to screens.
- Sub-screens: back button (≥ 48px), big page title, section headings, large cards.

### Warden Advanced Mode (`/warden/overview`, ...)
- Same rail/top bar structure as owner, warden-scoped nav. KPI grid
  `grid-cols-2 sm:grid-cols-3 xl:grid-cols-5` with compact porcelain cards.

### Student app (`/student/*`)
- Mobile-native frame over `.hos-student-backdrop` (obsidian grid stage on desktop).
  Gradient header greeting + `.hos-student-status` status card with tone radial glow
  (success/warning/danger/info/violet/brand), active request card in display type,
  2-up emergency/help `.hos-student-status` cards, fixed bottom nav with 5 items and
  center raised gradient `.hos-fab` “+ Request” button. Bottom sheets for
  confirmations.

### Auth / landing / public pages
- **Landing `/`**: `.hos-cosmos` deep-space hero with grid fade, floating orbs,
  orbit rings, mono chips, gradient display headline, dual CTAs, floating telemetry
  chips (must not use `position: relative` on `.hos-panel`), workflow/role story
  sections and footer links (`/report`, `/feedback`, `/updates`, `/login`). All five
  original landing testids preserved.
- **Login `/login`**: split layout — left glass auth card + public links + demo
  banner/reset; right glass panel with 7 role-coloured demo account cards in 2
  columns. Language buttons use `tone="dark"` on cosmos (light under high contrast).
- **`/report` + `/feedback`**: cosmos header, glass hero heading, warning storage
  note, glass form card (dark inputs, native select options dark) or success panel
  with reference code and actions; `/updates`: timeline of glass update cards with
  ordinal mono index, kind badge, linked issue reference.

## 6. Component inventory (`src/components/ui`)

`Button` (variants: primary [gradient `.hos-btn-primary`], secondary, outline,
ghost, success, danger, soft; sizes sm/md/lg/xl/easy), `Card` (display-font
titles, hover `shadow-pop`), `Badge`/`StatusBadge`, `Input`, `Textarea`, `Select`,
`Label`/`Field`, `Switch`, `Dialog` (Radix), `Sheet` (Radix Dialog styled as bottom
sheet on mobile), `Tabs` (Radix), `Tooltip` (optional), `EmptyState`, `Skeleton`,
`Avatar` (initials), `Table` (primitives), `Toast`/`LiveRegion`,
`SegmentedControl`, `StatCard`, `Alert`.

**`StatCard` variants:**
- `default` — porcelain card with tone top accent line + corner glow (`.hos-stat`).
- `compact` — denser porcelain card for KPI grids (`owner-secondary-kpis`,
  monitor, warden overview, hostel detail).
- `command` — dark `.hos-command-tile` on `.hos-command` decks: mono uppercase
  label, display value, tone top line (`data-tone`), icon chip, optional hint;
  resets to white bordered card in high contrast.

**NEXUS helper classes (`globals.css`):** `.hos-cosmos`, `.hos-panel`,
`.hos-panel-glow`, `.hos-chip`, `.hos-eyebrow`, `.hos-link`, `.hos-gradient-text`,
`.hos-orb*`, `.hos-grid-fade`, `.hos-orbit-ring`, `.hos-pulse-dot`,
`.hos-icon-tile`, `.hos-rail`, `.hos-nav-item`, `.hos-topbar`, `.hos-command`,
`.hos-cmd-fg`, `.hos-cmd-muted`, `.hos-cmd-panel`, `.hos-cmd-link`,
`.hos-cmd-alert`, `.hos-command-tile`, `.hos-stat`, `.hos-easy-tile`,
`.hos-student-status`, `.hos-student-backdrop`, `.hos-fab`, `.hos-btn-primary`,
`.hos-logo-accent`.

Feature components: `DemoBanner`, `LanguageButtons`/`LanguagePill`,
`PreferencesDialog`/`AccessibilityMenu`, `WardenTutorial`, `VoiceButton`/`ReadAloud`,
`Waveform`/listening indicator, `RequestCard` (easy mode), `ConfirmSheet`,
`StatusTimeline`, `RequestForm`, `PhotoEvidence`, `VoiceAssistant`,
`MiniBarChart`/`TrendChart` (Recharts wrappers with text summary), `ActivityFeed`,
`DataTable` wrapper (sticky header, responsive scroll region with `role="region"` +
`tabIndex`), `ExportButton`.

## 7. Motion

- Short purposeful feedback only (160–220ms ease-out entrances) plus ambient
  decorative animations: `anim-fade-in`, `anim-slide-up`, `anim-scale-in`,
  `anim-pulse-ring`, `anim-soft-pulse` (pulse dots), `anim-float`/`anim-float-soft`
  (floating chips), `anim-orbit` (orbit rings).
- All motion is disabled under `data-reduced-motion="true"` or
  `prefers-reduced-motion: reduce` (global CSS forces `animation-duration: 0.001ms`
  and `transition-duration: 0.001ms`).

## 8. Iconography

- Lucide icons, stroke 2, sizes 16–20 inline, 22–24 buttons, 28–34 Easy Mode tiles.
  Meaning anchors: `LogOut` going out, `LogIn` coming back, `Users` outside list,
  `LifeBuoy`/`Mic` help, `BadgeCheck` approve, `XCircle` reject, `DoorOpen`
  departure verification, `CheckCircle2` return verification, `AlarmClock`
  overdue, `Megaphone` announcements/updates, `ShieldCheck` audit,
  `MessageSquareText` feedback, `Bug` report.

## 9. High-contrast & accessibility rules (non-negotiable)

- `html[data-high-contrast="true"]` resets all tokens to white/black, removes body
  and cosmos background imagery, disables `.hos-decor`, gradients, glows and
  decorative pseudo-elements, and resets `.hos-gradient-text` to solid foreground.
- `.hos-cosmos` is explicitly reset to the light high-contrast token set with
  `color-scheme: light`; dark inputs, selects, `.hos-panel`, `.hos-chip`,
  `.hos-command`, `.hos-cmd-*`, `.hos-command-tile`, `.hos-easy-tile`,
  `.hos-fab`, `.hos-icon-tile` and `.hos-student-backdrop` all get opaque
  white/black high-contrast overrides. `.hos-rail` stays dark by design with
  explicit light hex text colours and a yellow focus ring.
- Every decorative layer is `aria-hidden` and `pointer-events-none`; interactive
  layers keep visible `:focus-visible` rings (`--ring`), 44px+ touch targets and
  semantic roles. Landing/login/report/updates/owner all pass axe WCAG 2.1 A/AA
  (zero serious/critical).
- Demo data is always labelled `DEMO DATA` (`DemoPill`/`DemoBanner`), including on
  the new login/landing surfaces.
- New NEXUS copy is limited to decorative English mono labels; all user-facing
  actions remain localized through `t()` (`en`/`te`/`hi`), including the 5 new
  landing keys (`landing.platformEyebrow`, `landing.platformTitle`,
  `landing.rolesEyebrow`, `landing.ctaBandTitle`, `landing.ctaBandBody`).

## 10. Content & microcopy rules

- Action labels are verbs the warden recognises: "Approve exit", "Confirm student
  went outside", "Confirm student returned" — never "Submit", "Process",
  "Transition".
- Student-facing: calm, specific, second person; explain consequences
  ("Your warden will verify at the gate").
- Error copy: what happened + what to do next ("This request was already updated.
  Close this and refresh to see the latest.").
- Numbers: use tabular numerals in KPIs/tables; format dates as
  `28 Dec 2026, 8:30 pm` in institution timezone (compact variants in cards).

## 11. Implementation notes & traps

- Tailwind v4 CSS-first tokens in `globals.css` (`@theme inline` maps CSS
  variables to utilities such as `bg-surface`, `text-foreground`, `border-border`,
  `bg-brand`, `font-display`, `font-mono`).
- `.hos-panel` intentionally has **no** `position: relative` — setting it overrides
  Tailwind `absolute` on floating elements inside it (landing telemetry chips).
- `.hos-eyebrow` is light cyan (`#7dd3fc`) for dark surfaces or high contrast; on
  light app surfaces use explicit `font-mono ... text-brand` instead.
- Radix primitives: `@radix-ui/react-dialog`, `@radix-ui/react-tabs`,
  `@radix-ui/react-switch`, `@radix-ui/react-slot` for `asChild`; native `<select>`
  styled for reliability.
- Grid robustness: KPI grids use 2 columns at mobile, 3–4 at tablet/desktop, max 5
  at xl — never pack 7 narrow cards in one row (monitor, warden overview, hostel
  detail and owner historical breakdown were adjusted during visual QA).
- Every component keeps visible focus, disabled and loading states, and `aria-*`
  labels; primary actions accept `data-testid` for E2E.
