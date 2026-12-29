"use client";

import { useState } from "react";
import { CheckIcon, ClockIcon, XIcon } from "@/components/icons";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface CalendarDay {
  dateKey: string;
  dayLabel: string;
  dateNum: string;
  monthShort: string;
  formattedDate: string;
  status: "filled" | "pending_today" | "missed" | "holiday" | "upcoming";
  source: string | null;
  markedAt: string | null;
  isToday: boolean;
  isFuture: boolean;
  dayOfWeek: number;
  isWeekend: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  holidayKind: "libur_nasional" | "cuti_bersama" | "weekend" | null;
  workMode: "holiday" | "wfh" | "wfo";
}

export interface CalendarSummary {
  filled: number;
  missed: number;
  workdaysElapsed: number;
  holidayCount: number;
  totalWorkdays: number;
  total: number;
}

interface ComplianceCalendarProps {
  periodRangeLabel: string;
  periodDays: CalendarDay[];
  days30: CalendarDay[];
  summaryPeriod: CalendarSummary;
  summary7: CalendarSummary;
  summary30: CalendarSummary;
  togglingDate: string | null;
  onToggleDate: (dateKey: string, nextStatus: "filled" | "pending") => void;
}

type RangeTab = "period" | "7" | "30";

const WEEKDAY_HEADERS = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

