"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { useApp } from "@/components/providers";
import { notificationsForProfile, unreadNotificationCount } from "@/lib/data/queries";
import { formatSmartDateTime } from "@/lib/domain/time";
import { cn } from "@/lib/utils";

export function NotificationBell({ className }: { className?: string }) {
  const { db, profile, t, perform, lang } = useApp();
  const router = useRouter();
  if (!db || !profile) return null;
  const list = notificationsForProfile(db, profile.id);
  const unread = unreadNotificationCount(db, profile.id);
  const tz = db.institution.timezone;
  const viewAll =
    profile.role === "student" ? "/student/notifications" : profile.role === "warden" ? "/warden/notifications" : null;
  const now = new Date();
  // Match the visible badge text (e.g. "9+") in the accessible name so
  // WCAG 2.5.3 Label in Name is satisfied.
  const unreadBadge = unread > 9 ? "9+" : String(unread);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          data-testid="notification-bell"
          className={cn(
            "focus-ring relative inline-flex h-10 w-10 items-center justify-center rounded-full border border-border bg-surface text-foreground shadow-sm transition-colors hover:bg-surface-2",
            className,
          )}
        >
          <Bell className="size-[18px]" aria-hidden="true" />
          <span className="sr-only">
            {t("common.notifications")}
            {unread ? ` (${unreadBadge})` : ""}
          </span>
          {unread > 0 ? (
            <span
              data-testid="unread-count"
              aria-hidden="true"
              className="tabular absolute -right-0.5 -top-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-5 text-white"
            >
              {unreadBadge}
            </span>
          ) : null}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-[110] w-[min(22rem,calc(100vw-1.5rem))] rounded-2xl border border-border bg-surface p-1.5 shadow-pop anim-scale-in"
        >
          <div className="flex items-center justify-between gap-2 px-2.5 py-2">
            <DropdownMenu.Label className="text-sm font-semibold text-foreground">
              {t("common.notifications")}
            </DropdownMenu.Label>
            {unread > 0 ? (
              <button
                type="button"
                data-testid="bell-mark-all"
                onClick={() => perform({ type: "notification.markAllRead" }, { silent: true })}
                className="focus-ring inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-brand hover:bg-brand-50"
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                {t("warden.notifications.markAll")}
              </button>
            ) : null}
          </div>
          <div className="max-h-80 overflow-y-auto">
            {list.length === 0 ? (
              <p className="px-3 py-4 text-sm text-muted-foreground">{t("warden.notifications.empty")}</p>
            ) : (
              list.slice(0, 8).map((n) => (
                <DropdownMenu.Item
                  key={n.id}
                  data-testid="bell-item"
                  onSelect={() => {
                    if (!n.readAt) perform({ type: "notification.markRead", notificationId: n.id }, { silent: true });
                    if (n.link) router.push(n.link);
                  }}
                  className={cn(
                    "flex cursor-pointer flex-col gap-0.5 rounded-xl px-2.5 py-2 outline-none data-[highlighted]:bg-surface-2",
                    !n.readAt && "bg-brand-50/60",
                  )}
                >
                  <span className="flex items-start gap-2 text-sm font-semibold leading-snug text-foreground">
                    {!n.readAt ? <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" aria-hidden="true" /> : null}
                    <span className="min-w-0">{n.title}</span>
                  </span>
                  <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{n.body}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {formatSmartDateTime(n.createdAt, now, tz, lang)}
                  </span>
                </DropdownMenu.Item>
              ))
            )}
          </div>
          {viewAll ? (
            <>
              <DropdownMenu.Separator className="my-1 h-px bg-border" />
              <DropdownMenu.Item
                onSelect={() => router.push(viewAll)}
                className="cursor-pointer rounded-xl px-3 py-2 text-sm font-semibold text-brand outline-none data-[highlighted]:bg-surface-2"
              >
                {t("common.viewAll")}
              </DropdownMenu.Item>
            </>
          ) : null}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
