"use client";

import { useId, useRef, useState, type MouseEvent } from "react";
import {
  ArrowUpRight,
  Circle as CircleIcon,
  Eraser,
  ImagePlus,
  MapPin,
  MessageSquareText,
  Trash2,
  Undo2,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { AnnotationShapes } from "@/components/shared/screenshot-view";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { TranslationKey } from "@/i18n";
import {
  clampNormalizedCoordinate,
  createCommentAnnotation,
  createLineAnnotation,
  createPinAnnotation,
  withScreenshot,
} from "@/lib/issues/screenshot";
import {
  MAX_SCREENSHOT_ANNOTATIONS,
  MAX_SCREENSHOT_COMMENT_CHARS,
  MAX_SCREENSHOT_DATA_URL_CHARS,
  SCREENSHOT_ANNOTATION_KINDS,
  type IssueScreenshot,
  type ScreenshotAnnotation,
  type ScreenshotAnnotationKind,
} from "@/lib/issues/types";

const MAX_FILE_BYTES = 12 * 1024 * 1024;
const MAX_EDGE = 1280;
const ALLOWED_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;

const TOOL_ICONS: Record<ScreenshotAnnotationKind, LucideIcon> = {
  arrow: ArrowUpRight,
  pin: MapPin,
  circle: CircleIcon,
  comment: MessageSquareText,
};

const TOOL_LABEL_KEYS: Record<ScreenshotAnnotationKind, TranslationKey> = {
  arrow: "issues.annotateArrow",
  pin: "issues.annotatePin",
  circle: "issues.annotateCircle",
  comment: "issues.annotateComment",
};

function loadImageFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new window.Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("decode"));
    };
    image.src = url;
  });
}

/**
 * Decodes an uploaded image, scales it down to at most 1280px on the longest
 * edge, paints a white background and re-encodes as JPEG (~0.72 quality).
 * Falls back to lower quality when needed to stay under the storage limit.
 */
export async function compressScreenshotFile(file: File): Promise<IssueScreenshot> {
  const image = await loadImageFile(file);
  const naturalWidth = image.naturalWidth || image.width;
  const naturalHeight = image.naturalHeight || image.height;
  if (!naturalWidth || !naturalHeight) throw new Error("decode");
  const scale = Math.min(1, MAX_EDGE / Math.max(naturalWidth, naturalHeight));
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("decode");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  for (const quality of [0.72, 0.55, 0.4, 0.28]) {
    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length <= MAX_SCREENSHOT_DATA_URL_CHARS) {
      return { imageData: dataUrl, width, height, annotations: [] };
    }
  }
  throw new Error("too-long");
}

export interface ScreenshotAnnotatorProps {
  value: IssueScreenshot | null;
  onChange: (value: IssueScreenshot | null) => void;
  error?: React.ReactNode;
  className?: string;
}

/**
 * Optional screenshot attachment for public issue reports. The reporter picks
 * an image, compresses it in the browser, then marks it up with arrows, pins,
 * circles and short comment labels. Nothing is uploaded until the report is
 * submitted.
 */
