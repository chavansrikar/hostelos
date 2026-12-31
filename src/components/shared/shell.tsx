"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Bug,
  Building2,
  CalendarCheck,
  ClipboardCheck,
  ClipboardList,
  DoorOpen,
  FileText,
  History,
  Home,
  LayoutDashboard,
  LayoutGrid,
  LifeBuoy,
  Megaphone,
  Menu,
  Plus,
  Printer,
  ReceiptText,
  ScrollText,
  Settings,
  ShieldAlert,
  ShieldCheck,
  UserRound,
  Users,
  UtensilsCrossed,
  Volume2,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { useApp } from "@/components/providers";
import { DemoPill } from "@/components/shared/demo";
import { LanguagePill } from "@/components/shared/language";
import { Logo, LogoMark } from "@/components/shared/logo";
import { NotificationBell } from "@/components/shared/notification-bell";
import { PreferencesDialogButton } from "@/components/shared/preferences";
import { ThemeToggle } from "@/components/shared/theme";
import { UserMenu } from "@/components/shared/user-menu";
import { LoadingScreen } from "@/components/ui/misc";
import { Modal } from "@/components/ui/dialog";
import { unreadNotificationCount } from "@/lib/data/queries";
import type { Role } from "@/lib/domain/types";
import { homeForRole } from "@/lib/ui-helpers";
import { cn } from "@/lib/utils";

/**
 * Background-save status for the Neon backend. Always present (data-pending
 * attribute) so E2E checks can wait for the command queue to flush; visually
 * it is a compact pill only while commands are pending and screen-reader-only
 * once saved.
 */
export function SyncIndicator({ className }: { className?: string }) {
  const { t, state } = useApp();
  const offline = state.online === false;
  const saving = state.pending > 0;
  return (
    <span
      data-testid="sync-state"
      data-pending={state.pending}
      data-online={state.online}
      role="status"
      aria-live="polite"
      title={offline ? t("common.offlineHint") : undefined}
      className={cn(
        offline
          ? "inline-flex shrink-0 items-center gap-1 rounded-full border border-danger/40 bg-danger/10 px-2 py-0.5 text-[11px] font-semibold text-danger"
          : saving
            ? "inline-flex shrink-0 items-center gap-1 rounded-full border border-warning/40 bg-warning-50 px-2 py-0.5 text-[11px] font-semibold text-warning"
            : "sr-only",
        className,
      )}
    >
      {offline ? t("common.offline") : saving ? t("common.saving") : t("common.saved")}
    </span>
  );
}

// ── Role guard ──────────────────────────────────────────────────────────────

/** Client-side UX guard; domain commands and RLS remain the real authority. */
export function RoleGuard({ role, children }: { role: Role; children: ReactNode }) {
  const { ready, state, profile, t } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!profile) router.replace("/login");
    else if (profile.role !== role) router.replace(homeForRole(profile.role));
  }, [ready, profile, role, router]);

  if (!ready || state.syncing) return <LoadingScreen label={t("common.loading")} />;
  if (!profile || profile.role !== role) return <LoadingScreen label={t("common.loading")} />;
  return <>{children}</>;
}

// ── Skip link ───────────────────────────────────────────────────────────────

export function SkipLink() {
  const { t } = useApp();
  return (
    <a
      href="#main"
      data-testid="skip-link"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[200] focus:rounded-xl focus:bg-brand focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-pop"
    >
      {t("app.skipToContent")}
    </a>
  );
}

// ── Sidebar layout (Owner console, Warden Advanced) ─────────────────────────

export interface NavItem {
  href: string;
  key: string;
  icon: LucideIcon;
}

