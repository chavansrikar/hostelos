"use client";

import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { useApp } from "@/components/providers";
import { useNow } from "@/components/hooks";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { formatSmartDateTime } from "@/lib/domain/time";
import { notificationsForProfile, unreadNotificationCount } from "@/lib/data/queries";
import { cn } from "@/lib/utils";

/** Full notification list with mark-one / mark-all-read. Shared by warden and student alerts. */
export function NotificationsList({ markAllLabel }: { markAllLabel?: string }) {
  const { db, profile, t, perform, lang } = useApp();
  const router = useRouter();
  const now = useNow();
  if (!db || !profile) return null;
  const list = notificationsForProfile(db, profile.id);
  const unread = unreadNotificationCount(db, profile.id);
  const tz = db.institution.timezone;

  return (
    <div>
      {unread > 0 ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium text-muted-foreground" data-testid="notifications-unread">
            {t("warden.notifications.unread", { count: unread })}
          </p>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="notifications-mark-all"
            onClick={() => perform({ type: "notification.markAllRead" }, { silent: true })}
          >
            <CheckCheck aria-hidden="true" />
            {markAllLabel ?? t("warden.notifications.markAll")}
          </Button>
        </div>
      ) : null}
      {list.length === 0 ? (
        <EmptyState icon={Bell} title={t("warden.notifications.empty")} />
      ) : (
        <ul className="space-y-2" data-testid="notifications-list">
          {list.map((n) => {
            const content = (
              <>
                <span className="flex items-start gap-2">
                  {!n.readAt ? (
                    <span className="mt-1.5 size-2 shrink-0 rounded-full bg-brand" aria-hidden="true" />
                  ) : null}
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold leading-snug text-foreground sm:text-base">{n.title}</span>
                    <span className="mt-0.5 block text-sm leading-relaxed text-muted-foreground">{n.body}</span>
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {formatSmartDateTime(n.createdAt, now, tz, lang)}
                    </span>
                  </span>
                </span>
              </>
            );
            const className = cn(
              "block w-full rounded-2xl border px-4 py-3 text-left transition-colors",
              n.readAt
                ? "border-border bg-surface hover:bg-surface-2"
                : "border-brand/30 bg-brand-50/50 hover:bg-brand-50",
            );
            return (
              <li key={n.id} data-testid={`notification-item-${n.id}`} data-unread={!n.readAt || undefined}>
                {n.link ? (
                  <button
                    type="button"
                    className={cn(className, "focus-ring cursor-pointer")}
                    onClick={() => {
                      if (!n.readAt) perform({ type: "notification.markRead", notificationId: n.id }, { silent: true });
                      router.push(n.link!);
                    }}
                  >
                    {content}
                  </button>
                ) : (
                  <button
                    type="button"
                    className={cn(className, "focus-ring cursor-pointer")}
                    onClick={() => {
                      if (!n.readAt) perform({ type: "notification.markRead", notificationId: n.id }, { silent: true });
                    }}
                  >
                    {content}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
