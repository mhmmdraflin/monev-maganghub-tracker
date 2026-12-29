import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatIndonesianDate, isValidDateKey } from "@/lib/time";

export const dynamic = "force-dynamic";

const ALLOWED_FREQUENCIES = new Set(["weekly", "monthly", "custom"]);

export async function GET() {
  try {
    const schedules = await prisma.monevSchedule.findMany({
      orderBy: [{ isCompleted: "asc" }, { dueDate: "asc" }],
    });

    return NextResponse.json({
      schedules: schedules.map((s) => ({
        id: s.id,
        title: s.title,
        frequency: s.frequency,
        dueDate: s.dueDate,
        formattedDueDate: formatIndonesianDate(s.dueDate),
        isCompleted: s.isCompleted,
        completedAt: s.completedAt ? s.completedAt.toISOString() : null,
        createdAt: s.createdAt.toISOString(),
      })),
    });
  } catch (error) {
    console.error("GET /api/schedules error:", error);
    return NextResponse.json({ error: "Gagal memuat daftar jadwal Monev." }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      title?: string;
      frequency?: string;
      dueDate?: string;
    };

    const title = body.title?.trim() ?? "";
    const dueDate = body.dueDate?.trim() ?? "";
    const frequency = body.frequency?.trim() || "monthly";

    if (title.length < 2 || title.length > 100) {
      return NextResponse.json(
        { error: "Judul jadwal wajib diisi (2 sampai 100 karakter)." },
        { status: 400 }
      );
    }
    if (!ALLOWED_FREQUENCIES.has(frequency)) {
      return NextResponse.json(
        { error: "Frekuensi harus weekly, monthly, atau custom." },
        { status: 400 }
      );
    }
    if (!isValidDateKey(dueDate)) {
      return NextResponse.json(
        { error: "Tanggal tenggat wajib berformat YYYY-MM-DD." },
        { status: 400 }
      );
    }

    const schedule = await prisma.monevSchedule.create({
      data: {
        title,
        frequency,
        dueDate,
      },
    });

    return NextResponse.json(
      {
        schedule: {
          id: schedule.id,
          title: schedule.title,
          frequency: schedule.frequency,
          dueDate: schedule.dueDate,
          formattedDueDate: formatIndonesianDate(schedule.dueDate),
          isCompleted: schedule.isCompleted,
          completedAt: null,
          createdAt: schedule.createdAt.toISOString(),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("POST /api/schedules error:", error);
    return NextResponse.json({ error: "Gagal menambahkan jadwal Monev." }, { status: 500 });
  }
}
