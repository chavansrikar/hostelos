"use client";

import { useState } from "react";
import { CheckCircle2, ClipboardCheck, Info, XCircle } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { ConfirmSheet } from "@/components/shared/confirm-sheet";
import { StatusBadge } from "@/components/shared/status-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, EmptyState, PageHeader, SegmentedControl } from "@/components/ui/misc";
import { requestView, type RequestView } from "@/lib/data/queries";
import type { CorrectionRequest, CorrectionPatch } from "@/lib/domain/types";
import { formatDateTime, formatSmartDateTime } from "@/lib/domain/time";

type TabKey = "pending" | "reviewed";
const CORRECTION_KEYS: (keyof CorrectionPatch)[] = ["destination", "reasonText", "expectedReturnAt", "notes"];

function formatFieldValue(view: RequestView | null, field: keyof CorrectionPatch, value: string, tz: string, now: Date, lang: "en" | "te" | "hi"): string {
  if (!value) return "—";
  if (field === "expectedReturnAt") {
    return Number.isNaN(new Date(value).getTime()) ? value : formatSmartDateTime(value, now, tz, lang);
  }
  if (field === "reasonText" && view) {
    return value;
  }
  return value;
}

function currentValueFor(view: RequestView | null, field: keyof CorrectionPatch): string {
  if (!view) return "—";
  const r = view.request;
  const overlaid = r.correctedFields[field];
  if (overlaid !== undefined) return overlaid;
  return r[field] ?? "";
}

