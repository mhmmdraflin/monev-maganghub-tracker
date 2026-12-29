import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors disabled:pointer-events-none disabled:opacity-55 cursor-pointer select-none",
  {
    variants: {
      variant: {
        primary:
          "bg-[var(--accent)] text-[var(--accent-ink)] hover:bg-[var(--accent-hover)] border border-white/20 shadow-sm",
        secondary:
          "bg-[var(--inset)] text-[var(--ink)] border border-[var(--border-control)] hover:bg-[var(--card)] backdrop-blur-md",
        success:
          "bg-[var(--status-green-solid)] text-white hover:opacity-90 border border-white/20 shadow-sm",
        danger:
          "bg-[var(--status-red-bg)] text-[var(--status-red-text)] border border-[var(--status-red-border)] hover:opacity-90",
        ghost:
          "bg-transparent text-[var(--ink)] hover:bg-[var(--inset)] border border-transparent",
      },
      size: {
        default: "min-h-[44px] px-4 text-sm",
        lg: "min-h-[48px] px-5 text-sm sm:text-base",
        sm: "min-h-[44px] px-3.5 text-sm",
        icon: "min-h-[44px] min-w-[44px] p-0",
      },
    },
    defaultVariants: {
      variant: "secondary",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, ...props }, ref) => (
    <button
      ref={ref}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { buttonVariants };
