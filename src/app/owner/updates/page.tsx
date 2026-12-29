"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Clock3,
  ExternalLink,
  Megaphone,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Modal } from "@/components/ui/dialog";
import { SelectField, TextAreaField, TextField } from "@/components/ui/form";
import { Alert, EmptyState, LoadingScreen, PageHeader } from "@/components/ui/misc";
import { formatSmartDateTime } from "@/lib/domain/time";
import {
  deleteDemoUpdate,
  loadDemoIssues,
  loadDemoUpdates,
  saveDemoUpdate,
} from "@/lib/issues/demo-store";
import {
  SITE_UPDATE_KINDS,
  SITE_UPDATE_STATUSES,
  type IssueReport,
  type SiteUpdate,
  type SiteUpdateKind,
  type SiteUpdateStatus,
} from "@/lib/issues/types";

interface UpdatesResponse {
  ok?: boolean;
  updates?: SiteUpdate[];
  error?: { message?: string };
}

interface SaveUpdateResponse {
  ok?: boolean;
  update?: SiteUpdate;
  error?: { message?: string };
}

interface DeleteUpdateResponse {
  ok?: boolean;
  deleted?: string;
  error?: { message?: string };
}

interface IssuesResponse {
  ok?: boolean;
  issues?: IssueReport[];
  error?: { message?: string };
}

interface UpdateInput {
  id?: string | null;
  title: string;
  body: string;
  kind: SiteUpdateKind;
  status: SiteUpdateStatus;
  issueId?: string | null;
}

interface FieldErrors {
  title?: string;
  body?: string;
}

