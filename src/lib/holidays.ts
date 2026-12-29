import { addDaysToDateKey, formatIndonesianDate, getUtcTimestampFromDateKey, isValidDateKey } from "@/lib/time";

export type HolidayKind = "libur_nasional" | "cuti_bersama";

export interface HolidayDefinition {
  name: string;
  kind: HolidayKind;
}

export interface HolidayEntry extends HolidayDefinition {
  dateKey: string;
  formattedDate: string;
}

/**
 * Daftar Hari Libur Nasional dan Cuti Bersama Indonesia (SKB 3 Menteri)
 * untuk Desember 2026 dan seluruh tahun 2027.
 */
export const INDONESIA_HOLIDAYS: Record<string, HolidayDefinition> = {
  // Desember 2026 (termasuk pada Periode 1: 14 Des 2026 - 13 Jan 2027)
  "2026-12-24": { name: "Cuti Bersama Hari Raya Natal", kind: "cuti_bersama" },
  "2026-12-25": { name: "Hari Raya Natal (Kelahiran Yesus Kristus)", kind: "libur_nasional" },

  // Tahun 2027 (18 Libur Nasional + 8 Cuti Bersama)
  "2027-01-01": { name: "Tahun Baru 2027 Masehi", kind: "libur_nasional" },
  "2027-01-05": { name: "Isra Mikraj Nabi Muhammad SAW 1448 H", kind: "libur_nasional" },
  "2027-02-05": { name: "Cuti Bersama Tahun Baru Imlek", kind: "cuti_bersama" },
  "2027-02-06": { name: "Tahun Baru Imlek 2578 Kongzili", kind: "libur_nasional" },
  "2027-03-08": { name: "Hari Suci Nyepi (Tahun Baru Saka 1949)", kind: "libur_nasional" },
  "2027-03-09": { name: "Cuti Bersama Idulfitri 1448 H", kind: "cuti_bersama" },
  "2027-03-10": { name: "Hari Raya Idulfitri 1448 H", kind: "libur_nasional" },
  "2027-03-11": { name: "Hari Raya Idulfitri 1448 H", kind: "libur_nasional" },
  "2027-03-12": { name: "Cuti Bersama Idulfitri 1448 H", kind: "cuti_bersama" },
  "2027-03-15": { name: "Cuti Bersama Idulfitri 1448 H", kind: "cuti_bersama" },
  "2027-03-25": { name: "Cuti Bersama Wafat Yesus Kristus", kind: "cuti_bersama" },
  "2027-03-26": { name: "Wafat Yesus Kristus", kind: "libur_nasional" },
  "2027-03-28": { name: "Kebangkitan Yesus Kristus (Paskah)", kind: "libur_nasional" },
  "2027-05-01": { name: "Hari Buruh Internasional", kind: "libur_nasional" },
  "2027-05-06": { name: "Kenaikan Yesus Kristus", kind: "libur_nasional" },
  "2027-05-17": { name: "Hari Raya Iduladha 1448 H", kind: "libur_nasional" },
  "2027-05-18": { name: "Cuti Bersama Iduladha 1448 H", kind: "cuti_bersama" },
  "2027-05-19": { name: "Cuti Bersama Hari Raya Waisak", kind: "cuti_bersama" },
  "2027-05-20": { name: "Hari Raya Waisak 2571 BE", kind: "libur_nasional" },
  "2027-06-01": { name: "Hari Lahir Pancasila", kind: "libur_nasional" },
  "2027-06-06": { name: "Tahun Baru Islam 1449 H", kind: "libur_nasional" },
  "2027-08-15": { name: "Maulid Nabi Muhammad SAW", kind: "libur_nasional" },
  "2027-08-17": { name: "Proklamasi Kemerdekaan RI", kind: "libur_nasional" },
  "2027-12-24": { name: "Cuti Bersama Hari Raya Natal", kind: "cuti_bersama" },
  "2027-12-25": { name: "Hari Raya Natal (Kelahiran Yesus Kristus)", kind: "libur_nasional" },
  "2027-12-26": { name: "Isra Mikraj Nabi Muhammad SAW 1449 H", kind: "libur_nasional" },
};

