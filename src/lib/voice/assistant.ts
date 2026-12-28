/**
 * Deterministic, rule-based voice assistant parser.
 *
 * SECURITY: this module has NO write access and no imports from the data
 * layer. It turns text into a typed intent only. State-changing intents are
 * flagged `isMutation` and merely route to the right screen where the warden
 * must confirm with an explicit on-screen tap. No LLM is involved.
 */

export type VoiceNavigateTarget = "going-out" | "coming-back" | "outside" | "assistant";
export type VoiceMutationAction = "confirm_return" | "confirm_exit" | "approve";

export type VoiceIntent =
  | { kind: "navigate"; target: VoiceNavigateTarget }
  | { kind: "find_student"; name: string }
  | { kind: "mutation"; action: VoiceMutationAction; studentName?: string }
  | { kind: "help"; understood: boolean };

export interface ParsedVoiceCommand {
  original: string;
  normalized: string;
  intent: VoiceIntent;
  /** True for any intent that could change a record — never auto-executed. */
  isMutation: boolean;
  /** Human-readable description shown as "I understood: …". */
  interpreted: string;
  /** Route the UI should open after showing the interpretation. */
  route: string | null;
}

export const VOICE_ROUTES: Record<VoiceNavigateTarget, string> = {
  "going-out": "/warden/going-out",
  "coming-back": "/warden/coming-back",
  outside: "/warden/outside",
  assistant: "/warden/assistant",
};

