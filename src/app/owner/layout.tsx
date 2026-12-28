"use client";

import type { ReactNode } from "react";
import { OwnerShell, RoleGuard } from "@/components/shared/shell";

export default function OwnerLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard role="super_admin">
      <OwnerShell>{children}</OwnerShell>
    </RoleGuard>
  );
}
