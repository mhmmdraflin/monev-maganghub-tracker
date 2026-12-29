import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  getDayScheduleInfo,
  getPeriodDateKeys,
  getUpcomingHolidays,
  parseWfhDays,
} from "@/lib/holidays";
import { getWebhookConfigStatus } from "@/lib/notifications";
import { ensureAppSettings } from "@/lib/scheduler";
import {
  DEFAULT_TIMEZONE,
  diffCalendarDays,
  formatIndonesianDate,
  formatIndonesianShortDate,
  getDateKeyInTz,
  getRecentDateKeys,
  getTimeHHMMInTz,
  parseReminderTimes,
} from "@/lib/time";

export const dynamic = "force-dynamic";

type CalendarStatus = "filled" | "pending_today" | "missed" | "holiday" | "upcoming";

export async function GET() {
  try {
    const settings = await ensureAppSettings();
    const timeZone = settings.timezone || DEFAULT_TIMEZONE;
    const now = new Date();
    const todayKey = getDateKeyInTz(now, timeZone);
    const currentTimeWita = getTimeHHMMInTz(now, timeZone);

    const wfhDays = parseWfhDays(settings.wfhDays);
    const skipHolidays = settings.skipHolidays;
    const scheduleOpts = { skipHolidays, wfhDays };
    const todayInfo = getDayScheduleInfo(todayKey, scheduleOpts);

    const recent30Keys = getRecentDateKeys(todayKey, 30);
    const period = getPeriodDateKeys(settings.periodStartDate);
    const allKeys = [...recent30Keys, ...period.dateKeys].sort();
    const minKey = allKeys[0];
    const maxKey = allKeys[allKeys.length - 1];

    const [logs, schedules, recentNotifications, pushSubscriptionCount] = await Promise.all([
      prisma.dailyLogStatus.findMany({
        where: { dateKey: { gte: minKey, lte: maxKey } },
      }),
      prisma.monevSchedule.findMany({
        where: { isCompleted: false },
        orderBy: { dueDate: "asc" },
      }),
      prisma.notificationLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 10,
      }),
      prisma.pushSubscription.count(),
    ]);

    const logMap = new Map(logs.map((entry) => [entry.dateKey, entry]));
    const todayLog = logMap.get(todayKey);

    function mapDay(dateKey: string) {
      const entry = logMap.get(dateKey);
      const isToday = dateKey === todayKey;
      const isFuture = dateKey > todayKey;
      const info = getDayScheduleInfo(dateKey, scheduleOpts);
      const isFilled = entry?.status === "filled";

      let status: CalendarStatus;
      if (isFilled) {
        status = "filled";
      } else if (info.isHoliday) {
        status = "holiday";
      } else if (isFuture) {
        status = "upcoming";
      } else if (isToday) {
        status = "pending_today";
      } else {
        status = "missed";
      }

      const short = formatIndonesianShortDate(dateKey);
      return {
        dateKey,
        dayLabel: short.dayLabel,
        dateNum: short.dateNum,
        monthShort: short.monthShort,
        formattedDate: formatIndonesianDate(dateKey),
        status,
        source: entry?.source ?? null,
        markedAt: entry?.markedAt ? entry.markedAt.toISOString() : null,
        isToday,
        isFuture,
        dayOfWeek: info.dayOfWeek,
        isWeekend: info.isWeekend,
        isHoliday: info.isHoliday,
        holidayName: info.holidayName,
        holidayKind: info.holidayKind,
        workMode: info.workMode,
      };
    }

    const calendar30Days = recent30Keys.map(mapDay);
    const periodDays = period.dateKeys.map(mapDay);

    function summarize(days: ReturnType<typeof mapDay>[]) {
      return {
        filled: days.filter((d) => d.status === "filled").length,
        missed: days.filter((d) => d.status === "missed").length,
        workdaysElapsed: days.filter((d) => !d.isHoliday && !d.isFuture).length,
        holidayCount: days.filter((d) => d.isHoliday).length,
        totalWorkdays: days.filter((d) => !d.isHoliday).length,
        total: days.length,
      };
    }

    const summary7Days = summarize(calendar30Days.slice(-7));
    const summary30Days = summarize(calendar30Days);
    const summaryPeriod = summarize(periodDays);

    const upcomingSchedules = schedules.map((schedule) => ({
      id: schedule.id,
      title: schedule.title,
      frequency: schedule.frequency,
      dueDate: schedule.dueDate,
      formattedDueDate: formatIndonesianDate(schedule.dueDate),
      daysLeft: diffCalendarDays(todayKey, schedule.dueDate),
      isCompleted: schedule.isCompleted,
    }));

    const nextMonev = upcomingSchedules[0] ?? null;
    const reminderSlots = parseReminderTimes(settings.dailyReminderTime);
    const firstSlot = reminderSlots[0] ?? "16:00";

    return NextResponse.json({
      settings: {
        portalUrl: settings.portalUrl,
        timezone: settings.timezone,
        dailyReminderTime: settings.dailyReminderTime,
        dailyReminderTimes: reminderSlots,
        dailyReminderEnabled: settings.dailyReminderEnabled,
        monevReminderEnabled: settings.monevReminderEnabled,
        webPushEnabled: settings.webPushEnabled,
        webhookEnabled: settings.webhookEnabled,
        trackingMode: settings.trackingMode,
        wfhDays,
        skipHolidays,
        periodStartDate: period.startDate,
        periodEndDate: period.endDate,
        lastSyncAt: settings.lastSyncAt ? settings.lastSyncAt.toISOString() : null,
      },
      today: {
        dateKey: todayKey,
        formattedDate: formatIndonesianDate(todayKey),
        currentTimeWita,
        isPastReminderTime: currentTimeWita >= firstSlot,
        status: todayLog?.status === "filled" ? "filled" : "pending",
        markedAt: todayLog?.markedAt ? todayLog.markedAt.toISOString() : null,
        source: todayLog?.source ?? "manual",
        isHoliday: todayInfo.isHoliday,
        isWeekend: todayInfo.isWeekend,
        holidayName: todayInfo.holidayName,
        holidayKind: todayInfo.holidayKind,
        workMode: todayInfo.workMode,
      },
      nextMonev,
      upcomingSchedules,
      calendar30Days,
      periodCalendar: {
        startDate: period.startDate,
        endDate: period.endDate,
        formattedRange: `${formatIndonesianShortDate(period.startDate).dateNum} ${
          formatIndonesianShortDate(period.startDate).monthShort
        } ${period.startDate.slice(0, 4)} - ${
          formatIndonesianShortDate(period.endDate).dateNum
        } ${formatIndonesianShortDate(period.endDate).monthShort} ${period.endDate.slice(0, 4)}`,
        days: periodDays,
      },
      summary7Days,
      summary30Days,
      summaryPeriod,
      upcomingHolidays: getUpcomingHolidays(todayKey, 6),
      recentNotifications: recentNotifications.map((n) => ({
        id: n.id,
        type: n.type,
        channel: n.channel,
        title: n.title,
        message: n.message,
        status: n.status,
        errorDetail: n.errorDetail,
        createdAt: n.createdAt.toISOString(),
      })),
      pushSubscriptionCount,
      webhookStatus: getWebhookConfigStatus(settings),
    });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Gagal memuat data dashboard tracking." },
      { status: 500 }
    );
  }
}
