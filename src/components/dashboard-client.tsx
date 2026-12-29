"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertIcon,
  BellIcon,
  CalendarIcon,
  CheckIcon,
  ClockIcon,
  ExternalLinkIcon,
  SyncIcon,
} from "@/components/icons";
import {
  ComplianceCalendar,
  type CalendarDay,
  type CalendarSummary,
} from "@/components/compliance-calendar";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface HolidayItem {
  dateKey: string;
  formattedDate: string;
  name: string;
  kind: "libur_nasional" | "cuti_bersama";
}

interface DashboardData {
  settings: {
    portalUrl: string;
    timezone: string;
    dailyReminderTime: string;
    dailyReminderTimes?: string[];
    dailyReminderEnabled: boolean;
    monevReminderEnabled: boolean;
    webPushEnabled: boolean;
    webhookEnabled: boolean;
    trackingMode: "manual" | "sync_mock" | "sync_api";
    wfhDays: number[];
    skipHolidays: boolean;
    periodStartDate: string;
    periodEndDate: string;
    lastSyncAt: string | null;
  };
  today: {
    dateKey: string;
    formattedDate: string;
    currentTimeWita: string;
    isPastReminderTime: boolean;
    status: "filled" | "pending";
    markedAt: string | null;
    source: string;
    isHoliday: boolean;
    isWeekend: boolean;
    holidayName: string | null;
    holidayKind: "libur_nasional" | "cuti_bersama" | "weekend" | null;
    workMode: "holiday" | "wfh" | "wfo";
  };
  nextMonev: {
    id: string;
    title: string;
    frequency: string;
    dueDate: string;
    formattedDueDate: string;
    daysLeft: number;
    isCompleted: boolean;
  } | null;
  upcomingSchedules: Array<{
    id: string;
    title: string;
    frequency: string;
    dueDate: string;
    formattedDueDate: string;
    daysLeft: number;
    isCompleted: boolean;
  }>;
  calendar30Days: CalendarDay[];
  periodCalendar: {
    startDate: string;
    endDate: string;
    formattedRange: string;
    days: CalendarDay[];
  };
  summary7Days: CalendarSummary;
  summary30Days: CalendarSummary;
  summaryPeriod: CalendarSummary;
  upcomingHolidays: HolidayItem[];
  recentNotifications: Array<{
    id: string;
    type: string;
    channel: string;
    title: string;
    message: string;
    status: string;
    errorDetail: string | null;
    createdAt: string;
  }>;
  pushSubscriptionCount: number;
  webhookStatus: {
    telegramConfigured: boolean;
    whatsappProvider: "openwa" | "fonnte" | "wablas" | "callmebot" | null;
    whatsappConfigured: boolean;
    whatsappSource?: "database" | "env" | "none";
    vapidConfigured: boolean;
  };
}

const WEEKDAY_NAMES = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

function formatWitaTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

