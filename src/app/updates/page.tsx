"use client";

import { Suspense } from "react";
import { UpdatesList } from "@/components/shared/updates-list";
import { LoadingScreen } from "@/components/ui/misc";

export default function UpdatesPage() {
  return (
    <Suspense fallback={<LoadingScreen label="Loading…" />}>
      <UpdatesList />
    </Suspense>
  );
}
