import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold leading-none border backdrop-blur-sm",
  {
    variants: {
      variant: {
        neutral: "bg-[var(--inset)] text-[var(--ink)] border-[var(--border)]",
        green:
          "bg-[var(--status-green-bg)] text-[var(--status-green-text)] border-[var(--status-green-border)]",
        amber:
          "bg-[var(--status-amber-bg)] text-[var(--status-amber-text)] border-[var(--status-amber-border)]",
        red: "bg-[var(--status-red-bg)] text-[var(--status-red-text)] border-[var(--status-red-border)]",
      },
    },
    defaultVariants: {
      variant: "neutral",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