function formatWitaDateTime(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("id-ID", {
      timeZone,
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function modeLabel(mode: DashboardData["settings"]["trackingMode"]): string {
  if (mode === "sync_mock") return "Sinkronisasi Read-Only (Mock)";
  if (mode === "sync_api") return "Sinkronisasi Read-Only (API)";
  return "Manual (Default)";
}

function notificationTypeLabel(type: string): string {
  switch (type) {
    case "daily_reminder":
      return "Pengingat Harian";
    case "monev_h3":
      return "Tenggat H-3";
    case "monev_h1":
      return "Tenggat H-1";
    case "monev_h0":
      return "Tenggat Hari-H";
    case "test":
      return "Uji Kirim";
    default:
      return type;
  }
}

function whatsappProviderName(
  provider: "openwa" | "fonnte" | "wablas" | "callmebot" | null
): string {
  if (provider === "openwa") return "OpenWA";
  if (provider === "fonnte") return "Fonnte";
  if (provider === "wablas") return "Wablas";
  if (provider === "callmebot") return "CallMeBot";
  return "";
}

function channelLabel(channel: string): string {
  switch (channel) {
    case "web_push":
      return "Web Push";
    case "telegram":
      return "Telegram";
    case "whatsapp":
      return "WhatsApp";
    default:
      return "Sistem";
  }
}

function countdownMeta(daysLeft: number): {
  label: string;
  headline: string;
  tone: "green" | "amber" | "red";
} {
  if (daysLeft < 0) {
    return {
      label: `${Math.abs(daysLeft)} hari lewat`,
      headline: `Terlewat ${Math.abs(daysLeft)} Hari`,
      tone: "red",
    };
  }
  if (daysLeft === 0) {
    return { label: "Hari-H", headline: "Jatuh Tempo Hari Ini", tone: "red" };
  }
  if (daysLeft === 1) {
    return { label: "H-1", headline: "Besok Tenggat Monev", tone: "amber" };
  }
  if (daysLeft <= 3) {
    return { label: `H-${daysLeft}`, headline: "Mendekati Tenggat", tone: "amber" };
  }
  return { label: `${daysLeft} hari lagi`, headline: "Jadwal Berikutnya", tone: "green" };
}

export function DashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyToday, setBusyToday] = useState(false);
  const [togglingDate, setTogglingDate] = useState<string | null>(null);
  const [busyScheduleId, setBusyScheduleId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "green" | "amber" | "red";
    text: string;
  } | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const response = await fetch("/api/dashboard", { cache: "no-store" });
      if (!response.ok) {
        throw new Error("Server gagal memuat status tracking.");
      }
      const json = (await response.json()) as DashboardData;
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server dashboard."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleToggleDate(dateKey: string, nextStatus: "filled" | "pending") {
    const isToday = data?.today.dateKey === dateKey;
    if (isToday) setBusyToday(true);
    setTogglingDate(dateKey);
    setFeedback(null);

    try {
      const response = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ dateKey, status: nextStatus }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(json.error || "Gagal memperbarui status tanggal.");
      }
      await loadDashboard();
      setFeedback({
        tone: nextStatus === "filled" ? "green" : "amber",
        text:
          nextStatus === "filled"
            ? `Status ${dateKey} ditandai Sudah Diisi.`
            : `Status ${dateKey} diubah menjadi Belum Diisi.`,
      });
    } catch (err) {
      setFeedback({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal menyimpan perubahan.",
      });
    } finally {
      setBusyToday(false);
      setTogglingDate(null);
    }
  }

  async function handleCompleteSchedule(id: string, title: string) {
    setBusyScheduleId(id);
    setFeedback(null);
    try {
      const response = await fetch(`/api/schedules/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: true }),
      });
      if (!response.ok) {
        throw new Error("Gagal menandai jadwal Monev selesai.");
      }
      await loadDashboard();
      setFeedback({
        tone: "green",
        text: `Jadwal "${title}" ditandai selesai.`,
      });
    } catch (err) {
      setFeedback({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal memperbarui jadwal.",
      });
    } finally {
      setBusyScheduleId(null);
    }
  }

  async function handleSync() {
    setSyncing(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/sync", { method: "POST" });
      const json = (await response.json()) as { ok?: boolean; message?: string };
      await loadDashboard();
      setFeedback({
        tone: response.ok && json.ok ? "green" : "red",
        text: json.message || "Sinkronisasi selesai.",
      });
    } catch {
      setFeedback({
        tone: "red",
        text: "Gagal menjalankan sinkronisasi read-only.",
      });
    } finally {
      setSyncing(false);
    }
  }

  if (loading) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <p className="text-sm font-medium text-[var(--muted)]">
          Memuat status logbook dan jadwal Monev...
        </p>
        <div className="h-52 rounded-lg border border-[var(--border)] bg-[var(--card)] p-6" />
        <div className="grid gap-4 md:grid-cols-5">
          <div className="h-44 rounded-lg border border-[var(--border)] bg-[var(--card)] md:col-span-3" />
          <div className="h-44 rounded-lg border border-[var(--border)] bg-[var(--card)] md:col-span-2" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <Card className="border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertIcon width={20} height={20} />
            Gagal Memuat Dashboard
          </CardTitle>
          <CardDescription className="text-[var(--status-red-text)]">
            {error || "Data tracking belum tersedia."} Periksa koneksi lokal lalu muat ulang.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" onClick={loadDashboard}>
            Coba Muat Ulang
          </Button>
        </CardContent>
      </Card>
    );
  }

  const { today, settings, nextMonev, pushSubscriptionCount, webhookStatus } = data;
  const isTodayFilled = today.status === "filled";
  const todayTone: "green" | "amber" | "red" | "holiday" = isTodayFilled
    ? "green"
    : today.isHoliday
    ? "holiday"
    : today.isPastReminderTime
    ? "red"
    : "amber";

  const activeWebhookNames: string[] = [];
  if (webhookStatus.telegramConfigured) activeWebhookNames.push("Telegram");
  if (webhookStatus.whatsappConfigured && webhookStatus.whatsappProvider) {
    activeWebhookNames.push(
      webhookStatus.whatsappProvider === "fonnte"
        ? "WhatsApp (Fonnte)"
        : "WhatsApp (Wablas)"
    );
  }

  const wfhLabels = settings.wfhDays.map((d) => WEEKDAY_NAMES[d]).filter(Boolean);
  const reminderSlots =
    settings.dailyReminderTimes && settings.dailyReminderTimes.length > 0
      ? settings.dailyReminderTimes
      : [settings.dailyReminderTime];
  const reminderLabel = `${reminderSlots.join(", ")} WITA`;
  const nextMonevMeta = nextMonev ? countdownMeta(nextMonev.daysLeft) : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Pemantauan Monev Maganghub
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Pelacakan status dan pengingat read-only. Pengisian tetap dilakukan di portal resmi.
          </p>
        </div>
        <div className="font-mono-num text-xs sm:text-sm font-medium text-[var(--muted)]">
          {today.currentTimeWita} WITA ({settings.timezone})
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm font-medium",
            feedback.tone === "green" &&
              "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]",
            feedback.tone === "amber" &&
              "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]",
            feedback.tone === "red" &&
              "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]"
          )}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="min-h-[32px] px-2 text-xs font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Primary Focal Card: Today's Logbook Status */}
      <section aria-label="Status logbook hari ini">
        <Card className="shadow-sm">
          <div className="p-5 sm:p-6">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-[var(--muted)]">
                    Status Hari Ini:
                  </span>
                  <span className="font-mono-num text-sm font-semibold text-[var(--ink)]">
                    {today.formattedDate}
                  </span>
                  {!today.isHoliday && (
                    <span
                      className={cn(
                        "rounded border px-2 py-0.5 text-xs font-semibold",
                        today.workMode === "wfh"
                          ? "border-[var(--wfh-border)] bg-[var(--wfh-bg)] text-[var(--wfh-text)]"
                          : "border-[var(--border)] bg-[var(--inset)] text-[var(--ink)]"
                      )}
                    >
                      {today.workMode === "wfh" ? "WFH" : "WFO"}
                    </span>
                  )}
                </div>

                <div
                  className={cn(
                    "inline-flex flex-wrap items-center gap-3 rounded-md border px-4 py-3",
                    todayTone === "green" &&
                      "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]",
                    todayTone === "amber" &&
                      "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]",
                    todayTone === "red" &&
                      "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]",
                    todayTone === "holiday" &&
                      "border-[var(--status-holiday-border)] bg-[var(--status-holiday-bg)] text-[var(--status-holiday-text)]"
                  )}
                >
                  {todayTone === "green" ? (
                    <CheckIcon width={22} height={22} />
                  ) : todayTone === "amber" ? (
                    <ClockIcon width={22} height={22} />
                  ) : todayTone === "holiday" ? (
                    <CalendarIcon width={22} height={22} />
                  ) : (
                    <AlertIcon width={22} height={22} />
                  )}
                  <div>
                    <div className="text-lg sm:text-xl font-bold leading-tight">
                      {isTodayFilled
                        ? "Sudah Diisi"
                        : today.isHoliday
                        ? "Hari Libur"
                        : "Belum Diisi"}
                    </div>
                    <div className="text-xs sm:text-sm font-medium">
                      {isTodayFilled
                        ? today.markedAt
                          ? `Ditandai pukul ${formatWitaTime(today.markedAt, settings.timezone)} WITA (${
                              today.source === "sync" ? "sinkronisasi" : "manual"
                            })`
                          : "Tercatat selesai"
                        : today.isHoliday
                        ? `${today.holidayName || "Libur"}. Pengingat harian dijeda otomatis.`
                        : today.isPastReminderTime
                        ? `Sudah memasuki jadwal pengingat (${reminderLabel})`
                        : `Pengingat aktif pukul ${reminderLabel}`}
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center lg:shrink-0">
                <a
                  href={settings.portalUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "primary", size: "lg" }),
                    "w-full sm:w-auto"
                  )}
                >
                  <span>Isi di Portal Monev</span>
                  <ExternalLinkIcon width={16} height={16} />
                </a>

                {!today.isHoliday && (
                  <Button
                    variant={isTodayFilled ? "secondary" : "success"}
                    size="lg"
                    disabled={busyToday}
                    onClick={() =>
                      handleToggleDate(today.dateKey, isTodayFilled ? "pending" : "filled")
                    }
                    className="w-full sm:w-auto"
                  >
                    <CheckIcon width={16} height={16} />
                    <span>
                      {busyToday
                        ? "Menyimpan..."
                        : isTodayFilled
                        ? "Ubah ke Belum Diisi"
                        : "Tandai Sudah Diisi"}
                    </span>
                  </Button>
                )}
              </div>
            </div>
          </div>
        </Card>
      </section>

      {/* Asymmetric Split: Monev Countdown + Reminder & Schedule Info */}
      <div className="grid gap-4 md:grid-cols-5">
        <Card className="md:col-span-3">
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarIcon width={18} height={18} />
                Countdown Monev
              </CardTitle>
              <CardDescription>
                Pengingat otomatis berjalan pada H-3, H-1, dan Hari-H.
              </CardDescription>
            </div>
            <Link
              href="/settings#jadwal-monev"
              className="inline-flex min-h-[44px] items-center rounded-md px-2 text-sm font-semibold text-[var(--accent-link)] hover:underline shrink-0"
            >
              Kelola jadwal
            </Link>
          </CardHeader>

          <CardContent>
            {nextMonev && nextMonevMeta ? (
              <div className="space-y-4">
                <div
                  className={cn(
                    "flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between",
                    nextMonevMeta.tone === "green" &&
                      "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]",
                    nextMonevMeta.tone === "amber" &&
                      "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]",
                    nextMonevMeta.tone === "red" &&
                      "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]"
                  )}
                >
                  <div className="space-y-1">
                    <div className="text-xs font-semibold uppercase tracking-wide">
                      {nextMonevMeta.headline}
                    </div>
                    <div className="text-lg font-bold leading-snug">
                      {nextMonev.title}
                    </div>
                    <div className="font-mono-num text-xs sm:text-sm font-medium">
                      Tenggat: {nextMonev.formattedDueDate}
                    </div>
                  </div>
                  <div className="font-mono-num text-3xl sm:text-4xl font-semibold tracking-tight shrink-0">
                    {nextMonevMeta.label}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-[var(--muted)]">
                    Total jadwal aktif:{" "}
                    <span className="font-mono-num font-semibold text-[var(--ink)]">
                      {data.upcomingSchedules.length}
                    </span>
                  </span>
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={busyScheduleId === nextMonev.id}
                    onClick={() => handleCompleteSchedule(nextMonev.id, nextMonev.title)}
                  >
                    <CheckIcon width={15} height={15} />
                    <span>
                      {busyScheduleId === nextMonev.id
                        ? "Menyimpan..."
                        : "Tandai Monev Selesai"}
                    </span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="rounded-md border border-[var(--border)] bg-[var(--inset)] p-4 space-y-3">
                <p className="text-sm text-[var(--ink)] font-medium">
                  Belum ada jadwal Monev aktif.
                </p>
                <p className="text-sm text-[var(--muted)]">
                  Tambahkan tanggal Monev mingguan atau bulanan agar countdown dan pengingat H-3, H-1, Hari-H mulai berjalan.
                </p>
                <Link
                  href="/settings#jadwal-monev"
                  className={buttonVariants({ variant: "secondary", size: "sm" })}
                >
                  Tambah Jadwal Monev
                </Link>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellIcon width={18} height={18} />
              Pengingat &amp; Jadwal Kerja
            </CardTitle>
            <CardDescription>
              Ringkasan kanal notifikasi, hari WFH, dan libur nasional.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                <dt className="text-[var(--muted)]">Pengingat harian</dt>
                <dd className="font-mono-num text-right text-xs font-semibold text-[var(--ink)]">
                  {settings.dailyReminderEnabled ? reminderLabel : "Nonaktif"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                <dt className="text-[var(--muted)]">Jadwal WFH</dt>
                <dd className="font-medium text-[var(--ink)]">
                  {wfhLabels.length > 0 ? wfhLabels.join(", ") : "Tidak ada"}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                <dt className="text-[var(--muted)]">Tanggal merah</dt>
                <dd>
                  <Badge variant={settings.skipHolidays ? "green" : "amber"}>
                    {settings.skipHolidays ? "Dijeda otomatis" : "Tetap ingatkan"}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                <dt className="text-[var(--muted)]">Pengingat WhatsApp</dt>
                <dd>
                  <Badge
                    variant={
                      settings.webhookEnabled && webhookStatus.whatsappConfigured
                        ? "green"
                        : "amber"
                    }
                  >
                    {settings.webhookEnabled && webhookStatus.whatsappConfigured
                      ? `Aktif (${whatsappProviderName(webhookStatus.whatsappProvider)})`
                      : webhookStatus.whatsappConfigured
                      ? "Nonaktif"
                      : "Belum terhubung"}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2.5">
                <dt className="text-[var(--muted)]">Web Push browser</dt>
                <dd>
                  <Badge variant={pushSubscriptionCount > 0 ? "green" : "amber"}>
                    {pushSubscriptionCount > 0
                      ? `${pushSubscriptionCount} perangkat`
                      : "Belum aktif"}
                  </Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--muted)]">Mode tracking</dt>
                <dd className="text-right font-medium text-[var(--ink)]">
                  {modeLabel(settings.trackingMode)}
                </dd>
              </div>
            </dl>

            <div className="flex flex-wrap gap-2 pt-1">
              {settings.trackingMode !== "manual" && (
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={syncing}
                  onClick={handleSync}
                  className="flex-1"
                >
                  <SyncIcon width={15} height={15} />
                  <span>{syncing ? "Menyinkronkan..." : "Sinkronkan Status"}</span>
                </Button>
              )}
              <Link
                href="/settings#whatsapp"
                className={cn(
                  buttonVariants({ variant: "secondary", size: "sm" }),
                  settings.trackingMode === "manual" ? "w-full" : "flex-1"
                )}
              >
                Atur WhatsApp &amp; Notifikasi
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Compliance Calendar (Periode Aktif / 7 / 30 days) */}
      <ComplianceCalendar
        periodRangeLabel={data.periodCalendar.formattedRange}
        periodDays={data.periodCalendar.days}
        days30={data.calendar30Days}
        summaryPeriod={data.summaryPeriod}
        summary7={data.summary7Days}
        summary30={data.summary30Days}
        togglingDate={togglingDate}
        onToggleDate={handleToggleDate}
      />

      {/* Bottom Split: Upcoming Holidays 2027 + Recent Notifications */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-3">
            <div>
              <CardTitle>Tanggal Merah Terdekat (2027)</CardTitle>
              <CardDescription>
                Referensi SKB 3 Menteri. Pengingat harian otomatis libur pada tanggal ini.
              </CardDescription>
            </div>
            <Link
              href="/settings#daftar-libur"
              className="inline-flex min-h-[44px] items-center rounded-md px-2 text-sm font-semibold text-[var(--accent-link)] hover:underline shrink-0"
            >
              Lihat semua
            </Link>
          </CardHeader>
          <CardContent>
            {data.upcomingHolidays.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">
                Tidak ada tanggal merah tersisa di daftar tahun berjalan.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {data.upcomingHolidays.map((holiday) => (
                  <li
                    key={holiday.dateKey}
                    className="flex flex-col gap-1.5 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[var(--ink)]">
                        {holiday.name}
                      </div>
                      <div className="font-mono-num text-xs text-[var(--muted)]">
                        {holiday.formattedDate}
                      </div>
                    </div>
                    <Badge
                      variant={holiday.kind === "cuti_bersama" ? "amber" : "neutral"}
                      className="self-start sm:self-center shrink-0"
                    >
                      {holiday.kind === "cuti_bersama" ? "Cuti Bersama" : "Libur Nasional"}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Riwayat Notifikasi Terbaru</CardTitle>
            <CardDescription>
              Catatan 10 pengiriman terakhir dari scheduler atau tombol uji kirim.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.recentNotifications.length === 0 ? (
              <div className="rounded-md border border-[var(--border)] bg-[var(--inset)] p-4 text-sm text-[var(--muted)]">
                Belum ada notifikasi yang tercatat. Gunakan tombol{" "}
                <span className="font-semibold text-[var(--ink)]">Test Kirim Notifikasi</span>{" "}
                di halaman Pengaturan untuk memverifikasi kanal Anda.
              </div>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {data.recentNotifications.map((entry) => (
                  <li
                    key={entry.id}
                    className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-semibold text-[var(--ink)]">
                          {notificationTypeLabel(entry.type)}
                        </span>
                        <span className="text-xs font-medium text-[var(--muted)]">
                          via {channelLabel(entry.channel)}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--muted)] break-words">
                        {entry.errorDetail || entry.message}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono-num text-xs text-[var(--muted)]">
                        {formatWitaDateTime(entry.createdAt, settings.timezone)} WITA
                      </span>
                      <Badge
                        variant={
                          entry.status === "sent"
                            ? "green"
                            : entry.status === "failed"
                            ? "red"
                            : "amber"
                        }
                      >
                        {entry.status === "sent"
                          ? "Terkirim"
                          : entry.status === "failed"
                          ? "Gagal"
                          : "Dilewati"}
                      </Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
