"use client";

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { Download, Share } from "lucide-react";
import { useApp } from "@/components/providers";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const SERVICE_WORKER_URL = "/sw.js";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type PwaWindow = Window & { __hostelosInstallPrompt?: BeforeInstallPromptEvent };

interface PwaState {
  promptEvent: BeforeInstallPromptEvent | null;
  installed: boolean;
}

const SERVER_STATE: PwaState = { promptEvent: null, installed: false };
let pwaState: PwaState = SERVER_STATE;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function setPwaState(next: PwaState) {
  pwaState = next;
  emit();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): PwaState {
  return pwaState;
}

function getServerSnapshot(): PwaState {
  return SERVER_STATE;
}

const subscribeNoop = () => () => {};
function useHydrated(): boolean {
  return useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
}

/** True when the app is already running as an installed standalone window. */
export function isStandaloneDisplay(): boolean {
  if (typeof window === "undefined") return false;
  const navigatorStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (navigatorStandalone) return true;
  return typeof window.matchMedia === "function" && window.matchMedia("(display-mode: standalone)").matches;
}

function isIosDevice(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iPhoneLike = /iphone|ipad|ipod/i.test(ua);
  const iPadDesktopMode = /macintosh/i.test(ua) && navigator.maxTouchPoints > 1;
  return iPhoneLike || iPadDesktopMode;
}

function serviceWorkerEnabled(): boolean {
  // Production registers the worker; tests can opt in for dev via env flag.
  return process.env.NODE_ENV === "production" || process.env.NEXT_PUBLIC_PWA_DEV === "1";
}

/**
 * Invisible root-level boot component:
 *  - registers the HOSTELOS service worker (production, or NEXT_PUBLIC_PWA_DEV=1),
 *  - captures the Chromium `beforeinstallprompt` event (also captured once by
 *    the inline head script so early events are not lost) for the install button.
 */
export function PwaBoot() {
  useEffect(() => {
    const captured = (window as PwaWindow).__hostelosInstallPrompt;
    if (captured && !pwaState.promptEvent) {
      setPwaState({ promptEvent: captured, installed: false });
    }

    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const promptEvent = event as BeforeInstallPromptEvent;
      (window as PwaWindow).__hostelosInstallPrompt = promptEvent;
      setPwaState({ promptEvent, installed: false });
    };
    const onAppInstalled = () => {
      delete (window as PwaWindow).__hostelosInstallPrompt;
      setPwaState({ promptEvent: null, installed: true });
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstallPrompt);
    window.addEventListener("appinstalled", onAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstallPrompt);
      window.removeEventListener("appinstalled", onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    if (!serviceWorkerEnabled()) return;

    let cancelled = false;
    const register = () => {
      if (cancelled) return;
      navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: "/" }).catch(() => {
        // The service worker is a progressive enhancement; ignore registration failures.
      });
    };

    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });

    return () => {
      cancelled = true;
      window.removeEventListener("load", register);
    };
  }, []);

  return null;
}

export interface InstallAppButtonProps {
  className?: string;
  buttonClassName?: string;
  size?: ButtonProps["size"];
  variant?: ButtonProps["variant"];
}

/**
 * "Install app" control shown only when installation is actually possible:
 * Chromium offers a deferred `beforeinstallprompt` event; iOS Safari gets the
 * Add-to-Home-Screen hint instead. Renders nothing when already installed or
 * when the browser has no install affordance.
 */
export function InstallAppButton({
  className,
  buttonClassName,
  size = "md",
  variant = "secondary",
}: InstallAppButtonProps) {
  const { t } = useApp();
  const hydrated = useHydrated();
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const [showIosHint, setShowIosHint] = useState(false);

  const canPrompt = Boolean(state.promptEvent);
  const iosInstall = hydrated && isIosDevice() && !isStandaloneDisplay();
  const visible = !state.installed && (canPrompt || iosInstall);

  const onInstall = useCallback(async () => {
    const promptEvent = pwaState.promptEvent;
    if (!promptEvent) {
      setShowIosHint((open) => !open);
      return;
    }
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => ({ outcome: "dismissed" as const, platform: "" }));
      if (choice.outcome === "accepted") {
        delete (window as PwaWindow).__hostelosInstallPrompt;
        setPwaState({ promptEvent: null, installed: true });
      } else {
        setPwaState({ promptEvent: null, installed: false });
      }
    } catch {
      setPwaState({ promptEvent: null, installed: false });
    }
  }, []);

  if (!visible) return null;

  return (
    <div className={cn("inline-flex flex-col items-start gap-2", className)}>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={buttonClassName}
        onClick={() => void onInstall()}
        data-testid="pwa-install"
      >
        {canPrompt ? <Download aria-hidden="true" /> : <Share aria-hidden="true" />}
        {t("pwa.install")}
      </Button>
      {showIosHint && !canPrompt ? (
        <p
          className="max-w-xs rounded-xl border border-border bg-surface/95 px-3 py-2 text-xs leading-relaxed text-muted-foreground shadow-sm"
          data-testid="pwa-ios-hint"
        >
          {t("pwa.iosHint")}
        </p>
      ) : null}
    </div>
  );
}
