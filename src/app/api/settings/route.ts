import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAllHolidaysList, parseWfhDays, serializeWfhDays } from "@/lib/holidays";
import {
  getWebhookConfigStatus,
  maskSecret,
  normalizeOpenwaApiBase,
  normalizeOpenwaChatId,
  normalizeWhatsappPhone,
  resolveEffectiveWhatsappConfig,
} from "@/lib/notifications";
import { ensureAppSettings } from "@/lib/scheduler";
import {
  isValidDateKey,
  parseReminderTimes,
  serializeReminderTimes,
} from "@/lib/time";

export const dynamic = "force-dynamic";

const ALLOWED_MODES = new Set(["manual", "sync_mock", "sync_api"]);
const ALLOWED_WA_PROVIDERS = new Set(["", "openwa", "fonnte", "wablas", "callmebot"]);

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

    const effectiveWa = resolveEffectiveWhatsappConfig(settings);

    return NextResponse.json({
      settings: {
        portalUrl: settings.portalUrl,
        timezone: settings.timezone,
        dailyReminderTime: settings.dailyReminderTime,
        dailyReminderTimes: parseReminderTimes(settings.dailyReminderTime),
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
      whatsappConfig: {
        provider: settings.whatsappProvider || "",
        target: settings.whatsappTarget || "",
        wablasDomain: settings.whatsappWablasDomain || "",
        openwaUrl: settings.whatsappOpenwaUrl || "http://localhost:2785",
        openwaSessionId: settings.whatsappOpenwaSessionId || "",
        hasApiKey: Boolean(settings.whatsappApiKey),
        apiKeyPreview: maskSecret(settings.whatsappApiKey),
        effectiveProvider: effectiveWa.provider,
        configured: effectiveWa.configured,
        source: effectiveWa.source,
      },
      holidaysList: getAllHolidaysList(),
      pushSubscriptionCount,
      webhookStatus: getWebhookConfigStatus(settings),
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
      dailyReminderTimes: string[];
      dailyReminderEnabled: boolean;
      monevReminderEnabled: boolean;
      webPushEnabled: boolean;
      webhookEnabled: boolean;
      trackingMode: string;
      wfhDays: number[] | string;
      skipHolidays: boolean;
      periodStartDate: string;
      whatsappProvider: string;
      whatsappTarget: string;
      whatsappApiKey: string;
      clearWhatsappApiKey: boolean;
      whatsappWablasDomain: string;
      whatsappOpenwaUrl: string;
      whatsappOpenwaSessionId: string;
    }>;

    const current = await ensureAppSettings();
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

    if (body.dailyReminderTimes !== undefined) {
      const slots = parseReminderTimes(body.dailyReminderTimes);
      if (slots.length === 0) {
        return NextResponse.json(
          { error: "Tambahkan minimal 1 jam pengingat yang valid (contoh: 16:00)." },
          { status: 400 }
        );
      }
      data.dailyReminderTime = serializeReminderTimes(slots);
    } else if (typeof body.dailyReminderTime === "string") {
      const slots = parseReminderTimes(body.dailyReminderTime);
      if (slots.length === 0) {
        return NextResponse.json(
          { error: "Format jam pengingat harus HH:mm (contoh: 16:00,17:00,18:00,19:00)." },
          { status: 400 }
        );
      }
      data.dailyReminderTime = serializeReminderTimes(slots);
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

    let nextProvider = current.whatsappProvider;
    if (typeof body.whatsappProvider === "string") {
      const normalized = body.whatsappProvider.trim().toLowerCase();
      if (!ALLOWED_WA_PROVIDERS.has(normalized)) {
        return NextResponse.json(
          { error: "Layanan WhatsApp tidak valid (openwa, fonnte, callmebot, atau wablas)." },
          { status: 400 }
        );
      }
      data.whatsappProvider = normalized;
      nextProvider = normalized;
    }

    if (typeof body.whatsappTarget === "string") {
      const raw = body.whatsappTarget.trim();
      if (raw === "") {
        data.whatsappTarget = "";
      } else if (nextProvider === "openwa") {
        const chatId = normalizeOpenwaChatId(raw);
        if (!chatId) {
          return NextResponse.json(
            {
              error:
                "Nomor atau Chat ID OpenWA tidak valid. Gunakan 0812xxxx, 62812xxxx@c.us, atau ...@g.us.",
            },
            { status: 400 }
          );
        }
        data.whatsappTarget = chatId;
      } else {
        const normalizedPhone = normalizeWhatsappPhone(raw);
        if (!normalizedPhone) {
          return NextResponse.json(
            { error: "Nomor WhatsApp tidak valid. Gunakan format 0812xxxx atau 62812xxxx." },
            { status: 400 }
          );
        }
        data.whatsappTarget = normalizedPhone;
      }
    }

    if (body.clearWhatsappApiKey === true) {
      data.whatsappApiKey = "";
    } else if (typeof body.whatsappApiKey === "string" && body.whatsappApiKey.trim() !== "") {
      data.whatsappApiKey = body.whatsappApiKey.trim();
    }

    if (typeof body.whatsappWablasDomain === "string") {
      const raw = body.whatsappWablasDomain.trim().replace(/\/+$/, "");
      if (raw !== "" && !isSafeHttpUrl(raw)) {
        return NextResponse.json(
          { error: "Domain server Wablas wajib diawali http:// atau https://." },
          { status: 400 }
        );
      }
      data.whatsappWablasDomain = raw;
    }

    if (typeof body.whatsappOpenwaUrl === "string") {
      const raw = body.whatsappOpenwaUrl.trim();
      if (raw === "") {
        data.whatsappOpenwaUrl = "http://localhost:2785";
      } else if (!isSafeHttpUrl(raw)) {
        return NextResponse.json(
          { error: "URL server OpenWA wajib diawali http:// atau https://." },
          { status: 400 }
        );
      } else {
        data.whatsappOpenwaUrl = normalizeOpenwaApiBase(raw);
      }
    }

    if (typeof body.whatsappOpenwaSessionId === "string") {
      data.whatsappOpenwaSessionId = body.whatsappOpenwaSessionId.trim();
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

    const updated = await prisma.appSettings.update({
      where: { id: 1 },
      data,
    });

    const effectiveWa = resolveEffectiveWhatsappConfig(updated);

    return NextResponse.json({
      ok: true,
      settings: {
        portalUrl: updated.portalUrl,
        timezone: updated.timezone,
        dailyReminderTime: updated.dailyReminderTime,
        dailyReminderTimes: parseReminderTimes(updated.dailyReminderTime),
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
      whatsappConfig: {
        provider: updated.whatsappProvider || "",
        target: updated.whatsappTarget || "",
        wablasDomain: updated.whatsappWablasDomain || "",
        openwaUrl: updated.whatsappOpenwaUrl || "http://localhost:2785",
        openwaSessionId: updated.whatsappOpenwaSessionId || "",
        hasApiKey: Boolean(updated.whatsappApiKey),
        apiKeyPreview: maskSecret(updated.whatsappApiKey),
        effectiveProvider: effectiveWa.provider,
        configured: effectiveWa.configured,
        source: effectiveWa.source,
      },
      webhookStatus: getWebhookConfigStatus(updated),
    });
  } catch (error) {
    console.error("PATCH /api/settings error:", error);
    return NextResponse.json({ error: "Gagal menyimpan pengaturan." }, { status: 500 });
  }
}
