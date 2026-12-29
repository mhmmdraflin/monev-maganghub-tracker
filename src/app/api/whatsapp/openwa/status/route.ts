import { NextResponse } from "next/server";
import { checkOpenwaSessionStatus } from "@/lib/notifications";
import { ensureAppSettings } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const settings = await ensureAppSettings();
    const result = await checkOpenwaSessionStatus(settings);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    console.error("GET /api/whatsapp/openwa/status error:", error);
    return NextResponse.json(
      {
        ok: false,
        sessionStatus: null,
        detail: "Gagal memeriksa status sesi OpenWA.",
      },
      { status: 500 }
    );
  }
}
