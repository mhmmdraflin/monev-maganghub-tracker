import type { AppSettings } from "@prisma/client";
import cron from "node-cron";
import { prisma } from "@/lib/prisma";
import { getDayScheduleInfo, parseWfhDays } from "@/lib/holidays";
import { sendNotificationAllChannels, type ChannelDispatchResult } from "@/lib/notifications";
import {
  DEFAULT_TIMEZONE,
  diffCalendarDays,
  formatIndonesianDate,
  getDateKeyInTz,
  getTimeHHMMInTz,
} from "@/lib/time";

export async function ensureAppSettings(): Promise<AppSettings> {
  return prisma.appSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      portalUrl: process.env.MONEV_PORTAL_URL || "https://monev.maganghub.kemnaker.go.id/dashboard",
      timezone: DEFAULT_TIMEZONE,
      dailyReminderTime: "16:00",
      dailyReminderEnabled: true,
      monevReminderEnabled: true,
      webPushEnabled: true,
      webhookEnabled: false,
      trackingMode: "manual",
      wfhDays: "5",
      skipHolidays: true,
      periodStartDate: "2026-12-14",
    },
  });
}

export interface ReminderCheckSummary {
  checkedAtWita: string;
  todayKey: string;
  currentTimeWita: string;
  triggeredCount: number;
  details: Array<{
    type: string;
    dedupKey: string;
    skippedDuplicate: boolean;
    results: ChannelDispatchResult[];
  }>;
}

export async function runReminderCheck(now: Date = new Date()): Promise<ReminderCheckSummary> {
  const settings = await ensureAppSettings();
  const timeZone = settings.timezone || DEFAULT_TIMEZONE;
  const todayKey = getDateKeyInTz(now, timeZone);
  const currentTimeWita = getTimeHHMMInTz(now, timeZone);
  const todayInfo = getDayScheduleInfo(todayKey, {
    skipHolidays: settings.skipHolidays,
    wfhDays: parseWfhDays(settings.wfhDays),
  });

  const details: ReminderCheckSummary["details"] = [];

  // 1. Daily logbook reminder (only on workdays when today's status is not yet filled).
  if (
    settings.dailyReminderEnabled &&
    !todayInfo.isHoliday &&
    currentTimeWita >= settings.dailyReminderTime
  ) {
    const todayLog = await prisma.dailyLogStatus.findUnique({
      where: { dateKey: todayKey },
    });

    if (todayLog?.status !== "filled") {
      const dedupKey = `daily:${todayKey}`;
      const isWfh = todayInfo.workMode === "wfh";
      const outcome = await sendNotificationAllChannels({
        type: "daily_reminder",
        dedupKey,
        title: isWfh
          ? "Pengingat Logbook Maganghub (WFH)"
          : "Pengingat Logbook Maganghub",
        message: `${
          isWfh ? "Hari ini jadwal WFH. " : ""
        }Status logbook ${formatIndonesianDate(todayKey)} masih Belum Diisi (jadwal pengingat ${
          settings.dailyReminderTime
        } WITA). Isi langsung di portal resmi lalu tandai selesai di tracker.`,
        portalUrl: settings.portalUrl,
        settings,
      });

      details.push({
        type: "daily_reminder",
        dedupKey,
        skippedDuplicate: outcome.skippedDuplicate,
        results: outcome.results,
      });
    }
  }

  // 2. Monev deadline reminders on H-3, H-1, and Hari-H.
  if (settings.monevReminderEnabled) {
    const schedules = await prisma.monevSchedule.findMany({
      where: { isCompleted: false },
      orderBy: { dueDate: "asc" },
    });

    for (const schedule of schedules) {
      const daysLeft = diffCalendarDays(todayKey, schedule.dueDate);
      let rule: { type: "monev_h3" | "monev_h1" | "monev_h0"; label: string; suffix: string } | null = null;

      if (daysLeft === 3) {
        rule = { type: "monev_h3", label: "H-3", suffix: "h3" };
      } else if (daysLeft === 1) {
        rule = { type: "monev_h1", label: "H-1", suffix: "h1" };
      } else if (daysLeft === 0) {
        rule = { type: "monev_h0", label: "Hari-H", suffix: "h0" };
      }

      if (!rule) continue;

      const dedupKey = `monev:${schedule.id}:${rule.suffix}`;
      const outcome = await sendNotificationAllChannels({
        type: rule.type,
        dedupKey,
        title: `Tenggat Monev ${rule.label}: ${schedule.title}`,
        message: `Jadwal "${schedule.title}" jatuh tempo pada ${formatIndonesianDate(schedule.dueDate)} (${rule.label}). Pastikan laporan sudah dikirim di portal Monev Maganghub.`,
        portalUrl: settings.portalUrl,
        settings,
      });

      details.push({
        type: rule.type,
        dedupKey,
        skippedDuplicate: outcome.skippedDuplicate,
        results: outcome.results,
      });
    }
  }

  const triggeredCount = details.filter((d) => !d.skippedDuplicate).length;

  return {
    checkedAtWita: `${todayKey} ${currentTimeWita} WITA`,
    todayKey,
    currentTimeWita,
    triggeredCount,
    details,
  };
}

const globalForCron = globalThis as unknown as {
  __monevCronStarted?: boolean;
};

export function startLocalScheduler(): void {
  if (globalForCron.__monevCronStarted) return;
  globalForCron.__monevCronStarted = true;

  // Check every minute in WITA so user-configured dailyReminderTime triggers promptly.
  cron.schedule(
    "* * * * *",
    () => {
      runReminderCheck(new Date()).catch((error) => {
        console.error("[scheduler] Reminder check failed:", error);
      });
    },
    {
      timezone: DEFAULT_TIMEZONE,
    }
  );

  console.log(`[scheduler] Local reminder cron started (timezone: ${DEFAULT_TIMEZONE}).`);
}
