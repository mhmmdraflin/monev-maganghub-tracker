"use client";

import { useState } from "react";
import { CheckIcon, ClockIcon, XIcon } from "@/components/icons";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface CalendarDay {
  dateKey: string;
  dayLabel: string;
  dateNum: string;
  monthShort: string;
  formattedDate: string;
  status: "filled" | "pending_today" | "missed";
  source: string | null;
  markedAt: string | null;
  isToday: boolean;
}

interface ComplianceCalendarProps {
  days30: CalendarDay[];
  summary7: { filled: number; missed: number; total: number };
  summary30: { filled: number; missed: number; total: number };
  togglingDate: string | null;
  onToggleDate: (dateKey: string, nextStatus: "filled" | "pending") => void;
}

export function ComplianceCalendar({
  days30,
  summary7,
  summary30,
  togglingDate,
  onToggleDate,
}: ComplianceCalendarProps) {
  const [range, setRange] = useState<7 | 30>(7);

  const visibleDays = range === 7 ? days30.slice(-7) : days30;
  const activeSummary = range === 7 ? summary7 : summary30;

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle>Riwayat Kepatuhan Logbook</CardTitle>
          <CardDescription>
            Tercatat{" "}
            <span className="font-mono-num font-semibold text-[var(--ink)]">
              {activeSummary.filled}
            </span>{" "}
            dari{" "}
            <span className="font-mono-num font-semibold text-[var(--ink)]">
              {activeSummary.total}
            </span>{" "}
            hari terisi ({activeSummary.missed} terlewat). Klik tanggal untuk mengubah status.
          </CardDescription>
        </div>

        <div
          role="tablist"
          aria-label="Rentang kalender kepatuhan"
          className="inline-flex shrink-0 self-start rounded-md border border-[var(--border-control)] bg-[var(--inset)] p-1"
        >
          {([7, 30] as const).map((option) => {
            const active = range === option;
            return (
              <button
                key={option}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRange(option)}
                className={cn(
                  "min-h-[40px] rounded px-3.5 text-sm font-semibold transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--card)] text-[var(--ink)] border border-[var(--border)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)] border border-transparent"
                )}
              >
                {option} Hari
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        <div
          className={cn(
            "grid gap-2",
            range === 7
              ? "grid-cols-2 min-[420px]:grid-cols-4 sm:grid-cols-7"
              : "grid-cols-3 min-[420px]:grid-cols-5 sm:grid-cols-6 md:grid-cols-10"
          )}
        >
          {visibleDays.map((day) => {
            const isBusy = togglingDate === day.dateKey;
            const nextStatus: "filled" | "pending" =
              day.status === "filled" ? "pending" : "filled";
            const statusText =
              day.status === "filled"
                ? "Sudah Diisi"
                : day.status === "pending_today"
                ? "Hari Ini Belum Diisi"
                : "Terlewat";

            return (
              <button
                key={day.dateKey}
                type="button"
                disabled={isBusy}
                onClick={() => onToggleDate(day.dateKey, nextStatus)}
                aria-label={`${day.formattedDate}: ${statusText}. Klik untuk ubah status menjadi ${
                  nextStatus === "filled" ? "Sudah Diisi" : "Belum Diisi"
                }`}
                className={cn(
                  "flex min-h-[72px] flex-col items-start justify-between rounded-md border p-2.5 text-left transition-colors cursor-pointer disabled:opacity-60",
                  day.status === "filled" &&
                    "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]",
                  day.status === "pending_today" &&
                    "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]",
                  day.status === "missed" &&
                    "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]",
                  day.isToday && "ring-2 ring-[var(--accent-ring)] ring-offset-1 ring-offset-[var(--card)]"
                )}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className="text-xs font-medium">{day.dayLabel}</span>
                  {day.status === "filled" ? (
                    <CheckIcon width={14} height={14} />
                  ) : day.status === "pending_today" ? (
                    <ClockIcon width={14} height={14} />
                  ) : (
                    <XIcon width={14} height={14} />
                  )}
                </div>

                <div>
                  <div className="font-mono-num text-lg font-semibold leading-none">
                    {day.dateNum}
                  </div>
                  <div className="mt-1 text-[11px] font-medium leading-none">
                    {day.isToday ? "Hari ini" : day.monthShort}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[var(--border)] pt-3 text-xs font-medium text-[var(--muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]">
              <CheckIcon width={12} height={12} />
            </span>
            Sudah diisi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]">
              <ClockIcon width={12} height={12} />
            </span>
            Hari ini belum diisi
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]">
              <XIcon width={12} height={12} />
            </span>
            Terlewat
          </span>
        </div>
      </CardContent>
    </Card>
  );
}
