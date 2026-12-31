"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const controlBase =
  "focus-ring w-full rounded-xl border border-border-strong bg-surface px-3.5 text-base text-foreground shadow-[inset_0_1px_2px_rgba(15,23,42,0.04)] transition-[border-color,box-shadow] placeholder:text-muted-foreground/70 hover:border-brand/45 disabled:cursor-not-allowed disabled:bg-surface-2 disabled:opacity-70 aria-[invalid=true]:border-danger";

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return <input ref={ref} className={cn(controlBase, "h-11", className)} {...props} />;
  },
);

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  function Textarea({ className, rows = 3, ...props }, ref) {
    return <textarea ref={ref} rows={rows} className={cn(controlBase, "min-h-24 py-2.5 leading-relaxed", className)} {...props} />;
  },
);

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...props }, ref) {
    return (
      <div className="relative">
        <select ref={ref} className={cn(controlBase, "h-11 appearance-none pr-10", className)} {...props}>
          {children}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      </div>
    );
  },
);

export function Label({
  className,
  required,
  optional,
  children,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement> & { required?: boolean; optional?: string }) {
  return (
    <label className={cn("block text-sm font-semibold leading-snug text-foreground", className)} {...props}>
      {children}
      {optional ? <span className="ml-1.5 text-xs font-normal text-muted-foreground">({optional})</span> : null}
      {required ? (
        <span className="ml-1 text-danger" aria-hidden="true">
          *
        </span>
      ) : null}
    </label>
  );
}

interface FieldShellProps {
  id: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  optional?: string;
  required?: boolean;
  className?: string;
  children: React.ReactNode;
  labelClassName?: string;
}

function describedBy(id: string, hint?: React.ReactNode, error?: React.ReactNode): string | undefined {
  const ids: string[] = [];
  if (hint) ids.push(`${id}-hint`);
  if (error) ids.push(`${id}-error`);
  return ids.length ? ids.join(" ") : undefined;
}

export function FieldShell({
  id,
  label,
  hint,
  error,
  optional,
  required,
  className,
  children,
  labelClassName,
}: FieldShellProps) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label ? (
        <Label htmlFor={id} required={required} optional={optional} className={labelClassName}>
          {label}
        </Label>
      ) : null}
      {children}
      {hint && !error ? (
        <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${id}-error`} className="text-sm font-medium leading-snug text-danger" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export interface TextFieldProps extends React.InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  optional?: string;
  fieldClassName?: string;
}

export function TextField({ id, label, hint, error, optional, fieldClassName, required, className, ...props }: TextFieldProps) {
  return (
    <FieldShell
      id={id}
      label={label}
      hint={hint}
      error={error}
      optional={optional}
      required={required}
      className={fieldClassName}
    >
      <Input
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={className}
        {...props}
      />
    </FieldShell>
  );
}

export interface TextAreaFieldProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  id: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  optional?: string;
  fieldClassName?: string;
}

export function TextAreaField({
  id,
  label,
  hint,
  error,
  optional,
  fieldClassName,
  required,
  className,
  ...props
}: TextAreaFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} required={required} className={fieldClassName}>
      <Textarea
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={className}
        {...props}
      />
    </FieldShell>
  );
}

export interface SelectFieldProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label?: React.ReactNode;
  hint?: React.ReactNode;
  error?: React.ReactNode;
  optional?: string;
  fieldClassName?: string;
}

export function SelectField({
  id,
  label,
  hint,
  error,
  optional,
  fieldClassName,
  required,
  className,
  children,
  ...props
}: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional} required={required} className={fieldClassName}>
      <Select
        id={id}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(id, hint, error)}
        className={className}
        {...props}
      >
        {children}
      </Select>
    </FieldShell>
  );
}

/** Two- or three-way choice rendered as large tappable cards (reason categories, presets). */
export function ChipGroup<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  columns = 2,
  className,
  testIdPrefix,
}: {
  options: { value: T; label: React.ReactNode; icon?: React.ReactNode; hint?: React.ReactNode }[];
  value: T | null | undefined;
  onChange: (value: T) => void;
  ariaLabel?: string;
  columns?: 2 | 3;
  className?: string;
  /** When set, each option receives data-testid={`${testIdPrefix}-${value}`}. */
  testIdPrefix?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn("grid gap-2", columns === 2 ? "grid-cols-2" : "grid-cols-3", className)}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            data-testid={testIdPrefix ? `${testIdPrefix}-${opt.value}` : undefined}
            onClick={() => onChange(opt.value)}
            className={cn(
              "focus-ring flex min-h-12 items-center gap-2.5 rounded-xl border-2 px-3 py-2.5 text-left text-sm font-semibold transition-all",
              active
                ? "border-brand bg-brand-50 text-brand-600 shadow-[0_0_0_3px_rgb(10_71_169_/_0.12)]"
                : "border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-2",
            )}
          >
            {opt.icon ? <span className="shrink-0" aria-hidden="true">{opt.icon}</span> : null}
            <span className="min-w-0">
              <span className="block leading-snug">{opt.label}</span>
              {opt.hint ? <span className="mt-0.5 block text-xs font-normal text-muted-foreground">{opt.hint}</span> : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
