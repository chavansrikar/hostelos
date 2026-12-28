"use client";

import type { ReactNode } from "react";
import { useApp } from "@/components/providers";
import { RoleGuard, WardenAdvancedShell, WardenEasyShell } from "@/components/shared/shell";

function WardenChrome({ children }: { children: ReactNode }) {
  const { prefs } = useApp();
  if (prefs.wardenMode === "easy") return <WardenEasyShell>{children}</WardenEasyShell>;
  return <WardenAdvancedShell>{children}</WardenAdvancedShell>;
}

export default function WardenLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard role="warden">
      <WardenChrome>{children}</WardenChrome>
    </RoleGuard>
  );
}
