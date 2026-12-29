import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { formatIndonesianDate, isValidDateKey } from "@/lib/time";

const ALLOWED_FREQUENCIES = new Set(["weekly", "monthly", "custom"]);

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      title?: string;
      frequency?: string;
      dueDate?: string;
      isCompleted?: boolean;
    };

    const existing = await prisma.monevSchedule.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Jadwal Monev tidak ditemukan." }, { status: 404 });
    }

    const data: {
      title?: string;
      frequency?: string;
      dueDate?: string;
      isCompleted?: boolean;
      completedAt?: Date | null;
    } = {};

    if (typeof body.title === "string") {
      const trimmed = body.title.trim();
      if (trimmed.length < 2 || trimmed.length > 100) {
        return NextResponse.json({ error: "Judul jadwal tidak valid." }, { status: 400 });
      }
      data.title = trimmed;
    }

    if (typeof body.frequency === "string") {
      if (!ALLOWED_FREQUENCIES.has(body.frequency)) {
        return NextResponse.json({ error: "Frekuensi tidak valid." }, { status: 400 });
      }
      data.frequency = body.frequency;
    }

    if (typeof body.dueDate === "string") {
      if (!isValidDateKey(body.dueDate)) {
        return NextResponse.json({ error: "Tanggal tenggat tidak valid." }, { status: 400 });
      }
      data.dueDate = body.dueDate;
    }

    if (typeof body.isCompleted === "boolean") {
      data.isCompleted = body.isCompleted;
      data.completedAt = body.isCompleted ? new Date() : null;
    }

    const updated = await prisma.monevSchedule.update({
      where: { id },
      data,
    });

    return NextResponse.json({
      schedule: {
        id: updated.id,
        title: updated.title,
        frequency: updated.frequency,
        dueDate: updated.dueDate,
        formattedDueDate: formatIndonesianDate(updated.dueDate),
        isCompleted: updated.isCompleted,
        completedAt: updated.completedAt ? updated.completedAt.toISOString() : null,
      },
    });
  } catch (error) {
    console.error("PATCH /api/schedules/[id] error:", error);
    return NextResponse.json({ error: "Gagal memperbarui jadwal Monev." }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await prisma.monevSchedule.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: "Jadwal Monev tidak ditemukan." }, { status: 404 });
    }

    await prisma.monevSchedule.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/schedules/[id] error:", error);
    return NextResponse.json({ error: "Gagal menghapus jadwal Monev." }, { status: 500 });
  }
}