export function ScreenshotAnnotator({ value, onChange, error, className }: ScreenshotAnnotatorProps) {
  const { t } = useApp();
  const baseId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const [tool, setTool] = useState<ScreenshotAnnotationKind>("arrow");
  const [pendingStart, setPendingStart] = useState<{ x: number; y: number } | null>(null);
  const [commentText, setCommentText] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const annotations = value?.annotations ?? [];

  const replaceAnnotations = (next: ScreenshotAnnotation[]) => {
    if (!value) return;
    onChange(withScreenshot(value, next));
  };

  const selectTool = (next: ScreenshotAnnotationKind) => {
    setTool(next);
    setPendingStart(null);
    setLocalError(null);
  };

  const handleFile = async (file: File | undefined | null) => {
    if (!file) return;
    setLocalError(null);
    if (!(ALLOWED_TYPES as readonly string[]).includes(file.type)) {
      setLocalError(t("issues.screenshotInvalidType"));
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setLocalError(t("issues.screenshotTooLargeFile"));
      if (inputRef.current) inputRef.current.value = "";
      return;
    }
    setBusy(true);
    try {
      const next = await compressScreenshotFile(file);
      onChange(next);
      setTool("arrow");
      setPendingStart(null);
      setCommentText("");
    } catch (caught) {
      setLocalError(
        caught instanceof Error && caught.message === "too-long"
          ? t("issues.screenshotTooLong")
          : t("issues.screenshotReadError"),
      );
    } finally {
      setBusy(false);
      // Allow re-selecting the same file after removing or replacing it.
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const removeScreenshot = () => {
    onChange(null);
    setPendingStart(null);
    setCommentText("");
    setLocalError(null);
    setTool("arrow");
  };

  const handleCanvasClick = (event: MouseEvent<HTMLButtonElement>) => {
    if (!value) return;
    const surface = surfaceRef.current;
    if (!surface) return;
    const rect = surface.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = clampNormalizedCoordinate((event.clientX - rect.left) / rect.width);
    const y = clampNormalizedCoordinate((event.clientY - rect.top) / rect.height);
    setLocalError(null);
    if (annotations.length >= MAX_SCREENSHOT_ANNOTATIONS) {
      setLocalError(t("issues.annotateMax", { max: MAX_SCREENSHOT_ANNOTATIONS }));
      return;
    }
    if (tool === "pin") {
      replaceAnnotations([...annotations, createPinAnnotation(x, y)]);
      return;
    }
    if (tool === "comment") {
      const text = commentText.trim();
      if (!text) {
        setLocalError(t("issues.annotateCommentRequired"));
        return;
      }
      replaceAnnotations([
        ...annotations,
        createCommentAnnotation(x, y, text.slice(0, MAX_SCREENSHOT_COMMENT_CHARS)),
      ]);
      setCommentText("");
      return;
    }
    // arrow / circle: first click sets the start point, second the end point.
    if (!pendingStart) {
      setPendingStart({ x, y });
      return;
    }
    replaceAnnotations([
      ...annotations,
      createLineAnnotation(tool, pendingStart.x, pendingStart.y, x, y),
    ]);
    setPendingStart(null);
  };

  const undo = () => {
    setLocalError(null);
    if (pendingStart) {
      setPendingStart(null);
      return;
    }
    if (annotations.length === 0) return;
    replaceAnnotations(annotations.slice(0, -1));
  };

  const clearMarks = () => {
    setLocalError(null);
    setPendingStart(null);
    replaceAnnotations([]);
  };

  const shownError = localError ?? (typeof error === "string" || error == null ? error : null);
  const previewAnnotations: ScreenshotAnnotation[] = pendingStart
    ? [...annotations, { id: "pending-start", kind: "pin", x: pendingStart.x, y: pendingStart.y }]
    : annotations;

  const inputId = `${baseId}-file`;
  const commentId = `${baseId}-comment`;

  return (
    <div className={cn("space-y-2", className)} data-testid="screenshot-annotator">
      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label={t("issues.screenshotLabel")}
        className="sr-only"
        data-testid="screenshot-input"
        onChange={(event) => void handleFile(event.target.files?.[0])}
      />

      {!value ? (
        <div className="space-y-2">
          <div>
            <p className="text-sm font-semibold leading-snug text-foreground">{t("issues.screenshotLabel")}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t("issues.screenshotHint")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-dashed border-border-strong bg-surface-2/40 p-3.5 sm:p-4">
            <Button
              type="button"
              variant="secondary"
              size="md"
              loading={busy}
              onClick={() => inputRef.current?.click()}
              data-testid="screenshot-upload"
            >
              {!busy ? <ImagePlus aria-hidden="true" /> : null}
              {busy ? t("issues.screenshotProcessing") : t("issues.screenshotChoose")}
            </Button>
            <span className="text-xs font-medium text-muted-foreground">PNG · JPEG · WebP</span>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold leading-snug text-foreground">{t("issues.screenshotLabel")}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{t("issues.screenshotHint")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                loading={busy}
                onClick={() => inputRef.current?.click()}
                data-testid="screenshot-change"
              >
                {!busy ? <ImagePlus aria-hidden="true" /> : null}
                {busy ? t("issues.screenshotProcessing") : t("issues.screenshotChange")}
              </Button>
              <Button
                type="button"
                variant="ghostDanger"
                size="sm"
                onClick={removeScreenshot}
                data-testid="screenshot-remove"
              >
                <Trash2 aria-hidden="true" />
                {t("issues.screenshotRemove")}
              </Button>
            </div>
          </div>

          <div className="space-y-3 rounded-2xl border border-border bg-surface-2/50 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {t("issues.annotateTools")}
              </span>
              <span className="text-xs font-medium text-muted-foreground" data-testid="annotate-count">
                {t("issues.annotateCount", { count: annotations.length })}
              </span>
            </div>

            <div role="group" aria-label={t("issues.annotateTools")} className="flex flex-wrap gap-2">
              {SCREENSHOT_ANNOTATION_KINDS.map((kind) => {
                const Icon = TOOL_ICONS[kind];
                const active = tool === kind;
                return (
                  <button
                    key={kind}
                    type="button"
                    aria-pressed={active}
                    data-testid={`annotate-tool-${kind}`}
                    onClick={() => selectTool(kind)}
                    className={cn(
                      "focus-ring inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-semibold transition-colors",
                      active
                        ? "border-brand bg-brand-50 text-brand-600"
                        : "border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-2",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {t(TOOL_LABEL_KEYS[kind])}
                  </button>
                );
              })}
            </div>

            {tool === "comment" ? (
              <TextField
                id={commentId}
                value={commentText}
                onChange={(event) => setCommentText(event.target.value.slice(0, MAX_SCREENSHOT_COMMENT_CHARS))}
                placeholder={t("issues.annotateCommentPlaceholder")}
                maxLength={MAX_SCREENSHOT_COMMENT_CHARS}
                data-testid="annotate-comment-input"
              />
            ) : null}

            <p className="text-xs leading-relaxed text-muted-foreground" data-testid="annotate-hint">
              {pendingStart ? t("issues.annotateSecondPoint") : t("issues.annotateHint")}
            </p>

            <div
              ref={surfaceRef}
              className="relative overflow-hidden rounded-xl border border-border bg-slate-950/10"
            >
              <img
                src={value.imageData}
                alt={t("issues.screenshotAlt")}
                width={value.width}
                height={value.height}
                className="block h-auto w-full select-none"
                draggable={false}
              />
              <AnnotationShapes
                annotations={previewAnnotations}
                width={value.width}
                height={value.height}
                className="z-[5]"
              />
              <button
                type="button"
                aria-label={t("issues.annotateCanvasLabel")}
                data-testid="annotate-canvas"
                onClick={handleCanvasClick}
                className={cn(
                  "focus-ring absolute inset-0 z-10 rounded-xl bg-transparent",
                  tool === "comment" ? "cursor-copy" : "cursor-crosshair",
                )}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={undo}
                disabled={annotations.length === 0 && !pendingStart}
                data-testid="annotate-undo"
              >
                <Undo2 aria-hidden="true" />
                {t("issues.annotateUndo")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={clearMarks}
                disabled={annotations.length === 0 && !pendingStart}
                data-testid="annotate-clear"
              >
                <Eraser aria-hidden="true" />
                {t("issues.annotateClear")}
              </Button>
            </div>
          </div>
        </div>
      )}

      {shownError ? (
        <Alert tone="danger" data-testid="screenshot-error">
          {shownError}
        </Alert>
      ) : null}
    </div>
  );
}
