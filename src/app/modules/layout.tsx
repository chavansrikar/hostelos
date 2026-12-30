"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/providers";
import {
  LoadingScreen,
} from "@/components/ui/misc";
import {
  ModulesMemberShell,
  MonitorShell,
  OwnerShell,
} from "@/components/shared/shell";

/**
 * Auth + role-aware shell for the unified campus modules (Canteen, Print/Xerox,
 * Management). UI routing is a UX guard only; domain commands and RLS/RPCs
 * enforce the real permissions.
 */
export default function ModulesLayout({ children }: { children: ReactNode }) {
  const { ready, state, profile, t } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!profile) router.replace("/login");
  }, [ready, profile, router]);

  if (!ready || state.syncing) return <LoadingScreen label={t("common.loading")} />;
  if (!profile) return <LoadingScreen label={t("common.loading")} />;
  if (profile.role === "super_admin") return <OwnerShell>{children}</OwnerShell>;
  if (profile.role === "monitor") return <MonitorShell>{children}</MonitorShell>;
  return <ModulesMemberShell>{children}</ModulesMemberShell>;
}
