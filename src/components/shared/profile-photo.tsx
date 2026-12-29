"use client";

import { useRef, useState, type ChangeEvent } from "react";
import { Camera, ImagePlus, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Avatar } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

/** Client-side limits; mirrored by avatarUrlSchema and the SQL check in 0009_profile_avatar.sql. */
const MAX_INPUT_BYTES = 10 * 1024 * 1024;
const MAX_AVATAR_CHARS = 400000;
const INPUT_TYPES = ["image/png", "image/jpeg", "image/webp"];
const TARGET_SIZE = 256;
const JPEG_QUALITY = 0.85;

/**
 * Crops the selected image to a square centre crop, scales it to at most
 * 256×256 and encodes it as a compact JPEG data URL. Transparency is flattened
 * onto white so PNG/WebP uploads stay legible after conversion.
 */
async function fileToAvatarDataUrl(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    if (!side) throw new Error("Empty image");
    const sx = Math.floor((bitmap.width - side) / 2);
    const sy = Math.floor((bitmap.height - side) / 2);
    const out = Math.min(TARGET_SIZE, side);
    const canvas = document.createElement("canvas");
    canvas.width = out;
    canvas.height = out;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, out, out);
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, out, out);
    return canvas.toDataURL("image/jpeg", JPEG_QUALITY);
  } finally {
    bitmap.close();
  }
}

/**
 * Self-service profile photo upload/removal for every signed-in role (owner,
 * warden, student, monitor). Stores the compressed data URL through the
 * domain command `profile.updateAvatar` (demo store or Neon RPC).
 */
export function ProfilePhotoCard({
  testId = "profile-photo-card",
  className,
  showTitle = true,
}: {
  testId?: string;
  className?: string;
  showTitle?: boolean;
}) {
  const { profile, t, perform } = useApp();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!profile) return null;
  const avatar = profile.avatarUrl ?? null;

  const save = (dataUrl: string | null): boolean => {
    const res = perform(
      { type: "profile.updateAvatar", dataUrl },
      {
        success: dataUrl ? t("profile.photo.saved") : t("profile.photo.removed"),
        suppressError: true,
      },
    );
    if (!res.ok) {
      setError(t("profile.photo.errorRead"));
      return false;
    }
    return true;
  };

  const onFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset so selecting the same file again still fires a change event.
    e.target.value = "";
    if (!file) return;
    setError(null);
    if (!INPUT_TYPES.includes(file.type)) {
      setError(t("profile.photo.errorType"));
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setError(t("profile.photo.errorSize"));
      return;
    }
    setBusy(true);
    try {
      const dataUrl = await fileToAvatarDataUrl(file);
      if (dataUrl.length > MAX_AVATAR_CHARS) {
        setError(t("profile.photo.errorSize"));
        return;
      }
      save(dataUrl);
    } catch {
      setError(t("profile.photo.errorRead"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn("space-y-3", className)} data-testid={testId}>
      <div className="flex items-center gap-4">
        <div className="relative shrink-0">
          <Avatar name={profile.fullName} src={avatar} size="lg" className="size-16 text-xl" />
          <span
            className="absolute -bottom-1 -right-1 inline-flex size-6 items-center justify-center rounded-full border border-border bg-surface text-brand shadow-sm"
            aria-hidden="true"
          >
            <Camera className="size-3.5" />
          </span>
        </div>
        <div className="min-w-0 flex-1">
          {showTitle ? <p className="text-sm font-semibold text-foreground">{t("profile.photo.title")}</p> : null}
          <p className="text-xs leading-relaxed text-muted-foreground">{t("profile.photo.subtitle")}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <input
              ref={inputRef}
              type="file"
              accept={INPUT_TYPES.join(",")}
              className="sr-only"
              tabIndex={-1}
              aria-hidden="true"
              data-testid={`${testId}-input`}
              onChange={onFileChange}
            />
            <Button
              type="button"
              variant="secondary"
              size="sm"
              loading={busy}
              data-testid={`${testId}-upload`}
              onClick={() => inputRef.current?.click()}
            >
              <ImagePlus aria-hidden="true" /> {avatar ? t("profile.photo.change") : t("profile.photo.upload")}
            </Button>
            {avatar ? (
              <Button
                type="button"
                variant="ghostDanger"
                size="sm"
                data-testid={`${testId}-remove`}
                onClick={() => {
                  setError(null);
                  save(null);
                }}
              >
                <Trash2 aria-hidden="true" /> {t("profile.photo.remove")}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{t("profile.photo.hint")}</p>
      {error ? (
        <p role="alert" data-testid={`${testId}-error`} className="text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </div>
  );
}
