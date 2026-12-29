import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "focus-ring inline-flex items-center justify-center gap-2 rounded-xl text-center font-semibold transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "hos-btn-primary text-white",
        secondary: "border border-border bg-surface text-foreground shadow-sm hover:border-border-strong hover:bg-surface-2",
        outline: "border-2 border-border-strong bg-surface text-foreground hover:bg-surface-2",
        ghost: "text-foreground hover:bg-surface-2",
        soft: "bg-brand-50 text-brand-600 hover:bg-brand-50/80",
        success: "bg-success-600 text-white shadow-sm hover:bg-success-700",
        danger: "bg-danger text-white shadow-sm hover:bg-danger-700",
        ghostDanger: "text-danger hover:bg-danger-50",
        dark: "bg-slate-900 text-white shadow-sm hover:bg-slate-800",
      },
      size: {
        sm: "h-9 min-w-9 px-3 text-sm [&_svg]:size-4",
        md: "min-h-11 px-4 py-2 text-sm [&_svg]:size-[18px]",
        lg: "min-h-12 px-5 py-2.5 text-base [&_svg]:size-5",
        xl: "min-h-14 px-6 py-3 text-lg [&_svg]:size-6",
        easy: "min-h-16 px-6 py-4 text-xl leading-snug [&_svg]:size-7",
        icon: "h-11 w-11 p-0 [&_svg]:size-5",
        iconSm: "h-9 w-9 p-0 [&_svg]:size-4",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, loading = false, disabled, children, type, ...props },
  ref,
) {
  if (asChild) {
    return (
      <Slot ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      ref={ref}
      type={type ?? "button"}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
});