export function ComplianceCalendar({
  periodRangeLabel,
  periodDays,
  days30,
  summaryPeriod,
  summary7,
  summary30,
  togglingDate,
  onToggleDate,
}: ComplianceCalendarProps) {
  const [range, setRange] = useState<RangeTab>("period");

  const visibleDays =
    range === "period" ? periodDays : range === "7" ? days30.slice(-7) : days30;
  const activeSummary =
    range === "period" ? summaryPeriod : range === "7" ? summary7 : summary30;

  // Offset leading empty cells so the first period date lands under its real Mon..Sun column.
  const leadingEmptyCount =
    range === "period" && visibleDays.length > 0
      ? (visibleDays[0].dayOfWeek + 6) % 7
      : 0;

  const namedHolidays = visibleDays.filter(
    (d) =>
      d.holidayKind === "libur_nasional" || d.holidayKind === "cuti_bersama"
  );

  function renderDayCell(day: CalendarDay) {
    const isBusy = togglingDate === day.dateKey;
    const isInteractive = !day.isFuture && !(day.isHoliday && day.status === "holiday");
    const nextStatus: "filled" | "pending" =
      day.status === "filled" ? "pending" : "filled";

    const statusText =
      day.status === "filled"
        ? "Sudah Diisi"
        : day.status === "pending_today"
        ? "Hari Ini Belum Diisi"
        : day.status === "holiday"
        ? `Hari Libur (${day.holidayName || "Libur"})`
        : day.status === "upcoming"
        ? "Mendatang"
        : "Terlewat";

    const modeText =
      day.workMode === "wfh" ? " (Jadwal WFH)" : "";

    return (
      <button
        key={day.dateKey}
        type="button"
        disabled={isBusy || !isInteractive}
        title={day.holidayName || (day.workMode === "wfh" ? "Jadwal WFH" : undefined)}
        onClick={() => {
          if (isInteractive) onToggleDate(day.dateKey, nextStatus);
        }}
        aria-label={`${day.formattedDate}${modeText}: ${statusText}${
          isInteractive
            ? `. Klik untuk ubah status menjadi ${
                nextStatus === "filled" ? "Sudah Diisi" : "Belum Diisi"
              }`
            : ""
        }`}
        className={cn(
          "flex min-h-[76px] flex-col items-start justify-between rounded-md border p-2 text-left transition-colors disabled:opacity-100",
          isInteractive ? "cursor-pointer" : "cursor-default",
          day.status === "filled" &&
            "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]",
          day.status === "pending_today" &&
            "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]",
          day.status === "missed" &&
            "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]",
          day.status === "holiday" &&
            "border-[var(--status-holiday-border)] bg-[var(--status-holiday-bg)] text-[var(--status-holiday-text)]",
          day.status === "upcoming" &&
            "border-[var(--border)] bg-[var(--card)] text-[var(--muted)]",
          day.isToday &&
            "ring-2 ring-[var(--accent-ring)] ring-offset-1 ring-offset-[var(--card)]"
        )}
      >
        <div className="flex w-full items-center justify-between gap-1">
          <span className="text-[11px] font-medium truncate">
            {range === "period" ? day.monthShort : day.dayLabel}
          </span>
          {day.status === "filled" ? (
            <CheckIcon width={14} height={14} className="shrink-0" />
          ) : day.status === "pending_today" ? (
            <ClockIcon width={14} height={14} className="shrink-0" />
          ) : day.status === "missed" ? (
            <XIcon width={14} height={14} className="shrink-0" />
          ) : day.status === "holiday" ? (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-[2px] bg-[var(--status-holiday-text)] opacity-75"
            />
          ) : (
            <span
              aria-hidden="true"
              className="h-2.5 w-2.5 shrink-0 rounded-full border border-[var(--border-control)]"
            />
          )}
        </div>

        <div className="w-full space-y-1">
          <div className="flex items-center justify-between gap-1">
            <span className="font-mono-num text-base sm:text-lg font-semibold leading-none">
              {day.dateNum}
            </span>
            {day.workMode === "wfh" && (
              <span className="rounded border border-[var(--wfh-border)] bg-[var(--wfh-bg)] px-1 py-0.5 text-[10px] font-bold leading-none text-[var(--wfh-text)]">
                WFH
              </span>
            )}
          </div>
          <div className="text-[11px] font-medium leading-none truncate">
            {day.isToday
              ? "Hari ini"
              : day.status === "holiday"
              ? day.holidayKind === "weekend"
                ? "Akhir pekan"
                : "Libur"
              : day.status === "upcoming"
              ? "Mendatang"
              : day.monthShort}
          </div>
        </div>
      </button>
    );
  }

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle>
            Riwayat Kepatuhan Logbook
            {range === "period" && (
              <span className="ml-2 font-mono-num text-sm font-medium text-[var(--muted)]">
                ({periodRangeLabel})
              </span>
            )}
          </CardTitle>
          <CardDescription>
            Tercatat{" "}
            <span className="font-mono-num font-semibold text-[var(--ink)]">
              {activeSummary.filled}
            </span>{" "}
            dari{" "}
            <span className="font-mono-num font-semibold text-[var(--ink)]">
              {activeSummary.workdaysElapsed}
            </span>{" "}
            hari kerja berjalan terisi ({activeSummary.missed} terlewat,{" "}
            {activeSummary.holidayCount} hari libur). Hari libur dan akhir pekan
            tidak dihitung terlewat.
          </CardDescription>
        </div>

        <div
          role="tablist"
          aria-label="Rentang kalender kepatuhan"
          className="inline-flex shrink-0 flex-wrap self-start rounded-md border border-[var(--border-control)] bg-[var(--inset)] p-1"
        >
          {(
            [
              { id: "period", label: "Periode" },
              { id: "7", label: "7 Hari" },
              { id: "30", label: "30 Hari" },
            ] as const
          ).map((option) => {
            const active = range === option.id;
            return (
              <button
                key={option.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setRange(option.id)}
                className={cn(
                  "min-h-[40px] rounded px-3 text-sm font-semibold transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--card)] text-[var(--ink)] border border-[var(--border)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)] border border-transparent"
                )}
              >
                {option.label}
              </button>
            );
          })}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {range === "period" ? (
          <div className="overflow-x-auto pb-1">
            <div className="min-w-[540px] space-y-2">
              <div className="grid grid-cols-7 gap-2 text-center text-xs font-semibold text-[var(--muted)]">
                {WEEKDAY_HEADERS.map((label) => (
                  <div key={label} className="py-1">
                    {label}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-2">
                {Array.from({ length: leadingEmptyCount }).map((_, idx) => (
                  <div key={`spacer-${idx}`} aria-hidden="true" />
                ))}
                {visibleDays.map(renderDayCell)}
              </div>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "grid gap-2",
              range === "7"
                ? "grid-cols-2 min-[420px]:grid-cols-4 sm:grid-cols-7"
                : "grid-cols-3 min-[420px]:grid-cols-5 sm:grid-cols-6 md:grid-cols-10"
            )}
          >
            {visibleDays.map(renderDayCell)}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--border)] pt-3 text-xs font-medium text-[var(--muted)]">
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
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-[var(--status-holiday-border)] bg-[var(--status-holiday-bg)]">
              <span className="h-2 w-2 rounded-[2px] bg-[var(--status-holiday-text)] opacity-75" />
            </span>
            Hari libur / akhir pekan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="rounded border border-[var(--wfh-border)] bg-[var(--wfh-bg)] px-1.5 py-0.5 text-[10px] font-bold leading-none text-[var(--wfh-text)]">
              WFH
            </span>
            Jadwal WFH
          </span>
        </div>

        {namedHolidays.length > 0 && (
          <div className="rounded-md border border-[var(--border)] bg-[var(--inset)] p-3.5 space-y-2">
            <div className="text-xs font-semibold text-[var(--ink)]">
              Tanggal Merah pada tampilan ini:
            </div>
            <ul className="grid gap-1.5 text-xs text-[var(--muted)] sm:grid-cols-2">
              {namedHolidays.map((h) => (
                <li key={h.dateKey} className="flex items-start gap-2">
                  <span className="font-mono-num font-semibold text-[var(--ink)] shrink-0">
                    {h.dateNum} {h.monthShort}:
                  </span>
                  <span>
                    {h.holidayName}{" "}
                    <span className="text-[var(--muted)]">
                      ({h.holidayKind === "cuti_bersama" ? "Cuti Bersama" : "Libur Nasional"})
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
