# HOSTELOS — Accessibility & Multilingual Guidelines

Standard: **WCAG 2.2 AA** for all critical journeys (warden approval/verification,
student request/return, owner monitoring). The Warden Easy Mode is the
accessibility benchmark for the whole product.

## 1. Warden Easy Mode contract

| Aspect | Requirement |
| --- | --- |
| Primary actions on home | Exactly 4 large cards: Students Going Out · Students Coming Back · Students Currently Outside · Help / Voice Assistant |
| Touch targets | ≥ 64px tall for primary actions, ≥ 48px for secondary, ≥ 44px absolute minimum |
| Typography | Body ≥ 18px; primary labels ≥ 20px; headings 26–34px; large-text mode ≥ 22px body / 24px labels; line-height ≥ 1.4 |
| Contrast | Text ≥ 4.5:1 (large ≥ 3:1); high-contrast mode pushes borders/text to near-black on white and ≥ 7:1 primary buttons |
| Icons | Every primary action has a Lucide icon + text label (never icon-only) |
| Tables | None in Easy Mode; cards and large buttons only |
| Navigation | No sidebar; persistent top bar with language pill, settings, help; back button ≥ 48px |
| Typing | Optional everywhere; voice/read-aloud and presets minimise typing |
| Confirmation | Every state change opens a plain-language confirmation sheet with big Cancel / Confirm; spoken summary when audio is on |
| Motion | Only short, purposeful feedback; disabled under reduced-motion preference and `prefers-reduced-motion` |
| Feedback | Visual result banner + `aria-live="polite"` announcement; optional chime via WebAudio (no asset download) |

## 2. Accessibility settings (persisted per user)

| Setting | Values | Storage |
| --- | --- | --- |
| Language | English / తెలుగు / हिंदी | `user_preferences.language` (+ demo localStorage) |
| Mode (warden) | Easy Mode (default) / Advanced Mode | `user_preferences.warden_mode` |
| Large text | Off / On | `user_preferences.large_text` |
| High contrast | Off / On | `user_preferences.high_contrast` |
| Reduced motion | Off / On (also honours OS setting) | `user_preferences.reduced_motion` |
| Voice guidance (TTS) | Off / On | `user_preferences.voice_guidance` |
| Audio feedback | Off / On | `user_preferences.audio_feedback` |

Settings are applied via `data-*` attributes on `<html>`:
`data-large-text`, `data-high-contrast`, `data-reduced-motion`,
`data-easy-mode`, plus `lang`. They persist across reloads and sign-in for the
same user.

## 3. Language strategy

- **Languages:** `en` (English), `te` (Telugu), `hi` (Hindi). Default `en`;
  a warden demo account defaults to `te` to demonstrate the primary persona.
- **Coverage:** all **1921 keys** exist in `en`, `te` and `hi` (`src/i18n/`).
  The previous Tier 3 English exemption for owner console/report/correction
  copy was removed (D-027). Only brand/proper strings are identical across
  language (`app.name`). Dynamic domain copy
  (alerts, owner insights, trends, date ranges, reports/CSV, validation and
  login errors) localizes through the domain localization API; role, audit
  action/entity, emergency type, reason and hostel-type codes map to localized
  display labels. Recorded user-authored content (names, reasons, notes,
  stored audit summaries) stays as authored.
- **Glossary (reviewed by humans before production):**

| English | Telugu | Hindi |
| --- | --- | --- |
| Approve Exit | బయటకు వెళ్లడానికి అనుమతి ఇవ్వండి | बाहर जाने की अनुमति दें |
| Student Went Outside | విద్యార్థి బయటకు వెళ్లారు | छात्र बाहर चले गए |
| Student Returned | విద్యార్థి తిరిగి వచ్చారు | छात्र लौट आए |
| Confirm Student Went Outside | విద్యార్థి బయటకు వెళ్లారని నిర్ధారించండి | पुष्टि करें कि छात्र बाहर गए |
| Confirm Student Returned | విద్యార్థి తిరిగి వచ్చారని నిర్ధారించండి | पुष्टि करें कि छात्र लौट आए |
| Students Going Out | బయటకు వెళ్లే విద్యార్థులు | बाहर जा रहे छात्र |
| Students Coming Back | తిరిగి వచ్చే విద్యార్థులు | लौट रहे छात्र |
| Students Currently Outside | ప్రస్తుతం బయట ఉన్న విద్యార్థులు | अभी बाहर छात्र |
| Help / Voice Assistant | సహాయం / వాయిస్ సహాయకుడు | सहायता / वॉइस सहायक |
| Pending requests | పెండింగ్ అభ్యర్థనలు | लंबित अनुरोध |
| Overdue / Late | ఆలస్యం | देर से |
| Reject | తిరస్కరించండి | अस्वीकार करें |
| Ask a question | ప్రశ్న అడగండి | सवाल पूछें |
| Outside | బయట | बाहर |
| Inside hostel | హాస్టల్ లోపల | हॉस्टल के अंदर |
| Read aloud | చదివి వినిపించండి | पढ़कर सुनाएँ |
| Request Exit | బయటకు వెళ్లడానికి అభ్యర్థన | बाहर जाने का अनुरोध |
| I have returned | నేను తిరిగి వచ్చాను | मैं लौट आया/आई हूँ |
| Destination | గమ్యస్థానం | गंतव्य |
| Expected return | తిరిగి వచ్చే సమయం | लौटने का अपेक्षित समय |

