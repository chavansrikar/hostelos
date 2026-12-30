"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  DEMO_PASSWORD,
  activeProfile,
  configuredBackend,
  getDemoStore,
  type DataStore,
  type StoreState,
} from "@/lib/data/store";
import { getNeonStore } from "@/lib/data/neon-store";
import { defaultPreferences } from "@/lib/data/seed";
import type { Command } from "@/lib/data/commands";
import { DomainError, isDomainError } from "@/lib/domain/errors";
import type { DemoDb, Language, Profile, UserPreferences } from "@/lib/domain/types";
import { errorMessageKey, translator, type TFunction } from "@/i18n";
import { playChime, speak, stopSpeaking } from "@/lib/voice/speech";

const ANON_LANG_KEY = "hostelos.lang.v1";
const ANON_LANG_EVENT = "hostelos:lang";
const THEME_KEY = "hostelos.theme.v1";
const THEME_EVENT = "hostelos:theme";
const FALLBACK_PREFS: UserPreferences = defaultPreferences("en");

export type Theme = "light" | "dark";

function subscribeTheme(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(THEME_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(THEME_EVENT, onChange);
  };
}

function getThemeSnapshot(): Theme {
  try {
    return window.localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function getThemeServerSnapshot(): Theme {
  return "light";
}

function subscribeAnonLang(onChange: () => void): () => void {
  window.addEventListener("storage", onChange);
  window.addEventListener(ANON_LANG_EVENT, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(ANON_LANG_EVENT, onChange);
  };
}

function getAnonLangSnapshot(): Language {
  try {
    const stored = window.localStorage.getItem(ANON_LANG_KEY);
    return stored === "te" || stored === "hi" ? stored : "en";
  } catch {
    return "en";
  }
}

function getAnonLangServerSnapshot(): Language {
  return "en";
}

export type ToastTone = "success" | "error" | "info";

export interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

export interface PerformOptions {
  /** Message shown/spoken after the command succeeds (string or derived from the new db). */
  success?: string | ((db: DemoDb) => string);
  /** Skip the automatic error toast (form-level error display handles it). */
  suppressError?: boolean;
  /** Skip both success and error toasts (preference toggles, etc.). */
  silent?: boolean;
}

export type PerformResult = { ok: true; db: DemoDb } | { ok: false; error: DomainError };

export interface AppContextValue {
  store: DataStore;
  state: StoreState;
  ready: boolean;
  db: DemoDb | null;
  profile: Profile | null;
  prefs: UserPreferences;
  lang: Language;
  theme: Theme;
  t: TFunction;
  easyMode: boolean;
  toasts: ToastItem[];
  live: { polite: string; assertive: string };
  setLanguage: (lang: Language) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  updatePrefs: (patch: Partial<UserPreferences>) => void;
  toast: (message: string, tone?: ToastTone) => void;
  dismissToast: (id: number) => void;
  perform: (command: Command, options?: PerformOptions) => PerformResult;
  signInWithEmail: (email: string, password: string) => Promise<PerformResult>;
  signInWithProfile: (profileId: string) => Promise<PerformResult>;
  signOut: () => void | Promise<void>;
  resetDemo: () => void;
  readAloud: (text: string) => "spoken" | "no-voice" | "unsupported";
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used inside <Providers>");
  return ctx;
}

/** Safe helper for components that may render outside the provider (tests). */
export function useOptionalApp(): AppContextValue | null {
  return useContext(AppContext);
}

let toastSeq = 0;

export function Providers({ children }: { children: ReactNode }) {
  const store = useMemo<DataStore>(
    () => (configuredBackend() === "neon" ? getNeonStore() : getDemoStore()),
    [],
  );
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getServerSnapshot);
  const db = state.db;
  const profile = useMemo(() => activeProfile(state), [state]);
  const prefs = (profile && db?.preferences[profile.id]) || FALLBACK_PREFS;
  const anonLang = useSyncExternalStore(subscribeAnonLang, getAnonLangSnapshot, getAnonLangServerSnapshot);
  const theme = useSyncExternalStore(subscribeTheme, getThemeSnapshot, getThemeServerSnapshot);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [live, setLive] = useState({ polite: "", assertive: "" });

  const lang: Language = profile ? prefs.language : anonLang;
  const easyMode = profile?.role === "warden" && prefs.wardenMode === "easy";
  const t = useMemo<TFunction>(() => translator(lang), [lang]);

  // Refs let stable callbacks read the latest language / preferences.
  const langRef = useRef(lang);
  const prefsRef = useRef(prefs);
  useEffect(() => {
    langRef.current = lang;
  }, [lang]);
  useEffect(() => {
    prefsRef.current = prefs;
  }, [prefs]);

  const dismissToast = useCallback((id: number) => {
    setToasts((list) => list.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = "info") => {
      const id = ++toastSeq;
      setToasts((list) => [...list.slice(-2), { id, message, tone }]);
      setLive((prev) => (tone === "error" ? { ...prev, assertive: message } : { ...prev, polite: message }));
      window.setTimeout(() => {
        setToasts((list) => list.filter((item) => item.id !== id));
      }, tone === "error" ? 8000 : 5500);
    },
    [],
  );

  const setLanguage = useCallback(
    (next: Language) => {
      if (profile && store.getSnapshot().db) {
        try {
          store.dispatch({ type: "preferences.update", patch: { language: next } });
        } catch {
          // ignore — user can retry from settings
        }
      } else {
        try {
          window.localStorage.setItem(ANON_LANG_KEY, next);
        } catch {
          // storage unavailable — language applies for this page view only
        }
        window.dispatchEvent(new Event(ANON_LANG_EVENT));
      }
    },
    [profile, store],
  );

  const setTheme = useCallback((next: Theme) => {
    try {
      window.localStorage.setItem(THEME_KEY, next);
    } catch {
      // storage unavailable — theme applies for this page view only
    }
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = next;
    }
    window.dispatchEvent(new Event(THEME_EVENT));
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === "dark" ? "light" : "dark");
  }, [setTheme, theme]);

  const updatePrefs = useCallback(
    (patch: Partial<UserPreferences>) => {
      try {
        store.dispatch({ type: "preferences.update", patch });
      } catch (e) {
        const err = isDomainError(e) ? e : new DomainError("INTERNAL", "Could not save preferences");
        toast(translator(langRef.current)(errorMessageKey(err.code)), "error");
      }
    },
    [store, toast],
  );

  const perform = useCallback(
    (command: Command, options: PerformOptions = {}): PerformResult => {
      const tr = translator(langRef.current);
      const voiceOn = prefsRef.current.voiceGuidance;
      const chimeOn = prefsRef.current.audioFeedback;
      try {
        const nextDb = store.dispatch(command);
        const message = typeof options.success === "function" ? options.success(nextDb) : options.success;
        if (message && !options.silent) {
          toast(message, "success");
          if (voiceOn) speak(message, langRef.current);
          if (chimeOn) playChime("success");
        } else if (!options.silent && chimeOn) {
          playChime("tap");
        }
        return { ok: true, db: nextDb };
      } catch (e) {
        const error = isDomainError(e)
          ? e
          : new DomainError("INTERNAL", e instanceof Error ? e.message : "Unexpected error");
        if (!options.suppressError) {
          const base = tr(errorMessageKey(error.code));
          const message = error.code === "VALIDATION" && error.message ? `${tr("error.VALIDATION")} ${error.message}` : base;
          toast(message, "error");
          if (voiceOn) speak(message, langRef.current);
          if (chimeOn) playChime("error");
        }
        return { ok: false, error };
      }
    },
    [store, toast],
  );

  // Surface server-side rejections from the optimistic Neon command queue as toasts.
  useEffect(() => {
    if (!store.onError) return;
    return store.onError((error) => {
      const tr = translator(langRef.current);
      const base = tr(errorMessageKey(error.code));
      const message =
        error.code === "VALIDATION" && error.message ? `${tr("error.VALIDATION")} ${error.message}` : base;
      toast(message, "error");
      if (prefsRef.current.voiceGuidance) speak(message, langRef.current);
      if (prefsRef.current.audioFeedback) playChime("error");
    });
  }, [store, toast]);

  const signInWithEmail = useCallback(
    async (email: string, password: string): Promise<PerformResult> => {
      try {
        await store.signInWithEmail(email, password);
        const snapshot = store.getSnapshot();
        if (!snapshot.db) {
          return { ok: false, error: new DomainError("INTERNAL", "Could not load your data.") };
        }
        return { ok: true, db: snapshot.db };
      } catch (e) {
        return {
          ok: false,
          error: isDomainError(e) ? e : new DomainError("INTERNAL", "Could not sign in"),
        };
      }
    },
    [store],
  );

  const signInWithProfile = useCallback(
    async (profileId: string): Promise<PerformResult> => {
      try {
        if (store.kind === "demo" && store.signInWithProfile) {
          await store.signInWithProfile(profileId);
        } else {
          // Neon mode: demo accounts are real DB users; sign in with the demo password.
          const profile = store.getSnapshot().db?.profiles.find((p) => p.id === profileId);
          if (!profile) {
            return { ok: false, error: new DomainError("NOT_AUTHENTICATED", "Account not found.") };
          }
          await store.signInWithEmail(profile.email, DEMO_PASSWORD);
        }
        const snapshot = store.getSnapshot();
        if (!snapshot.db) {
          return { ok: false, error: new DomainError("INTERNAL", "Could not load your data.") };
        }
        return { ok: true, db: snapshot.db };
      } catch (e) {
        return {
          ok: false,
          error: isDomainError(e) ? e : new DomainError("INTERNAL", "Could not sign in"),
        };
      }
    },
    [store],
  );

  const signOut = useCallback(() => {
    stopSpeaking();
    void store.signOut();
  }, [store]);

  const resetDemo = useCallback(() => {
    stopSpeaking();
    store.reset();
  }, [store]);

  const readAloud = useCallback((text: string) => speak(text, langRef.current), []);

  // Persist accessibility + language attributes on <html> (ACCESSIBILITY_GUIDELINES §2).
  useEffect(() => {
    if (typeof document === "undefined") return;
    const root = document.documentElement;
    root.lang = lang;
    root.dataset.lang = lang;
    root.dataset.largeText = prefs.largeText ? "true" : "false";
    root.dataset.highContrast = prefs.highContrast ? "true" : "false";
    root.dataset.reducedMotion = prefs.reducedMotion ? "true" : "false";
    root.dataset.easyMode = easyMode ? "true" : "false";
    root.dataset.theme = theme;
  }, [lang, prefs.largeText, prefs.highContrast, prefs.reducedMotion, easyMode, theme]);

  // Lazily flag requests that became overdue while the tab stays open
  // (demo + Neon; the read-only monitor never mutates data).
  const role = profile?.role ?? null;
  useEffect(() => {
    if (!state.ready || role === "monitor") return;
    const sweep = () => store.sweepOverdue();
    sweep();
    const timer = window.setInterval(sweep, 60_000);
    const onVisible = () => {
      if (document.visibilityState === "visible") sweep();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [state.ready, role, store]);

  // Monitor oversight view: light polling while the tab is visible and idle.
  useEffect(() => {
    if (state.backend !== "neon" || role !== "monitor" || !store.poll) return;
    const poll = () => {
      if (document.visibilityState === "visible") void store.poll?.();
    };
    const timer = window.setInterval(poll, 20_000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [state.backend, role, store]);

  const value = useMemo<AppContextValue>(
    () => ({
      store,
      state,
      ready: state.ready,
      db,
      profile,
      prefs,
      lang,
      theme,
      t,
      easyMode,
      toasts,
      live,
      setLanguage,
      setTheme,
      toggleTheme,
      updatePrefs,
      toast,
      dismissToast,
      perform,
      signInWithEmail,
      signInWithProfile,
      signOut,
      resetDemo,
      readAloud,
    }),
    [
      store,
      state,
      db,
      profile,
      prefs,
      lang,
      theme,
      t,
      easyMode,
      toasts,
      live,
      setLanguage,
      setTheme,
      toggleTheme,
      updatePrefs,
      toast,
      dismissToast,
      perform,
      signInWithEmail,
      signInWithProfile,
      signOut,
      resetDemo,
      readAloud,
    ],
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      <ToastViewport toasts={toasts} dismiss={dismissToast} t={t} />
      <div className="sr-only" aria-live="polite" aria-atomic="true" data-testid="live-polite">
        {live.polite}
      </div>
      <div className="sr-only" aria-live="assertive" aria-atomic="true" data-testid="live-assertive">
        {live.assertive}
      </div>
    </AppContext.Provider>
  );
}

function ToastViewport({
  toasts,
  dismiss,
  t,
}: {
  toasts: ToastItem[];
  dismiss: (id: number) => void;
  t: TFunction;
}) {
  return (
    <div className="no-print pointer-events-none fixed inset-x-0 bottom-4 z-[120] flex flex-col items-center gap-2 px-3 sm:bottom-6 sm:right-6 sm:left-auto sm:items-end sm:px-0">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === "error" ? "alert" : "status"}
          data-testid={`toast-${toast.tone}`}
          className={[
            "pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-2xl border px-4 py-3 text-sm font-medium shadow-pop anim-slide-up",
            toast.tone === "success"
              ? "border-success/30 bg-success-50 text-success-700"
              : toast.tone === "error"
                ? "border-danger/40 bg-danger-50 text-danger-700"
                : "border-border bg-surface text-foreground",
          ].join(" ")}
        >
          <span className="flex-1 leading-relaxed">{toast.message}</span>
          <button
            type="button"
            onClick={() => dismiss(toast.id)}
            aria-label={t("common.dismiss")}
            className="focus-ring -m-1 rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
      ))}
    </div>
  );
}
