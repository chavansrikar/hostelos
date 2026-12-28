"use client";

import { useApp } from "@/components/providers";
import { AdvancedGate } from "@/components/shared/redirect";
import { NotificationsList } from "@/components/shared/notifications-list";
import { PageHeader } from "@/components/ui/misc";

export default function WardenNotificationsPage() {
  return (
    <AdvancedGate>
      <WardenNotificationsContent />
    </AdvancedGate>
  );
}

function WardenNotificationsContent() {
  const { t } = useApp();
  return (
    <div className="space-y-4" data-testid="warden-notifications-page">
      <PageHeader title={t("warden.notifications.title")} />
      <NotificationsList />
    </div>
  );
}
