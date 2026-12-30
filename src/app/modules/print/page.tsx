"use client";

import { useState, type FormEvent } from "react";
import { CheckCircle2, IndianRupee, Printer, Send } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Alert, EmptyState, PageHeader } from "@/components/ui/misc";
import { canCancelPrintJob, nextPrintStatus, printTotal, printUnitPrice } from "@/lib/domain/modules";
import { activePrintJobs } from "@/lib/domain/patterns";
import { formatSmartDateTime } from "@/lib/domain/time";
import {
  errorMessageKey,
  printColorLabel,
  printSidesLabel,
  printStatusLabel,
} from "@/i18n";
import type { PrintColorMode, PrintJobStatus, PrintSides } from "@/lib/domain/types";
import { isManagerRole } from "@/lib/ui-helpers";

const STATUS_TONE: Record<PrintJobStatus, BadgeTone> = {
  submitted: "info",
  printing: "warning",
  ready: "brand",
  collected: "success",
  cancelled: "neutral",
};

const COLOR_MODES: PrintColorMode[] = ["bw", "color"];
const SIDES: PrintSides[] = ["single", "double"];

export default function PrintPage() {
  const { db, profile, t, lang, perform } = useApp();
  const now = useNow(60_000);

  const [fileName, setFileName] = useState("");
  const [pages, setPages] = useState("1");
  const [copies, setCopies] = useState("1");
  const [colorMode, setColorMode] = useState<PrintColorMode>("bw");
  const [sides, setSides] = useState<PrintSides>("single");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ code: string; total: number } | null>(null);
  const [myError, setMyError] = useState<string | null>(null);
  const [queueError, setQueueError] = useState<string | null>(null);

  if (!db || !profile) return null;
  const tz = db.institution.timezone;
  const manager = isManagerRole(profile.role);

  const pagesNum = Number(pages);
  const copiesNum = Number(copies);
  const unitPrice = printUnitPrice(colorMode);
  const estimate = printTotal(Number.isFinite(pagesNum) ? pagesNum : 0, Number.isFinite(copiesNum) ? copiesNum : 0, colorMode);

  const myJobs = db.printJobs
    .filter((j) => j.submittedBy === profile.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const queue = activePrintJobs(db.printJobs);

  const submitJob = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);
    const res = perform(
      {
        type: "print.submitJob",
        input: {
          fileName,
          pages: Number(pages),
          copies: Number(copies),
          colorMode,
          sides,
          notes,
        },
      },
      { suppressError: true },
    );
    if (!res.ok) {
      setError(t(errorMessageKey(res.error.code)));
      return;
    }
    const created = res.db.printJobs.at(-1);
    setFileName("");
    setPages("1");
    setCopies("1");
    setNotes("");
    if (created) setSuccess({ code: created.code, total: created.total });
  };

  const cancelMyJob = (jobId: string) => {
    setMyError(null);
    const res = perform(
      { type: "print.updateJobStatus", jobId, status: "cancelled" },
      { success: t("print.cancelled"), suppressError: true },
    );
    if (!res.ok) setMyError(t(errorMessageKey(res.error.code)));
  };

  const updateQueueJob = (
    jobId: string,
    status: "printing" | "ready" | "collected" | "cancelled",
    message: string,
  ) => {
    setQueueError(null);
    const res = perform(
      { type: "print.updateJobStatus", jobId, status },
      { success: message, suppressError: true },
    );
    if (!res.ok) setQueueError(t(errorMessageKey(res.error.code)));
  };

  const jobMeta = (job: (typeof db.printJobs)[number]) => (
    <>
      <Badge tone="neutral">{printColorLabel(job.colorMode, t)}</Badge>
      <Badge tone="neutral">{printSidesLabel(job.sides, t)}</Badge>
      <span className="text-xs text-muted-foreground">
        {t("print.pagesCopies", { pages: job.pages, copies: job.copies })}
      </span>
    </>
  );

  return (
    <div className="space-y-6" data-testid="print-page">
      <PageHeader title={t("print.title")} description={t("print.subtitle")} />

      {success ? (
        <Alert tone="success" icon={CheckCircle2} role="status" data-testid="print-job-success">
          {t("print.success", { code: success.code, total: success.total })}
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <section className="min-w-0" aria-label={t("print.newJob")}>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Printer className="size-4 text-brand" aria-hidden="true" />
                {t("print.newJob")}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={submitJob} className="space-y-4" noValidate>
                <TextField
                  id="print-file-name"
                  label={t("print.fileName")}
                  placeholder={t("print.fileNamePlaceholder")}
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  maxLength={160}
                  required
                  data-testid="print-file-name"
                />
                <div className="grid gap-4 sm:grid-cols-2">
                  <TextField
                    id="print-pages"
                    label={t("print.pages")}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={500}
                    step={1}
                    value={pages}
                    onChange={(e) => setPages(e.target.value)}
                    required
                    data-testid="print-pages"
                  />
                  <TextField
                    id="print-copies"
                    label={t("print.copies")}
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={50}
                    step={1}
                    value={copies}
                    onChange={(e) => setCopies(e.target.value)}
                    required
                    data-testid="print-copies"
                  />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <SelectField
                    id="print-color-mode"
                    label={t("print.colorMode")}
                    value={colorMode}
                    onChange={(e) => setColorMode(e.target.value as PrintColorMode)}
                    data-testid="print-color-mode"
                  >
                    {COLOR_MODES.map((mode) => (
                      <option key={mode} value={mode}>
                        {printColorLabel(mode, t)}
                      </option>
                    ))}
                  </SelectField>
                  <SelectField
                    id="print-sides"
                    label={t("print.sides")}
                    value={sides}
                    onChange={(e) => setSides(e.target.value as PrintSides)}
                    data-testid="print-sides"
                  >
                    {SIDES.map((side) => (
                      <option key={side} value={side}>
                        {printSidesLabel(side, t)}
                      </option>
                    ))}
                  </SelectField>
                </div>
                <TextAreaField
                  id="print-notes"
                  label={t("print.notes")}
                  placeholder={t("print.notesPlaceholder")}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  maxLength={300}
                  rows={2}
                  data-testid="print-notes"
                />
                {error ? (
                  <Alert tone="danger" role="alert" data-testid="print-error">
                    {error}
                  </Alert>
                ) : null}
                <Button type="submit" variant="primary" size="lg" data-testid="print-submit">
                  <Send aria-hidden="true" /> {t("print.submit")}
                </Button>
              </form>
            </CardContent>
          </Card>
        </section>

        <aside className="min-w-0">
          <Card data-testid="print-estimate">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <IndianRupee className="size-4 text-brand" aria-hidden="true" />
                {t("print.estimate")}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="text-muted-foreground">{t("print.unitPrice")}</span>
                <span className="font-semibold text-foreground" data-testid="print-unit-price">
                  {t("print.unitPriceValue", { price: unitPrice })}
                </span>
              </div>
              <div className="flex items-baseline justify-between gap-2 border-t border-border pt-3">
                <span className="text-sm font-semibold text-foreground">{t("print.total")}</span>
                <span className="tabular text-2xl font-bold text-foreground" data-testid="print-total">
                  ₹{estimate}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-muted-foreground">{t("print.priceNote")}</p>
            </CardContent>
          </Card>
        </aside>
      </div>

      <section className="min-w-0 space-y-3" aria-label={t("print.myJobs")} data-testid="print-my-jobs">
        <h2 className="font-display text-lg font-semibold text-foreground">{t("print.myJobs")}</h2>
        {myError ? (
          <Alert tone="danger" role="alert" data-testid="print-jobs-error">
            {myError}
          </Alert>
        ) : null}
        {myJobs.length === 0 ? (
          <EmptyState icon={Printer} title={t("print.noJobs")} />
        ) : (
          <Card>
            <CardContent className="p-0">
              <ul className="divide-y divide-border">
                {myJobs.map((job) => (
                  <li key={job.id} className="space-y-2 px-4 py-3.5 sm:px-5" data-testid={`print-my-job-${job.id}`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">{job.code}</span>
                        <Badge tone={STATUS_TONE[job.status]}>{printStatusLabel(job.status, t)}</Badge>
                      </div>
                      <span className="tabular text-sm font-bold text-foreground">₹{job.total}</span>
                    </div>
                    <p className="break-words text-sm font-semibold text-foreground">{job.fileName}</p>
                    <div className="flex flex-wrap items-center gap-1.5">{jobMeta(job)}</div>
                    {job.notes ? <p className="text-xs text-muted-foreground">{job.notes}</p> : null}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-muted-foreground">
                        {formatSmartDateTime(job.createdAt, now, tz, lang)}
                      </span>
                      {canCancelPrintJob(job.status) ? (
                        <Button
                          type="button"
                          variant="ghostDanger"
                          size="sm"
                          data-testid={`print-my-cancel-${job.id}`}
                          onClick={() => cancelMyJob(job.id)}
                        >
                          {t("print.cancelMyJob")}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        )}
      </section>

      {manager ? (
        <section className="min-w-0 space-y-3" aria-label={t("print.queue")} data-testid="print-manager-queue">
          <div>
            <h2 className="font-display text-lg font-semibold text-foreground">{t("print.queue")}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{t("print.queueHint")}</p>
          </div>
          {queueError ? (
            <Alert tone="danger" role="alert" data-testid="print-queue-error">
              {queueError}
            </Alert>
          ) : null}
          {queue.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted-foreground">
              {t("print.noQueue")}
            </p>
          ) : (
            <ul className="space-y-3">
              {queue.map((job) => {
                const next = nextPrintStatus(job.status) as
                  | "printing"
                  | "ready"
                  | "collected"
                  | "cancelled"
                  | null;
                const submitter = db.profiles.find((p) => p.id === job.submittedBy)?.fullName ?? "—";
                return (
                  <li
                    key={job.id}
                    data-testid={`print-queue-job-${job.id}`}
                    className="rounded-2xl border border-border bg-surface p-4 shadow-card"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-bold text-foreground">{job.code}</span>
                        <Badge tone={STATUS_TONE[job.status]}>{printStatusLabel(job.status, t)}</Badge>
                      </div>
                      <span className="tabular text-sm font-bold text-foreground">₹{job.total}</span>
                    </div>
                    <p className="mt-1 break-words text-sm font-semibold text-foreground">{job.fileName}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {t("print.submittedBy", { name: submitter })} ·{" "}
                      {formatSmartDateTime(job.createdAt, now, tz, lang)}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">{jobMeta(job)}</div>
                    {job.notes ? <p className="mt-1 text-xs text-muted-foreground">{job.notes}</p> : null}
                    <div className="mt-3 flex flex-wrap gap-2">
                      {next ? (
                        <Button
                          type="button"
                          variant="primary"
                          size="sm"
                          data-testid={`print-advance-${job.id}`}
                          onClick={() => updateQueueJob(job.id, next, t("print.updated"))}
                        >
                          {t("print.advanceTo", { status: printStatusLabel(next, t) })}
                        </Button>
                      ) : null}
                      {canCancelPrintJob(job.status) ? (
                        <Button
                          type="button"
                          variant="ghostDanger"
                          size="sm"
                          data-testid={`print-cancel-${job.id}`}
                          onClick={() => updateQueueJob(job.id, "cancelled", t("print.cancelled"))}
                        >
                          {t("print.cancelJob")}
                        </Button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
