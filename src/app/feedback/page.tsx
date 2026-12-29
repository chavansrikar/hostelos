"use client";

import { Suspense } from "react";
import { ReportForm } from "@/components/shared/report-form";
import { LoadingScreen } from "@/components/ui/misc";

export default function FeedbackPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <ReportForm initialKind="suggestion" />
    </Suspense>
  );
}
