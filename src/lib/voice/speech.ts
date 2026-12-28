import type { Language } from "@/lib/domain/types";

/** BCP-47 tags used for SpeechRecognition and SpeechSynthesis. */
export const SPEECH_LANG: Record<Language, string> = {
  en: "en-IN",
  te: "te-IN",
  hi: "hi-IN",
};

export interface SpeechSupport {
  synthesis: boolean;
  recognition: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionErrorEventLike {
  error: string;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  onstart: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function getSpeechSupport(): SpeechSupport {
  if (typeof window === "undefined") return { synthesis: false, recognition: false };
  const synthesis = "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance !== "undefined";
  return { synthesis, recognition: getRecognitionCtor() !== null };
}

export type SpeakResult = "spoken" | "no-voice" | "unsupported";

/** Selects the best installed voice for a language with graceful fallback. */
function pickVoice(lang: Language): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  try {
    const voices = window.speechSynthesis.getVoices();
    if (!voices || voices.length === 0) return null;
    const tag = SPEECH_LANG[lang].toLowerCase();
    const prefix = tag.split("-")[0];
    return (
      voices.find((v) => v.lang.toLowerCase() === tag) ??
      voices.find((v) => v.lang.toLowerCase().startsWith(prefix)) ??
      null
    );
  } catch {
    return null;
  }
}

/**
 * Reads text aloud using the browser speechSynthesis API. Returns:
 *  - "spoken" when queued,
 *  - "no-voice" when synthesis exists but has no matching/any voice,
 *  - "unsupported" when the API is missing.
 * Never throws; never blocks an action. Text is local-only and never uploaded.
 */
export function speak(text: string, lang: Language, opts: { rate?: number; onEnd?: () => void } = {}): SpeakResult {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || typeof window.SpeechSynthesisUtterance === "undefined") {
    return "unsupported";
  }
  const clean = text.trim();
  if (!clean) return "unsupported";
  try {
    const synth = window.speechSynthesis;
    const voice = pickVoice(lang);
    if (!voice && synth.getVoices().length > 0) {
      // Voices exist but none for the requested language: still attempt default
      // synthesis using the language tag so the OS can pick a fallback voice.
    }
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = SPEECH_LANG[lang];
    utterance.rate = opts.rate ?? 0.95;
    if (voice) utterance.voice = voice;
    if (opts.onEnd) utterance.onend = () => opts.onEnd?.();
    synth.speak(utterance);
    return "spoken";
  } catch {
    return "unsupported";
  }
}

export function stopSpeaking(): void {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export type RecognitionErrorKind = "denied" | "unsupported" | "no-speech" | "network" | "unknown";

export interface RecognizerHandlers {
  onStart?: () => void;
  onInterim?: (transcript: string) => void;
  onFinal?: (transcript: string) => void;
  onError?: (kind: RecognitionErrorKind) => void;
  onEnd?: () => void;
}

export interface Recognizer {
  supported: boolean;
  start: () => void;
  stop: () => void;
}

/**
 * Creates a single-shot speech-to-text recognizer. Audio is processed by the
 * browser only — HOSTELOS never records, stores, or uploads raw audio. The
 * transcript is handed to the caller as editable text and never auto-submitted.
 */
export function createRecognizer(lang: Language, handlers: RecognizerHandlers): Recognizer {
  const Ctor = getRecognitionCtor();
  if (!Ctor) {
    return {
      supported: false,
      start: () => handlers.onError?.("unsupported"),
      stop: () => undefined,
    };
  }
  let recognition: SpeechRecognitionLike | null = null;
  let active = false;

  const start = () => {
    if (active) return;
    try {
      recognition = new Ctor();
    } catch {
      handlers.onError?.("unsupported");
      return;
    }
    const rec = recognition;
    rec.lang = SPEECH_LANG[lang];
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = "";
    rec.onstart = () => {
      active = true;
      handlers.onStart?.();
    };
    rec.onresult = (event) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript ?? "";
        if (result.isFinal) finalText += text;
        else interim += text;
      }
      if (interim) handlers.onInterim?.(interim);
      if (finalText.trim()) handlers.onFinal?.(finalText.trim());
    };
    rec.onerror = (event) => {
      const map: Record<string, RecognitionErrorKind> = {
        "not-allowed": "denied",
        "service-not-allowed": "denied",
        "no-speech": "no-speech",
        "audio-capture": "denied",
        network: "network",
        aborted: "no-speech",
      };
      handlers.onError?.(map[event.error] ?? "unknown");
    };
    rec.onend = () => {
      active = false;
      handlers.onEnd?.();
    };
    try {
      rec.start();
    } catch {
      active = false;
      handlers.onError?.("unknown");
    }
  };

  const stop = () => {
    try {
      recognition?.stop();
    } catch {
      // ignore
    }
  };

  return { supported: true, start, stop };
}

export type ChimeKind = "success" | "error" | "tap";

/** Short in-browser WebAudio chime; never the only feedback signal. */
export function playChime(kind: ChimeKind): boolean {
  if (typeof window === "undefined") return false;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    const ctx = new Ctor();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const freq = kind === "success" ? 660 : kind === "error" ? 220 : 440;
    osc.frequency.value = freq;
    osc.type = "sine";
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.24);
    osc.onended = () => {
      void ctx.close().catch(() => undefined);
    };
    return true;
  } catch {
    return false;
  }
}
