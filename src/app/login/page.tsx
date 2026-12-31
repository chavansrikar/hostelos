"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bug,
  KeyRound,
  MapPin,
  Megaphone,
  MessageSquareText,
  RotateCcw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { AceCampusFooter, AceNoticeStrip } from "@/components/shared/ace-campus";
import { DemoBanner } from "@/components/shared/demo";
import { LanguageButtons } from "@/components/shared/language";
import { Logo, LogoMark } from "@/components/shared/logo";
import { ThemeToggle } from "@/components/shared/theme";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/form";
import { errorMessageKey, roleLabel } from "@/i18n";
import { DEMO_PASSWORD } from "@/lib/data/store";
import type { Role } from "@/lib/domain/types";
import { homeForRole } from "@/lib/ui-helpers";

interface DemoAccount {
  key: string;
  profileId: string;
  name: string;
  email: string;
  descriptionKey: Parameters<ReturnType<typeof useApp>["t"]>[0];
  inactive?: boolean;
  role: Role;
}

const DEMO_ACCOUNTS: DemoAccount[] = [
  { key: "owner", profileId: "p-owner", name: "Dr. Rajeshwari Prasad", email: "owner@hostelos.demo", descriptionKey: "login.ownerCard", role: "super_admin" },
  { key: "monitor", profileId: "p-monitor", name: "Vikram Desai", email: "monitor@hostelos.demo", descriptionKey: "login.monitorCard", role: "monitor" },
  { key: "warden", profileId: "p-warden-1", name: "Lakshmi Devi", email: "warden@hostelos.demo", descriptionKey: "login.wardenCard", role: "warden" },
  { key: "warden2", profileId: "p-warden-2", name: "Srinivas Rao", email: "warden2@hostelos.demo", descriptionKey: "login.warden2Card", role: "warden" },
  { key: "student", profileId: "p-stu-001", name: "Arjun Reddy", email: "student@hostelos.demo", descriptionKey: "login.studentCard", role: "student" },
  { key: "student2", profileId: "p-stu-002", name: "Ananya Sharma", email: "student2@hostelos.demo", descriptionKey: "login.student2Card", role: "student" },
  { key: "student4", profileId: "p-stu-131", name: "Kiran Kumar", email: "student4@hostelos.demo", descriptionKey: "login.student4Card", role: "student" },
  { key: "inactive", profileId: "p-warden-5", name: "Ramesh Babu", email: "warden5@hostelos.demo", descriptionKey: "login.inactiveCard", role: "warden", inactive: true },
];

