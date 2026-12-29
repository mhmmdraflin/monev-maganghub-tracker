import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureAppSettings } from "@/lib/scheduler";
import { DEFAULT_TIMEZONE, getDateKeyInTz, isValidDateKey } from "@/lib/time";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { dateKey?: string; status?: string };
    const settings = await ensureAppSettings();
    const todayKey = getDateKeyInTz(new Date(), settings.timezone || DEFAULT_TIMEZONE);

    const dateKey = body.dateKey?.trim() || todayKey;
    const status = body.status;

    if (!isValidDateKey(dateKey)) {
      return NextResponse.json({ error: "Format tanggal tidak valid (YYYY-MM-DD)." }, { status: 400 });
    }
    if (dateKey > todayKey) {
      return NextResponse.json({ error: "Tidak dapat menandai tanggal di masa depan." }, { status: 400 });
    }
    if (status !== "filled" && status !== "pending") {
      return NextResponse.json({ error: "Status harus 'filled' atau 'pending'." }, { status: 400 });
    }

    const now = new Date();
    const record = await prisma.dailyLogStatus.upsert({
      where: { dateKey },
      update: {
        status,
        source: "manual",
        markedAt: status === "filled" ? now : null,
      },
      create: {
        dateKey,
        status,
        source: "manual",
        markedAt: status === "filled" ? now : null,
      },
    });

    return NextResponse.json({
      ok: true,
      entry: {
        dateKey: record.dateKey,
        status: record.status,
        source: record.source,
        markedAt: record.markedAt ? record.markedAt.toISOString() : null,
      },
    });
  } catch (error) {
    console.error("POST /api/tracking error:", error);
    return NextResponse.json({ error: "Gagal menyimpan status tracking." }, { status: 500 });
  }
}
