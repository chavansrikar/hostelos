"use client";

import { useState } from "react";
import Link from "next/link";
import { BookOpen, Info, Volume2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { EasyGate } from "@/components/shared/redirect";
import { EasyPageHeader } from "@/components/shared/shell";
import { TutorialDialog, type TutorialKind } from "@/components/shared/tutorial-dialog";
import { VoiceInputButton } from "@/components/shared/voice-input-button";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/form";
import { parseVoiceCommand, VOICE_EXAMPLES, type ParsedVoiceCommand } from "@/lib/voice/assistant";

export default function AssistantPage() {
  return (
    <EasyGate>
      <AssistantContent />
    </EasyGate>
  );
}

function AssistantContent() {
  const { t, lang, prefs, updatePrefs } = useApp();
  const [input, setInput] = useState("");
  const [parsed, setParsed] = useState<ParsedVoiceCommand | null>(null);
  const [interim, setInterim] = useState("");
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);
  const [tutorial, setTutorial] = useState<TutorialKind | null>(null);

  const interpret = (text: string) => {
    setParsed(parseVoiceCommand(text));
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    interpret(input);
  };

  const markSeen = (kind: TutorialKind) => {
    if (!prefs.tutorialsSeen.includes(kind)) {
      updatePrefs({ tutorialsSeen: [...prefs.tutorialsSeen, kind] });
    }
  };

  const notUnderstood = parsed && parsed.intent.kind === "help" && !parsed.intent.understood;

  return (
    <div>
      <EasyPageHeader title={t("warden.assistant.title")} subtitle={t("warden.assistant.subtitle")} />

      <Card>
        <CardHeader>
          <CardTitle className="text-xl">{t("warden.assistant.tryTitle")}</CardTitle>
          <CardDescription className="text-base">{t("voice.typedFallback")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={onSubmit} className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="assistant-input" className="text-base">
                {t("voice.typedFallback")}
              </Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="assistant-input"
                  data-testid="assistant-input"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={t("voice.placeholder")}
                  className="h-14 flex-1 rounded-2xl text-lg"
                  autoComplete="off"
                />
                <VoiceInputButton
                  size="easy"
                  testId="assistant-voice"
                  label={t("voice.micStart")}
                  onNotice={(msg) => setVoiceNotice(msg)}
                  onInterim={(text) => setInterim(text)}
                  onTranscript={(text) => {
                    setInterim("");
                    setInput(text);
                    interpret(text);
                  }}
                />
              </div>
            </div>
            {interim ? (
              <p className="text-base italic text-muted-foreground" role="status">
                {t("voice.listening")} {interim}
              </p>
            ) : null}
            {voiceNotice ? (
              <Alert tone="info" className="py-2.5 text-sm" data-testid="assistant-voice-notice">
                {voiceNotice}
              </Alert>
            ) : null}
            <Button type="submit" variant="primary" size="easy" className="w-full sm:w-auto" data-testid="assistant-run">
              {t("voice.run")}
            </Button>
          </form>

          <div>
            <p className="mb-2 text-base font-semibold text-foreground">{t("voice.examples")}</p>
            <div className="flex flex-wrap gap-2">
              {VOICE_EXAMPLES.map((example, i) => (
                <button
                  key={example.command}
                  type="button"
                  data-testid={`voice-example-${i}`}
                  onClick={() => {
                    setInput(example[lang]);
                    interpret(example[lang]);
                  }}
                  className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-full border-2 border-border bg-surface px-4 py-2 text-left text-base font-semibold text-foreground transition-colors hover:border-brand hover:bg-brand-50"
                >
                  <Volume2 className="size-4 shrink-0 text-brand" aria-hidden="true" />
                  {example[lang]}
                </button>
              ))}
            </div>
          </div>

          {parsed ? (
            <div
              data-testid="assistant-result"
              role="status"
              className="space-y-3 rounded-2xl border-2 border-brand/25 bg-brand-50/50 p-4"
            >
              <div>
                <p className="text-sm font-bold uppercase tracking-wide text-brand-600">{t("voice.understood")}</p>
                <p className="mt-1 text-lg font-semibold leading-snug text-foreground" data-testid="assistant-interpreted">
                  {parsed.interpreted}
                </p>
              </div>
              {notUnderstood ? (
                <Alert tone="warning" className="py-2.5 text-sm" data-testid="assistant-not-understood">
                  {t("voice.notUnderstood")}
                </Alert>
              ) : null}
              {parsed.isMutation ? (
                <Alert tone="warning" title={t("warden.assistant.mutationTitle")} className="py-3" data-testid="assistant-mutation-notice">
                  {t("warden.assistant.mutationBody")}
                </Alert>
              ) : null}
              <p className="flex items-start gap-2 text-sm leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t("voice.confirmNote")}
              </p>
              {parsed.route ? (
                <Button asChild variant="primary" size="easy" className="w-full sm:w-auto">
                  <Link href={parsed.route} data-testid="assistant-open">
                    {t("voice.openScreen")} →
                  </Link>
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="mt-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <BookOpen className="size-5 text-brand" aria-hidden="true" />
            {t("warden.assistant.guideTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button type="button" variant="secondary" size="lg" data-testid="replay-going-out" onClick={() => setTutorial("going-out")}>
            {t("warden.assistant.replayGoingOut")}
          </Button>
          <Button type="button" variant="secondary" size="lg" data-testid="replay-coming-back" onClick={() => setTutorial("coming-back")}>
            {t("warden.assistant.replayComingBack")}
          </Button>
        </CardContent>
      </Card>

      <TutorialDialog
        open={tutorial !== null}
        onOpenChange={(open) => {
          if (!open) setTutorial(null);
        }}
        tutorial={tutorial ?? "going-out"}
        onFinish={() => {
          if (tutorial) markSeen(tutorial);
        }}
      />
    </div>
  );
}
