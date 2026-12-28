# HOSTELOS — Design System

Inspired by Linear, Stripe, Apple iOS and Framer. Calm enterprise surfaces for
the owner, confident large-action surfaces for wardens, warm mobile-native
surfaces for students. Everything is token-driven (CSS variables, Tailwind v4
`@theme`) and implemented in `src/app/globals.css` + `src/components/ui`.

## 1. Brand

- **Name:** HOSTELOS · **Mark:** rounded square with a stylised gate/arch icon
  (Lucide `DoorOpen`/custom SVG) in white on brand gradient.
- **Voice:** clear, calm, institutional, never alarmist. Overdue is factual
  ("Late — expected back 8:30 PM"), never an accusation.
- **Demo marking:** every authenticated screen shows a small `DEMO DATA` pill
  (`role="status"`) so mock records are never mistaken for live data.

## 2. Color tokens

Semantic CSS variables (switchable under `data-high-contrast="true"`):

| Token | Light value | Meaning |
| --- | --- | --- |
| `--background` | `#f6f7f9` | App canvas |
| `--surface` | `#ffffff` | Cards, sheets |
| `--surface-2` | `#f1f3f7` | Subtle fills / table header |
| `--foreground` | `#0f172a` | Primary ink |
| `--muted-foreground` | `#5b6474` | Secondary text (AA on white) |
| `--border` | `#e4e7ee` | Hairlines |
| `--brand` | `#2f54eb` | Primary actions, focus, links |
| `--brand-600` | `#1e3fd8` | Hover/pressed |
| `--brand-50` | `#eef2ff` | Selected tints |
| `--success` | `#15803d` / tint `#ecfdf3` | Approved, returned, inside |
| `--warning` | `#b45309` / tint `#fff7e6` | Pending, clarification, expected-soon |
| `--danger` | `#b91c1c` / tint `#fef2f2` | Overdue, reject, errors |
| `--info` | `#0e7490` / tint `#ecfeff` | Outside, informational |
| `--violet` | `#6d28d9` / tint `#f5f3ff` | Owner accents, analytics |

