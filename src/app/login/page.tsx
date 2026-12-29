"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Bug, RotateCcw, ShieldCheck, TriangleAlert } from "lucide-react";
import { useApp } from "@/components/providers";
import { DemoBanner } from "@/components/shared/demo";
import { LanguageButtons } from "@/components/shared/language";
import { Logo } from "@/components/shared/logo";
import { Alert } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { TextField } from "@/components/ui/form";
import { errorMessageKey } from "@/i18n";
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
  { key: "student2", profileId: "p-stu-002", name: "Rohit Sharma", email: "student2@hostelos.demo", descriptionKey: "login.student2Card", role: "student" },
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
    if (err.code === "VALIDATION") {
      return err.message ? `${t("error.VALIDATION")} ${err.message}` : t("error.VALIDATION");
    }
    if ((err.code === "FORBIDDEN" || err.code === "NOT_AUTHENTICATED") && err.message) return err.message;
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
    <div className="min-h-dvh bg-background">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="focus-ring inline-flex items-center rounded-xl" aria-label="HOSTELOS">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
            <LanguageButtons size="sm" testIdPrefix="login-lang" />
            <Link
              href="/"
              className="focus-ring hidden items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-semibold text-muted-foreground hover:bg-surface-2 hover:text-foreground sm:inline-flex"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {t("login.backHome")}
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr] lg:gap-8">
          <section aria-labelledby="login-heading">
            <h1 id="login-heading" className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
              {t("login.title")}
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t("login.sub")}</p>

            <form onSubmit={onSubmit} className="mt-5 space-y-4 rounded-2xl border border-border bg-surface p-5 shadow-card" noValidate>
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
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">{t("login.noAccount")}</p>
            </form>

            <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <Link
                href="/report"
                data-testid="login-report-link"
                className="focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold text-brand hover:underline"
              >
                <Bug className="size-4" aria-hidden="true" />
                {t("issues.reportProblem")}
              </Link>
              <Link
                href="/feedback"
                data-testid="login-feedback-link"
                className="focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold text-brand hover:underline"
              >
                {t("issues.feedbackLink")}
              </Link>
              <Link
                href="/updates"
                data-testid="login-updates-link"
                className="focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold text-brand hover:underline"
              >
                {t("issues.updatesLink")}
              </Link>
            </p>

            <div className="mt-4 space-y-3">
              <DemoBanner />
              {neon ? null : (
                <Button type="button" variant="ghost" size="md" data-testid="reset-demo" onClick={onReset}>
                  <RotateCcw aria-hidden="true" />
                  {t("login.reset")}
                </Button>
              )}
            </div>
          </section>

          <section aria-labelledby="demo-accounts-heading">
            <div className="rounded-2xl border border-border bg-surface p-5 shadow-card">
              <h2 id="demo-accounts-heading" className="flex items-center gap-2 text-base font-semibold text-foreground">
                <ShieldCheck className="size-5 text-brand" aria-hidden="true" />
                {t("login.demoAccounts")}
              </h2>
              <p className="mt-1 text-sm text-muted-foreground">{t("login.demoHint")}</p>
              <ul className="mt-4 space-y-2.5">
                {DEMO_ACCOUNTS.map((account) => (
                  <li key={account.key}>
                    <button
                      type="button"
                      data-testid={`demo-account-${account.key}`}
                      disabled={busy}
                      onClick={() => onDemo(account)}
                      className={[
                        "focus-ring flex w-full items-center justify-between gap-3 rounded-xl border-2 px-4 py-3 text-left transition-colors disabled:opacity-60",
                        account.inactive
                          ? "border-dashed border-danger/40 bg-danger-50/40 hover:bg-danger-50"
                          : "border-border bg-surface hover:border-brand hover:bg-brand-50",
                      ].join(" ")}
                    >
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold leading-snug text-foreground">{account.name}</span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {t(account.descriptionKey)}
                        </span>
                        <span className="mt-0.5 block truncate text-xs font-medium text-muted-foreground">{account.email}</span>
                      </span>
                      {account.inactive ? (
                        <TriangleAlert className="size-4 shrink-0 text-danger" aria-hidden="true" />
                      ) : (
                        <span className="shrink-0 text-xs font-semibold text-brand">{t("common.signIn")} →</span>
                      )}
                    </button>
                  </li>
                ))}
              </ul>
              {db ? (
                <Card className="mt-4 border-dashed shadow-none">
                  <CardContent className="px-4 py-3 text-xs leading-relaxed text-muted-foreground">
                    {t("app.demoNotice")}
                  </CardContent>
                </Card>
              ) : null}
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}
