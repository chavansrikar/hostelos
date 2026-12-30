"use client";

import { Trash2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { ScreenshotView } from "@/components/shared/screenshot-view";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import type { IssueScreenshot } from "@/lib/issues/types";

export interface IssueScreenshotSectionProps {
  screenshot: IssueScreenshot | null;
  /** True when the report status is resolved or closed. */
  canDelete: boolean;
  deleting: boolean;
  error: string | null;
  onDelete: () => void;
}

/**
 * Owner triage view of an attached screenshot. Deletion is unlocked only once
 * the report is resolved or closed; the server re-checks the same rule.
 */
export function IssueScreenshotSection({
  screenshot,
  canDelete,
  deleting,
  error,
  onDelete,
}: IssueScreenshotSectionProps) {
  const { t } = useApp();

  return (
    <div data-testid="issue-screenshot-section">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {t("issues.screenshotSection")}
        </h3>
        {screenshot ? (
          <Button
            type="button"
            variant="ghostDanger"
            size="sm"
            onClick={onDelete}
            loading={deleting}
            disabled={!canDelete || deleting}
            title={!canDelete ? t("issues.screenshotDeleteLocked") : undefined}
            data-testid="issue-screenshot-delete"
          >
            {!deleting ? <Trash2 aria-hidden="true" /> : null}
            {deleting ? t("issues.screenshotDeleting") : t("issues.screenshotDelete")}
          </Button>
        ) : null}
      </div>
      {screenshot ? (
        <>
          <ScreenshotView screenshot={screenshot} testId="issue-screenshot" className="mt-2" />
          {!canDelete ? (
            <p
              className="mt-1.5 text-xs leading-relaxed text-muted-foreground"
              data-testid="issue-screenshot-locked-note"
            >
              {t("issues.screenshotDeleteLocked")}
            </p>
          ) : null}
          {error ? (
            <Alert tone="danger" className="mt-2" data-testid="issue-screenshot-error">
              {error}
            </Alert>
          ) : null}
        </>
      ) : (
        <p className="mt-1.5 text-sm text-muted-foreground" data-testid="issue-screenshot-empty">
          {t("issues.screenshotNone")}
        </p>
      )}
    </div>
  );
}
