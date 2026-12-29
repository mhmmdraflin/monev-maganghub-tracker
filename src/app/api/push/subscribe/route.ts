import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() || null,
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      endpoint?: string;
      keys?: { p256dh?: string; auth?: string };
    };

    const endpoint = body.endpoint?.trim();
    const p256dh = body.keys?.p256dh?.trim();
    const auth = body.keys?.auth?.trim();

    if (!endpoint || !p256dh || !auth) {
      return NextResponse.json(
        { error: "Data langganan Web Push tidak lengkap." },
        { status: 400 }
      );
    }

    const userAgent = request.headers.get("user-agent") ?? undefined;

    await prisma.pushSubscription.upsert({
      where: { endpoint },
      update: { p256dh, auth, userAgent },
      create: { endpoint, p256dh, auth, userAgent },
    });

    const count = await prisma.pushSubscription.count();
    return NextResponse.json({ ok: true, pushSubscriptionCount: count });
  } catch (error) {
    console.error("POST /api/push/subscribe error:", error);
    return NextResponse.json({ error: "Gagal menyimpan langganan Web Push." }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = (await request.json()) as { endpoint?: string };
    const endpoint = body.endpoint?.trim();
    if (!endpoint) {
      return NextResponse.json({ error: "Endpoint wajib diisi." }, { status: 400 });
    }

    await prisma.pushSubscription.deleteMany({ where: { endpoint } });
    const count = await prisma.pushSubscription.count();
    return NextResponse.json({ ok: true, pushSubscriptionCount: count });
  } catch (error) {
    console.error("DELETE /api/push/subscribe error:", error);
    return NextResponse.json({ error: "Gagal menghapus langganan Web Push." }, { status: 500 });
  }
}
