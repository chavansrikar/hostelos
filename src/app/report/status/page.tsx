"use client";

import { Suspense } from "react";
import { ReportStatusView } from "@/components/shared/report-status-view";
import { LoadingScreen } from "@/components/ui/misc";

export default function ReportStatusPage() {
  return (
    <Suspense fallback={<LoadingScreen />}>
      <ReportStatusView />
    </Suspense>
  );
}
