import { formatReminderTimesLabel } from "@/lib/time";

export interface ReminderCopy {
  title: string;
  message: string;
}

export function buildDailyReminderCopy(params: {
  formattedDate: string;
  reminderTimeWita: string;
  isWfh: boolean;
  slotIndex?: number;
  slotTotal?: number;
}): ReminderCopy {
  const { formattedDate, reminderTimeWita, isWfh, slotIndex, slotTotal } = params;
  const slotSuffix =
    slotIndex && slotTotal && slotTotal > 1
      ? ` (Pengingat ke-${slotIndex} dari ${slotTotal})`
      : "";

  return {
    title: isWfh
      ? "Pengingat Logbook Maganghub (WFH)"
      : "Pengingat Logbook Maganghub",
    message: [
      `Tanggal: ${formattedDate}`,
      `Mode Kerja: ${isWfh ? "WFH" : "WFO"}`,
      "Status: Belum Diisi",
      `Jadwal Pengingat: ${reminderTimeWita} WITA${slotSuffix}`,
      "",
      "Silakan isi logbook harian langsung di portal resmi Monev Maganghub, lalu tandai Sudah Diisi di tracker.",
    ].join("\n"),
  };
}

export function buildMonevDeadlineCopy(params: {
  scheduleTitle: string;
  formattedDueDate: string;
  urgencyLabel: "H-3" | "H-1" | "Hari-H";
}): ReminderCopy {
  const { scheduleTitle, formattedDueDate, urgencyLabel } = params;
  const actionLine =
    urgencyLabel === "Hari-H"
      ? "Hari ini adalah batas akhir pengumpulan. Pastikan laporan sudah dikirim di portal resmi lalu tandai selesai di tracker."
      : "Pastikan logbook harian dan laporan Monev sudah dilengkapi di portal resmi sebelum tenggat.";

  return {
    title: `Tenggat Monev ${urgencyLabel}: ${scheduleTitle}`,
    message: [
      `Jadwal: ${scheduleTitle}`,
      `Tenggat: ${formattedDueDate} (${urgencyLabel})`,
      "Status: Belum Selesai",
      "",
      actionLine,
    ].join("\n"),
  };
}

export function buildTestNotificationCopy(params: {
  nowLabelWita: string;
  dailyReminderTime: string;
}): ReminderCopy {
  const { nowLabelWita, dailyReminderTime } = params;
  return {
    title: "Uji Koneksi WhatsApp & Telegram Monev Maganghub",
    message: [
      `Waktu Uji: ${nowLabelWita} WITA`,
      "Status: Koneksi aktif",
      `Jadwal Harian: ${formatReminderTimesLabel(dailyReminderTime)} (hari kerja, otomatis libur pada akhir pekan dan tanggal merah)`,
      "",
      "Pesan ini menandakan pengingat Monev Maganghub siap terkirim otomatis selama logbook hari ini masih Belum Diisi.",
    ].join("\n"),
  };
}
