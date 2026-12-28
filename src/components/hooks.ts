"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useApp } from "@/components/providers";
import type { TutorialKind } from "@/components/shared/tutorial-dialog";

const noopSubscribe = () => () => {};

/**
 * `false` during SSR and the hydration pass, `true` after — for widgets that
 * must not render client-only output (charts, portals) during hydration.
 */
export function useIsClient(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

/** Re-renders periodically so relative times / overdue badges stay fresh. */
export function useNow(intervalMs = 30_000): Date {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), intervalMs);
    const onVisible = () => {
      if (document.visibilityState === "visible") setNow(new Date());
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [intervalMs]);
  return now;
}

/**
 * Reads a query-string parameter after mount (works in client pages without
 * requiring a Suspense boundary around useSearchParams).
 */
export function useWindowParam(key: string): string {
  const [value, setValue] = useState("");
  useEffect(() => {
    const read = () => {
      try {
        setValue(new URLSearchParams(window.location.search).get(key) ?? "");
      } catch {
        setValue("");
      }
    };
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [key]);
  return value;
}

/**
 * First-visit tutorial state for a warden screen. Opens automatically once when
 * `prefs.tutorialsSeen` does not include the tutorial id; `markSeen` persists it.
 */
export function useTutorial(kind: TutorialKind) {
  const { prefs, updatePrefs } = useApp();
  const [open, setOpen] = useState(false);
  const checked = useRef(false);
  const prefsRef = useRef(prefs);

  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    if (!prefsRef.current.tutorialsSeen.includes(kind)) setOpen(true);
  }, [kind]);

  const markSeen = () => {
    const seen = prefsRef.current.tutorialsSeen;
    if (!seen.includes(kind)) updatePrefs({ tutorialsSeen: [...seen, kind] });
  };

  return { open, setOpen, markSeen };
}
