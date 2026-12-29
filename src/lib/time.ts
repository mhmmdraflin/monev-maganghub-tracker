export const DEFAULT_TIMEZONE = process.env.TIMEZONE || "Asia/Makassar";
export const DEFAULT_REMINDER_TIMES = "16:00,17:00,18:00,19:00";

const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function isValidTimeHHMM(value: string): boolean {
  return TIME_HHMM_REGEX.test(value);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function parseReminderTimes(
  raw: string | string[] | undefined | null
): string[] {
  const items = Array.isArray(raw)
    ? raw
    : typeof raw === "string"
    ? raw.split(",")
    : [];
  const valid = items
    .map((item) => item.trim())
    .filter((item) => isValidTimeHHMM(item));
  return Array.from(new Set(valid)).sort();
}

export function serializeReminderTimes(times: string[]): string {
  return parseReminderTimes(times).join(",");
}

export function formatReminderTimesLabel(raw: string | string[]): string {
  const slots = parseReminderTimes(raw);
  return slots.length > 0 ? `${slots.join(", ")} WITA` : "Belum diatur";
}

/**
 * Matches an active reminder slot when current time is inside [slot, slot + 60 min)
 * and before the next configured slot. Prevents catch-up bursts if a server starts late.
 */
export function findActiveReminderSlot(
  currentHHMM: string,
  slots: string[]
): { slot: string; index: number; total: number } | null {
  const sorted = parseReminderTimes(slots);
  if (sorted.length === 0 || !isValidTimeHHMM(currentHHMM)) return null;

  const nowMin = timeToMinutes(currentHHMM);
  for (let i = 0; i < sorted.length; i += 1) {
    const slotMin = timeToMinutes(sorted[i]);
    const nextMin = i + 1 < sorted.length ? timeToMinutes(sorted[i + 1]) : slotMin + 60;
    const upperBound = Math.min(slotMin + 60, nextMin);
    if (nowMin >= slotMin && nowMin < upperBound) {
      return { slot: sorted[i], index: i + 1, total: sorted.length };
    }
  }
  return null;
}

export function isValidDateKey(value: string): boolean {
  if (!DATE_KEY_REGEX.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function getDateKeyInTz(date: Date = new Date(), timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year")?.value;
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${year}-${month}-${day}`;
}

export function getTimeHHMMInTz(date: Date = new Date(), timeZone: string = DEFAULT_TIMEZONE): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);

  const hour = parts.find((p) => p.type === "hour")?.value ?? "00";
  const normalizedHour = hour === "24" ? "00" : hour;
  const minute = parts.find((p) => p.type === "minute")?.value ?? "00";
  return `${normalizedHour}:${minute}`;
}

export function getUtcTimestampFromDateKey(dateKey: string): number {
  const [year, month, day] = dateKey.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/**
 * Signed integer difference in calendar days: toDateKey - fromDateKey.
 * 0 = Hari-H, 1 = H-1, 3 = H-3, negative = sudah lewat.
 */
export function diffCalendarDays(fromDateKey: string, toDateKey: string): number {
  const diffMs = getUtcTimestampFromDateKey(toDateKey) - getUtcTimestampFromDateKey(fromDateKey);
  return Math.round(diffMs / 86_400_000);
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const ts = getUtcTimestampFromDateKey(dateKey) + deltaDays * 86_400_000;
  const dt = new Date(ts);
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const d = String(dt.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getRecentDateKeys(todayKey: string, count: number): string[] {
  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i -= 1) {
    keys.push(addDaysToDateKey(todayKey, -i));
  }
  return keys;
}

export function formatIndonesianDate(dateKey: string): string {
  if (!isValidDateKey(dateKey)) return dateKey;
  const [year, month, day] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(dt);
}

export function formatIndonesianShortDate(dateKey: string): { dayLabel: string; dateNum: string; monthShort: string } {
  const [year, month, day] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const dayLabel = new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    weekday: "short",
  }).format(dt);
  const monthShort = new Intl.DateTimeFormat("id-ID", {
    timeZone: "UTC",
    month: "short",
  }).format(dt);
  return {
    dayLabel,
    dateNum: String(day).padStart(2, "0"),
    monthShort,
  };
}

export function formatDateTimeWita(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatTimeOnlyWita(date: Date, timeZone: string = DEFAULT_TIMEZONE): string {
  return new Intl.DateTimeFormat("id-ID", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}
