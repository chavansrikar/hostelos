"use client";

import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { createRecognizer, type Recognizer } from "@/lib/voice/speech";
import { cn } from "@/lib/utils";

export interface VoiceInputButtonProps {
  onTranscript: (text: string) => void;
  /** Called with a user-facing notice when speech is unavailable or denied. */
  onNotice?: (message: string | null) => void;
  label?: string;
  size?: "sm" | "md" | "lg" | "easy" | "icon" | "iconSm";
  variant?: "primary" | "secondary" | "outline" | "ghost" | "soft";
  iconOnly?: boolean;
  className?: string;
  testId?: string;
  /** Text shown while listening (interim transcript). */
  onInterim?: (text: string) => void;
}

/**
 * Optional speech-to-text button. Audio is processed in the browser only and
 * the transcript is handed back as editable text — never auto-submitted.
 * Shows a typed fallback notice when speech recognition is unavailable.
 */
export function VoiceInputButton({
  onTranscript,
  onNotice,
  label,
  size = "md",
  variant = "secondary",
  iconOnly = false,
  className,
  testId = "voice-input",
  onInterim,
}: VoiceInputButtonProps) {
  const { t, lang } = useApp();
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const recRef = useRef<Recognizer | null>(null);
  const transcriptRef = useRef(onTranscript);
  const noticeRef = useRef(onNotice);
  const interimRef = useRef(onInterim);
  useEffect(() => {
    transcriptRef.current = onTranscript;
    noticeRef.current = onNotice;
    interimRef.current = onInterim;
  });

  useEffect(() => {
    return () => {
      recRef.current?.stop();
    };
  }, []);

  const fail = (message: string) => {
    setListening(false);
    setNotice(message);
    noticeRef.current?.(message);
  };

  const toggle = () => {
    if (listening) {
      recRef.current?.stop();
      setListening(false);
      return;
    }
    setNotice(null);
    noticeRef.current?.(null);
    let finalText = "";
    const rec = createRecognizer(lang, {
      onStart: () => setListening(true),
      onInterim: (text) => interimRef.current?.(text),
      onFinal: (text) => {
        finalText = text;
        setListening(false);
        interimRef.current?.("");
        transcriptRef.current?.(text);
      },
      onError: (kind) => {
        interimRef.current?.("");
        const message = kind === "denied" ? t("voice.micDenied") : t("voice.unsupported");
        fail(message);
      },
      onEnd: () => {
        setListening(false);
        void finalText;
      },
    });
    recRef.current = rec;
    if (!rec.supported) {
      fail(t("voice.unsupported"));
      return;
    }
    setListening(true);
    rec.start();
  };

  const text = listening ? t("voice.micStop") : label ?? t("voice.micStart");

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <Button
        type="button"
        variant={listening ? "danger" : variant}
        size={size}
        onClick={toggle}
        aria-label={text}
        aria-pressed={listening}
        data-testid={testId}
        className={cn(iconOnly && "px-0", className)}
        title={text}
      >
        {listening ? <Square aria-hidden="true" /> : <Mic aria-hidden="true" />}
        {iconOnly ? null : <span>{text}</span>}
      </Button>
      {notice ? (
        <p role="status" data-testid="voice-status" className="max-w-xs text-xs leading-relaxed text-muted-foreground">
          {notice}
        </p>
      ) : null}
    </div>
  );
}
