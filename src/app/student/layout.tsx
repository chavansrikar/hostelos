"use client";

import type { ReactNode } from "react";
import { RoleGuard, StudentShell } from "@/components/shared/shell";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <RoleGuard role="student">
      <StudentShell>{children}</StudentShell>
    </RoleGuard>
  );
}
