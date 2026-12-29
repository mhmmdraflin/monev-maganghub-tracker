import { NextResponse } from "next/server";
import { ensureAppSettings } from "@/lib/scheduler";
import { syncFromMonevPortal, type TrackingMode } from "@/services/monevSync";

export async function POST() {
  try {
    const settings = await ensureAppSettings();
    const allowed: TrackingMode[] = ["manual", "sync_mock", "sync_api"];
    const mode: TrackingMode = allowed.includes(settings.trackingMode as TrackingMode)
      ? (settings.trackingMode as TrackingMode)
      : "manual";

    const result = await syncFromMonevPortal(mode);
    return NextResponse.json(result, { status: result.ok ? 200 : 400 });
  } catch (error) {
    console.error("POST /api/sync error:", error);
    return NextResponse.json(
      { ok: false, message: "Gagal menjalankan sinkronisasi read-only." },
      { status: 500 }
    );
  }
}
