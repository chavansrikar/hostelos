"use client";

import { Suspense } from "react";
import { ReportForm } from "@/components/shared/report-form";
import { LoadingScreen } from "@/components/ui/misc";

export default function ReportPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <ReportForm />
    </Suspense>
  );
}
