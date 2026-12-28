"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, LifeBuoy, ListChecks, Mic, ShieldAlert } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/form";
import { Alert, PageHeader } from "@/components/ui/misc";

export default function StudentHelpPage() {
  const { db, profile, t, perform } = useApp();
  const [note, setNote] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!db || !profile) return null;

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const result = perform(
      { type: "emergency.report", note: note.trim() || undefined },
      { success: t("result.emergencySent"), suppressError: true },
    );
    if (result.ok) {
      setSent(true);
      setNote("");
    } else {
      setError(t(`error.${result.error.code}` as Parameters<typeof t>[0]));
    }
  };

  return (
    <div className="space-y-4" data-testid="student-help-page">
      <PageHeader title={t("student.help.title")} description={t("student.help.subtitle")} />

      <Card className="border-danger/40">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-danger">
            <ShieldAlert className="size-5" aria-hidden="true" />
            {t("student.help.emergencyTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {sent ? (
            <Alert tone="success" icon={CheckCircle2} data-testid="emergency-sent">
              {t("result.emergencySent")}
            </Alert>
          ) : null}
          <form className="space-y-3" onSubmit={onSubmit} noValidate>
            <p className="text-sm leading-relaxed text-muted-foreground">{t("student.help.emergencyBody")}</p>
            <TextAreaField
              id="emergency-note"
              label={t("student.help.emergencyNote")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={500}
              data-testid="emergency-note"
            />
            {error ? (
              <Alert tone="danger" className="py-2 text-sm">
                {error}
              </Alert>
            ) : null}
            <Button type="submit" variant="danger" size="xl" className="w-full" data-testid="emergency-send">
              <ShieldAlert aria-hidden="true" /> {t("student.help.emergencySend")}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ListChecks className="size-5 text-brand" aria-hidden="true" />
            {t("student.help.guideTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ol className="space-y-3">
            {(["student.help.step1", "student.help.step2", "student.help.step3", "student.help.step4", "student.help.step5"] as const).map(
              (key, i) => (
                <li key={key} className="flex items-start gap-3">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-bold text-brand-600">
                    {i + 1}
                  </span>
                  <p className="pt-0.5 text-sm leading-relaxed text-foreground">{t(key)}</p>
                </li>
              ),
            )}
          </ol>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Mic className="size-5 text-violet" aria-hidden="true" />
            {t("student.help.voiceTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <p className="text-sm leading-relaxed text-muted-foreground">{t("student.help.voiceBody")}</p>
          <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
            <LifeBuoy className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t("student.help.noVoice")}
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