function normalize(input: string): string {
  return input
    .toLowerCase()
    .replace(/[.,!?;:"'()[\]{}<>/\\|`~@#$%^&*_+=]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Extracts a plausible student name from phrases like "find Arjun" / "find Arjun Reddy". */
function extractName(raw: string): string {
  let s = raw.trim();
  const patterns: RegExp[] = [
    /(?:find|search for|search|locate|where is|look up)\s+(.+)$/i,
    /(?:వెతకండి|వెతుకండి)\s*(.+)$/u,
    /(.+?)\s*(?:को\s*)?(?:खोजें|ढूंढें|खोजो)$/u,
  ];
  for (const re of patterns) {
    const m = re.exec(s);
    if (m?.[1]) {
      s = m[1];
      break;
    }
  }
  s = s.replace(/\b(student|ని|को)\b/gi, "").replace(/\s+/g, " ").trim();
  return s
    .split(" ")
    .map((w) => (w ? w.charAt(0).toUpperCase() + w.slice(1) : w))
    .join(" ");
}

function hasAny(text: string, needles: string[]): boolean {
  return needles.some((n) => text.includes(n));
}

/**
 * Parses a typed or dictated command. Unknown input always returns a safe
 * help intent; it never throws.
 */
export function parseVoiceCommand(input: string): ParsedVoiceCommand {
  const original = (input ?? "").trim();
  const n = normalize(original);
  const hasConfirmWord = /(confirm|verify|mark|complete|finish)/.test(n) || hasAny(n, ["నిర్ధారించండి", "నిర్ధారించు", "पुष्टि", "पक्का"]);

  const finish = (
    intent: VoiceIntent,
    interpreted: string,
    route: string | null,
    isMutation = false,
  ): ParsedVoiceCommand => ({ original, normalized: n, intent, isMutation, interpreted, route });

  if (!n) {
    return finish({ kind: "help", understood: false }, "No command heard. Showing help and examples.", null);
  }

  // ── 1. State-changing intents (never executed automatically) ──
  const returnPhrases = [
    "confirm student returned",
    "confirm return",
    "confirm the return",
    "mark returned",
    "verify return",
    "verify returned",
    "student returned",
    "student has returned",
    "student is back",
    "confirm they returned",
  ];
  const teluguReturn = hasAny(n, ["తిరిగి వచ్చారని", "తిరిగి వచ్చారు"]) && hasAny(n, ["నిర్ధారించండి", "నిర్ధారించు"]);
  const hindiReturn = hasAny(n, ["लौट आए", "लौट आया", "वापस आए", "वापस आया", "लौट आई"]) && hasAny(n, ["पुष्टि", "पक्का"]);
  if ((hasAny(n, returnPhrases) && (hasConfirmWord || /student (has )?returned|student is back/.test(n))) || teluguReturn || hindiReturn) {
    const nameMatch = /(?:student|for)\s+([a-z]+(?:\s+[a-z]+)?)\s+(?:has\s+)?returned/.exec(n);
    return finish(
      { kind: "mutation", action: "confirm_return", ...(nameMatch ? { studentName: nameMatch[1] } : {}) },
      "Confirm a student returned — I will open Students Coming Back. You must tap the confirmation there.",
      VOICE_ROUTES["coming-back"],
      true,
    );
  }

  const exitPhrases = [
    "confirm student went outside",
    "confirm went outside",
    "confirm student went out",
    "confirm student left",
    "confirm exit",
    "confirm departure",
    "mark went outside",
    "mark left",
    "student went outside",
  ];
  const teluguExit = hasAny(n, ["బయటకు వెళ్లారని", "బయటకు వెళ్ళారని"]) && hasAny(n, ["నిర్ధారించండి", "నిర్ధారించు"]);
  const hindiExit = hasAny(n, ["बाहर गए", "बाहर चले गए", "बाहर गया"]) && hasAny(n, ["पुष्टि", "पक्का"]);
  if ((hasAny(n, exitPhrases) && (hasConfirmWord || /student went/.test(n))) || teluguExit || hindiExit) {
    return finish(
      { kind: "mutation", action: "confirm_exit" },
      "Confirm a student went outside — I will open Students Going Out. You must tap the confirmation there.",
      VOICE_ROUTES["going-out"],
      true,
    );
  }

  const approvePhrases = ["approve exit", "approve request", "approve the request", "approve student", "approve pending"];
  const teluguApprove = hasAny(n, ["అనుమతి ఇవ్వండి", "అనుమతించండి"]);
  const hindiApprove = hasAny(n, ["अनुमति दें", "अनुमति दीजिए", "स्वीकृत करें"]);
  if (hasAny(n, approvePhrases) || teluguApprove || hindiApprove) {
    return finish(
      { kind: "mutation", action: "approve" },
      "Approve an exit request — I will open Students Going Out. You must tap Approve and confirm there.",
      VOICE_ROUTES["going-out"],
      true,
    );
  }

  // ── 2. Find a student ──
  if (
    /(?:^|\s)(find|search for|search|locate|where is|look up)\s+\S/.test(n) ||
    /(?:వెతకండి|వెతుకండి)/u.test(n) ||
    /(?:खोजें|ढूंढें|खोजो)/u.test(n)
  ) {
    const name = extractName(original);
    if (name) {
      return finish(
        { kind: "find_student", name },
        `Find student “${name}” — opening Students Currently Outside and the student list.`,
        `${VOICE_ROUTES.outside}?q=${encodeURIComponent(name)}`,
      );
    }
  }

  // ── 3. Navigation intents ──
  const comingBackHints = [
    "coming back",
    "come back",
    "return confirmation",
    "return confirmations",
    "returns waiting",
    "who returned",
    "returned students",
    "students returning",
    "verify returns",
  ];
  const teluguComingBack = hasAny(n, ["తిరిగి వచ్చే", "తిరిగి వచ్చిన", "వెనక్కి వచ్చే"]);
  const hindiComingBack = hasAny(n, ["लौट रहे", "लौटने वाले", "वापस आने वाले"]);
  if (hasAny(n, comingBackHints) || teluguComingBack || hindiComingBack) {
    return finish({ kind: "navigate", target: "coming-back" }, "Show students coming back.", VOICE_ROUTES["coming-back"]);
  }

  const outsideHints = [
    "outside",
    "who is out",
    "who's out",
    "out right now",
    "out of hostel",
    "currently out",
    "not returned",
  ];
  const teluguOutside = hasAny(n, ["బయట ఉన్న", "ప్రస్తుతం బయట", "బయట ఎవరు"]);
  const hindiOutside = hasAny(n, ["अभी बाहर", "बाहर कौन", "बाहर हैं", "बाहर है"]);
  if (
    !hasAny(n, ["coming back", "తిరిగి వచ్చే", "लौट रहे"]) &&
    (hasAny(n, outsideHints) || teluguOutside || hindiOutside)
  ) {
    return finish({ kind: "navigate", target: "outside" }, "Show students currently outside.", VOICE_ROUTES.outside);
  }

  const pendingHints = [
    "pending",
    "going out",
    "waiting for approval",
    "waiting approval",
    "approvals",
    "new requests",
    "show requests",
    "requests waiting",
  ];
  const teluguPending = hasAny(n, ["పెండింగ్", "బయటకు వెళ్లే", "అభ్యర్థనలు"]);
  const hindiPending = hasAny(n, ["लंबित", "बाहर जा रहे", "अनुरोध"]);
  if (hasAny(n, pendingHints) || teluguPending || hindiPending) {
    return finish({ kind: "navigate", target: "going-out" }, "Show students going out — pending approvals.", VOICE_ROUTES["going-out"]);
  }

  // ── 4. Help / fallback ──
  const helpHints = ["help", "what can you do", "commands", "explain", "how do i", "how to", "assistant"];
  const teluguHelp = hasAny(n, ["సహాయం", "ఏమి చేయగలవు"]);
  const hindiHelp = hasAny(n, ["मदद", "सहायता", "क्या कर सकते"]);
  if (hasAny(n, helpHints) || teluguHelp || hindiHelp) {
    return finish({ kind: "help", understood: true }, "Show help and available commands.", null);
  }

  return finish(
    { kind: "help", understood: false },
    "I didn't understand that. Showing help and examples instead.",
    null,
  );
}

export const VOICE_EXAMPLES: { en: string; te: string; hi: string; command: string }[] = [
  { en: "Show pending requests", te: "పెండింగ్ రిక్వెస్ట్‌లు చూపించు", hi: "लंबित अनुरोध दिखाएँ", command: "show pending requests" },
  { en: "Who is outside?", te: "ప్రస్తుతం బయట ఎవరు ఉన్నారు?", hi: "अभी बाहर कौन है?", command: "who is outside" },
  { en: "Find Arjun", te: "అర్జున్‌ను వెతకండి", hi: "अर्जुन को खोजें", command: "find Arjun" },
  { en: "Confirm student returned", te: "విద్యార్థి తిరిగి వచ్చారని నిర్ధారించండి", hi: "छात्र लौट आए इसकी पुष्टि करें", command: "confirm student returned" },
  { en: "Help", te: "సహాయం", hi: "मदद", command: "help" },
];
