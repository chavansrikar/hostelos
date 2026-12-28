"use client";

import { useState, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Label, Textarea } from "@/components/ui/form";

export interface ConfirmNoteField {
  label: string;
  placeholder?: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
}

export interface ConfirmSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "primary" | "danger" | "success";
  note?: ConfirmNoteField;
  icon?: ReactNode;
  onConfirm: () => void;
  children?: ReactNode;
}

/**
 * Explicit confirmation step for every state-changing action. Uses a Radix
 * dialog (focus trap, ESC, focus restore) and large targets in Easy Mode.
 */
export function ConfirmSheet({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel,
  cancelLabel,
  tone = "primary",
  note,
  icon,
  onConfirm,
  children,
}: ConfirmSheetProps) {
  const { t, easyMode } = useApp();
  const [error, setError] = useState<string | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) setError(null);
    onOpenChange(next);
  };

  const handleConfirm = () => {
    setError(null);
    if (note?.required && !note.value.trim()) {
      setError(t("confirm.noteRequired"));
      return;
    }
    onConfirm();
  };

  const variant = tone === "danger" ? "danger" : tone === "success" ? "success" : "primary";

  return (
    <Modal
      open={open}
      onOpenChange={handleOpenChange}
      title={title}
      description={body}
      size="md"
      testId="confirm-dialog"
      closeLabel={t("common.close")}
      icon={
        icon ?? (
          <span
            className={[
              "flex size-10 items-center justify-center rounded-xl",
              tone === "danger" ? "bg-danger-50 text-danger" : tone === "success" ? "bg-success-50 text-success-700" : "bg-brand-50 text-brand-600",
            ].join(" ")}
          >
            <AlertTriangle className="size-5" aria-hidden="true" />
          </span>
        )
      }
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            size={easyMode ? "easy" : "lg"}
            data-testid="confirm-cancel"
            onClick={() => handleOpenChange(false)}
          >
            {cancelLabel ?? t("confirm.cancelCta")}
          </Button>
          <Button
            type="button"
            variant={variant}
            size={easyMode ? "easy" : "lg"}
            data-testid="confirm-action"
            onClick={handleConfirm}
          >
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {note ? (
        <div className="space-y-1.5">
          <Label htmlFor="confirm-note" required={note.required}>
            {note.label}
          </Label>
          <Textarea
            id="confirm-note"
            data-testid="confirm-note"
            value={note.value}
            placeholder={note.placeholder}
            onChange={(e) => {
              note.onChange(e.target.value);
              if (error) setError(null);
            }}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "confirm-note-error" : undefined}
          />
          {error ? (
            <p id="confirm-note-error" role="alert" className="text-sm font-medium text-danger" data-testid="confirm-error">
              {error}
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}
