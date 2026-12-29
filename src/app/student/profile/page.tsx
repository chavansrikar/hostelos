"use client";

import { useRouter } from "next/navigation";
import Link from "next/link";
import { LifeBuoy, LogOut } from "lucide-react";
import { useApp } from "@/components/providers";
import { PreferencesPanel } from "@/components/shared/preferences";
import { ProfilePhotoCard } from "@/components/shared/profile-photo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { studentByProfileId } from "@/lib/data/queries";

export default function StudentProfilePage() {
  const { db, profile, t, signOut } = useApp();
  const router = useRouter();
  if (!db || !profile) return null;
  const student = studentByProfileId(db, profile.id);
  if (!student) return null;
  const hostel = db.hostels.find((h) => h.id === student.hostelId);
  const room = student.roomId ? db.rooms.find((r) => r.id === student.roomId) : null;
  const dept = db.departments.find((d) => d.id === student.departmentId);

  return (
    <div className="space-y-4" data-testid="student-profile-page">
      <PageHeader title={t("student.profile.title")} />

      <Card>
        <CardContent className="p-4">
          <div className="min-w-0">
            <p className="text-lg font-bold text-foreground">{profile.fullName}</p>
            <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
          </div>
          <ProfilePhotoCard
            testId="profile-photo"
            showTitle={false}
            className="mt-4 border-t border-border pt-4"
          />
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">{t("student.profile.roll")}</dt>
              <dd className="font-semibold text-foreground">{student.rollNo}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("student.profile.room")}</dt>
              <dd className="font-semibold text-foreground">{room?.number ?? t("common.unassigned")}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("student.profile.hostel")}</dt>
              <dd className="font-semibold text-foreground">{hostel?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("student.profile.department")}</dt>
              <dd className="font-semibold text-foreground">{dept?.name ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{t("student.profile.year")}</dt>
              <dd className="font-semibold text-foreground">{t("owner.students.yearLabel", { year: student.year })}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{t("prefs.title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <PreferencesPanel />
        </CardContent>
      </Card>

      <Button asChild variant="secondary" size="lg" className="w-full">
        <Link href="/student/help" data-testid="profile-help">
          <LifeBuoy aria-hidden="true" /> {t("student.help.title")}
        </Link>
      </Button>

      <Button
        type="button"
        variant="ghostDanger"
        size="lg"
        className="w-full"
        data-testid="student-sign-out"
        onClick={() => {
          signOut();
          router.push("/login");
        }}
      >
        <LogOut aria-hidden="true" /> {t("student.profile.signOut")}
      </Button>
    </div>
  );
}
