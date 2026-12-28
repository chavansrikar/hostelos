"use client";

import { Megaphone } from "lucide-react";
import { useApp } from "@/components/providers";
import { NotificationsList } from "@/components/shared/notifications-list";
import { PageHeader } from "@/components/ui/misc";
import { announcementsForProfile } from "@/lib/data/queries";

export default function StudentNotificationsPage() {
  const { db, profile, t } = useApp();
  if (!db || !profile) return null;
  const announcements = announcementsForProfile(db, profile.id);
  return (
    <div className="space-y-5" data-testid="student-alerts-page">
      <PageHeader title={t("student.alerts.title")} />
      <NotificationsList markAllLabel={t("student.alerts.markAll")} />

      <section aria-labelledby="student-notices-heading">
        <h2 id="student-notices-heading" className="mb-2 flex items-center gap-1.5 text-base font-semibold text-foreground">
          <Megaphone className="size-4 text-brand" aria-hidden="true" />
          {t("student.alerts.announcements")}
        </h2>
        {announcements.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-border bg-surface px-4 py-5 text-sm text-muted-foreground">
            {t("student.home.noAnnouncements")}
          </p>
        ) : (
          <ul className="space-y-2" data-testid="student-notices">
            {announcements.map((a) => (
              <li key={a.id} className="rounded-2xl border border-border bg-surface p-3.5">
                <p className="text-sm font-semibold text-foreground">{a.title}</p>
                <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{a.body}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
