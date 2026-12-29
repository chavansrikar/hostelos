"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BookOpen, Building2, LogOut, MonitorSmartphone } from "lucide-react";
import { useApp } from "@/components/providers";
import { PreferencesPanel } from "@/components/shared/preferences";
import { ProfilePhotoCard } from "@/components/shared/profile-photo";
import { EasyPageHeader } from "@/components/shared/shell";
import { TutorialDialog, type TutorialKind } from "@/components/shared/tutorial-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { wardenByProfileId } from "@/lib/data/queries";

export default function WardenSettingsPage() {
  const { db, profile, prefs, updatePrefs, t, signOut } = useApp();
  const router = useRouter();
  const [tutorial, setTutorial] = useState<TutorialKind | null>(null);
  if (!db || !profile) return null;

  const warden = wardenByProfileId(db, profile.id);
  const hostels = db.hostels.filter((h) => warden?.hostelIds.includes(h.id));
  const isEasy = prefs.wardenMode === "easy";

  const markSeen = (kind: TutorialKind) => {
    if (!prefs.tutorialsSeen.includes(kind)) {
      updatePrefs({ tutorialsSeen: [...prefs.tutorialsSeen, kind] });
    }
  };

  return (
    <div>
      <EasyPageHeader title={t("warden.settings.title")} subtitle={t("warden.settings.subtitle")} />

      <Card className="mb-5">
        <CardContent>
          <ProfilePhotoCard testId="profile-photo" />
        </CardContent>
      </Card>

      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <MonitorSmartphone className="size-5 text-brand" aria-hidden="true" />
            {t("warden.settings.modeTitle")}
          </CardTitle>
          <CardDescription>{t("warden.settings.modeBody")}</CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="primary"
            size="lg"
            data-testid="switch-mode"
            onClick={() => {
              const next = isEasy ? "advanced" : "easy";
              updatePrefs({ wardenMode: next });
              router.push(next === "advanced" ? "/warden/overview" : "/warden");
            }}
          >
            {isEasy ? t("warden.settings.switchAdvanced") : t("warden.settings.switchEasy")}
          </Button>
        </CardContent>
      </Card>

      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BookOpen className="size-5 text-brand" aria-hidden="true" />
            {t("warden.settings.tutorialsTitle")}
          </CardTitle>
          <CardDescription>{t("warden.settings.tutorialsBody")}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <Button type="button" variant="secondary" size="lg" data-testid="replay-going-out" onClick={() => setTutorial("going-out")}>
            {t("warden.assistant.replayGoingOut")}
          </Button>
          <Button type="button" variant="secondary" size="lg" data-testid="replay-coming-back" onClick={() => setTutorial("coming-back")}>
            {t("warden.assistant.replayComingBack")}
          </Button>
        </CardContent>
      </Card>

      <Card className="mb-5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Building2 className="size-5 text-brand" aria-hidden="true" />
            {t("warden.settings.aboutTitle")}
          </CardTitle>
        </CardHeader>
        <CardContent>
          {hostels.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t("warden.overview.noHostels")}</p>
          ) : (
            <ul className="space-y-2">
              {hostels.map((h) => (
                <li key={h.id} className="flex items-center justify-between gap-2 rounded-xl border border-border px-3.5 py-2.5 text-base">
                  <span className="font-semibold text-foreground">{h.name}</span>
                  <span className="text-sm text-muted-foreground">
                    {h.code} · {h.status === "active" ? t("owner.hostels.active") : t("owner.hostels.archived")}
                  </span>
                </li>
              ))}
            </ul>
          )}
          <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{t("app.wardenEasy")} · {t("app.demoNotice")}</p>
        </CardContent>
      </Card>

      <div className="rounded-2xl border border-border bg-surface p-5">
        <h2 className="text-lg font-semibold text-foreground">{t("prefs.title")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{t("prefs.subtitle")}</p>
        <div className="mt-4">
          <PreferencesPanel />
        </div>
      </div>

      <div className="mt-6">
        <Button
          type="button"
          variant="ghostDanger"
          size="lg"
          data-testid="warden-sign-out"
          onClick={() => {
            signOut();
            router.push("/login");
          }}
        >
          <LogOut aria-hidden="true" />
          {t("common.signOut")}
        </Button>
      </div>

      <TutorialDialog
        open={tutorial !== null}
        onOpenChange={(open) => {
          if (!open) setTutorial(null);
        }}
        tutorial={tutorial ?? "going-out"}
        onFinish={() => {
          if (tutorial) markSeen(tutorial);
        }}
      />
    </div>
  );
}


