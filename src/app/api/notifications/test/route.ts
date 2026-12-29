import { NextRequest, NextResponse } from "next/server";
import { buildTestNotificationCopy } from "@/lib/message-templates";
import { sendNotificationAllChannels } from "@/lib/notifications";
import { ensureAppSettings } from "@/lib/scheduler";
import { DEFAULT_TIMEZONE, formatDateTimeWita } from "@/lib/time";

export async function POST(request: NextRequest) {
  try {
    let channel: "whatsapp" | undefined;
    try {
      const body = (await request.json()) as { channel?: string };
      if (body?.channel === "whatsapp") {
        channel = "whatsapp";
      }
    } catch {
      // Optional empty body means test all enabled channels.
    }

    const settings = await ensureAppSettings();
    const nowLabel = formatDateTimeWita(new Date(), settings.timezone || DEFAULT_TIMEZONE);
    const copy = buildTestNotificationCopy({
      nowLabelWita: nowLabel,
      dailyReminderTime: settings.dailyReminderTime,
    });

    const outcome = await sendNotificationAllChannels({
      type: "test",
      title: copy.title,
      message: copy.message,
      portalUrl: settings.portalUrl,
      settings,
      onlyChannel: channel,
    });

    return NextResponse.json({
      ok: true,
      results: outcome.results,
    });
  } catch (error) {
    console.error("POST /api/notifications/test error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal mengirim notifikasi uji coba." },
      { status: 500 }
    );
  }
}
