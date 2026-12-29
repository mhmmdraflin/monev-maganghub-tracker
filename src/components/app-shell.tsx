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
  WalletIcon,
} from "@/components/icons";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Dashboard", icon: HomeGridIcon },
  { href: "/gaji", label: "Hitung Gaji", icon: WalletIcon },
  { href: "/settings", label: "Pengaturan", icon: SettingsIcon },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="sticky top-0 z-30 px-3 pt-3 sm:px-6 sm:pt-4">
        <header className="liquid-glass-nav mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 rounded-2xl px-3 sm:px-5">
          <Link
            href="/"
            className="flex min-h-[44px] items-center gap-2.5 rounded-xl pr-2 text-[var(--ink)]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--accent)] text-white shadow-sm">
              <CheckSquareIcon width={18} height={18} />
            </span>
            <span className="text-sm sm:text-base font-bold tracking-tight whitespace-nowrap">
              Monev Maganghub
            </span>
          </Link>

          <nav
            aria-label="Navigasi utama"
            className="hidden md:flex items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--inset)] p-1"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-[40px] items-center gap-2 rounded-lg px-3.5 text-sm font-semibold transition-colors whitespace-nowrap",
                    isActive
                      ? "bg-[var(--card)] text-[var(--ink)] border border-[var(--border-glass)] shadow-sm"
                      : "text-[var(--muted)] hover:text-[var(--ink)] border border-transparent"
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
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center gap-1.5 rounded-xl border border-[var(--border-control)] bg-[var(--inset)] px-3 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--card)] cursor-pointer transition-colors"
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
        </header>
      </div>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 pb-32 sm:px-6 sm:py-8 md:pb-12">
        {children}
      </main>

      <div className="fixed inset-x-0 bottom-3 z-30 px-3 pb-[env(safe-area-inset-bottom)] md:hidden">
        <nav
          aria-label="Navigasi bawah mobile"
          className="liquid-glass-nav mx-auto grid max-w-lg grid-cols-3 gap-1.5 rounded-2xl p-1.5"
        >
          {NAV_ITEMS.map((item) => {
            const isActive = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex min-h-[52px] flex-col items-center justify-center gap-0.5 rounded-xl px-1 text-[11px] font-semibold transition-colors",
                  isActive
                    ? "bg-[var(--card)] text-[var(--ink)] border border-[var(--border-glass)] shadow-sm"
                    : "text-[var(--muted)] border border-transparent hover:text-[var(--ink)]"
                )}
              >
                <Icon width={18} height={18} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