export default function LoginPage() {
  const { t, profile, ready, signInWithEmail, signInWithProfile, resetDemo, toast, db, state } = useApp();
  const neon = state.backend === "neon";
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Already signed in → go to the role home.
  useEffect(() => {
    if (ready && profile) router.replace(homeForRole(profile.role));
  }, [ready, profile, router]);

  const describeError = (err: { code: Parameters<typeof errorMessageKey>[0]; message?: string }): string => {
    const msg = err.message ?? "";
    if (/demo accounts/i.test(msg)) return t("login.invalid");
    if (/too many failed attempts/i.test(msg)) {
      return /locked/i.test(msg) ? t("error.accountLocked") : t("error.tooManyAttempts");
    }
    if (/inactive/i.test(msg)) return t("error.accountInactive");
    if (/account not found/i.test(msg)) return t("error.accountNotFound");
    if (/invalid email or password/i.test(msg)) return t("error.invalidCredentials");
    if (/enter your email and password/i.test(msg)) return t("error.enterEmailPassword");
    if (err.code === "VALIDATION") {
      return msg ? `${t("error.VALIDATION")} ${msg}` : t("error.VALIDATION");
    }
    return t(errorMessageKey(err.code));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    const wanted = email.trim().toLowerCase();
    const result = await signInWithEmail(email, password);
    if (result.ok) {
      const signed = result.db.profiles.find((p) => p.email.toLowerCase() === wanted);
      if (signed) {
        router.replace(homeForRole(signed.role));
        return;
      }
    } else {
      setError(describeError(result.error));
    }
    setBusy(false);
  };

  const onDemo = async (account: DemoAccount) => {
    if (busy) return;
    setError(null);
    setBusy(true);
    // In Neon mode every demo account is a real database user; sign in with the
    // shared demo password so the server issues a session cookie. In demo mode
    // use the direct local profile switch.
    const result = neon
      ? await signInWithEmail(account.email, DEMO_PASSWORD)
      : await signInWithProfile(account.profileId);
    if (result.ok) {
      const signed = result.db.profiles.find((p) =>
        neon ? p.email.toLowerCase() === account.email.toLowerCase() : p.id === account.profileId,
      );
      if (signed) {
        router.replace(homeForRole(signed.role));
        return;
      }
    } else {
      setError(describeError(result.error));
    }
    setBusy(false);
  };

  const onReset = () => {
    resetDemo();
    setEmail("");
    setPassword("");
    setError(null);
    toast(t("login.resetDone"), "info");
  };

  return (
    <div className="hos-cosmos relative min-h-dvh overflow-x-hidden">
      <AceNoticeStrip />

      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-16 w-full max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <Link href="/" className="focus-ring inline-flex shrink-0 items-center rounded-xl" aria-label="HOSTELOS">
            <span className="sm:hidden">
              <LogoMark />
            </span>
            <span className="hidden sm:inline-flex">
              <Logo />
            </span>
          </Link>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <ThemeToggle />
            <LanguageButtons size="sm" testIdPrefix="login-lang" tone="light" />
            <Link
              href="/"
              className="focus-ring hidden items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-muted-foreground transition-colors hover:bg-surface-2 hover:text-foreground sm:inline-flex"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("login.backHome")}
            </Link>
          </div>
        </div>
      </header>

      <main className="relative mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid gap-6 lg:grid-cols-[0.92fr_1.08fr] lg:gap-8">
          <section aria-labelledby="login-heading" className="min-w-0">
            <p className="text-sm font-semibold text-brand">{t("login.secureAccess")}</p>
            <h1
              id="login-heading"
              className="mt-2 text-balance font-display text-3xl font-semibold leading-tight tracking-tight text-foreground sm:text-4xl"
            >
              {t("login.title")}
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground sm:text-base">{t("login.sub")}</p>
            <p
              data-testid="login-ace-chip"
              className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-border bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-600"
            >
              <MapPin className="size-3.5" aria-hidden="true" />
              {t("ace.heroChip")}
            </p>

            <form
              onSubmit={onSubmit}
              noValidate
              className="hos-panel mt-6 space-y-4 rounded-3xl p-5 sm:p-6"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 items-center justify-center rounded-xl border border-border bg-surface-2 text-brand" aria-hidden="true">
                  <KeyRound className="size-4" />
                </span>
                <p className="text-sm font-semibold text-muted-foreground">{t("login.authMethod")}</p>
              </div>
              <TextField
                id="login-email"
                data-testid="login-email"
                type="email"
                label={t("common.email")}
                autoComplete="email"
                placeholder="owner@hostelos.demo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
              <TextField
                id="login-password"
                data-testid="login-password"
                type="password"
                label={t("common.password")}
                autoComplete="current-password"
                placeholder="demo1234"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              {error ? (
                <Alert tone="danger" data-testid="login-error" role="alert">
                  {error}
                </Alert>
              ) : null}
              <Button type="submit" variant="primary" size="lg" className="w-full" loading={busy} data-testid="login-submit">
                {busy ? t("common.signingIn") : t("login.submit")}
                {!busy ? <ArrowRight aria-hidden="true" /> : null}
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">{t("login.noAccount")}</p>
            </form>

            <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <Link
                href="/report"
                data-testid="login-report-link"
                className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold"
              >
                <Bug className="size-4" aria-hidden="true" />
                {t("issues.reportProblem")}
              </Link>
              <Link
                href="/feedback"
                data-testid="login-feedback-link"
                className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold"
              >
                <MessageSquareText className="size-4" aria-hidden="true" />
                {t("issues.feedbackLink")}
              </Link>
              <Link
                href="/updates"
                data-testid="login-updates-link"
                className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold"
              >
                <Megaphone className="size-4" aria-hidden="true" />
                {t("issues.updatesLink")}
              </Link>
            </p>

            <div className="mt-4 space-y-3">
              <DemoBanner />
              {neon ? null : (
                <Button type="button" variant="secondary" size="md" data-testid="reset-demo" onClick={onReset}>
                  <RotateCcw aria-hidden="true" />
                  {t("login.reset")}
                </Button>
              )}
            </div>
          </section>

          <section aria-labelledby="demo-accounts-heading" className="min-w-0">
            <div className="hos-panel rounded-3xl p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand" aria-hidden="true">
                    <ShieldCheck className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h2 id="demo-accounts-heading" className="font-display text-lg font-semibold leading-snug text-foreground sm:text-xl">
                      {t("login.demoAccounts")}
                    </h2>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("login.demoHint")}</p>
                  </div>
                </div>
                <span className="hidden rounded-full border border-border px-2.5 py-1 text-xs font-semibold text-muted-foreground lg:inline-flex">
                  {t("login.demoRoles")}
                </span>
              </div>

              <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                {DEMO_ACCOUNTS.map((account) => (
                  <li key={account.key} className="min-w-0">
                    <button
                      type="button"
                      data-testid={`demo-account-${account.key}`}
                      disabled={busy}
                      onClick={() => onDemo(account)}
                      className={[
                        "focus-ring flex h-full w-full items-start justify-between gap-3 rounded-2xl border p-3.5 text-left transition-colors disabled:opacity-60",
                        account.inactive
                          ? "border-dashed border-danger/50 bg-danger-50/40 hover:border-danger hover:bg-danger-50"
                          : "border-border bg-surface hover:border-brand hover:bg-brand-50",
                      ].join(" ")}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-2">
                          <span className="block truncate text-sm font-semibold leading-snug text-foreground">
                            {account.name}
                          </span>
                          <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-semibold text-muted-foreground">
                            {roleLabel(account.role, t)}
                          </span>
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {t(account.descriptionKey)}
                        </span>
                        <span className="mt-1 block truncate text-xs text-muted-foreground">{account.email}</span>
                      </span>
                      {account.inactive ? (
                        <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
                      ) : (
                        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand">
                          <span className="hidden sm:inline">{t("common.signIn")}</span>
                          <ArrowRight className="size-4" aria-hidden="true" />
                        </span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>

              {db ? (
                <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                  {t("app.demoNotice")}
                </p>
              ) : null}
            </div>
          </section>
        </div>
      </main>
      <AceCampusFooter />
    </div>
  );
}
