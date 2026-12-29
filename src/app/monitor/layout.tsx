"use client";

import type { ReactNode } from "react";
import { MonitorShell, RoleGuard } from "@/components/shared/shell";

export default function MonitorLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard role="monitor">
      <MonitorShell>{children}</MonitorShell>
    </RoleGuard>
  );
}
