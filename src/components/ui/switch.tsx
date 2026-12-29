"use client";

import { cn } from "@/lib/utils";

interface SwitchProps {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  "aria-label"?: string;
}

export function Switch({
  id,
  checked,
  onCheckedChange,
  disabled,
  "aria-label": ariaLabel,
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "relative inline-flex h-[44px] w-[60px] shrink-0 items-center justify-center rounded-md border border-transparent bg-transparent cursor-pointer disabled:cursor-not-allowed disabled:opacity-55"
      )}
    >
      <span
        className={cn(
          "flex h-7 w-12 items-center rounded-full border p-0.5 transition-colors",
          checked
            ? "justify-end border-[var(--accent)] bg-[var(--accent)]"
            : "justify-start border-[var(--border-control)] bg-[var(--inset)]"
        )}
      >
        <span
          className={cn(
            "h-5 w-5 rounded-full transition-colors",
            checked ? "bg-white" : "bg-[var(--ink)]"
          )}
        />
      </span>
    </button>
  );
}
