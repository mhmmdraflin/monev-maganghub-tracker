import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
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
} from "@/lib/time";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await ensureAppSettings();
    const timeZone = settings.timezone || DEFAULT_TIMEZONE;
    const now = new Date();
    const todayKey = getDateKeyInTz(now, timeZone);
    const currentTimeWita = getTimeHHMMInTz(now, timeZone);

    const recent30Keys = getRecentDateKeys(todayKey, 30);
    const oldestKey = recent30Keys[0];

    const [logs, schedules, recentNotifications, pushSubscriptionCount] = await Promise.all([
      prisma.dailyLogStatus.findMany({
        where: { dateKey: { gte: oldestKey, lte: todayKey } },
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

    const calendar30Days = recent30Keys.map((dateKey) => {
      const entry = logMap.get(dateKey);
      const isToday = dateKey === todayKey;
      const isFilled = entry?.status === "filled";
      const status: "filled" | "pending_today" | "missed" = isFilled
        ? "filled"
        : isToday
        ? "pending_today"
        : "missed";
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
      };
    });

    const last7 = calendar30Days.slice(-7);
    const summary7Days = {
      filled: last7.filter((d) => d.status === "filled").length,
      missed: last7.filter((d) => d.status === "missed").length,
      total: last7.length,
    };
    const summary30Days = {
      filled: calendar30Days.filter((d) => d.status === "filled").length,
      missed: calendar30Days.filter((d) => d.status === "missed").length,
      total: calendar30Days.length,
    };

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

    return NextResponse.json({
      settings: {
        portalUrl: settings.portalUrl,
        timezone: settings.timezone,
        dailyReminderTime: settings.dailyReminderTime,
        dailyReminderEnabled: settings.dailyReminderEnabled,
        monevReminderEnabled: settings.monevReminderEnabled,
        webPushEnabled: settings.webPushEnabled,
        webhookEnabled: settings.webhookEnabled,
        trackingMode: settings.trackingMode,
        lastSyncAt: settings.lastSyncAt ? settings.lastSyncAt.toISOString() : null,
      },
      today: {
        dateKey: todayKey,
        formattedDate: formatIndonesianDate(todayKey),
        currentTimeWita,
        isPastReminderTime: currentTimeWita >= settings.dailyReminderTime,
        status: todayLog?.status === "filled" ? "filled" : "pending",
        markedAt: todayLog?.markedAt ? todayLog.markedAt.toISOString() : null,
        source: todayLog?.source ?? "manual",
      },
      nextMonev,
      upcomingSchedules,
      calendar30Days,
      summary7Days,
      summary30Days,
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
      webhookStatus: getWebhookConfigStatus(),
    });
  } catch (error) {
    console.error("GET /api/dashboard error:", error);
    return NextResponse.json(
      { error: "Gagal memuat data dashboard tracking." },
      { status: 500 }
    );
  }
}
