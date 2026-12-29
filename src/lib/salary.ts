import { getPeriodDateKeys } from "@/lib/holidays";
import { formatIndonesianShortDate, isValidDateKey } from "@/lib/time";

export type SalaryMode = "monthly" | "daily";

export interface PeriodInfo {
  offset: number;
  periodNumber: number;
  startDate: string;
  endDate: string;
  formattedRange: string;
  dateKeys: string[];
}

export interface SalaryCalculationInput {
  mode: SalaryMode;
  baseAmount: number;
  allowance: number;
  totalWorkdays: number;
  filledWorkdays: number;
  missedWorkdays: number;
  remainingWorkdays: number;
}

export interface SalaryCalculationResult {
  mode: SalaryMode;
  dailyRate: number;
  earnedSoFar: number;
  deductionMissed: number;
  projectedGross: number;
  allowance: number;
  projectedTotal: number;
}

function shiftDateKeyByMonths(dateKey: string, offsetMonths: number): string {
  const safe = isValidDateKey(dateKey) ? dateKey : "2026-12-14";
  const [year, month, day] = safe.split("-").map(Number);
  const totalMonths = year * 12 + (month - 1) + offsetMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonthIndex = ((totalMonths % 12) + 12) % 12;
  const maxDay = new Date(Date.UTC(targetYear, targetMonthIndex + 1, 0)).getUTCDate();
  const targetDay = Math.min(day, maxDay);

  return `${targetYear}-${String(targetMonthIndex + 1).padStart(2, "0")}-${String(
    targetDay
  ).padStart(2, "0")}`;
}

export function getPeriodByOffset(baseStartDate: string, offsetMonths: number): PeriodInfo {
  const safeOffset = Number.isFinite(offsetMonths)
    ? Math.max(-12, Math.min(24, Math.trunc(offsetMonths)))
    : 0;
  const shiftedStart = shiftDateKeyByMonths(baseStartDate, safeOffset);
  const range = getPeriodDateKeys(shiftedStart);
  const startShort = formatIndonesianShortDate(range.startDate);
  const endShort = formatIndonesianShortDate(range.endDate);

  return {
    offset: safeOffset,
    periodNumber: Math.max(1, 1 + safeOffset),
    startDate: range.startDate,
    endDate: range.endDate,
    formattedRange: `${startShort.dateNum} ${startShort.monthShort} ${range.startDate.slice(
      0,
      4
    )} - ${endShort.dateNum} ${endShort.monthShort} ${range.endDate.slice(0, 4)}`,
    dateKeys: range.dateKeys,
  };
}

export function calculatePeriodSalary(
  input: SalaryCalculationInput
): SalaryCalculationResult {
  const baseAmount = Math.max(0, Math.round(input.baseAmount));
  const allowance = Math.max(0, Math.round(input.allowance));
  const totalWorkdays = Math.max(0, input.totalWorkdays);
  const filledWorkdays = Math.max(0, input.filledWorkdays);
  const missedWorkdays = Math.max(0, input.missedWorkdays);
  const remainingWorkdays = Math.max(0, input.remainingWorkdays);

  if (input.mode === "daily") {
    const dailyRate = baseAmount;
    const earnedSoFar = Math.round(dailyRate * filledWorkdays);
    const deductionMissed = Math.round(dailyRate * missedWorkdays);
    const projectedGross = Math.round(dailyRate * (filledWorkdays + remainingWorkdays));
    return {
      mode: "daily",
      dailyRate,
      earnedSoFar,
      deductionMissed,
      projectedGross,
      allowance,
      projectedTotal: projectedGross + allowance,
    };
  }

  const dailyRate = totalWorkdays > 0 ? Math.round(baseAmount / totalWorkdays) : 0;
  const rawDailyRate = totalWorkdays > 0 ? baseAmount / totalWorkdays : 0;
  const earnedSoFar = Math.round(rawDailyRate * filledWorkdays);
  const deductionMissed = Math.round(rawDailyRate * missedWorkdays);
  const projectedGross = Math.max(0, baseAmount - deductionMissed);

  return {
    mode: "monthly",
    dailyRate,
    earnedSoFar,
    deductionMissed,
    projectedGross,
    allowance,
    projectedTotal: projectedGross + allowance,
  };
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}
