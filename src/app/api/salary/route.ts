import { NextRequest, NextResponse } from "next/server";
import { getDayScheduleInfo, parseWfhDays } from "@/lib/holidays";
import { prisma } from "@/lib/prisma";
import {
  calculatePeriodSalary,
  getPeriodByOffset,
  type SalaryMode,
} from "@/lib/salary";
import { ensureAppSettings } from "@/lib/scheduler";
import {
  DEFAULT_TIMEZONE,
  formatIndonesianDate,
  formatIndonesianShortDate,
  getDateKeyInTz,
} from "@/lib/time";

export const dynamic = "force-dynamic";

const ALLOWED_SALARY_MODES = new Set<SalaryMode>(["monthly", "daily"]);
const MAX_MONEY = 1_000_000_000;

export async function GET(request: NextRequest) {
  try {
    const rawOffset = request.nextUrl.searchParams.get("offset") ?? "0";
    const parsedOffset = Number.parseInt(rawOffset, 10);
    const offset = Number.isNaN(parsedOffset)
      ? 0
      : Math.max(-12, Math.min(24, parsedOffset));

    const settings = await ensureAppSettings();
    const timeZone = settings.timezone || DEFAULT_TIMEZONE;
    const todayKey = getDateKeyInTz(new Date(), timeZone);
    const wfhDays = parseWfhDays(settings.wfhDays);
    const scheduleOpts = { skipHolidays: settings.skipHolidays, wfhDays };

    const period = getPeriodByOffset(settings.periodStartDate, offset);
    const logs = await prisma.dailyLogStatus.findMany({
      where: { dateKey: { gte: period.startDate, lte: period.endDate } },
    });
    const logMap = new Map(logs.map((entry) => [entry.dateKey, entry]));

    let totalWorkdays = 0;
    let wfoWorkdays = 0;
    let wfhWorkdays = 0;
    let holidayCount = 0;
    let filledWorkdays = 0;
    let filledWfo = 0;
    let filledWfh = 0;
    let missedWorkdays = 0;
    let remainingWorkdays = 0;

    const namedHolidays: Array<{
      dateKey: string;
      shortDate: string;
      formattedDate: string;
      name: string;
      kind: "libur_nasional" | "cuti_bersama";
    }> = [];

    for (const dateKey of period.dateKeys) {
      const info = getDayScheduleInfo(dateKey, scheduleOpts);
      const entry = logMap.get(dateKey);
      const isFilled = entry?.status === "filled";
      const isPast = dateKey < todayKey;
      const isTodayOrFuture = dateKey >= todayKey;

      if (info.holidayKind === "libur_nasional" || info.holidayKind === "cuti_bersama") {
        const short = formatIndonesianShortDate(dateKey);
        namedHolidays.push({
          dateKey,
          shortDate: `${short.dateNum} ${short.monthShort}`,
          formattedDate: formatIndonesianDate(dateKey),
          name: info.holidayName || "Hari Libur",
          kind: info.holidayKind,
        });
      }

      if (info.isHoliday) {
        holidayCount += 1;
        if (isFilled) {
          filledWorkdays += 1;
        }
        continue;
      }

      totalWorkdays += 1;
      if (info.workMode === "wfh") {
        wfhWorkdays += 1;
      } else {
        wfoWorkdays += 1;
      }

      if (isFilled) {
        filledWorkdays += 1;
        if (info.workMode === "wfh") {
          filledWfh += 1;
        } else {
          filledWfo += 1;
        }
      } else if (isPast) {
        missedWorkdays += 1;
      } else if (isTodayOrFuture) {
        remainingWorkdays += 1;
      }
    }

    const mode: SalaryMode =
      settings.salaryMode === "daily" ? "daily" : "monthly";
    const calculation = calculatePeriodSalary({
      mode,
      baseAmount: settings.salaryAmount,
      allowance: settings.salaryAllowance,
      totalWorkdays,
      filledWorkdays,
      missedWorkdays,
      remainingWorkdays,
    });

    return NextResponse.json({
      period: {
        offset: period.offset,
        periodNumber: period.periodNumber,
        startDate: period.startDate,
        endDate: period.endDate,
        formattedRange: period.formattedRange,
      },
      todayKey,
      counts: {
        totalDays: period.dateKeys.length,
        totalWorkdays,
        wfoWorkdays,
        wfhWorkdays,
        holidayCount,
        filledWorkdays,
        filledWfo,
        filledWfh,
        missedWorkdays,
        remainingWorkdays,
      },
      config: {
        salaryMode: mode,
        salaryAmount: settings.salaryAmount,
        salaryAllowance: settings.salaryAllowance,
      },
      calculation,
      namedHolidays,
    });
  } catch (error) {
    console.error("GET /api/salary error:", error);
    return NextResponse.json(
      { error: "Gagal menghitung estimasi gaji periode." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = (await request.json()) as Partial<{
      salaryMode: string;
      salaryAmount: number;
      salaryAllowance: number;
    }>;

    const data: {
      salaryMode?: SalaryMode;
      salaryAmount?: number;
      salaryAllowance?: number;
    } = {};

    if (body.salaryMode !== undefined) {
      if (!ALLOWED_SALARY_MODES.has(body.salaryMode as SalaryMode)) {
        return NextResponse.json(
          { error: "Skema gaji harus 'monthly' atau 'daily'." },
          { status: 400 }
        );
      }
      data.salaryMode = body.salaryMode as SalaryMode;
    }

    if (body.salaryAmount !== undefined) {
      const value = Number(body.salaryAmount);
      if (!Number.isFinite(value) || value < 0 || value > MAX_MONEY) {
        return NextResponse.json(
          { error: "Nominal gaji tidak valid (0 sampai 1.000.000.000)." },
          { status: 400 }
        );
      }
      data.salaryAmount = Math.round(value);
    }

    if (body.salaryAllowance !== undefined) {
      const value = Number(body.salaryAllowance);
      if (!Number.isFinite(value) || value < 0 || value > MAX_MONEY) {
        return NextResponse.json(
          { error: "Nominal tunjangan tidak valid (0 sampai 1.000.000.000)." },
          { status: 400 }
        );
      }
      data.salaryAllowance = Math.round(value);
    }

    await ensureAppSettings();
    const updated = await prisma.appSettings.update({
      where: { id: 1 },
      data,
    });

    return NextResponse.json({
      ok: true,
      config: {
        salaryMode: updated.salaryMode === "daily" ? "daily" : "monthly",
        salaryAmount: updated.salaryAmount,
        salaryAllowance: updated.salaryAllowance,
      },
    });
  } catch (error) {
    console.error("PATCH /api/salary error:", error);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan gaji." },
      { status: 500 }
    );
  }
}
