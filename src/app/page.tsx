"use client";

import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Bug,
  Building2,
  CalendarClock,
  CheckCircle2,
  Clock,
  DoorOpen,
  ExternalLink,
  FlaskConical,
  GraduationCap,
  Languages,
  LogOut,
  Mail,
  MapPin,
  Megaphone,
  MessageSquarePlus,
  Mic,
  Phone,
  ShieldCheck,
  Smartphone,
  Users,
  Volume2,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { ACE_OFFICIAL_SITE, AceCampusFooter, AceNoticeStrip } from "@/components/shared/ace-campus";
import { DemoBanner, DemoPill } from "@/components/shared/demo";
import { LanguageButtons } from "@/components/shared/language";
import { Logo, LogoMark } from "@/components/shared/logo";
import { InstallAppButton } from "@/components/shared/pwa";
import { ThemeToggle } from "@/components/shared/theme";
import { Button } from "@/components/ui/button";
import { GITHUB_ISSUES_URL } from "@/lib/issues/types";

export default function LandingPage() {
  const { t } = useApp();

  const pillars = [
    {
      title: t("landing.pillar1Title"),
      body: t("landing.pillar1Body"),
      icon: Users,
      iconClass: "bg-brand-50 text-brand",
    },
    {
      title: t("landing.pillar2Title"),
      body: t("landing.pillar2Body"),
      icon: Smartphone,
      iconClass: "bg-warning-50 text-warning",
    },
    {
      title: t("landing.pillar3Title"),
      body: t("landing.pillar3Body"),
      icon: BarChart3,
      iconClass: "bg-success-50 text-success",
    },
    {
      title: t("landing.pillar4Title"),
      body: t("landing.pillar4Body"),
      icon: Mic,
      iconClass: "bg-info-50 text-info",
    },
  ];

  const roles = [
    {
      title: t("landing.roleOwner"),
      body: t("landing.roleOwnerBody"),
      icon: Building2,
      iconClass: "bg-brand-50 text-brand",
    },
    {
      title: t("landing.roleWarden"),
      body: t("landing.roleWardenBody"),
      icon: ShieldCheck,
      iconClass: "bg-success-50 text-success",
    },
    {
      title: t("landing.roleStudent"),
      body: t("landing.roleStudentBody"),
      icon: Smartphone,
      iconClass: "bg-warning-50 text-warning",
    },
  ];

  const previewTiles = [
    {
      label: t("warden.home.tileGoingOut"),
      icon: DoorOpen,
      iconClass: "bg-brand-50 text-brand",
    },
    {
      label: t("warden.home.tileComingBack"),
      icon: LogOut,
      iconClass: "bg-success-50 text-success",
    },
    {
      label: t("warden.home.tileOutside"),
      icon: Clock,
      iconClass: "bg-info-50 text-info",
    },
    {
      label: t("warden.home.tileAssistant"),
      icon: Volume2,
      iconClass: "bg-violet-50 text-violet",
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

      <AceNoticeStrip />

      <header className="sticky top-0 z-40 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-2 px-3 sm:px-6">
          <Link href="/" className="focus-ring inline-flex shrink-0 items-center rounded-xl" aria-label="HOSTELOS">
            <span className="sm:hidden">
              <LogoMark />
            </span>
            <span className="hidden sm:inline-flex">
              <Logo />
            </span>
          </Link>

          <nav aria-label="HOSTELOS" className="hidden items-center gap-6 text-sm font-medium lg:flex">
            <a href="#how" className="focus-ring rounded-md text-muted-foreground hover:text-foreground">
              {t("landing.platformEyebrow")}
            </a>
            <a href="#roles" className="focus-ring rounded-md text-muted-foreground hover:text-foreground">
              {t("landing.rolesEyebrow")}
            </a>
            <Link href="/updates" className="focus-ring rounded-md text-muted-foreground hover:text-foreground">
              {t("issues.updatesLink")}
            </Link>
            <Link href="/feedback" className="focus-ring rounded-md text-muted-foreground hover:text-foreground">
              {t("issues.feedbackLink")}
            </Link>
            <a href="#campus" className="focus-ring rounded-md text-muted-foreground hover:text-foreground">
              {t("nav.campus")}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <DemoPill className="hidden md:inline-flex" />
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
          <div className="relative mx-auto grid w-full max-w-7xl items-center gap-10 px-4 py-10 sm:px-6 sm:py-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:py-20">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  data-testid="ace-campus-chip"
                  className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-600"
                >
                  <GraduationCap className="size-3.5 shrink-0" aria-hidden="true" />
                  {t("ace.heroChip")}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                  <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
                  {t("landing.badge")}
                </span>
              </div>

              <h1
                data-testid="landing-title"
                className="mt-5 text-balance font-display text-3xl font-semibold leading-[1.12] tracking-tight text-foreground sm:text-4xl lg:text-5xl"
              >
                {t("landing.headline")}
              </h1>
              <p className="mt-4 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                {t("landing.sub")}
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                <Button asChild variant="primary" size="xl" className="w-full sm:w-auto">
                  <Link href="/login" data-testid="landing-login-link">
                    {t("landing.ctaLogin")}
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </Button>
                <Button asChild variant="secondary" size="xl" className="w-full sm:w-auto">
                  <a href="#how">{t("landing.ctaExplore")}</a>
                </Button>
                <InstallAppButton size="xl" className="w-full sm:w-auto" buttonClassName="w-full sm:w-auto" />
              </div>

              <div className="mt-7">
                <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
                  <Languages className="size-4 shrink-0" aria-hidden="true" />
                  {t("landing.languageHint")}
                </p>
                <LanguageButtons size="lg" testIdPrefix="lang" tone="light" className="flex-wrap" />
              </div>
            </div>

            {/* Warden Easy Mode preview */}
            <div className="mx-auto w-full max-w-[440px]">
              <div className="rounded-3xl border border-border bg-surface p-4 shadow-card sm:p-5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <Logo size="sm" />
                    <span className="truncate text-sm font-semibold text-muted-foreground">
                      {t("landing.easyMode")}
                    </span>
                  </div>
                  <DemoPill className="hidden shrink-0 sm:inline-flex" />
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3" aria-hidden="true">
                  {previewTiles.map((tile) => (
                    <div
                      key={tile.label}
                      className="flex min-h-24 flex-col justify-between gap-3 rounded-2xl border border-border bg-surface-2/50 p-3.5"
                    >
                      <span
                        className={`flex size-10 items-center justify-center rounded-xl ${tile.iconClass}`}
                      >
                        <tile.icon className="size-5" />
                      </span>
                      <span className="text-sm font-semibold leading-tight text-foreground">{tile.label}</span>
                    </div>
                  ))}
                </div>

                <div
                  className="mt-3 flex items-center gap-2.5 rounded-2xl border border-border bg-surface-2/40 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground"
                  aria-hidden="true"
                >
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                  <span>{t("voice.confirmNote")}</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Demo honesty */}
        <section className="relative mx-auto w-full max-w-7xl px-4 sm:px-6" aria-labelledby="demo-heading">
          <div className="flex flex-col gap-4 rounded-3xl border border-border bg-surface p-5 shadow-card sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-50 text-warning"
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

        {/* How it works + roles */}
        <section id="how" className="relative mx-auto w-full max-w-7xl scroll-mt-24 px-4 py-14 sm:px-6 lg:py-20">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-brand">{t("landing.platformEyebrow")}</p>
            <h2 className="mt-1.5 max-w-2xl text-balance font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {t("landing.platformTitle")}
            </h2>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-2">
            {pillars.map((pillar) => (
              <article
                key={pillar.title}
                className="rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6"
              >
                <span
                  className={`flex size-11 items-center justify-center rounded-xl ${pillar.iconClass}`}
                  aria-hidden="true"
                >
                  <pillar.icon className="size-5" />
                </span>
                <h3 className="mt-4 font-display text-lg font-semibold leading-snug text-foreground sm:text-xl">
                  {pillar.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-[15px]">{pillar.body}</p>
              </article>
            ))}
          </div>

          {/* Roles */}
          <div id="roles" className="scroll-mt-24">
            <div className="mt-14 min-w-0 sm:mt-16">
              <p className="text-sm font-semibold text-brand">{t("landing.rolesEyebrow")}</p>
              <h2 className="mt-1.5 text-balance font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
                {t("landing.rolesTitle")}
              </h2>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {roles.map((role) => (
                <article
                  key={role.title}
                  className="flex flex-col rounded-2xl border border-border bg-surface p-5 shadow-card sm:p-6"
                >
                  <span
                    className={`flex size-11 items-center justify-center rounded-xl ${role.iconClass}`}
                    aria-hidden="true"
                  >
                    <role.icon className="size-5" />
                  </span>
                  <h3 className="mt-4 font-display text-lg font-semibold leading-snug text-foreground sm:text-xl">
                    {role.title}
                  </h3>
                  <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{role.body}</p>
                  <div className="mt-5 border-t border-border pt-4">
                    <Link
                      href="/login"
                      className="focus-ring inline-flex items-center gap-1.5 rounded-md text-sm font-semibold text-brand hover:underline"
                    >
                      {t("landing.ctaLogin")}
                      <ArrowRight className="size-4" aria-hidden="true" />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        {/* ACE campus details */}
        <section
          id="campus"
          className="relative mx-auto w-full max-w-7xl scroll-mt-24 px-4 pb-14 sm:px-6 lg:pb-20"
          aria-labelledby="campus-heading"
        >
          <div className="overflow-hidden rounded-3xl border border-border bg-surface shadow-card" data-testid="ace-campus-section">
            <div className="grid gap-0 lg:grid-cols-[1.05fr_0.95fr]">
              <div className="bg-[#0a47a9] p-6 text-white sm:p-8">
                <p className="text-sm font-semibold text-[#ffd27a]">{t("ace.campusEyebrow")}</p>
                <h2
                  id="campus-heading"
                  className="mt-2 text-balance font-display text-2xl font-semibold leading-tight tracking-tight sm:text-3xl"
                >
                  {t("ace.campusTitle")}
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/90 sm:text-[15px]">
                  {t("ace.campusIntro")}
                </p>
                <dl className="mt-5 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-white/20 bg-white/10 p-4">
                    <dt className="text-xs font-semibold text-[#ffd27a]">{t("ace.establishedLabel")}</dt>
                    <dd className="mt-1 text-sm font-semibold text-white">{t("ace.established")}</dd>
                  </div>
                  <div className="rounded-xl border border-white/20 bg-white/10 p-4">
                    <dt className="text-xs font-semibold text-[#ffd27a]">{t("ace.campusSizeLabel")}</dt>
                    <dd className="mt-1 text-sm font-semibold text-white">{t("ace.campusSize")}</dd>
                  </div>
                </dl>
                <a
                  href={ACE_OFFICIAL_SITE}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="ace-official-link"
                  className="focus-ring mt-5 inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-white underline decoration-white/50 underline-offset-4 hover:decoration-white"
                >
                  {t("ace.officialSite")}
                  <ExternalLink className="size-3.5" aria-hidden="true" />
                </a>
              </div>
              <div className="grid content-start gap-3 p-6 sm:p-8">
                {[
                  { icon: MapPin, label: t("ace.addressLabel"), value: t("ace.address") },
                  { icon: Mail, label: t("ace.contactLabel"), value: t("ace.contact") },
                  { icon: CalendarClock, label: t("ace.hoursLabel"), value: t("ace.hours") },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="flex items-start gap-3.5 rounded-xl border border-border bg-surface-2/50 p-4"
                  >
                    <span
                      className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand"
                      aria-hidden="true"
                    >
                      <item.icon className="size-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-muted-foreground">{item.label}</p>
                      <p className="mt-0.5 break-words text-sm font-semibold leading-relaxed text-foreground">
                        {item.value}
                      </p>
                    </div>
                  </div>
                ))}
                <p className="flex items-start gap-2 rounded-xl border border-[#e09900]/50 bg-[#fff5df] p-4 text-xs font-medium leading-relaxed text-[#5c3a00]">
                  <Phone className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {t("ace.notice")}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* CTA band */}
        <section className="relative px-4 pb-14 sm:px-6 lg:pb-20" aria-labelledby="cta-band-heading">
          <div className="mx-auto max-w-7xl rounded-3xl border border-border bg-surface p-6 text-center shadow-card sm:p-10">
            <h2
              id="cta-band-heading"
              className="text-balance font-display text-2xl font-semibold tracking-tight text-foreground sm:text-3xl"
            >
              {t("landing.ctaBandTitle")}
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t("landing.ctaBandBody")}
            </p>
            <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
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
        </section>
      </main>

      <AceCampusFooter>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 text-sm">
          <Link
            href="/report"
            data-testid="footer-report-link"
            className="focus-ring inline-flex items-center gap-1.5 rounded-md font-medium text-white underline decoration-white/40 underline-offset-2 hover:decoration-white"
          >
            <Bug className="size-4" aria-hidden="true" />
            {t("issues.footerReport")}
          </Link>
          <Link
            href="/feedback"
            data-testid="footer-feedback-link"
            className="focus-ring inline-flex items-center gap-1.5 rounded-md font-medium text-white underline decoration-white/40 underline-offset-2 hover:decoration-white"
          >
            <MessageSquarePlus className="size-4" aria-hidden="true" />
            {t("issues.feedbackLink")}
          </Link>
          <Link
            href="/updates"
            data-testid="footer-updates-link"
            className="focus-ring inline-flex items-center gap-1.5 rounded-md font-medium text-white underline decoration-white/40 underline-offset-2 hover:decoration-white"
          >
            <Megaphone className="size-4" aria-hidden="true" />
            {t("issues.updatesLink")}
          </Link>
          <a
            href={GITHUB_ISSUES_URL}
            target="_blank"
            rel="noopener noreferrer"
            data-testid="footer-github-link"
            className="focus-ring inline-flex items-center gap-1.5 rounded-md font-medium text-white underline decoration-white/40 underline-offset-2 hover:decoration-white"
          >
            {t("issues.footerGithub")}
            <ExternalLink className="size-3.5" aria-hidden="true" />
          </a>
          <span className="text-xs font-semibold text-[#ffd27a]">{t("app.demoPill")}</span>
        </div>
      </AceCampusFooter>
    </div>
  );
}
