"use client";

import { useState } from "react";
import Link from "next/link";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { usePathname, useRouter } from "next/navigation";
import { Bug, Camera, ChevronDown, LogOut, Megaphone, MessageSquarePlus, UserRound } from "lucide-react";
import { useApp } from "@/components/providers";
import { ProfilePhotoCard } from "@/components/shared/profile-photo";
import { Modal } from "@/components/ui/dialog";
import { Avatar } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export function UserMenu({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { profile, t, signOut } = useApp();
  const router = useRouter();
  const pathname = usePathname();
  const [photoOpen, setPhotoOpen] = useState(false);
  if (!profile) return null;
  const roleLabel = t(`role.${profile.role}`);
  const reportHref = `/report?page=${encodeURIComponent(pathname || "/")}`;

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            data-testid="user-menu"
            className={cn(
              "focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface pl-1 pr-1.5 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-surface-2",
              !compact && "sm:pr-3",
              className,
            )}
          >
            <Avatar name={profile.fullName} src={profile.avatarUrl} size="sm" className="size-8" />
            {compact ? null : (
              <span className="sr-only max-w-32 truncate sm:not-sr-only sm:inline">{profile.fullName}</span>
            )}
            <span className="sr-only">— {roleLabel}</span>
            <ChevronDown className={cn("size-3.5 text-muted-foreground", compact && "hidden")} aria-hidden="true" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            align="end"
            sideOffset={6}
            onCloseAutoFocus={(e) => e.preventDefault()}
            className="z-[110] min-w-56 rounded-2xl border border-border bg-surface p-1.5 shadow-pop anim-scale-in"
          >
            <div className="px-3 py-2">
              <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <UserRound className="size-3.5 text-muted-foreground" aria-hidden="true" />
                {profile.fullName}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{profile.email}</p>
              <p className="mt-1 inline-flex rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-600">
                {roleLabel}
              </p>
            </div>
            <DropdownMenu.Separator className="my-1 h-px bg-border" />
            <DropdownMenu.Item
              data-testid="user-menu-photo"
              onSelect={() => setPhotoOpen(true)}
              className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-foreground outline-none data-[highlighted]:bg-surface-2"
            >
              <Camera className="size-4" aria-hidden="true" />
              {t("profile.photo.title")}
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href={reportHref}
                data-testid="user-menu-report"
                className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-foreground outline-none data-[highlighted]:bg-surface-2"
              >
                <Bug className="size-4" aria-hidden="true" />
                {t("issues.reportProblem")}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href="/feedback"
                data-testid="user-menu-feedback"
                className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-foreground outline-none data-[highlighted]:bg-surface-2"
              >
                <MessageSquarePlus className="size-4" aria-hidden="true" />
                {t("issues.feedbackLink")}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item asChild>
              <Link
                href="/updates"
                data-testid="user-menu-updates"
                className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-foreground outline-none data-[highlighted]:bg-surface-2"
              >
                <Megaphone className="size-4" aria-hidden="true" />
                {t("issues.updatesLink")}
              </Link>
            </DropdownMenu.Item>
            <DropdownMenu.Item
              data-testid="sign-out"
              onSelect={() => {
                signOut();
                router.push("/login");
              }}
              className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-semibold text-danger outline-none data-[highlighted]:bg-danger-50"
            >
              <LogOut className="size-4" aria-hidden="true" />
              {t("common.signOut")}
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <Modal
        open={photoOpen}
        onOpenChange={setPhotoOpen}
        title={t("profile.photo.title")}
        description={t("profile.photo.subtitle")}
        testId="profile-photo-dialog"
        icon={<Camera className="size-5 text-brand" aria-hidden="true" />}
        closeLabel={t("common.close")}
      >
        <ProfilePhotoCard testId="profile-photo-card" showTitle={false} />
      </Modal>
    </>
  );
}
