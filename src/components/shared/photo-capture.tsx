"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Camera, RotateCcw, Trash2 } from "lucide-react";
import { useApp } from "@/components/providers";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";

/**
 * Optional camera evidence for students. Explicit permission prompt, live
 * preview, capture, retake/remove. The frame stays in memory only — no face
 * recognition and nothing is uploaded in demo mode.
 */
export function PhotoCapture({
  photo,
  onChange,
  onNotice,
}: {
  photo: string | null;
  onChange: (dataUrl: string | null) => void;
  onNotice?: (message: string | null) => void;
}) {
  const { t } = useApp();
  const [cameraOpen, setCameraOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) track.stop();
      streamRef.current = null;
    }
  }, []);

  useEffect(() => stopStream, [stopStream]);

  const showNotice = (message: string) => {
    setNotice(message);
    onNotice?.(message);
  };

  const openCamera = async () => {
    setNotice(null);
    onNotice?.(null);
    if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
      showNotice(t("student.new.cameraUnsupported"));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
    } catch {
      showNotice(t("student.new.cameraDenied"));
    }
  };

  // Attach the live stream once the <video> is mounted.
  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      void videoRef.current.play().catch(() => undefined);
    }
  }, [cameraOpen]);

  const closeCamera = () => {
    stopStream();
    setCameraOpen(false);
  };

  const capture = () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      const w = video.videoWidth || 640;
      const h = video.videoHeight || 480;
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.drawImage(video, 0, 0, w, h);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.8);
      onChange(dataUrl);
      showNotice(t("student.new.photoTaken"));
      closeCamera();
    } catch {
      showNotice(t("student.new.cameraUnsupported"));
      closeCamera();
    }
  };

  return (
    <div className="space-y-3">
      {photo ? (
        <div className="space-y-2">
          <img
            src={photo}
            alt={t("student.new.photoPreview")}
            data-testid="photo-preview"
            className="max-h-56 w-full rounded-xl border border-border object-cover"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="secondary" size="sm" data-testid="photo-retake" onClick={openCamera}>
              <RotateCcw aria-hidden="true" /> {t("student.new.retake")}
            </Button>
            <Button
              type="button"
              variant="ghostDanger"
              size="sm"
              data-testid="photo-remove"
              onClick={() => {
                onChange(null);
                setNotice(null);
                onNotice?.(null);
              }}
            >
              <Trash2 aria-hidden="true" /> {t("student.new.removePhoto")}
            </Button>
          </div>
        </div>
      ) : cameraOpen ? (
        <div className="space-y-3 rounded-2xl border border-border bg-slate-950 p-3" data-testid="camera-panel">
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label={t("student.new.photoPreview")}
            data-testid="camera-preview"
            className="max-h-64 w-full rounded-xl bg-black object-cover"
          />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="primary" size="md" data-testid="photo-capture" onClick={capture}>
              <Camera aria-hidden="true" /> {t("student.new.photoAdded")}
            </Button>
            <Button type="button" variant="secondary" size="md" data-testid="photo-cancel" onClick={closeCamera}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <Button type="button" variant="secondary" size="md" data-testid="photo-open" onClick={openCamera}>
          <Camera aria-hidden="true" /> {t("student.new.addPhoto")}
        </Button>
      )}

      {notice ? (
        <Alert tone="info" className="py-2 text-xs" data-testid="photo-notice">
          {notice}
        </Alert>
      ) : null}
    </div>
  );
}