- **Typography:** `Inter` (Latin), `Space Grotesk` (display), `JetBrains Mono`
  (technical), `Noto Sans Telugu` and `Noto Sans Devanagari` loaded via
  `next/font`; font stacks include Noto fallbacks. `html[lang="te"] body`
  uses line-height `1.75` and `html[lang="hi"] body` `1.7` with
  `overflow-wrap: break-word`; headings use balanced wrapping and
  `line-height: 1.42`; controls use `1.55`. Indic text resets
  `letter-spacing: normal !important` so matras and conjuncts are not
  distorted by Latin tracking utilities.
- **Formatting:** dates/times via `Intl.DateTimeFormat` in the institution
  timezone; numbers via `Intl.NumberFormat`.
- **No text in images** except the official ACE college logo in the landing
  header (`public/ace-logo.svg`), which carries a localized `alt`
  (`ace.campusTitle`); all icons are paired with labels.
- **Guards:** `src/i18n/__tests__/i18n.test.ts` enforces full non-brand key
  coverage and placeholder parity; `src/lib/domain/__tests__/localization.test.ts`
  covers localized domain copy; `tests/e2e/localization.spec.ts` covers Indic
  typography, overflow at 360/390px, localized validation/login errors.
- **Translation quality:** translations in this repository are engineering
  drafts written for UX completeness and **must be reviewed by a native
  Telugu/Hindi speaker at the institution before production** (tracked as
  KNOWN-ISSUE KI-002).

## 4. Voice & audio guidelines

- **Text-to-speech** (`speechSynthesis`) uses the selected language voice when
  present (`te-IN`, `hi-IN`, `en-IN`); if no voice exists, show a quiet note
  ("Voice not available on this device") and never block the action.
- **Speech-to-text** (`SpeechRecognition`/`webkitSpeechRecognition`) is
  progressive enhancement; listening indicator uses icon + text + colour and
  an `aria-live` announcement. Transcript is editable; nothing is submitted
  automatically; audio is not stored or uploaded by HOSTELOS.
- **Audio feedback** is a short WebAudio tone generated in-browser (no asset);
  never the only signal for success/error.
- **Voice assistant** always prints "I understood: …" and requires a tap for
  any state change. Every voice command has an on-screen chip/typed equivalent.

## 5. Interaction & keyboard

- All controls reachable by Tab in logical order; visible focus ring
  (`:focus-visible`, 3px brand outline with 2px offset) in both themes.
- Dialogs/sheets: built on Radix Dialog (focus trap, ESC closes, restores
  focus). Bottom sheets rendered as dialogs with `aria-labelledby`.
- Forms: `<label for>`, `aria-describedby` for hints/errors,
  `aria-invalid`, error summary when multiple fields fail.
- Status changes announced via `aria-live="polite"`; errors via `role="alert"`.
- Status never conveyed by colour alone: overdue = icon + "Late/Overdue" text +
  amber/red tone; approved = icon + label.
- Skip-to-content link on all shells.

## 6. Responsive & touch

- Test widths: 320, 360, 375, 390, 412, 430, 768, 1024, 1440 px. Zero
  horizontal overflow (`documentElement.scrollWidth <= innerWidth`).
- Inputs use ≥ 16px font on mobile to prevent iOS zoom.
- Safe-area padding (`env(safe-area-inset-bottom)`) for the student bottom nav.
- No hover-only affordances; tooltips optional.

## 7. Verification plan

- Automated: Playwright viewport matrix (overflow), axe-core scans on login,
  warden home/going-out/coming-back/outside/assistant, student home/new
  request/detail, owner overview (no serious/critical violations), keyboard
  journey for warden approval, language switch persistence, reduced-motion
  class check.
- Manual (documented in `TESTING_STRATEGY.md`): TalkBack/VoiceOver pass on
  Android/iOS, Telugu screen-reader pronunciation, contrast spot-check, 200%
  browser zoom, OS-level reduced motion and large font settings.

## 8. Known accessibility limitations

- Web Speech API voice quality/language availability varies by device/OS.
- Three charts (owner console) rely on Recharts SVG; each has an accessible
  text summary and a "View as table" alternative for the data.
- Native Telugu/Hindi review of all 1921 strings (including owner/report/domain
  copy) is pending institutional sign-off before production (KI-002).
