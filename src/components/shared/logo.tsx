import { cn } from "@/lib/utils";

/**
 * Hostel building mark — an arched dome over a two-storey hostel block with a
 * balcony ledge, central double doors and entry steps. Drawn in
 * `currentColor` so it reads white on the ACE-blue brand tile (light, dark,
 * inverted and high-contrast surfaces alike) and scales cleanly from 16px.
 */
export function HostelMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0", className ?? "size-6")}
    >
      <path
        d="M13 10.4A7 7 0 0 1 27 10.4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M6.4 10.6H33.6L30.6 14.8H9.4Z"
        fill="currentColor"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        fillRule="evenodd"
        fill="currentColor"
        d="M10.2 14.2H29.8V19.6H10.2Z M12.25 15.5H14.85V18.2H12.25Z M16.55 15.5H19.15V18.2H16.55Z M20.85 15.5H23.45V18.2H20.85Z M25.15 15.5H27.75V18.2H25.15Z"
      />
      <path d="M8 20.4H32V22H8Z" fill="currentColor" />
      <path
        fillRule="evenodd"
        fill="currentColor"
        d="M10.2 22H29.8V30.8H10.2Z M16.6 23.9H19.1V30H16.6Z M20.9 23.9H23.4V30H20.9Z M12 23.6H15V27.1H12Z M25 23.6H28V27.1H25Z"
      />
      <path d="M8.6 30.8H31.4V32H8.6Z" fill="currentColor" />
      <path
        d="M16.6 33H23.4V34.2H16.6Z M14.4 34.9H25.6V36.1H14.4Z M12.2 36.8H27.8V38H12.2Z"
        fill="currentColor"
      />
    </svg>
  );
}

/** Flat ACE-blue tile carrying the hostel building mark in white. */
export function LogoMark({ className, iconClassName }: { className?: string; iconClassName?: string }) {
  return (
    <span
      className={cn("hos-logo-mark inline-flex shrink-0 items-center justify-center rounded-xl", className ?? "size-10")}
      aria-hidden="true"
    >
      <HostelMark className={cn(iconClassName ?? "size-6")} />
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
  const icon = size === "sm" ? "size-5" : size === "lg" ? "size-7" : "size-6";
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
