import { DoorOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export function LogoMark({ className, iconClassName }: { className?: string; iconClassName?: string }) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#2f54eb] via-[#3b4fe0] to-[#6d28d9] text-white shadow-sm",
        className ?? "size-10",
      )}
      aria-hidden="true"
    >
      <DoorOpen className={cn(iconClassName ?? "size-5")} strokeWidth={2.2} />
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
  const mark = size === "sm" ? "size-8 rounded-xl" : size === "lg" ? "size-12 rounded-2xl" : "size-10 rounded-2xl";
  const icon = size === "sm" ? "size-4" : size === "lg" ? "size-6" : "size-5";
  const word = size === "sm" ? "text-base" : size === "lg" ? "text-2xl" : "text-lg";
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark className={mark} iconClassName={icon} />
      {withWordmark ? (
        <span className={cn("font-bold tracking-tight", word, inverted ? "text-white" : "text-foreground")}>
          HOSTEL<span className={inverted ? "text-white/80" : "text-brand"}>OS</span>
        </span>
      ) : null}
    </span>
  );
}