function isActive(pathname: string, href: string, home: string): boolean {
  // Exact match for role homes and the modules hub so nested routes (/modules/canteen…)
  // do not highlight the hub as well.
  if (href === home || href === "/modules") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

function SidebarNav({
  items,
  home,
  onNavigate,
}: {
  items: { href: string; label: string; icon: LucideIcon; testId: string }[];
  home: string;
  onNavigate?: () => void;
}) {
  const { t } = useApp();
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-0.5" aria-label={t("shell.navPrimary")}>
      {items.map((item) => {
        const active = isActive(pathname, item.href, home);
        const Icon = item.icon;
        return (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            data-testid={item.testId}
            data-active={active || undefined}
            className={cn(
              "hos-nav-item focus-ring flex min-h-11 items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors",
              active ? "bg-brand-50 text-brand-600" : "text-foreground/80 hover:bg-surface-2 hover:text-foreground",
            )}
          >
            <Icon className="size-[18px] shrink-0" aria-hidden="true" />
            <span className="min-w-0 truncate">{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SidebarLayout({
  nav,
  home,
  roleLabel,
  children,
  footerNote,
}: {
  nav: { href: string; key: string; icon: LucideIcon }[];
  home: string;
  roleLabel: string;
  children: ReactNode;
  footerNote?: string;
}) {
  const { t } = useApp();
  const [drawer, setDrawer] = useState(false);
  const pathname = usePathname();
  const items = nav.map((n) => ({
    href: n.href,
    icon: n.icon,
    label: t(n.key as Parameters<typeof t>[0]),
    testId: `nav-${n.key.split(".")[1] ?? n.key}`,
  }));
  const activeLabel = items.find((i) => isActive(pathname, i.href, home))?.label ?? roleLabel;

  return (
    <div className="min-h-dvh bg-background">
      <SkipLink />
      <aside className="hos-rail no-print fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r lg:flex">
        <div className="flex h-16 items-center border-b border-white/10 px-5">
          <Link href={home} className="focus-ring rounded-xl" aria-label="HOSTELOS">
            <Logo inverted />
          </Link>
        </div>
        <div className="flex items-center justify-between gap-2 px-5 pt-4">
          <p className="text-xs font-semibold text-[#c6ccd8]">{roleLabel}</p>
          <DemoPill />
        </div>
        <div className="hos-scroll flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav items={items} home={home} />
        </div>
        <div className="border-t border-white/10 px-5 py-3.5">
          <p className="mb-1 text-xs font-semibold text-[#ffd08a]">HOSTELOS · ACE Campus</p>
          <p className="text-[11px] leading-relaxed text-[#c6ccd8]">{footerNote ?? t("app.demoNotice")}</p>
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="no-print sticky top-0 z-30 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)]">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-6">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={() => setDrawer(true)}
                aria-label={t("common.openMenu")}
                data-testid="open-menu"
                className="focus-ring inline-flex size-11 items-center justify-center rounded-xl border border-border bg-surface text-foreground hover:bg-surface-2 lg:hidden"
              >
                <Menu className="size-5" aria-hidden="true" />
              </button>
              <Link href={home} className="focus-ring rounded-xl lg:hidden" aria-label="HOSTELOS">
                <LogoMark className="size-8 rounded-xl" iconClassName="size-5" />
              </Link>
              <p className="hidden truncate text-sm font-semibold text-muted-foreground lg:block">{activeLabel}</p>
            </div>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
              <SyncIndicator />
              <DemoPill className="lg:hidden" />
              <ThemeToggle />
              <span className="hidden md:inline-flex">
                <LanguagePill />
              </span>
              <span className="hidden md:inline-flex">
                <PreferencesDialogButton />
              </span>
              <NotificationBell />
              <UserMenu />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {children}
        </main>
      </div>

      <Modal
        open={drawer}
        onOpenChange={setDrawer}
        title={roleLabel}
        placement="right"
        testId="mobile-nav"
        closeLabel={t("common.closeMenu")}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <Logo size="sm" />
          <DemoPill />
        </div>
        <SidebarNav items={items} home={home} onNavigate={() => setDrawer(false)} />
        <div className="mt-5 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-2">
            <LanguagePill />
            <ThemeToggle />
            <PreferencesDialogButton />
          </div>
          <div className="mt-3">
            <UserMenu />
          </div>
        </div>
      </Modal>
    </div>
  );
}

const OWNER_NAV: NavItem[] = [
  { href: "/owner", key: "nav.overview", icon: LayoutDashboard },
  { href: "/modules", key: "nav.modules", icon: LayoutGrid },
  { href: "/modules/canteen", key: "nav.canteen", icon: UtensilsCrossed },
  { href: "/modules/print", key: "nav.print", icon: Printer },
  { href: "/modules/management", key: "nav.management", icon: Building2 },
  { href: "/owner/hostels", key: "nav.hostels", icon: Building2 },
  { href: "/owner/students", key: "nav.students", icon: Users },
  { href: "/owner/wardens", key: "nav.wardens", icon: ShieldCheck },
  { href: "/owner/movement", key: "nav.movement", icon: DoorOpen },
  { href: "/owner/emergencies", key: "nav.emergencies", icon: ShieldAlert },
  { href: "/owner/analytics", key: "nav.analytics", icon: BarChart3 },
  { href: "/owner/reports", key: "nav.reports", icon: FileText },
  { href: "/owner/corrections", key: "nav.corrections", icon: ClipboardCheck },
  { href: "/owner/audit", key: "nav.audit", icon: ScrollText },
  { href: "/owner/issues", key: "nav.issues", icon: Bug },
  { href: "/owner/updates", key: "nav.updates", icon: Megaphone },
  { href: "/owner/settings", key: "nav.settings", icon: Settings },
];

const WARDEN_ADV_NAV: NavItem[] = [
  { href: "/warden/overview", key: "nav.overview", icon: LayoutDashboard },
  { href: "/warden/requests", key: "nav.requests", icon: ClipboardList },
  { href: "/warden/emergencies", key: "nav.emergencies", icon: ShieldAlert },
  { href: "/warden/students", key: "nav.students", icon: Users },
  { href: "/warden/reports", key: "nav.reports", icon: FileText },
  { href: "/warden/notifications", key: "nav.notifications", icon: Bell },
  { href: "/warden/settings", key: "nav.settings", icon: Settings },
];

export function OwnerShell({ children }: { children: ReactNode }) {
  const { t } = useApp();
  return (
    <SidebarLayout nav={OWNER_NAV} home="/owner" roleLabel={t("app.owner")} footerNote={t("owner.interfaceNote")}>
      {children}
    </SidebarLayout>
  );
}

export function WardenAdvancedShell({ children }: { children: ReactNode }) {
  const { t } = useApp();
  return (
    <SidebarLayout nav={WARDEN_ADV_NAV} home="/warden/overview" roleLabel={t("app.wardenAdvanced")}>
      {children}
    </SidebarLayout>
  );
}

// ── Monitor (semi-admin) shell ──────────────────────────────────────────────

const MONITOR_NAV: NavItem[] = [
  { href: "/monitor", key: "nav.overview", icon: LayoutDashboard },
  { href: "/modules", key: "nav.modules", icon: LayoutGrid },
  { href: "/modules/canteen", key: "nav.canteen", icon: UtensilsCrossed },
  { href: "/modules/print", key: "nav.print", icon: Printer },
  { href: "/modules/management", key: "nav.management", icon: Building2 },
];

export function MonitorShell({ children }: { children: ReactNode }) {
  const { t } = useApp();
  return (
    <SidebarLayout
      nav={MONITOR_NAV}
      home="/monitor"
      roleLabel={t("role.monitor")}
      footerNote={t("monitor.noWrites")}
    >
      {children}
    </SidebarLayout>
  );
}

// ── Campus modules shell for warden / student members ───────────────────────

const MEMBER_MODULE_TABS: { href: string; key: string; icon: LucideIcon; testId: string }[] = [
  { href: "/modules", key: "nav.modules", icon: LayoutGrid, testId: "modules-tab-hub" },
  { href: "/modules/canteen", key: "nav.canteen", icon: UtensilsCrossed, testId: "modules-tab-canteen" },
  { href: "/modules/print", key: "nav.print", icon: Printer, testId: "modules-tab-print" },
];

export function ModulesMemberShell({ children }: { children: ReactNode }) {
  const { t, profile } = useApp();
  const pathname = usePathname();
  const home = homeForRole(profile?.role);
  return (
    <div className="min-h-dvh bg-background">
      <SkipLink />
      <header className="no-print sticky top-0 z-30 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-16 w-full max-w-4xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-5">
          <Link
            href={home}
            className="focus-ring hidden shrink-0 items-center rounded-xl sm:inline-flex"
            aria-label="HOSTELOS"
          >
            <span className="inline-flex">
              <Logo />
            </span>
          </Link>
          <div className="ms-auto flex min-w-0 flex-wrap items-center justify-end gap-1 sm:gap-2">
            <span className="hidden sm:inline-flex">
              <SyncIndicator />
            </span>
            <DemoPill />
            <ThemeToggle />
            <LanguagePill />
            <span className="hidden sm:inline-flex">
              <PreferencesDialogButton />
            </span>
            <UserMenu compact />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-4xl px-3 pb-10 pt-4 sm:px-5 sm:pt-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <Link
            href={home}
            data-testid="modules-back-home"
            className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-base font-semibold text-brand hover:bg-brand-50"
          >
            <span aria-hidden="true">←</span> {t("modules.backHome")}
          </Link>
        </div>
        <nav
          aria-label={t("nav.modules")}
          className="mb-5 flex flex-wrap gap-1.5 rounded-2xl border border-border bg-surface p-1.5 shadow-card"
        >
          {MEMBER_MODULE_TABS.map((tab) => {
            const active = pathname === tab.href;
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                data-testid={tab.testId}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "focus-ring inline-flex min-h-11 min-w-0 flex-1 basis-28 items-center justify-center gap-2 rounded-xl px-2.5 py-2 text-sm font-semibold transition-colors sm:px-3",
                  active ? "bg-brand text-white shadow-sm" : "text-foreground/80 hover:bg-surface-2 hover:text-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="min-w-0 truncate">{t(tab.key as Parameters<typeof t>[0])}</span>
              </Link>
            );
          })}
        </nav>
        {children}
      </main>
    </div>
  );
}

// ── Warden Easy Mode shell ──────────────────────────────────────────────────

export function WardenEasyShell({ children }: { children: ReactNode }) {
  const { t } = useApp();
  return (
    <div className="min-h-dvh bg-background">
      <SkipLink />
      <header className="no-print sticky top-0 z-30 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex min-h-16 w-full max-w-4xl flex-wrap items-center justify-between gap-2 px-3 py-2 sm:px-5">
          <Link href="/warden" className="focus-ring inline-flex items-center rounded-xl" aria-label={t("shell.wardenTitle")}>
            <span className="sm:hidden">
              <LogoMark className="size-9" iconClassName="size-6" />
            </span>
            <span className="hidden sm:inline-flex">
              <Logo />
            </span>
          </Link>
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5 sm:gap-2">
            <SyncIndicator />
            <DemoPill />
            <ThemeToggle />
            <LanguagePill />
            <span className="hidden sm:inline-flex">
              <PreferencesDialogButton />
            </span>
            <Link
              href="/warden/settings"
              aria-label={t("common.settings")}
              title={t("common.settings")}
              data-testid="warden-settings-link"
              className="focus-ring inline-flex size-10 items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-sm transition-colors hover:bg-surface-2"
            >
              <Settings className="size-[18px]" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-4xl px-3 py-5 sm:px-5 sm:py-7">
        {children}
      </main>
    </div>
  );
}

// ── Student mobile shell ────────────────────────────────────────────────────

export function StudentShell({ children }: { children: ReactNode }) {
  const { t, db, profile } = useApp();
  const pathname = usePathname();
  const unread = db && profile ? unreadNotificationCount(db, profile.id) : 0;
  const tabs = [
    { href: "/student", key: "student.nav.home", icon: Home, testId: "tab-home" },
    { href: "/student/history", key: "student.nav.history", icon: History, testId: "tab-history" },
    { href: "/student/new", key: "student.nav.request", icon: Plus, testId: "tab-request", center: true },
    { href: "/student/notifications", key: "student.nav.alerts", icon: Bell, testId: "tab-alerts", badge: unread },
    { href: "/student/profile", key: "student.nav.profile", icon: UserRound, testId: "tab-profile" },
  ];
  return (
    <div className="hos-student-backdrop min-h-dvh">
      <SkipLink />
      <div className="relative mx-auto flex min-h-dvh w-full max-w-[480px] flex-col bg-background sm:border-x sm:border-border">
        <header className="no-print sticky top-0 z-30 border-b border-border bg-surface/95 pt-[env(safe-area-inset-top)]">
          <div className="flex min-h-16 flex-wrap items-center justify-between gap-2 px-3 py-2">
            <Link href="/student" className="focus-ring inline-flex items-center rounded-xl" aria-label="HOSTELOS">
              <LogoMark className="sm:hidden" />
              <Logo className="hidden sm:inline-flex" />
            </Link>
            <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
              <SyncIndicator />
              <DemoPill />
              <ThemeToggle />
              <PreferencesDialogButton />
            </div>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="flex-1 px-4 pb-28 pt-4">
          {children}
        </main>
        <nav
          aria-label={t("shell.studentNav")}
          className="no-print fixed inset-x-0 bottom-0 z-40 mx-auto w-full max-w-[480px] border-t border-border bg-surface pb-[env(safe-area-inset-bottom)]"
        >
          <ul className="grid grid-cols-5 items-end">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const active = tab.href === "/student" ? pathname === "/student" : pathname === tab.href || pathname.startsWith(`${tab.href}/`);
              if (tab.center) {
                return (
                  <li key={tab.href} className="flex justify-center">
                    <Link
                      href={tab.href}
                      data-testid={tab.testId}
                      aria-current={active ? "page" : undefined}
                      className="focus-ring -mt-5 flex min-w-16 flex-col items-center gap-0.5 rounded-2xl pb-1.5"
                    >
                      <span className="hos-fab flex size-13 items-center justify-center rounded-full text-white transition-transform active:scale-95">
                        <Plus className="size-6" aria-hidden="true" />
                      </span>
                      <span className="text-[11px] font-semibold text-foreground">{t(tab.key as Parameters<typeof t>[0])}</span>
                    </Link>
                  </li>
                );
              }
              return (
                <li key={tab.href}>
                  <Link
                    href={tab.href}
                    data-testid={tab.testId}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "focus-ring relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition-colors",
                      active ? "text-brand" : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span className="relative">
                      <Icon className="size-5" aria-hidden="true" />
                      {tab.badge ? (
                        <span
                          data-testid="alerts-badge"
                          className="tabular absolute -right-2 -top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold leading-4 text-white"
                        >
                          {tab.badge > 9 ? "9+" : tab.badge}
                        </span>
                      ) : null}
                    </span>
                    <span>{t(tab.key as Parameters<typeof t>[0])}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </div>
  );
}

/** Small helper for warden easy subpage headers (back link + title). */
export function EasyPageHeader({
  title,
  subtitle,
  backHref = "/warden",
  actions,
}: {
  title: string;
  subtitle?: string;
  backHref?: string;
  actions?: ReactNode;
}) {
  const { t } = useApp();
  return (
    <div className="mb-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={backHref}
          className="focus-ring inline-flex min-h-11 items-center gap-1.5 rounded-xl px-2.5 text-base font-semibold text-brand hover:bg-brand-50"
          data-testid="easy-back"
        >
          <span aria-hidden="true">←</span> {t("common.back")}
        </Link>
        {actions}
      </div>
      <h1 className="mt-1 font-display text-2xl font-bold leading-tight tracking-tight text-foreground sm:text-3xl">{title}</h1>
      {subtitle ? <p className="mt-1.5 text-base leading-relaxed text-muted-foreground sm:text-lg">{subtitle}</p> : null}
    </div>
  );
}

/** Convenience icons re-exported for pages that want consistent iconography. */
export const PAGE_ICONS = {
  CalendarCheck,
  LifeBuoy,
  ReceiptText,
  Volume2,
  Wrench,
  Settings,
};
