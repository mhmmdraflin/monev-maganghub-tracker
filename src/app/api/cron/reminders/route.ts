import { NextRequest, NextResponse } from "next/server";
import { runReminderCheck } from "@/lib/scheduler";

export const dynamic = "force-dynamic";

function isAuthorized(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return true;
  const header = request.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

async function handle(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const summary = await runReminderCheck(new Date());
    return NextResponse.json({ ok: true, ...summary });
  } catch (error) {
    console.error("/api/cron/reminders error:", error);
    return NextResponse.json(
      { ok: false, error: "Gagal menjalankan pemeriksaan pengingat." },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  return handle(request);
}

export async function POST(request: NextRequest) {
  return handle(request);
}
