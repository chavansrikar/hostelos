import { describe, expect, it } from "vitest";
import { parseVoiceCommand, VOICE_EXAMPLES } from "../assistant";
import { getSpeechSupport, playChime, speak, stopSpeaking } from "../speech";

describe("voice assistant parser (VOI-01..VOI-06)", () => {
  it("VOI-01 'show pending requests' → navigate going-out", () => {
    const parsed = parseVoiceCommand("Show pending requests");
    expect(parsed.intent).toEqual({ kind: "navigate", target: "going-out" });
    expect(parsed.isMutation).toBe(false);
    expect(parsed.route).toBe("/warden/going-out");
    expect(parsed.interpreted.length).toBeGreaterThan(0);
  });

  it("VOI-02 Telugu 'పెండింగ్ రిక్వెస్ట్‌లు చూపించు' → same intent", () => {
    const parsed = parseVoiceCommand("పెండింగ్ రిక్వెస్ట్‌లు చూపించు");
    expect(parsed.intent.kind).toBe("navigate");
    if (parsed.intent.kind === "navigate") expect(parsed.intent.target).toBe("going-out");
    expect(parsed.isMutation).toBe(false);
  });

  it("VOI-03 'find Arjun' → find_student with name", () => {
    const parsed = parseVoiceCommand("find Arjun");
    expect(parsed.intent).toEqual({ kind: "find_student", name: "Arjun" });
    expect(parsed.route).toContain("/warden/outside");
    const full = parseVoiceCommand("find Arjun Reddy");
    expect(full.intent).toEqual({ kind: "find_student", name: "Arjun Reddy" });
  });

  it("VOI-04 'confirm student returned' → mutation intent flagged isMutation (never auto-executed)", () => {
    const parsed = parseVoiceCommand("confirm student returned");
    expect(parsed.intent.kind).toBe("mutation");
    if (parsed.intent.kind === "mutation") expect(parsed.intent.action).toBe("confirm_return");
    expect(parsed.isMutation).toBe(true);
    expect(parsed.route).toBe("/warden/coming-back");
    // Telugu and Hindi variants are also mutations
    const te = parseVoiceCommand("విద్యార్థి తిరిగి వచ్చారని నిర్ధారించండి");
    expect(te.intent.kind).toBe("mutation");
    expect(te.isMutation).toBe(true);
    const hi = parseVoiceCommand("छात्र लौट आए इसकी पुष्टि करें");
    expect(hi.intent.kind).toBe("mutation");
    expect(hi.isMutation).toBe(true);
    const exit = parseVoiceCommand("confirm student went outside");
    expect(exit.intent.kind).toBe("mutation");
    expect(exit.isMutation).toBe(true);
    expect(exit.route).toBe("/warden/going-out");
  });

  it("VOI-05 unknown phrase → help intent, no crash", () => {
    const parsed = parseVoiceCommand("purple monkey dishwasher");
    expect(parsed.intent.kind).toBe("help");
    expect(parsed.isMutation).toBe(false);
    expect(parsed.route).toBeNull();
    expect(parseVoiceCommand("").intent.kind).toBe("help");
    expect(parseVoiceCommand("   ???   ").intent.kind).toBe("help");
  });

  it("VOI-06 'explain this button' / 'help' → help", () => {
    expect(parseVoiceCommand("help").intent).toEqual({ kind: "help", understood: true });
    expect(parseVoiceCommand("explain this button").intent.kind).toBe("help");
    expect(parseVoiceCommand("what can you do").intent.kind).toBe("help");
    expect(parseVoiceCommand("సహాయం").intent.kind).toBe("help");
    expect(parseVoiceCommand("मदद").intent.kind).toBe("help");
  });

  it("other navigation intents parse deterministically", () => {
    expect(parseVoiceCommand("who is outside?").intent).toEqual({ kind: "navigate", target: "outside" });
    expect(parseVoiceCommand("show students coming back").intent).toEqual({ kind: "navigate", target: "coming-back" });
    expect(parseVoiceCommand("ప్రస్తుతం బయట ఉన్న విద్యార్థులు").intent).toEqual({ kind: "navigate", target: "outside" });
    expect(parseVoiceCommand("तिरिगि").intent.kind).toBe("help");
    expect(parseVoiceCommand("approve exit").intent.kind).toBe("mutation");
    // every example parses to the printed intent (the "help" example is help)
    for (const ex of VOICE_EXAMPLES) {
      const enKind = parseVoiceCommand(ex.en).intent.kind;
      const cmdKind = parseVoiceCommand(ex.command).intent.kind;
      if (ex.command === "help") {
        expect(enKind).toBe("help");
        expect(cmdKind).toBe("help");
      } else {
        expect(enKind).not.toBe("help");
        expect(cmdKind).not.toBe("help");
      }
    }
    // parser is deterministic: case of the raw text does not change the interpretation
    const upper = parseVoiceCommand("Find Arjun");
    const lower = parseVoiceCommand("find arjun");
    expect(upper.normalized).toBe(lower.normalized);
    expect(upper.intent).toEqual(lower.intent);
    expect(upper.route).toEqual(lower.route);
    expect(upper.isMutation).toEqual(lower.isMutation);
  });
});

describe("speech helpers degrade gracefully", () => {
  it("report unsupported in a non-browser environment and never throw", () => {
    expect(getSpeechSupport()).toEqual({ synthesis: false, recognition: false });
    expect(speak("Hello", "en")).toBe("unsupported");
    expect(playChime("success")).toBe(false);
  });

  it("does not throw when speaking or stopping without browser APIs", () => {
    expect(() => stopSpeaking()).not.toThrow();
    expect(() => speak("", "te")).not.toThrow();
  });
});
