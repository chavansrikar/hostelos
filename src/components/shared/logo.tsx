import { DoorOpen } from "lucide-react";
import { cn } from "@/lib/utils";

export function LogoMark({ className, iconClassName }: { className?: string; iconClassName?: string }) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[linear-gradient(135deg,#4f46e5_0%,#4338ca_38%,#7c3aed_72%,#0891b2_125%)] text-white shadow-[0_8px_22px_-8px_rgba(79,70,229,0.75),inset_0_1px_0_rgba(255,255,255,0.35)] ring-1 ring-white/20",
        className ?? "size-10",
      )}
      aria-hidden="true"
    >
      <span className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_28%_18%,rgba(255,255,255,0.38),transparent_46%)]" />
      <DoorOpen className={cn("relative", iconClassName ?? "size-5")} strokeWidth={2.2} />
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
