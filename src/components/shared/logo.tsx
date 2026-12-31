import { DoorOpen } from "lucide-react";
import { cn } from "@/lib/utils";

/** Flat ACE blue door mark. Kept simple so it reads clearly at every size. */
export function LogoMark({ className, iconClassName }: { className?: string; iconClassName?: string }) {
  return (
    <span
      className={cn("hos-logo-mark inline-flex shrink-0 items-center justify-center rounded-xl", className ?? "size-10")}
      aria-hidden="true"
    >
      <DoorOpen className={cn("shrink-0", iconClassName ?? "size-5")} strokeWidth={2} />
    </span>
  );
}

export function Logo({
  className,
  size = "md",
  inverted = false,
  withWordmark = true,
}: {
  className?: string;
  size?: "sm" | "md" | "lg";
  inverted?: boolean;
  withWordmark?: boolean;
}) {
  const mark = size === "sm" ? "size-8" : size === "lg" ? "size-12" : "size-10";
  const icon = size === "sm" ? "size-4" : size === "lg" ? "size-6" : "size-5";
  const word = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className={mark} iconClassName={icon} />
      {withWordmark ? (
        <span
          className={cn(
            "font-display font-bold tracking-tight",
            word,
            inverted ? "text-white" : "text-foreground",
          )}
        >
          HOSTEL
          <span className={inverted ? "text-white/80" : "hos-logo-accent"}>OS</span>
        </span>
      ) : null}
    </span>
  );
}