async function readJson<T>(response: Response): Promise<T | null> {
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

function updateKindTone(kind: SiteUpdateKind): BadgeTone {
  switch (kind) {
    case "fix":
      return "success";
    case "improvement":
      return "info";
    default:
      return "violet";
  }
}

function updateStatusTone(status: SiteUpdateStatus): BadgeTone {
  return status === "published" ? "success" : "neutral";
}

export default function OwnerUpdatesPage() {
  const { t, lang, db, state, toast } = useApp();
  const now = useNow(60_000);
  const neon = state.backend === "neon";
  const tz = db?.institution.timezone ?? "Asia/Kolkata";

  const [updates, setUpdates] = useState<SiteUpdate[] | null>(null);
  const [issues, setIssues] = useState<IssueReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [pending, setPending] = useState<{ id: string; action: "toggle" | "delete" } | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<SiteUpdate | null>(null);
  const [titleDraft, setTitleDraft] = useState("");
  const [bodyDraft, setBodyDraft] = useState("");
  const [kindDraft, setKindDraft] = useState<SiteUpdateKind>("fix");
  const [statusDraft, setStatusDraft] = useState<SiteUpdateStatus>("draft");
  const [issueDraft, setIssueDraft] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoadError(null);
    setActionError(null);
    if (!neon) {
      try {
        setUpdates(loadDemoUpdates());
        setIssues(loadDemoIssues());
      } catch {
        setLoadError(t("issues.updateLoadError"));
      }
      return;
    }
    setLoading(true);
    try {
      const [updatesResult, issuesResult] = await Promise.allSettled([
        fetch("/api/updates?scope=owner", { cache: "no-store", credentials: "same-origin" }),
        fetch("/api/issues", { cache: "no-store", credentials: "same-origin" }),
      ]);

      if (updatesResult.status === "fulfilled") {
        const response = updatesResult.value;
        const body = await readJson<UpdatesResponse>(response);
        if (!response.ok || !body?.ok || !Array.isArray(body.updates)) {
          setLoadError(body?.error?.message || t("issues.updateLoadError"));
        } else {
          setUpdates(body.updates);
        }
      } else {
        setLoadError(t("issues.updateLoadError"));
      }

      if (issuesResult.status === "fulfilled") {
        const response = issuesResult.value;
        const body = await readJson<IssuesResponse>(response);
        if (response.ok && body?.ok && Array.isArray(body.issues)) {
          setIssues(body.issues);
        } else {
          setIssues([]);
        }
      } else {
        setIssues([]);
      }
    } catch {
      setLoadError(t("issues.updateLoadError"));
    } finally {
      setLoading(false);
    }
  }, [neon, t]);

  useEffect(() => {
    // Load updates and reports when the page mounts (async state updates are intentional).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  const openNew = () => {
    setEditing(null);
    setTitleDraft("");
    setBodyDraft("");
    setKindDraft("fix");
    setStatusDraft("draft");
    setIssueDraft("");
    setFieldErrors({});
    setSaveError(null);
    setDialogOpen(true);
  };

  const openEdit = (update: SiteUpdate) => {
    setEditing(update);
    setTitleDraft(update.title);
    setBodyDraft(update.body);
    setKindDraft(update.kind);
    setStatusDraft(update.status);
    setIssueDraft(update.issueId ?? "");
    setFieldErrors({});
    setSaveError(null);
    setDialogOpen(true);
  };

  const closeDialog = () => {
    setDialogOpen(false);
    setEditing(null);
    setFieldErrors({});
    setSaveError(null);
  };

  const clearFieldError = (field: keyof FieldErrors) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    if (saveError) setSaveError(null);
  };

  const applySavedUpdate = (saved: SiteUpdate) => {
    setUpdates((prev) => {
      const list = prev ?? [];
      return list.some((item) => item.id === saved.id)
        ? list.map((item) => (item.id === saved.id ? saved : item))
        : [saved, ...list];
    });
  };

  const saveUpdate = async () => {
    if (saving) return;
    const title = titleDraft.trim();
    const body = bodyDraft.trim();
    const errors: FieldErrors = {};
    if (title.length < 3 || title.length > 140) {
      errors.title = title.length === 0 ? t("common.required") : "3–140 characters";
    }
    if (body.length < 5 || body.length > 4000) {
      errors.body = body.length === 0 ? t("common.required") : "5–4000 characters";
    }
    setFieldErrors(errors);
    if (errors.title || errors.body) {
      setSaveError(t("issues.errorFixFields"));
      return;
    }

    setSaving(true);
    setSaveError(null);
    setActionError(null);
    try {
      let saved: SiteUpdate | null = null;
      const input: UpdateInput = {
        id: editing?.id ?? null,
        title,
        body,
        kind: kindDraft,
        status: statusDraft,
        issueId: issueDraft || null,
      };
      if (neon) {
        const response = await fetch("/api/updates", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(input),
        });
        const payload = await readJson<SaveUpdateResponse>(response);
        if (!response.ok || !payload?.ok || !payload.update) {
          setSaveError(payload?.error?.message || t("issues.updateSaveError"));
          return;
        }
        saved = payload.update;
      } else {
        saved = saveDemoUpdate(input);
      }
      if (!saved) {
        setSaveError(t("issues.updateSaveError"));
        return;
      }
      applySavedUpdate(saved);
      setDialogOpen(false);
      setEditing(null);
      toast(t("issues.updateSaved"), "success");
    } catch {
      setSaveError(t("issues.updateSaveError"));
    } finally {
      setSaving(false);
    }
  };

  const togglePublished = async (update: SiteUpdate) => {
    if (pending) return;
    setActionError(null);
    setPending({ id: update.id, action: "toggle" });
    try {
      const nextStatus: SiteUpdateStatus = update.status === "published" ? "draft" : "published";
      const input: UpdateInput = {
        id: update.id,
        title: update.title,
        body: update.body,
        kind: update.kind,
        status: nextStatus,
        issueId: update.issueId,
      };
      let saved: SiteUpdate | null = null;
      if (neon) {
        const response = await fetch("/api/updates", {
          method: "POST",
          headers: { "content-type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(input),
        });
        const payload = await readJson<SaveUpdateResponse>(response);
        if (!response.ok || !payload?.ok || !payload.update) {
          setActionError(payload?.error?.message || t("issues.updateSaveError"));
          return;
        }
        saved = payload.update;
      } else {
        saved = saveDemoUpdate(input);
      }
      if (!saved) {
        setActionError(t("issues.updateSaveError"));
        return;
      }
      applySavedUpdate(saved);
      toast(t("issues.updateSaved"), "success");
    } catch {
      setActionError(t("issues.updateSaveError"));
    } finally {
      setPending(null);
    }
  };

  const deleteUpdate = async (update: SiteUpdate) => {
    if (pending) return;
    setActionError(null);
    setPending({ id: update.id, action: "delete" });
    try {
      if (neon) {
        const response = await fetch(`/api/updates?id=${encodeURIComponent(update.id)}`, {
          method: "DELETE",
          credentials: "same-origin",
        });
        const payload = await readJson<DeleteUpdateResponse>(response);
        if (!response.ok || !payload?.ok) {
          setActionError(payload?.error?.message || t("issues.updateSaveError"));
          return;
        }
      } else {
        const deleted = deleteDemoUpdate(update.id);
        if (!deleted) {
          setActionError(t("issues.updateSaveError"));
          return;
        }
      }
      setUpdates((prev) => (prev ? prev.filter((item) => item.id !== update.id) : prev));
      setConfirmingId(null);
      toast(t("issues.updateDeleted"), "success");
    } catch {
      setActionError(t("issues.updateSaveError"));
    } finally {
      setPending(null);
    }
  };

  const issueOptions = issues;
  const hasLinkedIssue = issueDraft !== "" && !issueOptions.some((issue) => issue.id === issueDraft);

  return (
    <div className="space-y-6" data-testid="owner-updates-page">
      <PageHeader
        title={t("issues.updatesTitle")}
        description={t("issues.updatesSubtitle")}
        actions={
          <>
            <Button asChild variant="secondary" size="md">
              <Link href="/updates" data-testid="updates-public-link">
                <ExternalLink aria-hidden="true" />
                {t("issues.updatesPublicLink")}
              </Link>
            </Button>
            <Button type="button" variant="primary" size="md" onClick={openNew} data-testid="update-new">
              <Plus aria-hidden="true" />
              {t("issues.newUpdate")}
            </Button>
          </>
        }
      />

      {!neon ? (
        <Alert tone="warning" data-testid="updates-demo-hint">
          {t("issues.updatesDemoHint")}
        </Alert>
      ) : null}

      {actionError ? (
        <Alert tone="danger" data-testid="update-action-error">
          {actionError}
        </Alert>
      ) : null}

      {loadError ? (
        <Alert tone="danger" data-testid="updates-load-error">
          {loadError}
        </Alert>
      ) : null}

      {loadError ? (
        <div>
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={() => void refresh()}
            loading={loading}
            data-testid="updates-refresh"
          >
            {t("issues.refresh")}
          </Button>
        </div>
      ) : null}

      {updates === null && loading ? (
        <LoadingScreen label={t("common.loading")} fullPage={false} />
      ) : updates === null ? null : updates.length === 0 ? (
        <div data-testid="updates-empty">
          <EmptyState icon={Megaphone} title={t("issues.updatesEmpty")} />
        </div>
      ) : (
        <div className="space-y-4">
          {updates.map((update) => {
            const busy = pending?.id === update.id;
            const linkedIssue = update.issueId
              ? issueOptions.find((issue) => issue.id === update.issueId) ?? null
              : null;
            return (
              <Card
                key={update.id}
                data-testid={`update-card-${update.id}`}
                data-status={update.status}
                data-kind={update.kind}
              >
                <CardHeader className="flex-row flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={updateKindTone(update.kind)}>
                        {t(`issues.updateKind.${update.kind}` as Parameters<typeof t>[0])}
                      </Badge>
                      <Badge tone={updateStatusTone(update.status)}>
                        {update.status === "published"
                          ? t("issues.updatePublished")
                          : t("issues.updateDraft")}
                      </Badge>
                    </div>
                    <CardTitle className="text-base">{update.title}</CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 pt-3">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">{update.body}</p>
                  {update.publishedAt || update.issueReference ? (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
                      {update.publishedAt ? (
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3.5" aria-hidden="true" />
                          {t("issues.updatePublishedAt")}:{" "}
                          {formatSmartDateTime(update.publishedAt, now, tz, lang)}
                        </span>
                      ) : null}
                      {update.issueReference ? (
                        <span>
                          {t("issues.issueRef")}:{" "}
                          <span className="font-mono font-semibold text-foreground">
                            {update.issueReference}
                          </span>
                          {linkedIssue ? <span> — {linkedIssue.title}</span> : null}
                        </span>
                      ) : null}
                    </div>
                  ) : null}
                </CardContent>
                <CardFooter>
                  {confirmingId === update.id ? (
                    <div className="w-full space-y-3">
                      <p className="text-sm font-medium leading-relaxed text-foreground">
                        {t("issues.updateDeleteConfirm")}
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={busy}
                          onClick={() => setConfirmingId(null)}
                          data-testid={`update-delete-cancel-${update.id}`}
                        >
                          {t("common.cancel")}
                        </Button>
                        <Button
                          type="button"
                          variant="danger"
                          size="sm"
                          loading={busy && pending?.action === "delete"}
                          onClick={() => void deleteUpdate(update)}
                          data-testid={`update-delete-confirm-${update.id}`}
                        >
                          {t("issues.updateDelete")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={busy}
                        onClick={() => openEdit(update)}
                        data-testid={`update-edit-${update.id}`}
                      >
                        <Pencil aria-hidden="true" />
                        {t("issues.editUpdate")}
                      </Button>
                      <Button
                        type="button"
                        variant={update.status === "published" ? "secondary" : "primary"}
                        size="sm"
                        loading={busy && pending?.action === "toggle"}
                        disabled={busy}
                        onClick={() => void togglePublished(update)}
                        data-testid={`update-toggle-${update.id}`}
                      >
                        {update.status === "published"
                          ? t("issues.updateUnpublish")
                          : t("issues.updatePublish")}
                      </Button>
                      <Button
                        type="button"
                        variant="ghostDanger"
                        size="sm"
                        disabled={busy}
                        onClick={() => setConfirmingId(update.id)}
                        data-testid={`update-delete-${update.id}`}
                      >
                        <Trash2 aria-hidden="true" />
                        {t("issues.updateDelete")}
                      </Button>
                    </>
                  )}
                </CardFooter>
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={dialogOpen}
        onOpenChange={(open) => {
          if (!open) closeDialog();
        }}
        title={editing ? t("issues.editUpdate") : t("issues.newUpdate")}
        description={editing?.title}
        testId="update-dialog"
        size="lg"
        closeLabel={t("common.close")}
        icon={<Megaphone className="size-5 text-brand" aria-hidden="true" />}
      >
        <div className="space-y-4">
          <TextField
            id="update-title"
            label={t("issues.updateTitleLabel")}
            value={titleDraft}
            onChange={(event) => {
              setTitleDraft(event.target.value);
              clearFieldError("title");
            }}
            placeholder={t("issues.updateTitlePlaceholder")}
            error={fieldErrors.title}
            required
            data-testid="update-title"
          />
          <TextAreaField
            id="update-body"
            label={t("issues.updateBodyLabel")}
            value={bodyDraft}
            onChange={(event) => {
              setBodyDraft(event.target.value);
              clearFieldError("body");
            }}
            placeholder={t("issues.updateBodyPlaceholder")}
            rows={5}
            error={fieldErrors.body}
            required
            data-testid="update-body"
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField
              id="update-kind"
              label={t("issues.updateKindLabel")}
              value={kindDraft}
              onChange={(event) => {
                setKindDraft(event.target.value as SiteUpdateKind);
                if (saveError) setSaveError(null);
              }}
              data-testid="update-kind"
            >
              {SITE_UPDATE_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {t(`issues.updateKind.${kind}` as Parameters<typeof t>[0])}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="update-status"
              label={t("issues.updateStatusLabel")}
              value={statusDraft}
              onChange={(event) => {
                setStatusDraft(event.target.value as SiteUpdateStatus);
                if (saveError) setSaveError(null);
              }}
              data-testid="update-status"
            >
              {SITE_UPDATE_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {t(`issues.updateStatus.${status}` as Parameters<typeof t>[0])}
                </option>
              ))}
            </SelectField>
          </div>
          <SelectField
            id="update-issue"
            label={t("issues.issueRef")}
            value={issueDraft}
            onChange={(event) => {
              setIssueDraft(event.target.value);
              if (saveError) setSaveError(null);
            }}
            data-testid="update-issue"
          >
            <option value="">{t("issues.issueRefNone")}</option>
            {hasLinkedIssue ? (
              <option value={issueDraft}>{editing?.issueReference ?? issueDraft}</option>
            ) : null}
            {issueOptions.map((issue) => (
              <option key={issue.id} value={issue.id}>
                {issue.reference} — {issue.title}
              </option>
            ))}
          </SelectField>
          {saveError ? (
            <Alert tone="danger" data-testid="update-error">
              {saveError}
            </Alert>
          ) : null}
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button type="button" variant="secondary" onClick={closeDialog} data-testid="update-cancel">
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              variant="primary"
              loading={saving}
              onClick={() => void saveUpdate()}
              data-testid="update-save"
            >
              {saving ? t("issues.saving") : t("issues.updateSave")}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
