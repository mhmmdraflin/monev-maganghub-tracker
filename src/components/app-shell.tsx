"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "@/components/theme-provider";
import {
  CheckSquareIcon,
  HomeGridIcon,
  MoonIcon,
  SettingsIcon,
  SunIcon,
} from "@/components/icons";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: HomeGridIcon },
  { href: "/settings", label: "Pengaturan", icon: SettingsIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-[var(--border)] bg-[var(--card)]">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-md pr-2 text-[var(--ink)]"
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-[var(--ink)] text-[var(--bg)]">
              <CheckSquareIcon width={18} height={18} />
            </span>
            <span className="text-base font-bold tracking-tight">
              Monev Maganghub
            </span>
          </Link>

          <div className="flex items-center gap-2 sm:gap-3">
            <nav aria-label="Navigasi utama" className="hidden sm:flex items-center gap-1">
              {NAV_ITEMS.map((item) => {
                const isActive = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-[44px] items-center gap-2 rounded-md px-3.5 text-sm font-semibold transition-colors",
                      isActive
                        ? "bg-[var(--inset)] text-[var(--ink)] border border-[var(--border-control)]"
                        : "text-[var(--muted)] hover:bg-[var(--inset)] hover:text-[var(--ink)] border border-transparent"
                    )}
                  >
                    <Icon width={16} height={16} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={
                theme === "dark" ? "Ganti ke mode terang" : "Ganti ke mode gelap"
              }
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-md border border-[var(--border-control)] bg-[var(--card)] px-3 text-sm font-medium text-[var(--ink)] hover:bg-[var(--inset)] cursor-pointer transition-colors"
            >
              {theme === "dark" ? (
                <>
                  <SunIcon width={16} height={16} />
                  <span className="hidden sm:inline">Terang</span>
                </>
              ) : (
                <>
                  <MoonIcon width={16} height={16} />
                  <span className="hidden sm:inline">Gelap</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-28 sm:px-6 sm:py-8 sm:pb-12">
        {children}
      </main>

      <nav
        aria-label="Navigasi bawah mobile"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--card)] pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        <div className="mx-auto grid max-w-lg grid-cols-2 gap-2 px-3 py-2">
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-md text-xs font-semibold transition-colors",
                  isActive
                    ? "bg-[var(--inset)] text-[var(--ink)] border border-[var(--border-control)]"
                    : "text-[var(--muted)] border border-transparent hover:text-[var(--ink)]"
                )}
              >
                <Icon width={18} height={18} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
