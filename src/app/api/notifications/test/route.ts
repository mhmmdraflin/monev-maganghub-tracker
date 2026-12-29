import { NextResponse } from "next/server";
import { sendNotificationAllChannels } from "@/lib/notifications";
import { ensureAppSettings } from "@/lib/scheduler";
import { DEFAULT_TIMEZONE, formatDateTimeWita } from "@/lib/time";

export async function POST() {
  try {
    const settings = await ensureAppSettings();
    const nowLabel = formatDateTimeWita(new Date(), settings.timezone || DEFAULT_TIMEZONE);

    const outcome = await sendNotificationAllChannels({
      type: "test",
      title: "Uji Notifikasi Monev Maganghub",
      message: `Pengiriman uji coba berhasil dipicu pada ${nowLabel} WITA. Gunakan tombol tautan untuk langsung membuka portal resmi Monev Maganghub.`,
      portalUrl: settings.portalUrl,
      settings,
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
