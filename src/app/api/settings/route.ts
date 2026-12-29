import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAllHolidaysList, parseWfhDays, serializeWfhDays } from "@/lib/holidays";
import { getWebhookConfigStatus } from "@/lib/notifications";
import { ensureAppSettings } from "@/lib/scheduler";
import { isValidDateKey, isValidTimeHHMM } from "@/lib/time";

export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set(["manual", "sync_mock", "sync_api"]);

function isSafeHttpUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export async function GET() {
  try {
    const [settings, pushSubscriptionCount] = await Promise.all([
      ensureAppSettings(),
      prisma.pushSubscription.count(),
    ]);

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
        wfhDays: parseWfhDays(settings.wfhDays),
        skipHolidays: settings.skipHolidays,
        periodStartDate: settings.periodStartDate,
        lastSyncAt: settings.lastSyncAt ? settings.lastSyncAt.toISOString() : null,
      },
      holidaysList: getAllHolidaysList(),
      pushSubscriptionCount,
      webhookStatus: getWebhookConfigStatus(),
    });
  } catch (error) {
    console.error("GET /api/settings error:", error);
    return NextResponse.json({ error: "Gagal memuat pengaturan." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<{
      portalUrl: string;
      dailyReminderTime: string;
      dailyReminderEnabled: boolean;
      monevReminderEnabled: boolean;
      webPushEnabled: boolean;
      webhookEnabled: boolean;
      trackingMode: string;
      wfhDays: number[] | string;
      skipHolidays: boolean;
      periodStartDate: string;
    }>;

    const data: Record<string, string | boolean> = {};

    if (typeof body.portalUrl === "string") {
      const trimmed = body.portalUrl.trim();
      if (!isSafeHttpUrl(trimmed)) {
        return NextResponse.json(
          { error: "URL Portal wajib diawali http:// atau https://." },
          { status: 400 }
        );
      }
      data.portalUrl = trimmed;
    }

    if (typeof body.dailyReminderTime === "string") {
      const trimmed = body.dailyReminderTime.trim();
      if (!isValidTimeHHMM(trimmed)) {
        return NextResponse.json(
          { error: "Format jam pengingat harus HH:mm (contoh: 16:00)." },
          { status: 400 }
        );
      }
      data.dailyReminderTime = trimmed;
    }

    if (typeof body.trackingMode === "string") {
      if (!ALLOWED_MODES.has(body.trackingMode)) {
        return NextResponse.json({ error: "Mode tracking tidak valid." }, { status: 400 });
      }
      data.trackingMode = body.trackingMode;
    }

    if (body.wfhDays !== undefined) {
      if (!Array.isArray(body.wfhDays) && typeof body.wfhDays !== "string") {
        return NextResponse.json({ error: "Format hari WFH tidak valid." }, { status: 400 });
      }
      data.wfhDays = serializeWfhDays(parseWfhDays(body.wfhDays));
    }

    if (typeof body.skipHolidays === "boolean") {
      data.skipHolidays = body.skipHolidays;
    }

    if (typeof body.periodStartDate === "string") {
      const trimmed = body.periodStartDate.trim();
      if (!isValidDateKey(trimmed)) {
        return NextResponse.json(
          { error: "Tanggal mulai periode wajib berformat YYYY-MM-DD." },
          { status: 400 }
        );
      }
      data.periodStartDate = trimmed;
    }

    if (typeof body.dailyReminderEnabled === "boolean") {
      data.dailyReminderEnabled = body.dailyReminderEnabled;
    }
    if (typeof body.monevReminderEnabled === "boolean") {
      data.monevReminderEnabled = body.monevReminderEnabled;
    }
    if (typeof body.webPushEnabled === "boolean") {
      data.webPushEnabled = body.webPushEnabled;
    }
    if (typeof body.webhookEnabled === "boolean") {
      data.webhookEnabled = body.webhookEnabled;
    }

    await ensureAppSettings();
    const updated = await prisma.appSettings.update({
      where: { id: 1 },
      data,
    });

    return NextResponse.json({
      ok: true,
      settings: {
        portalUrl: updated.portalUrl,
        timezone: updated.timezone,
        dailyReminderTime: updated.dailyReminderTime,
        dailyReminderEnabled: updated.dailyReminderEnabled,
        monevReminderEnabled: updated.monevReminderEnabled,
        webPushEnabled: updated.webPushEnabled,
        webhookEnabled: updated.webhookEnabled,
        trackingMode: updated.trackingMode,
        wfhDays: parseWfhDays(updated.wfhDays),
        skipHolidays: updated.skipHolidays,
        periodStartDate: updated.periodStartDate,
        lastSyncAt: updated.lastSyncAt ? updated.lastSyncAt.toISOString() : null,
      },
    });
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json({ error: "Gagal menyimpan pengaturan." }, { status: 500 });
  }
}
