"use client";

import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { useRouter } from "next/navigation";
import { ChevronDown, LogOut, UserRound } from "lucide-react";
import { useApp } from "@/components/providers";
import { Avatar } from "@/components/ui/misc";
import { cn } from "@/lib/utils";

export function UserMenu({ className, compact = false }: { className?: string; compact?: boolean }) {
  const { profile, t, signOut } = useApp();
  const router = useRouter();
  if (!profile) return null;
  const roleLabel = t(`role.${profile.role}`);

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          data-testid="user-menu"
          aria-label={`${profile.fullName} — ${roleLabel}`}
          className={cn(
            "focus-ring inline-flex h-10 items-center gap-2 rounded-full border border-border bg-surface pl-1 pr-1.5 text-sm font-semibold text-foreground shadow-sm transition-colors hover:bg-surface-2",
            !compact && "sm:pr-3",
            className,
          )}
        >
          <Avatar name={profile.fullName} size="sm" className="size-8" />
          {compact ? null : <span className="hidden max-w-32 truncate sm:inline">{profile.fullName}</span>}
          <ChevronDown className={cn("size-3.5 text-muted-foreground", compact && "hidden")} aria-hidden="true" />
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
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
  );
}
