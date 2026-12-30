"use client";

import { useId } from "react";
import { useApp } from "@/components/providers";
import { cn } from "@/lib/utils";
import { clampNormalizedCoordinate } from "@/lib/issues/screenshot";
import type { IssueScreenshot, ScreenshotAnnotation } from "@/lib/issues/types";

const MARK_COLOR = "#e11d48";
const MARK_HALO = "#ffffff";

export interface AnnotationShapesProps {
  annotations: ScreenshotAnnotation[];
  width: number;
  height: number;
  className?: string;
  /** Renders only the marks (no HTML comment bubbles). Used by the annotator preview. */
  marksOnly?: boolean;
}

/**
 * Shared SVG/HTML overlay that draws screenshot annotations. Coordinates are
 * normalized 0..1 to the image, so marks render identically at any display
 * size. Arrow heads and pin sizes scale with the image's intrinsic dimensions.
 */
export function AnnotationShapes({ annotations, width, height, className, marksOnly = false }: AnnotationShapesProps) {
  const width_ = Math.max(1, width);
  const height_ = Math.max(1, height);
  const minDim = Math.min(width_, height_);
  const stroke = Math.max(2, minDim * 0.006);
  const halo = stroke * 2.4;
  const pinR = Math.max(8, minDim * 0.016);
  const arrowHead = Math.max(stroke * 5, minDim * 0.032);
  const visible = annotations.filter((annotation) => annotation && typeof annotation.kind === "string");

  const lines = visible.filter((a) => a.kind === "arrow");
  const pins = visible.filter((a) => a.kind === "pin");
  const circles = visible.filter((a) => a.kind === "circle");
  const comments = visible.filter((a) => a.kind === "comment");

  return (
    <div className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden="true">
      <svg
        viewBox={`0 0 ${width_} ${height_}`}
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        focusable="false"
      >
        {circles.map((a) => {
          const x1 = clampNormalizedCoordinate(a.x) * width_;
          const y1 = clampNormalizedCoordinate(a.y) * height_;
          const x2 = clampNormalizedCoordinate(a.x2 ?? a.x) * width_;
          const y2 = clampNormalizedCoordinate(a.y2 ?? a.y) * height_;
          const rx = Math.max(Math.abs(x2 - x1) / 2, stroke);
          const ry = Math.max(Math.abs(y2 - y1) / 2, stroke);
          const cx = (x1 + x2) / 2;
          const cy = (y1 + y2) / 2;
          return (
            <g key={a.id}>
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={MARK_HALO} strokeWidth={halo} opacity="0.85" />
              <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke={MARK_COLOR} strokeWidth={stroke} />
            </g>
          );
        })}

        {lines.map((a) => {
          const x1 = clampNormalizedCoordinate(a.x) * width_;
          const y1 = clampNormalizedCoordinate(a.y) * height_;
          const x2 = clampNormalizedCoordinate(a.x2 ?? a.x) * width_;
          const y2 = clampNormalizedCoordinate(a.y2 ?? a.y) * height_;
          const angle = Math.atan2(y2 - y1, x2 - x1);
          const dx = x2 - x1;
          const dy = y2 - y1;
          const length = Math.hypot(dx, dy);
          const head = Math.min(arrowHead, Math.max(length * 0.6, stroke * 2));
          const baseX = length > 0 ? x2 - Math.cos(angle) * head * 0.85 : x2;
          const baseY = length > 0 ? y2 - Math.sin(angle) * head * 0.85 : y2;
          const spread = Math.PI / 7;
          const leftX = x2 - head * Math.cos(angle - spread);
          const leftY = y2 - head * Math.sin(angle - spread);
          const rightX = x2 - head * Math.cos(angle + spread);
          const rightY = y2 - head * Math.sin(angle + spread);
          const headPoints = `${x2},${y2} ${leftX},${leftY} ${rightX},${rightY}`;
          return (
            <g key={a.id}>
              <line x1={x1} y1={y1} x2={baseX} y2={baseY} stroke={MARK_HALO} strokeWidth={halo} strokeLinecap="round" opacity="0.85" />
              <line x1={x1} y1={y1} x2={baseX} y2={baseY} stroke={MARK_COLOR} strokeWidth={stroke} strokeLinecap="round" />
              <polygon points={headPoints} fill={MARK_COLOR} stroke={MARK_HALO} strokeWidth={stroke * 0.6} strokeLinejoin="round" />
            </g>
          );
        })}

        {[...pins, ...comments].map((a) => {
          const cx = clampNormalizedCoordinate(a.x) * width_;
          const cy = clampNormalizedCoordinate(a.y) * height_;
          return (
            <g key={a.id}>
              <circle cx={cx} cy={cy} r={pinR} fill={MARK_HALO} opacity="0.95" />
              <circle cx={cx} cy={cy} r={pinR * 0.78} fill={MARK_COLOR} />
              <circle cx={cx} cy={cy} r={pinR * 0.28} fill={MARK_HALO} />
            </g>
          );
        })}
      </svg>

      {!marksOnly
        ? comments.map((a) => {
            if (!a.text) return null;
            const x = clampNormalizedCoordinate(a.x);
            const y = clampNormalizedCoordinate(a.y);
            const translateX = x < 0.22 ? "0%" : x > 0.78 ? "-100%" : "-50%";
            const translateY = y < 0.2 ? "14px" : "calc(-100% - 14px)";
            return (
              <span
                key={a.id}
                className="absolute z-10 max-w-[55%] rounded-lg border border-rose-500/70 bg-white/95 px-2 py-1 text-xs font-semibold leading-snug text-slate-900 shadow-md [overflow-wrap:anywhere]"
                style={{
                  left: `${x * 100}%`,
                  top: `${y * 100}%`,
                  transform: `translate(${translateX}, ${translateY})`,
                }}
              >
                {a.text}
              </span>
            );
          })
        : null}
    </div>
  );
}

/**
 * Read-only view of an attached issue screenshot with its annotations.
 * Renders nothing when the report has no screenshot.
 */
export function ScreenshotView({
  screenshot,
  className,
  testId = "issue-screenshot",
}: {
  screenshot: IssueScreenshot | null | undefined;
  className?: string;
  testId?: string;
}) {
  const { t } = useApp();
  const captionId = useId();
  if (!screenshot) return null;
  const count = Array.isArray(screenshot.annotations) ? screenshot.annotations.length : 0;
  return (
    <figure
      className={cn("overflow-hidden rounded-2xl border border-border bg-surface-2/60", className)}
      data-testid={testId}
      aria-describedby={captionId}
    >
      <div className="relative w-full overflow-hidden bg-slate-950/5">
        <img
          src={screenshot.imageData}
          alt={t("issues.screenshotAlt")}
          width={screenshot.width}
          height={screenshot.height}
          className="block h-auto w-full select-none"
          draggable={false}
        />
        <AnnotationShapes annotations={screenshot.annotations ?? []} width={screenshot.width} height={screenshot.height} />
      </div>
      <figcaption
        id={captionId}
        className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-3 py-2 text-xs text-muted-foreground"
      >
        <span className="font-mono">
          {screenshot.width}×{screenshot.height}
        </span>
        <span data-testid={`${testId}-count`}>{t("issues.screenshotMarks", { count })}</span>
      </figcaption>
    </figure>
  );
}
