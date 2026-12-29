"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bug,
  Building2,
  CheckCircle2,
  Clock,
  DoorOpen,
  ExternalLink,
  Languages,
  LifeBuoy,
  LogOut,
  Megaphone,
  MessageSquarePlus,
  Mic,
  ShieldCheck,
  Smartphone,
  Users,
  Volume2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { DemoBanner, DemoPill } from "@/components/shared/demo";
import { LanguageButtons } from "@/components/shared/language";
import { LogoMark } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { GITHUB_ISSUES_URL } from "@/lib/issues/types";

export default function LandingPage() {
  const { t } = useApp();

  const pillars = [
    { title: t("landing.pillar1Title"), body: t("landing.pillar1Body"), icon: Users, tone: "bg-brand-50 text-brand-600" },
    { title: t("landing.pillar2Title"), body: t("landing.pillar2Body"), icon: Smartphone, tone: "bg-violet-50 text-violet" },
    { title: t("landing.pillar3Title"), body: t("landing.pillar3Body"), icon: BarChart3, tone: "bg-success-50 text-success-700" },
    { title: t("landing.pillar4Title"), body: t("landing.pillar4Body"), icon: Mic, tone: "bg-warning-50 text-warning" },
  ];

  const roles = [
    { title: t("landing.roleOwner"), body: t("landing.roleOwnerBody"), icon: Building2, tone: "bg-brand-50 text-brand-600" },
    { title: t("landing.roleWarden"), body: t("landing.roleWardenBody"), icon: ShieldCheck, tone: "bg-success-50 text-success-700" },
    { title: t("landing.roleStudent"), body: t("landing.roleStudentBody"), icon: Smartphone, tone: "bg-violet-50 text-violet" },
  ];

  return (
    <div className="min-h-dvh bg-background">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        {t("app.skipToContent")}
      </a>

      <header className="sticky top-0 z-30 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-2 px-3 sm:px-6">
          <Link href="/" className="focus-ring inline-flex items-center gap-2.5 rounded-xl" aria-label="HOSTELOS">
            <LogoMark className="size-9 rounded-xl" iconClassName="size-5" />
            <span className="text-lg font-bold tracking-tight text-foreground">
              HOSTEL<span className="text-brand">OS</span>
            </span>
          </Link>
          <div className="flex items-center gap-2">
            <DemoPill className="hidden sm:inline-flex" />
            <Button asChild variant="primary" size="md">
              <Link href="/login" data-testid="header-login-link">
                {t("common.signIn")}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </div>
        </div>
      </header>

      <main id="main">
        {/* Hero */}
        <section className="relative overflow-hidden">
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-brand-50 via-transparent to-violet-50" aria-hidden="true" />
          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:py-20">
            <div className="min-w-0">
              <span className="inline-flex items-center gap-2 rounded-full border border-brand/20 bg-surface px-3 py-1.5 text-xs font-semibold text-brand-600 shadow-sm">
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                {t("landing.badge")}
              </span>
              <h1
                data-testid="landing-title"
                className="mt-5 text-3xl font-bold leading-[1.12] tracking-tight text-foreground sm:text-5xl"
              >
                {t("landing.headline")}
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{t("landing.sub")}</p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Button asChild variant="primary" size="xl">
                  <Link href="/login" data-testid="landing-login-link">
                    {t("landing.ctaLogin")}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="xl">
                  <a href="#how">{t("landing.ctaExplore")}</a>
                </Button>
              </div>

              <div className="mt-7">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                  <Languages className="size-4" aria-hidden="true" />
                  {t("landing.languageHint")}
                </p>
                <LanguageButtons size="lg" testIdPrefix="lang" />
              </div>
            </div>

            {/* Illustration: warden easy mode preview */}
            <div className="relative mx-auto w-full max-w-md">
              <div className="rounded-3xl border border-border bg-surface p-4 shadow-pop sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <LogoMark className="size-8 rounded-xl" iconClassName="size-4" />
                    <span className="text-sm font-bold text-foreground">HOSTELOS</span>
                  </div>
                  <DemoPill />
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3" aria-hidden="true">
                  {[
                    { label: t("warden.home.tileGoingOut"), icon: DoorOpen, tone: "bg-brand-50 text-brand-600 border-brand/20" },
                    { label: t("warden.home.tileComingBack"), icon: LogOut, tone: "bg-success-50 text-success-700 border-success/25" },
                    { label: t("warden.home.tileOutside"), icon: Clock, tone: "bg-warning-50 text-warning border-warning/25" },
                    { label: t("warden.home.tileAssistant"), icon: Volume2, tone: "bg-violet-50 text-violet border-violet/25" },
                  ].map((tile) => (
                    <div key={tile.label} className={`flex min-h-28 flex-col justify-between rounded-2xl border-2 p-3 ${tile.tone}`}>
                      <tile.icon className="size-7" />
                      <span className="text-sm font-bold leading-tight">{tile.label}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2.5 text-xs font-medium text-muted-foreground">
                  <CheckCircle2 className="size-4 shrink-0 text-success" aria-hidden="true" />
                  <span>{t("voice.confirmNote")}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Demo honesty */}
        <section className="mx-auto w-full max-w-6xl px-4 sm:px-6" aria-labelledby="demo-heading">
          <div className="rounded-3xl border border-warning/30 bg-surface p-5 shadow-card sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <h2 id="demo-heading" className="text-lg font-semibold text-foreground">
                  {t("landing.demoTitle")}
                </h2>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{t("landing.demoBody")}</p>
              </div>
              <DemoBanner className="w-full sm:w-auto sm:max-w-md" />
            </div>
          </div>
        </section>

        {/* Pillars */}
        <section id="how" className="mx-auto w-full max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6">
          <div className="grid gap-4 sm:grid-cols-2">
            {pillars.map((p) => (
              <Card key={p.title}>
                <CardContent className="flex items-start gap-4">
                  <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${p.tone}`} aria-hidden="true">
                    <p.icon className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-base font-semibold text-foreground">{p.title}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{p.body}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <h2 className="mt-14 text-2xl font-semibold tracking-tight text-foreground">{t("landing.rolesTitle")}</h2>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {roles.map((role) => (
              <Card key={role.title} className="flex flex-col">
                <CardContent className="flex flex-1 flex-col">
                  <span className={`flex size-11 items-center justify-center rounded-2xl ${role.tone}`} aria-hidden="true">
                    <role.icon className="size-5" />
                  </span>
                  <h3 className="mt-3 text-lg font-semibold text-foreground">{role.title}</h3>
                  <p className="mt-1 flex-1 text-sm leading-relaxed text-muted-foreground">{role.body}</p>
                  <div className="mt-4 flex items-center gap-2 text-sm font-semibold text-brand">
                    <LifeBuoy className="size-4" aria-hidden="true" />
                    <Link href="/login" className="focus-ring rounded-md hover:underline">
                      {t("landing.ctaLogin")}
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:px-6">
          <p>{t("landing.footer")}</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              href="/report"
              data-testid="footer-report-link"
              className="focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold text-brand hover:underline"
            >
              <Bug className="size-4" aria-hidden="true" />
              {t("issues.footerReport")}
            </Link>
            <Link
              href="/feedback"
              data-testid="footer-feedback-link"
              className="focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold text-brand hover:underline"
            >
              <MessageSquarePlus className="size-4" aria-hidden="true" />
              {t("issues.feedbackLink")}
            </Link>
            <Link
              href="/updates"
              data-testid="footer-updates-link"
              className="focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold text-brand hover:underline"
            >
              <Megaphone className="size-4" aria-hidden="true" />
              {t("issues.updatesLink")}
            </Link>
            <a
              href={GITHUB_ISSUES_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="footer-github-link"
              className="focus-ring inline-flex items-center gap-1.5 rounded-md font-semibold text-brand hover:underline"
            >
              {t("issues.footerGithub")}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            <p className="font-semibold uppercase tracking-wide text-warning">{t("app.demoPill")}</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
