"use client";

import { useState } from "react";
import { CheckCircle2, DoorOpen, ListChecks, Volume2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type TutorialKind = "going-out" | "coming-back";

const STEP_ICONS = [ListChecks, Volume2, CheckCircle2, DoorOpen];

/** Four-step illustrated tutorial; completion is stored in preferences.tutorialsSeen. */
export function TutorialDialog({
  open,
  onOpenChange,
  tutorial,
  onFinish,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tutorial: TutorialKind;
  /** Called when the tutorial is completed or skipped (not on X close? yes, any dismissal counts as seen). */
  onFinish?: () => void;
}) {
  const { t, easyMode } = useApp();
  const [step, setStep] = useState(0);

  const close = () => {
    setStep(0);
    onOpenChange(false);
  };

  const finish = () => {
    close();
    onFinish?.();
  };

  const total = 4;
  const n = step + 1;
  const title = t(`tutorial.${tutorial}.${n}.title` as Parameters<typeof t>[0]);
  const body = t(`tutorial.${tutorial}.${n}.body` as Parameters<typeof t>[0]);
  const Icon = STEP_ICONS[step] ?? ListChecks;
  const isLast = step === total - 1;

  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (next) {
          onOpenChange(true);
        } else {
          close();
          onFinish?.();
        }
      }}
      title={t("tutorial.title")}
      description={t("tutorial.stepOf", { current: n, total })}
      size="md"
      testId="tutorial-dialog"
      closeLabel={t("common.close")}
      icon={
        <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
          <Icon className="size-6" aria-hidden="true" />
        </span>
      }
      footer={
        <>
          <Button
            type="button"
            variant="ghost"
            size={easyMode ? "easy" : "md"}
            data-testid="tutorial-skip"
            onClick={finish}
          >
            {t("tutorial.skip")}
          </Button>
          <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
            {step > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size={easyMode ? "easy" : "md"}
                data-testid="tutorial-back"
                onClick={() => setStep((s) => Math.max(0, s - 1))}
              >
                {t("tutorial.back")}
              </Button>
            ) : null}
            {isLast ? (
              <Button
                type="button"
                variant="primary"
                size={easyMode ? "easy" : "md"}
                data-testid="tutorial-done"
                onClick={finish}
              >
                {t("tutorial.done")}
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                size={easyMode ? "easy" : "md"}
                data-testid="tutorial-next"
                onClick={() => setStep((s) => Math.min(total - 1, s + 1))}
              >
                {t("tutorial.next")}
              </Button>
            )}
          </div>
        </>
      }
    >
      <div className="rounded-2xl border border-border bg-surface-2/60 p-5">
        <div className="flex items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-surface text-brand shadow-sm">
            <Icon className="size-7" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-semibold leading-snug text-foreground" data-testid="tutorial-step-title">
              {title}
            </p>
            <p className="mt-1.5 text-base leading-relaxed text-muted-foreground">{body}</p>
          </div>
        </div>
      </div>
      <div className="mt-4 flex items-center justify-center gap-2" aria-hidden="true">
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              "h-2 rounded-full transition-all",
              i === step ? "w-7 bg-brand" : i < step ? "w-2 bg-brand/40" : "w-2 bg-border-strong",
            )}
          />
        ))}
      </div>
    </Modal>
  );
}
