import * as React from "react";
import { cn } from "@/lib/utils";

export const Input = React.forwardRef<
  HTMLInputElement,
  React.InputHTMLAttributes<HTMLInputElement>
>(({ className, ...props }, ref) => (
  <input
    ref={ref}
    className={cn(
      "flex min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--card)] px-3.5 py-2 text-base sm:text-sm text-[var(--ink)] placeholder:text-[var(--muted)] backdrop-blur-md disabled:cursor-not-allowed disabled:opacity-55",
      className
    )}
    {...props}
  />
));
Input.displayName = "Input";

export const Select = React.forwardRef<
  HTMLSelectElement,
  React.SelectHTMLAttributes<HTMLSelectElement>
>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      "flex min-h-[44px] w-full rounded-xl border border-[var(--border-control)] bg-[var(--card)] px-3.5 py-2 text-base sm:text-sm text-[var(--ink)] backdrop-blur-md disabled:cursor-not-allowed disabled:opacity-55",
      className
    )}
    {...props}
  />
));
Select.displayName = "Select";

export function Label({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("text-sm font-medium text-[var(--ink)]", className)}
      {...props}
    />
  );
}
