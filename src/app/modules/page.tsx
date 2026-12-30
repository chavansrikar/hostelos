"use client";

import Link from "next/link";
import { ArrowRight, Building2, Lock, Printer, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { useApp } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Alert, PageHeader } from "@/components/ui/misc";
import { isManagerRole } from "@/lib/ui-helpers";

interface ModuleCard {
  id: "canteen" | "print" | "management";
  href: string;
  icon: LucideIcon;
  iconClass: string;
  title: string;
  description: string;
}

export default function ModulesHubPage() {
  const { db, profile, t } = useApp();
  if (!db || !profile) return null;
  const manager = isManagerRole(profile.role);

  const cards: ModuleCard[] = [
    {
      id: "canteen",
      href: "/modules/canteen",
      icon: UtensilsCrossed,
      iconClass: "bg-brand-50 text-brand-600",
      title: t("modules.card.canteen"),
      description: t("modules.card.canteenDesc"),
    },
    {
      id: "print",
      href: "/modules/print",
      icon: Printer,
      iconClass: "bg-info-50 text-info",
      title: t("modules.card.print"),
      description: t("modules.card.printDesc"),
    },
    {
      id: "management",
      href: "/modules/management",
      icon: Building2,
      iconClass: "bg-success-50 text-success-700",
      title: t("modules.card.management"),
      description: t("modules.card.managementDesc"),
    },
  ];

  return (
    <div className="space-y-5" data-testid="modules-page">
      <PageHeader
        title={t("modules.title")}
        description={t("modules.subtitle")}
        actions={<Badge tone="brand">{t("modules.eyebrow")}</Badge>}
      />

      {!manager ? (
        <Alert tone="info" data-testid="modules-member-note">
          {t("modules.memberNote")}
        </Alert>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          if (card.id === "management" && !manager) {
            return (
              <div
                key={card.id}
                data-testid={`module-card-${card.id}`}
                data-locked="true"
                className="flex min-w-0 flex-col rounded-2xl border border-dashed border-border-strong bg-surface-2/60 p-5"
              >
                <span
                  className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-surface text-muted-foreground ring-1 ring-border"
                  aria-hidden="true"
                >
                  <Lock className="size-6" />
                </span>
                <h2 className="mt-4 font-display text-lg font-semibold leading-snug tracking-tight text-foreground">
                  {card.title}
                </h2>
                <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{card.description}</p>
                <span className="mt-4">
                  <Badge tone="neutral">
                    <Lock className="size-3.5" aria-hidden="true" />
                    {t("modules.locked")}
                  </Badge>
                </span>
              </div>
            );
          }
          return (
            <Link
              key={card.id}
              href={card.href}
              data-testid={`module-card-${card.id}`}
              className="focus-ring group flex min-w-0 flex-col rounded-2xl border border-border bg-surface p-5 shadow-card transition-all duration-200 hover:border-brand/40 hover:shadow-pop"
            >
              <span
                className={`flex size-12 shrink-0 items-center justify-center rounded-2xl ${card.iconClass}`}
                aria-hidden="true"
              >
                <Icon className="size-6" />
              </span>
              <h2 className="mt-4 font-display text-lg font-semibold leading-snug tracking-tight text-foreground">
                {card.title}
              </h2>
              <p className="mt-1.5 flex-1 text-sm leading-relaxed text-muted-foreground">{card.description}</p>
              <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand">
                {t("modules.open")}
                <ArrowRight
                  className="size-4 transition-transform duration-150 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
