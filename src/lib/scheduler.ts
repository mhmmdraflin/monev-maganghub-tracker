import type { AppSettings } from "@prisma/client";
import cron from "node-cron";
import { prisma } from "@/lib/prisma";
import { getDayScheduleInfo, parseWfhDays } from "@/lib/holidays";
import {
  buildDailyReminderCopy,
  buildMonevDeadlineCopy,
} from "@/lib/message-templates";
import { sendNotificationAllChannels, type ChannelDispatchResult } from "@/lib/notifications";
import {
  DEFAULT_REMINDER_TIMES,
  DEFAULT_TIMEZONE,
  diffCalendarDays,
  findActiveReminderSlot,
  formatIndonesianDate,
  getDateKeyInTz,
  getTimeHHMMInTz,
  parseReminderTimes,
} from "@/lib/time";

export async function ensureAppSettings(): Promise<AppSettings> {
  return prisma.appSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      portalUrl: process.env.MONEV_PORTAL_URL || "https://monev.maganghub.kemnaker.go.id/dashboard",
      timezone: DEFAULT_TIMEZONE,
      dailyReminderTime: DEFAULT_REMINDER_TIMES,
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

  // 1. Daily logbook reminder (per configured time slot on workdays when status is not yet filled).
  const reminderSlots = parseReminderTimes(settings.dailyReminderTime);
  const activeSlot = findActiveReminderSlot(currentTimeWita, reminderSlots);

  if (settings.dailyReminderEnabled && !todayInfo.isHoliday && activeSlot) {
    const todayLog = await prisma.dailyLogStatus.findUnique({
      where: { dateKey: todayKey },
    });

    if (todayLog?.status !== "filled") {
      const dedupKey = `daily:${todayKey}:${activeSlot.slot}`;
      const isWfh = todayInfo.workMode === "wfh";
      const copy = buildDailyReminderCopy({
        formattedDate: formatIndonesianDate(todayKey),
        reminderTimeWita: activeSlot.slot,
        isWfh,
        slotIndex: activeSlot.index,
        slotTotal: activeSlot.total,
      });
      const outcome = await sendNotificationAllChannels({
        type: "daily_reminder",
        dedupKey,
        title: copy.title,
        message: copy.message,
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
      let rule: {
        type: "monev_h3" | "monev_h1" | "monev_h0";
        label: "H-3" | "H-1" | "Hari-H";
        suffix: string;
      } | null = null;

      if (daysLeft === 3) {
        rule = { type: "monev_h3", label: "H-3", suffix: "h3" };
      } else if (daysLeft === 1) {
        rule = { type: "monev_h1", label: "H-1", suffix: "h1" };
      } else if (daysLeft === 0) {
        rule = { type: "monev_h0", label: "Hari-H", suffix: "h0" };
      }

      if (!rule) continue;

      const dedupKey = `monev:${schedule.id}:${rule.suffix}`;
      const copy = buildMonevDeadlineCopy({
        scheduleTitle: schedule.title,
        formattedDueDate: formatIndonesianDate(schedule.dueDate),
        urgencyLabel: rule.label,
      });
      const outcome = await sendNotificationAllChannels({
        type: rule.type,
        dedupKey,
        title: copy.title,
        message: copy.message,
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
