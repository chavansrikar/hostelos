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
  FlaskConical,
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
import { Logo } from "@/components/shared/logo";
import { Button } from "@/components/ui/button";
import { GITHUB_ISSUES_URL } from "@/lib/issues/types";

export default function LandingPage() {
  const { t, prefs } = useApp();

  const pillars = [
    {
      title: t("landing.pillar1Title"),
      body: t("landing.pillar1Body"),
      icon: Users,
      tone: "from-indigo-500 to-blue-600",
    },
    {
      title: t("landing.pillar2Title"),
      body: t("landing.pillar2Body"),
      icon: Smartphone,
      tone: "from-violet-500 to-fuchsia-600",
    },
    {
      title: t("landing.pillar3Title"),
      body: t("landing.pillar3Body"),
      icon: BarChart3,
      tone: "from-emerald-500 to-teal-600",
    },
    {
      title: t("landing.pillar4Title"),
      body: t("landing.pillar4Body"),
      icon: Mic,
      tone: "from-amber-400 to-orange-500",
    },
  ];

  const roles = [
    {
      title: t("landing.roleOwner"),
      body: t("landing.roleOwnerBody"),
      icon: Building2,
      tone: "from-indigo-500 to-blue-600",
    },
    {
      title: t("landing.roleWarden"),
      body: t("landing.roleWardenBody"),
      icon: ShieldCheck,
      tone: "from-emerald-500 to-teal-600",
    },
    {
      title: t("landing.roleStudent"),
      body: t("landing.roleStudentBody"),
      icon: Smartphone,
      tone: "from-violet-500 to-fuchsia-600",
    },
  ];

  const previewTiles = [
    {
      label: t("warden.home.tileGoingOut"),
      icon: DoorOpen,
      card: "border-brand/25 bg-brand-50/70",
      iconTone: "from-indigo-500 to-blue-600",
    },
    {
      label: t("warden.home.tileComingBack"),
      icon: LogOut,
      card: "border-success/25 bg-success-50/70",
      iconTone: "from-emerald-500 to-teal-600",
    },
    {
      label: t("warden.home.tileOutside"),
      icon: Clock,
      card: "border-info/25 bg-info-50/70",
      iconTone: "from-cyan-500 to-sky-700",
    },
    {
      label: t("warden.home.tileAssistant"),
      icon: Volume2,
      card: "border-violet/25 bg-violet-50/70",
      iconTone: "from-violet-500 to-fuchsia-600",
    },
  ];

  return (
    <div className="hos-cosmos relative min-h-dvh overflow-x-hidden">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-xl focus:bg-foreground focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-background"
      >
        {t("app.skipToContent")}
      </a>

      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/70 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link href="/" className="focus-ring inline-flex shrink-0 items-center rounded-xl" aria-label="HOSTELOS">
            <Logo />
          </Link>

          <nav aria-label="HOSTELOS" className="hidden items-center gap-6 text-sm font-medium lg:flex">
            <a href="#how" className="hos-link focus-ring rounded-md">
              {t("landing.platformEyebrow")}
            </a>
            <a href="#roles" className="hos-link focus-ring rounded-md">
              {t("landing.rolesEyebrow")}
            </a>
            <Link href="/updates" className="hos-link focus-ring rounded-md">
              {t("issues.updatesLink")}
            </Link>
            <Link href="/feedback" className="hos-link focus-ring rounded-md">
              {t("issues.feedbackLink")}
            </Link>
          </nav>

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
        <section className="relative">
          <div className="pointer-events-none absolute inset-0 overflow-hidden hos-decor" aria-hidden="true">
            <div className="hos-orb hos-orb-indigo -left-32 -top-28 size-[26rem]" />
            <div className="hos-orb hos-orb-cyan -right-24 -top-24 size-[24rem]" />
            <div className="hos-orb hos-orb-violet left-[32%] bottom-[-12rem] size-[24rem]" />
            <div className="hos-grid-fade absolute inset-0 opacity-70" />
          </div>

          <div className="relative mx-auto grid w-full max-w-7xl items-center gap-14 px-4 py-14 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:py-24">
            <div className="min-w-0">
              <span className="hos-chip">
                <span className="hos-pulse-dot text-success" aria-hidden="true" />
                <ShieldCheck className="size-3.5" aria-hidden="true" />
                {t("landing.badge")}
              </span>

              <h1
                data-testid="landing-title"
                className="mt-6 text-balance font-display text-4xl font-semibold leading-[1.06] tracking-[-0.035em] sm:text-5xl lg:text-[3.5rem] xl:text-[4rem]"
              >
                <span className="hos-gradient-text">{t("landing.headline")}</span>
              </h1>
              <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {t("landing.sub")}
              </p>

              <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
                <Button asChild variant="primary" size="xl" className="w-full sm:w-auto">
                  <Link href="/login" data-testid="landing-login-link">
                    {t("landing.ctaLogin")}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="xl" className="w-full sm:w-auto">
                  <a href="#how">{t("landing.ctaExplore")}</a>
                </Button>
              </div>

              <div className="mt-8">
                <p className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <Languages className="size-4" aria-hidden="true" />
                  {t("landing.languageHint")}
                </p>
                <LanguageButtons
                  size="lg"
                  testIdPrefix="lang"
                  tone={prefs.highContrast ? "light" : "dark"}
                />
              </div>

              <ul className="mt-7 hidden flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-foreground sm:flex">
                {[t("landing.heroGeofence"), t("landing.heroAudit"), t("landing.heroLanguages")].map((item) => (
                  <li key={item} className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="size-3.5 text-success" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Warden Easy Mode preview */}
            <div className="relative mx-auto w-full max-w-[440px]">
              <div className="pointer-events-none absolute inset-0 hos-decor" aria-hidden="true">
                <div className="hos-orbit-ring anim-orbit -inset-6 sm:-inset-10" />
                <div className="hos-orbit-ring -inset-12 hidden opacity-60 sm:block" />
                <div className="hos-orb hos-orb-indigo left-1/2 top-1/2 size-72 -translate-x-1/2 -translate-y-1/2 opacity-40" />
              </div>

              <div className="hos-panel relative rounded-[2rem] p-4 sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Logo size="sm" />
                    <span className="hidden font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground sm:inline">
                      {t("landing.easyMode")}
                    </span>
                  </div>
                  <DemoPill />
                </div>

                <div
                  className="mt-4 flex items-center justify-between gap-2 rounded-2xl border border-border/70 bg-background/50 px-3.5 py-2.5"
                  aria-hidden="true"
                >
                  <span className="inline-flex items-center gap-2 font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-success">
                    <span className="hos-pulse-dot" />
                    {t("landing.gateNodeOnline")}
                  </span>
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground">
                    {t("landing.nodeCode")}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3" aria-hidden="true">
                  {previewTiles.map((tile) => (
                    <div
                      key={tile.label}
                      className={`flex min-h-28 flex-col justify-between gap-3 rounded-2xl border p-3.5 ${tile.card}`}
                    >
                      <span
                        className={`flex size-10 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm ${tile.iconTone}`}
                      >
                        <tile.icon className="size-5" />
                      </span>
                      <span className="text-sm font-bold leading-tight text-foreground">{tile.label}</span>
                    </div>
                  ))}
                </div>

                <div
                  className="mt-3 flex items-center gap-2.5 rounded-2xl border border-border/60 bg-background/50 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground"
                  aria-hidden="true"
                >
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                  <span>{t("voice.confirmNote")}</span>
                </div>
              </div>

              <div
                className="hos-panel anim-float-soft pointer-events-none absolute -right-3 top-24 hidden select-none items-center gap-2.5 rounded-2xl px-3 py-2 xl:flex"
                aria-hidden="true"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-info-50 text-info">
                  <ShieldCheck className="size-4" />
                </span>
                <span>
                  <span className="block font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {t("landing.geofence")}
                  </span>
                  <span className="block text-xs font-bold text-foreground">{t("landing.geofenceSub")}</span>
                </span>
              </div>

              <div
                className="hos-panel anim-float pointer-events-none absolute -bottom-5 -left-8 hidden select-none items-center gap-2.5 rounded-2xl px-3 py-2 xl:flex"
                aria-hidden="true"
              >
                <span className="flex size-8 items-center justify-center rounded-lg bg-violet-50 text-violet">
                  <CheckCircle2 className="size-4" />
                </span>
                <span>
                  <span className="block font-mono text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                    {t("landing.auditStream")}
                  </span>
                  <span className="block text-xs font-bold text-foreground">{t("landing.auditSub")}</span>
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Demo honesty */}
        <section className="relative mx-auto w-full max-w-7xl px-4 sm:px-6" aria-labelledby="demo-heading">
          <div className="hos-panel flex flex-col gap-4 rounded-3xl p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-warning/30 bg-warning-50 text-warning"
                aria-hidden="true"
              >
                <FlaskConical className="size-5" />
              </span>
              <div className="min-w-0">
                <h2 id="demo-heading" className="font-display text-lg font-semibold text-foreground">
                  {t("landing.demoTitle")}
                </h2>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{t("landing.demoBody")}</p>
              </div>
            </div>
            <DemoBanner className="w-full shrink-0 lg:max-w-md" />
          </div>
        </section>

        {/* Pillars */}
        <section id="how" className="relative mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-16 sm:px-6 lg:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="hos-eyebrow">01 // {t("landing.platformEyebrow")}</p>
              <h2 className="mt-3 max-w-2xl text-balance font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {t("landing.platformTitle")}
              </h2>
            </div>
            <p className="hidden font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground lg:block">
              {t("landing.nexusBrand")}
            </p>
          </div>

          <div className="mt-10 grid gap-4 md:grid-cols-2">
            {pillars.map((pillar, index) => (
              <article
                key={pillar.title}
                className="hos-panel hos-panel-glow group relative overflow-hidden rounded-3xl p-6 sm:p-7"
              >
                <span
                  className="pointer-events-none absolute right-6 top-6 font-mono text-[11px] font-semibold tracking-[0.2em] text-muted-foreground"
                  aria-hidden="true"
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span
                  className={`flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${pillar.tone}`}
                  aria-hidden="true"
                >
                  <pillar.icon className="size-6" />
                </span>
                <h3 className="mt-6 font-display text-xl font-semibold leading-snug text-foreground">
                  {pillar.title}
                </h3>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-[15px]">
                  {pillar.body}
                </p>
                <span
                  className="mt-6 block h-px w-20 bg-gradient-to-r from-brand to-transparent"
                  aria-hidden="true"
                />
              </article>
            ))}
          </div>

          {/* Roles */}
          <div id="roles" className="scroll-mt-24">
            <div className="mt-16 flex flex-wrap items-end justify-between gap-4 sm:mt-20">
              <div className="min-w-0">
                <p className="hos-eyebrow">02 // {t("landing.rolesEyebrow")}</p>
                <h2 className="mt-3 text-balance font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                  {t("landing.rolesTitle")}
                </h2>
              </div>
              <p className="hidden font-mono text-[10px] font-semibold uppercase tracking-[0.24em] text-muted-foreground lg:block">
                {t("landing.threeRoles")}
              </p>
            </div>

            <div className="mt-10 grid gap-4 md:grid-cols-3">
              {roles.map((role, index) => (
                <article
                  key={role.title}
                  className="hos-panel hos-panel-glow flex flex-col rounded-3xl p-6 sm:p-7"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span
                      className={`flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg ${role.tone}`}
                      aria-hidden="true"
                    >
                      <role.icon className="size-6" />
                    </span>
                    <span
                      className="font-mono text-[11px] font-semibold tracking-[0.2em] text-muted-foreground"
                      aria-hidden="true"
                    >
                      {String(index + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <h3 className="mt-6 font-display text-xl font-semibold leading-snug text-foreground">
                    {role.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{role.body}</p>
                  <div className="mt-6 flex items-center justify-between gap-3 border-t border-border/70 pt-4">
                    <Link
                      href="/login"
                      className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md text-sm font-semibold"
                    >
                      {t("landing.ctaLogin")}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                    <LifeBuoy className="size-4 text-muted-foreground" aria-hidden="true" />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* CTA band */}
        <section className="relative px-4 pb-16 sm:px-6 lg:pb-24" aria-labelledby="cta-band-heading">
          <div className="hos-panel relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] p-7 text-center sm:p-12">
            <div className="pointer-events-none absolute inset-0 hos-decor" aria-hidden="true">
              <div className="hos-orb hos-orb-indigo -left-16 top-[-8rem] size-72 opacity-50" />
              <div className="hos-orb hos-orb-cyan -right-12 bottom-[-10rem] size-72 opacity-45" />
              <div className="hos-grid-fade absolute inset-0 opacity-50" />
            </div>
            <div className="relative mx-auto max-w-2xl">
              <p className="hos-eyebrow">{t("landing.enterCta")}</p>
              <h2
                id="cta-band-heading"
                className="mt-3 text-balance font-display text-3xl font-semibold tracking-tight sm:text-4xl"
              >
                <span className="hos-gradient-text">{t("landing.ctaBandTitle")}</span>
              </h2>
              <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {t("landing.ctaBandBody")}
              </p>
              <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row">
                <Button asChild variant="primary" size="xl" className="w-full sm:w-auto">
                  <Link href="/login" data-testid="landing-cta-login">
                    {t("landing.ctaLogin")}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="xl" className="w-full sm:w-auto">
                  <Link href="/updates" data-testid="landing-cta-updates">
                    <Megaphone aria-hidden="true" />
                    {t("issues.whatsNew")}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="relative border-t border-border/60 bg-background/40">
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-8 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Logo size="sm" />
            <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">{t("landing.footer")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3 text-sm">
            <Link
              href="/report"
              data-testid="footer-report-link"
              className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md font-medium"
            >
              <Bug className="size-4" aria-hidden="true" />
              {t("issues.footerReport")}
            </Link>
            <Link
              href="/feedback"
              data-testid="footer-feedback-link"
              className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md font-medium"
            >
              <MessageSquarePlus className="size-4" aria-hidden="true" />
              {t("issues.feedbackLink")}
            </Link>
            <Link
              href="/updates"
              data-testid="footer-updates-link"
              className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md font-medium"
            >
              <Megaphone className="size-4" aria-hidden="true" />
              {t("issues.updatesLink")}
            </Link>
            <a
              href={GITHUB_ISSUES_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="footer-github-link"
              className="hos-link focus-ring inline-flex items-center gap-1.5 rounded-md font-medium"
            >
              {t("issues.footerGithub")}
              <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-warning">
              {t("app.demoPill")}
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
}