Warden Easy Mode uses larger saturated action surfaces: **Approve** emerald
600 (#047857) white text; **Reject** red 700 (#b91c1c) white text; **Confirm
went out** brand blue 600; **Confirm returned** emerald 700. High-contrast mode
sets borders to `#0f172a`, muted text to `#1f2937`, and canvas to pure white.

Status colour mapping never stands alone: each status renders `icon + label +
tone`:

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

- **Families:** `Inter` (Latin UI), `Noto Sans Telugu`, `Noto Sans Devanagari`
  via `next/font`; fallback system fonts.
- **Scale (Tailwind classes):** display `text-3xl/4xl font-semibold
  tracking-tight`; page title `text-2xl font-semibold`; section `text-lg
  font-semibold`; body `text-sm` (admin) / `text-base` (student) /
  Easy Mode base 18px with buttons `text-xl`; caption `text-xs
  text-muted-foreground`; KPI number `text-3xl font-semibold tabular-nums`.
- **Large-text mode:** root font-size scales 112.5% (18px); Easy Mode
  components scale from rem so everything grows proportionally.
- Telugu/Hindi text gets `leading-relaxed` (≥ 1.6).

## 4. Spacing, radius, elevation

- 4px base grid. Cards `rounded-2xl` (16px) with `border` + `shadow-sm`;
  dialogs `rounded-3xl`; inputs/buttons `rounded-xl` (12px); pills `rounded-full`.
- Elevation: `shadow-card` (`0 1px 2px rgb(15 23 42 / .04), 0 8px 24px -12px
  rgb(15 23 42 / .12)`); overlay `bg-slate-950/40 backdrop-blur-sm`.
- Max content widths: owner workspace `max-w-[1400px]`; reading `max-w-3xl`;
  student app frame `max-w-[480px]` centered with subtle desktop backdrop.

## 5. Layout shells

### Owner console (`/owner/*`)
- Collapsible dark sidebar (`w-64`, collapses to `w-[76px]` icon rail; mobile
  uses a slide-over sheet via header button). Sidebar: logo, institution name,
  grouped nav, user card at bottom. Main: sticky top bar (breadcrumb, demo pill,
  language pill, notifications bell, avatar menu) + page content on
  `--background`.

### Warden Easy Mode (`/warden`, `/warden/going-out`, ...)
- No sidebar/table. Top bar: logo + hostel name, language pill, settings gear,
  help. Content max-w-3xl centered. Home: greeting + date + status summary line
  ("2 students waiting for approval") + 2×2 grid of giant action tiles (1
  column under 380px, 2 columns above) with icon in coloured circle, 20–22px
  label, localized secondary line, count badge. Bottom of home: status strip
  (Outside now / Late / Pending) linking to screens.
- Sub-screens: back button (≥ 48px), big page title with icon, section
  headings, large cards.

### Warden Advanced Mode (`/warden/overview`, ...)
- Light sidebar (same structure as owner but warden-scoped nav) + top bar.

### Student app (`/student/*`)
- Mobile-native frame: gradient header greeting + status card; content scroll;
  fixed bottom nav with 5 items (Home, History, center raised "+ Request"
  button, Alerts with unread dot, Profile). Bottom sheets for confirmations.
  On ≥ 768px the app stays phone-width centered over a soft brand-tinted
  backdrop with a caption-free decorative panel.

### Auth / landing
- Split hero: left product story + role chips + language selector; right live
  "preview" card stack or sign-in card. Demo notice prominent.

## 6. Component inventory (`src/components/ui`)

`Button` (variants: primary, secondary, outline, ghost, success, danger,
soft; sizes sm/md/lg/xl/easy), `Card`, `Badge`/`StatusBadge`, `Input`,
`Textarea`, `Select`, `Label`/`Field`, `Switch`, `Dialog` (Radix), `Sheet`
(Radix Dialog styled as bottom sheet on mobile), `Tabs` (Radix), `Tooltip`
(optional), `EmptyState`, `Skeleton`, `Avatar` (initials), `Table`
(primitives), `Toast`/`LiveRegion`, `SegmentedControl`, `StatCard`, `Alert`.

Feature components: `DemoBanner`, `LanguagePill`, `AccessibilityMenu`,
`PreferencesDialog`, `WardenTutorial`, `VoiceButton`/`ReadAloud`,
`Waveform`/listening indicator, `RequestCard` (easy mode), `ConfirmSheet`,
`StatusTimeline`, `Teacher...` no. `RequestForm`, `PhotoEvidence`,
`VoiceAssistant`, `MiniBarChart`/`TrendChart` (Recharts wrappers with text
summary), `ActivityFeed`, `DataTable` wrapper (sticky header, responsive
scroll region with `role="region"` + `tabIndex`), `ExportButton`.

## 7. Motion

- Framer Motion (`motion` package) only for short entrance/exit (150–220ms
  ease-out) on sheets/banners, never for critical state. All motion disabled
  under `data-reduced-motion="true"` or `prefers-reduced-motion: reduce`
  (global CSS `animation-duration: 0.001ms` override + hook `useMotionOk()`).

## 8. Iconography

- Lucide icons, stroke 2, sizes 18 (inline), 22 (buttons), 28–34 (Easy Mode
  tiles). Meaning anchors: `LogOut` going out, `LogIn` coming back, `Users`
  outside list, `LifeBuoy`/`Mic` help, `BadgeCheck` approve, `XCircle` reject,
  `DoorOpen` departure verification, `CheckCircle2` return verification,
  `AlarmClock` overdue, `Megaphone` announcements, `ShieldCheck` audit.

## 9. Content & microcopy rules

- Action labels are verbs the warden recognises: "Approve exit", "Confirm
  student went outside", "Confirm student returned" — never "Submit",
  "Process", "Transition".
- Student-facing: calm, specific, second person; explain consequences
  ("Your warden will verify at the gate").
- Error copy: what happened + what to do next ("This request was already
  updated. Close this and refresh to see the latest.")
- Numbers: use tabular numerals in KPIs/tables; format dates as
  `28 Dec 2026, 8:30 pm` in institution timezone (compact variants in
  cards).

## 10. Implementation notes

- Tailwind v4 CSS-first tokens in `globals.css` (`@theme inline` mapping CSS
  variables to utilities such as `bg-surface`, `text-foreground`,
  `border-border`, `bg-brand`).
- Radix primitives: `@radix-ui/react-dialog`, `@radix-ui/react-tabs`,
  `@radix-ui/react-switch`, `@radix-ui/react-select`? (use native select
  styled for reliability), `@radix-ui/react-slot` for `asChild`.
- Every component keeps visible focus, disabled and loading states, and
  `aria-*` labels; primary actions accept `data-testid` for E2E.