export interface DayScheduleInfo {
  dayOfWeek: number;
  isWeekend: boolean;
  isHoliday: boolean;
  holidayName: string | null;
  holidayKind: HolidayKind | "weekend" | null;
  workMode: "holiday" | "wfh" | "wfo";
}

export function getDayOfWeekUtc(dateKey: string): number {
  return new Date(getUtcTimestampFromDateKey(dateKey)).getUTCDay();
}

export function parseWfhDays(raw: string | number[] | undefined | null): number[] {
  if (Array.isArray(raw)) {
    return Array.from(
      new Set(raw.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6))
    ).sort((a, b) => a - b);
  }
  if (typeof raw !== "string" || raw.trim() === "") return [];
  return Array.from(
    new Set(
      raw
        .split(",")
        .map((part) => Number(part.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
    )
  ).sort((a, b) => a - b);
}

export function serializeWfhDays(days: number[]): string {
  return parseWfhDays(days).join(",");
}

export function getDayScheduleInfo(
  dateKey: string,
  options: { skipHolidays: boolean; wfhDays: number[] }
): DayScheduleInfo {
  const dayOfWeek = getDayOfWeekUtc(dateKey);
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const officialHoliday = INDONESIA_HOLIDAYS[dateKey] ?? null;

  const isHoliday = options.skipHolidays && (isWeekend || officialHoliday !== null);
  const holidayName = officialHoliday
    ? officialHoliday.name
    : isWeekend
    ? dayOfWeek === 0
      ? "Akhir pekan (Minggu)"
      : "Akhir pekan (Sabtu)"
    : null;
  const holidayKind: DayScheduleInfo["holidayKind"] = officialHoliday
    ? officialHoliday.kind
    : isWeekend
    ? "weekend"
    : null;

  let workMode: DayScheduleInfo["workMode"] = "wfo";
  if (isHoliday) {
    workMode = "holiday";
  } else if (options.wfhDays.includes(dayOfWeek)) {
    workMode = "wfh";
  }

  return {
    dayOfWeek,
    isWeekend,
    isHoliday,
    holidayName,
    holidayKind,
    workMode,
  };
}

/**
 * Menghitung rentang 1 periode bulanan Maganghub dari tanggal mulai
 * sampai sehari sebelum tanggal yang sama di bulan berikutnya
 * (contoh: 2026-12-14 -> 2026-12-14 s.d. 2027-01-13).
 */
export function getPeriodDateKeys(periodStartDate: string): {
  startDate: string;
  endDate: string;
  dateKeys: string[];
} {
  const safeStart = isValidDateKey(periodStartDate) ? periodStartDate : "2026-12-14";
  const [y, m, d] = safeStart.split("-").map(Number);

  const nextMonthYear = m === 12 ? y + 1 : y;
  const nextMonth = m === 12 ? 1 : m + 1;
  const maxDayNextMonth = new Date(Date.UTC(nextMonthYear, nextMonth, 0)).getUTCDate();
  const nextMonthDay = Math.min(d, maxDayNextMonth);
  const nextStart = `${nextMonthYear}-${String(nextMonth).padStart(2, "0")}-${String(
    nextMonthDay
  ).padStart(2, "0")}`;
  const endDate = addDaysToDateKey(nextStart, -1);

  const dateKeys: string[] = [];
  let cursor = safeStart;
  while (cursor <= endDate) {
    dateKeys.push(cursor);
    cursor = addDaysToDateKey(cursor, 1);
  }

  return { startDate: safeStart, endDate, dateKeys };
}

export function getAllHolidaysList(): HolidayEntry[] {
  return Object.keys(INDONESIA_HOLIDAYS)
    .sort()
    .map((dateKey) => ({
      dateKey,
      formattedDate: formatIndonesianDate(dateKey),
      ...INDONESIA_HOLIDAYS[dateKey],
    }));
}

export function getUpcomingHolidays(fromDateKey: string, limit = 6): HolidayEntry[] {
  return getAllHolidaysList()
    .filter((item) => item.dateKey >= fromDateKey)
    .slice(0, limit);
}