export default function OwnerCorrectionsPage() {
  const { db, t, lang, perform } = useApp();
  const now = useNow(60_000);
  const [tab, setTab] = useState<TabKey>("pending");
  const [target, setTarget] = useState<{ correction: CorrectionRequest; approve: boolean } | null>(null);
  const [note, setNote] = useState("");

  if (!db) return null;
  const tz = db.institution.timezone;
  const sorted = [...db.corrections].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const pending = sorted.filter((c) => c.status === "pending");
  const reviewed = sorted.filter((c) => c.status !== "pending");
  const list = tab === "pending" ? pending : reviewed;

  const openReview = (correction: CorrectionRequest, approve: boolean) => {
    setNote("");
    setTarget({ correction, approve });
  };

  const confirmReview = () => {
    if (!target) return;
    const res = perform(
      {
        type: "correction.review",
        correctionId: target.correction.id,
        approve: target.approve,
        note: note.trim() || undefined,
      },
      {
        success: target.approve ? t("owner.corrections.reviewed") : t("owner.corrections.rejected"),
      },
    );
    if (res.ok) setTarget(null);
  };

  const renderCard = (c: CorrectionRequest) => {
    const view = requestView(db, c.requestId);
    const requester = db.profiles.find((p) => p.id === c.requestedBy);
    const reviewer = c.reviewedBy ? db.profiles.find((p) => p.id === c.reviewedBy) : null;
    const changed = CORRECTION_KEYS.filter((k) => c.proposedChanges[k] !== undefined);
    return (
      <Card key={c.id} data-testid={`correction-card-${c.id}`} data-status={c.status}>
        <CardHeader className="flex-row flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <CardTitle className="text-base">
              {view ? `${view.studentName} · ${view.roomNumber}` : t("owner.corrections.requestInfo")}
            </CardTitle>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {view ? `${view.hostelName} · ${view.rollNo} · ${view.request.id}` : c.requestId}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {view ? <StatusBadge state={view.request.state} short /> : null}
            <Badge tone={c.status === "approved" ? "success" : c.status === "rejected" ? "danger" : "warning"}>
              {c.status === "approved"
                ? t("owner.corrections.approvedBadge")
                : c.status === "rejected"
                  ? t("owner.corrections.rejectedBadge")
                  : t("owner.corrections.pendingBadge")}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <dl className="grid gap-3 rounded-2xl bg-surface-2/70 p-4 text-sm">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("owner.corrections.requestedBy")}
              </dt>
              <dd className="mt-0.5 text-foreground">
                {requester?.fullName ?? c.requestedBy}{" "}
                <span className="text-muted-foreground">
                  ({t(`role.${requester?.role ?? "super_admin"}` as Parameters<typeof t>[0])}) ·{" "}
                  {formatDateTime(c.createdAt, tz, lang)}
                </span>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("owner.corrections.reason")}
              </dt>
              <dd className="mt-0.5 whitespace-pre-line leading-relaxed text-foreground">{c.reason}</dd>
            </div>
          </dl>

          <div className="hos-scroll overflow-x-auto rounded-2xl border border-border">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-surface-2 text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-semibold">{t("student.detail.correctionField")}</th>
                  <th className="px-3 py-2 font-semibold">{t("owner.corrections.original")}</th>
                  <th className="px-3 py-2 font-semibold">{t("owner.corrections.proposed")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {changed.map((field) => {
                  const current = currentValueFor(view, field);
                  const proposed = c.proposedChanges[field] ?? "";
                  return (
                    <tr key={field} data-testid={`correction-diff-${c.id}-${field}`}>
                      <td className="px-3 py-2.5 align-top font-medium text-foreground">
                        {t(`correction.field.${field}`)}
                      </td>
                      <td className="px-3 py-2.5 align-top text-muted-foreground line-through decoration-muted-foreground/40">
                        {formatFieldValue(view, field, current, tz, now, lang)}
                      </td>
                      <td className="px-3 py-2.5 align-top font-semibold text-foreground">
                        {formatFieldValue(view, field, proposed, tz, now, lang)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {c.status === "pending" ? (
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="primary"
                size="md"
                data-testid={`correction-approve-${c.id}`}
                onClick={() => openReview(c, true)}
              >
                <CheckCircle2 aria-hidden="true" /> {t("owner.corrections.approve")}
              </Button>
              <Button
                type="button"
                variant="ghostDanger"
                size="md"
                data-testid={`correction-reject-${c.id}`}
                onClick={() => openReview(c, false)}
              >
                <XCircle aria-hidden="true" /> {t("owner.corrections.reject")}
              </Button>
            </div>
          ) : (
            <div className="rounded-xl bg-surface-2/60 px-3.5 py-2.5 text-sm">
              <p className="font-medium text-foreground">
                {reviewer?.fullName ?? t("common.owner")}
                {c.reviewedAt ? ` · ${formatDateTime(c.reviewedAt, tz, lang)}` : ""}
              </p>
              {c.reviewNote ? <p className="mt-1 text-muted-foreground">{c.reviewNote}</p> : null}
            </div>
          )}
        </CardContent>
      </Card>
    );
  };

  return (
    <div className="space-y-4" data-testid="corrections-page">
      <PageHeader title={t("owner.corrections.title")} description={t("owner.corrections.subtitle")} />

      <Alert tone="info" icon={Info}>
        {t("owner.corrections.overlayNote")}
      </Alert>

      <SegmentedControl<TabKey>
        ariaLabel={t("owner.corrections.title")}
        value={tab}
        onChange={setTab}
        options={[
          { value: "pending", label: `${t("owner.corrections.pending")} (${pending.length})`, testId: "corrections-tab-pending" },
          { value: "reviewed", label: `${t("owner.corrections.history")} (${reviewed.length})`, testId: "corrections-tab-history" },
        ]}
      />

      {list.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title={tab === "pending" ? t("owner.corrections.nonePending") : t("owner.corrections.empty")}
        />
      ) : (
        <div className="space-y-4">{list.map(renderCard)}</div>
      )}

      <ConfirmSheet
        open={target !== null}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        tone={target?.approve ? "success" : "danger"}
        title={target?.approve ? t("owner.corrections.approve") : t("owner.corrections.reject")}
        body={t("owner.corrections.overlayNote")}
        confirmLabel={target?.approve ? t("owner.corrections.approve") : t("owner.corrections.reject")}
        note={{
          label: t("owner.corrections.note"),
          required: !target?.approve,
          value: note,
          onChange: setNote,
        }}
        onConfirm={confirmReview}
      />
    </div>
  );
}
