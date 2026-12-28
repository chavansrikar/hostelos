"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers";
import { LoadingScreen } from "@/components/ui/misc";

export function Redirect({ to }: { to: string }) {
  const router = useRouter();
  const { t } = useApp();
  useEffect(() => {
    router.replace(to);
  }, [router, to]);
  return <LoadingScreen label={t("common.loading")} fullPage={false} />;
}

/** Advanced-mode warden pages redirect to Easy Mode home when Easy Mode is active. */
export function AdvancedGate({ children }: { children: ReactNode }) {
  const { prefs } = useApp();
  if (prefs.wardenMode !== "advanced") return <Redirect to="/warden" />;
  return <>{children}</>;
}

/** Easy-mode warden pages redirect to the Advanced overview when Advanced Mode is active. */
export function EasyGate({ children }: { children: ReactNode }) {
  const { prefs } = useApp();
  if (prefs.wardenMode !== "easy") return <Redirect to="/warden/overview" />;
  return <>{children}</>;
}
