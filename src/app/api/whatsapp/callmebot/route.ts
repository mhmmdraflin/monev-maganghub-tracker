import { NextRequest, NextResponse } from "next/server";
import { buildTestNotificationCopy } from "@/lib/message-templates";
import {
  buildCallMeBotPreviewUrl,
  maskSecret,
  resolveEffectiveWhatsappConfig,
  sendNotificationAllChannels,
} from "@/lib/notifications";
import { ensureAppSettings } from "@/lib/scheduler";
import { DEFAULT_TIMEZONE, formatDateTimeWita } from "@/lib/time";

export const dynamic = "force-dynamic";

const ACTIVATION_PAGE_URL =
  "https://www.callmebot.com/blog/free-api-whatsapp-messages/";

export async function GET() {
  try {
    const settings = await ensureAppSettings();
    const wa = resolveEffectiveWhatsappConfig(settings);
    const isCallMeBot = wa.provider === "callmebot";
    const phone = isCallMeBot && wa.target ? `+${wa.target}` : "";

    return NextResponse.json({
      provider: wa.provider,
      configured: isCallMeBot && wa.configured,
      phone,
      apiKeyPreview: isCallMeBot ? maskSecret(wa.apiKey) : null,
      sampleUrl: buildCallMeBotPreviewUrl({
        phone: wa.target || settings.whatsappTarget || "6281234567890",
        portalUrl: settings.portalUrl,
      }),
      activationPageUrl: ACTIVATION_PAGE_URL,
    });
  } catch (error) {
    console.error("GET /api/whatsapp/callmebot error:", error);
    return NextResponse.json(
      { error: "Gagal memuat informasi API CallMeBot." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    let customMessage = "";
    try {
      const body = (await request.json()) as { message?: string };
      if (typeof body?.message === "string") {
        customMessage = body.message.trim().slice(0, 500);
      }
    } catch {
      // Optional JSON body.
    }

    const settings = await ensureAppSettings();
    const wa = resolveEffectiveWhatsappConfig(settings);

    if (wa.provider !== "callmebot" || !wa.configured) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "CallMeBot belum dikonfigurasi. Pilih CallMeBot, isi nomor WA tujuan dan API Key di /settings#whatsapp, lalu simpan.",
          activationPageUrl: ACTIVATION_PAGE_URL,
        },
        { status: 400 }
      );
    }

    const nowLabel = formatDateTimeWita(
      new Date(),
      settings.timezone || DEFAULT_TIMEZONE
    );
    const copy = buildTestNotificationCopy({
      nowLabelWita: nowLabel,
      dailyReminderTime: settings.dailyReminderTime,
    });
    const outcome = await sendNotificationAllChannels({
      type: "test",
      title: copy.title,
      message: customMessage || copy.message,
      portalUrl: settings.portalUrl,
      settings,
      onlyChannel: "whatsapp",
    });

    const result = outcome.results[0];
    return NextResponse.json(
      {
        ok: result?.status === "sent",
        result,
        endpointPreview: buildCallMeBotPreviewUrl({
          phone: wa.target,
          portalUrl: settings.portalUrl,
        }),
      },
      { status: result?.status === "sent" ? 200 : 502 }
    );
  } catch (error) {
    console.error("POST /api/whatsapp/callmebot error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal memanggil API CallMeBot." },
      { status: 500 }
    );
  }
}
