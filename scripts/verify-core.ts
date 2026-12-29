import assert from "node:assert/strict";
import { getDayScheduleInfo, getPeriodDateKeys, parseWfhDays } from "../src/lib/holidays";
import {
  buildDailyReminderCopy,
  buildMonevDeadlineCopy,
  buildTestNotificationCopy,
} from "../src/lib/message-templates";
import {
  buildCallMeBotUrl,
  maskSecret,
  normalizeOpenwaApiBase,
  normalizeOpenwaChatId,
  normalizeWhatsappPhone,
  resolveEffectiveWhatsappConfig,
} from "../src/lib/notifications";
import { prisma } from "../src/lib/prisma";
import { runReminderCheck } from "../src/lib/scheduler";
import {
  calculatePeriodSalary,
  getPeriodByOffset,
} from "../src/lib/salary";
import {
  addDaysToDateKey,
  diffCalendarDays,
  findActiveReminderSlot,
  getDateKeyInTz,
  getRecentDateKeys,
  getTimeHHMMInTz,
  isValidDateKey,
  isValidTimeHHMM,
  parseReminderTimes,
} from "../src/lib/time";
import { syncFromMonevPortal } from "../src/services/monevSync";

async function main() {
  console.log("Running core verification...");

  // 1. Timezone & calendar helpers
  assert.equal(isValidDateKey("2026-12-29"), true);
  assert.equal(isValidDateKey("2026-02-30"), false);
  assert.equal(isValidTimeHHMM("16:00"), true);
  assert.equal(isValidTimeHHMM("25:99"), false);

  // 2026-12-29T08:30:00Z == 2026-12-29 16:30 WITA (UTC+8)
  const sampleUtc = new Date("2026-12-29T08:30:00.000Z");
  assert.equal(getDateKeyInTz(sampleUtc, "Asia/Makassar"), "2026-12-29");
  assert.equal(getTimeHHMMInTz(sampleUtc, "Asia/Makassar"), "16:30");

  assert.equal(diffCalendarDays("2026-12-29", "2026-12-29"), 0);
  assert.equal(diffCalendarDays("2026-12-29", "2026-12-30"), 1);
  assert.equal(diffCalendarDays("2026-12-29", "2027-01-01"), 3);
  assert.equal(diffCalendarDays("2026-12-29", "2026-12-28"), -1);

  const recent7 = getRecentDateKeys("2026-12-29", 7);
  assert.equal(recent7.length, 7);
  assert.equal(recent7[0], "2026-12-23");
  assert.equal(recent7[6], "2026-12-29");

  // 1b. Indonesian Holidays (Dec 2026 & 2027) + Friday WFH rules
  const opts = { skipHolidays: true, wfhDays: parseWfhDays("5") };
  assert.equal(getDayScheduleInfo("2026-12-24", opts).isHoliday, true);
  assert.equal(getDayScheduleInfo("2026-12-24", opts).holidayKind, "cuti_bersama");
  assert.equal(getDayScheduleInfo("2026-12-25", opts).isHoliday, true);
  assert.equal(getDayScheduleInfo("2026-12-25", opts).workMode, "holiday"); // Holiday overrides WFH Friday
  assert.equal(getDayScheduleInfo("2026-12-26", opts).isHoliday, true);
  assert.equal(getDayScheduleInfo("2027-01-01", opts).isHoliday, true);
  assert.equal(getDayScheduleInfo("2027-01-05", opts).isHoliday, true);
  assert.equal(getDayScheduleInfo("2027-03-10", opts).isHoliday, true);
  assert.equal(getDayScheduleInfo("2026-12-18", opts).workMode, "wfh"); // Friday workday
  assert.equal(getDayScheduleInfo("2027-01-08", opts).workMode, "wfh"); // Friday workday
  assert.equal(getDayScheduleInfo("2026-12-29", opts).workMode, "wfo"); // Tuesday workday

  const period1 = getPeriodDateKeys("2026-12-14");
  assert.equal(period1.startDate, "2026-12-14");
  assert.equal(period1.endDate, "2027-01-13");
  assert.equal(period1.dateKeys.length, 31);

  // 1c. WhatsApp normalization, masking & DB/env precedence
  assert.equal(normalizeWhatsappPhone("0812-3456-7890"), "6281234567890");
  assert.equal(normalizeWhatsappPhone("+62 812 3456 7890"), "6281234567890");
  assert.equal(normalizeWhatsappPhone("12345"), "");
  assert.equal(maskSecret("abcdefghij"), "****ghij");
  assert.equal(maskSecret("abc"), "****");
  assert.equal(maskSecret(""), null);

  const waFonnte = resolveEffectiveWhatsappConfig({
    whatsappProvider: "fonnte",
    whatsappTarget: "081234567890",
    whatsappApiKey: "tok_12345678",
    whatsappWablasDomain: "",
  });
  assert.equal(waFonnte.configured, true);
  assert.equal(waFonnte.source, "database");
  assert.equal(waFonnte.target, "6281234567890");

  const waWablasIncomplete = resolveEffectiveWhatsappConfig({
    whatsappProvider: "wablas",
    whatsappTarget: "081234567890",
    whatsappApiKey: "tok_12345678",
    whatsappWablasDomain: "",
  });
  assert.equal(waWablasIncomplete.configured, false);

  const waCallmebot = resolveEffectiveWhatsappConfig({
    whatsappProvider: "callmebot",
    whatsappTarget: "6281234567890",
    whatsappApiKey: "998877",
    whatsappWablasDomain: "",
  });
  assert.equal(waCallmebot.configured, true);
  assert.equal(waCallmebot.provider, "callmebot");

  const cmbUrl = buildCallMeBotUrl({
    phone: "0896011007333",
    text: "Pengingat Monev",
    apikey: "123456",
  });
  assert.equal(
    cmbUrl,
    "https://api.callmebot.com/whatsapp.php?phone=+62896011007333&text=Pengingat%20Monev&apikey=123456"
  );

  // 1e. Structured reminder message templates
  const dailyWfh = buildDailyReminderCopy({
    formattedDate: "Jumat, 8 Januari 2027",
    reminderTimeWita: "16:00",
    isWfh: true,
  });
  assert.ok(dailyWfh.title.includes("WFH"));
  assert.ok(dailyWfh.message.includes("Mode Kerja: WFH"));

  const monevH0 = buildMonevDeadlineCopy({
    scheduleTitle: "Monev Periode 1",
    formattedDueDate: "Rabu, 13 Januari 2027",
    urgencyLabel: "Hari-H",
  });
  assert.ok(monevH0.title.includes("Hari-H"));
  assert.ok(monevH0.message.includes("batas akhir"));

  const testCopy = buildTestNotificationCopy({
    nowLabelWita: "29 Des 15.17",
    dailyReminderTime: "16:00",
  });
  assert.ok(testCopy.message.includes("16:00 WITA"));

  // 1f. Period offset & salary calculator logic
  const p1 = getPeriodByOffset("2026-12-14", 0);
  assert.equal(p1.periodNumber, 1);
  assert.equal(p1.startDate, "2026-12-14");
  assert.equal(p1.endDate, "2027-01-13");

  const p2 = getPeriodByOffset("2026-12-14", 1);
  assert.equal(p2.periodNumber, 2);
  assert.equal(p2.startDate, "2027-01-14");
  assert.equal(p2.endDate, "2027-02-13");

  const monthlyCalc = calculatePeriodSalary({
    mode: "monthly",
    baseAmount: 3_000_000,
    allowance: 250_000,
    totalWorkdays: 20,
    filledWorkdays: 10,
    missedWorkdays: 2,
    remainingWorkdays: 8,
  });
  assert.equal(monthlyCalc.dailyRate, 150_000);
  assert.equal(monthlyCalc.earnedSoFar, 1_500_000);
  assert.equal(monthlyCalc.deductionMissed, 300_000);
  assert.equal(monthlyCalc.projectedTotal, 2_950_000);

  const dailyCalc = calculatePeriodSalary({
    mode: "daily",
    baseAmount: 100_000,
    allowance: 0,
    totalWorkdays: 20,
    filledWorkdays: 9,
    missedWorkdays: 1,
    remainingWorkdays: 10,
  });
  assert.equal(dailyCalc.earnedSoFar, 900_000);
  assert.equal(dailyCalc.projectedTotal, 1_900_000);

  const zeroCalc = calculatePeriodSalary({
    mode: "monthly",
    baseAmount: 3_000_000,
    allowance: 0,
    totalWorkdays: 0,
    filledWorkdays: 0,
    missedWorkdays: 0,
    remainingWorkdays: 0,
  });
  assert.equal(zeroCalc.dailyRate, 0);

  // 1g. Multi-slot reminder matching (16:00, 17:00, 18:00, 19:00 WITA)
  const slots = parseReminderTimes("19:00, 16:00, 17:00, 18:00, 16:00, invalid");
  assert.deepEqual(slots, ["16:00", "17:00", "18:00", "19:00"]);
  assert.equal(findActiveReminderSlot("15:59", slots), null);
  assert.deepEqual(findActiveReminderSlot("16:00", slots), { slot: "16:00", index: 1, total: 4 });
  assert.deepEqual(findActiveReminderSlot("17:15", slots), { slot: "17:00", index: 2, total: 4 });
  assert.deepEqual(findActiveReminderSlot("18:59", slots), { slot: "18:00", index: 3, total: 4 });
  assert.deepEqual(findActiveReminderSlot("19:00", slots), { slot: "19:00", index: 4, total: 4 });
  assert.equal(findActiveReminderSlot("20:00", slots), null);

  // 1d. OpenWA URL & chatId helpers + config resolution
  assert.equal(normalizeOpenwaApiBase("http://localhost:2785/"), "http://localhost:2785");
  assert.equal(normalizeOpenwaApiBase("http://localhost:2785/api/"), "http://localhost:2785");
  assert.equal(normalizeOpenwaChatId("0812-3456-7890"), "6281234567890@c.us");
  assert.equal(normalizeOpenwaChatId("120363012345@g.us"), "120363012345@g.us");
  assert.equal(normalizeOpenwaChatId("555000111@lid"), "555000111@lid");
  assert.equal(normalizeOpenwaChatId("bad"), "");

  const waOpenwa = resolveEffectiveWhatsappConfig({
    whatsappProvider: "openwa",
    whatsappTarget: "081234567890",
    whatsappApiKey: "owa_secret_1234",
    whatsappOpenwaUrl: "http://localhost:2785/api",
    whatsappOpenwaSessionId: "my-bot",
  });
  assert.equal(waOpenwa.configured, true);
  assert.equal(waOpenwa.provider, "openwa");
  assert.equal(waOpenwa.openwaUrl, "http://localhost:2785");
  assert.equal(waOpenwa.target, "6281234567890@c.us");

  // 2. Sync service (manual & mock)
  const manualRes = await syncFromMonevPortal("manual");
  assert.equal(manualRes.ok, true);
  assert.equal(manualRes.updatedDates.length, 0);

  const dbUrl = process.env.DATABASE_URL ?? "";
  if (!dbUrl.startsWith("postgres://") && !dbUrl.startsWith("postgresql://")) {
    console.log(
      "Skipping DB integration checks (DATABASE_URL is not PostgreSQL yet). Pure unit checks PASSED."
    );
    await prisma.$disconnect();
    return;
  }

  const testToday = "2026-12-29";
  const createdScheduleIds: string[] = [];
  const createdDedupKeys: string[] = [];

  try {
    // Prepare clean test state for scheduler
    const backupSettings = await prisma.appSettings.findUnique({ where: { id: 1 } });
    const backupToday = await prisma.dailyLogStatus.findUnique({ where: { dateKey: testToday } });

    await prisma.appSettings.upsert({
      where: { id: 1 },
      update: {
        timezone: "Asia/Makassar",
        dailyReminderTime: "16:00",
        dailyReminderEnabled: true,
        monevReminderEnabled: true,
        webPushEnabled: false,
        webhookEnabled: false,
      },
      create: {
        id: 1,
        timezone: "Asia/Makassar",
        dailyReminderTime: "16:00",
        dailyReminderEnabled: true,
        monevReminderEnabled: true,
        webPushEnabled: false,
        webhookEnabled: false,
      },
    });
    await prisma.dailyLogStatus.deleteMany({ where: { dateKey: testToday } });

    const sH3 = await prisma.monevSchedule.create({
      data: { title: "TEST H-3", frequency: "monthly", dueDate: addDaysToDateKey(testToday, 3) },
    });
    const sH1 = await prisma.monevSchedule.create({
      data: { title: "TEST H-1", frequency: "weekly", dueDate: addDaysToDateKey(testToday, 1) },
    });
    const sH0 = await prisma.monevSchedule.create({
      data: { title: "TEST H-0", frequency: "custom", dueDate: testToday },
    });
    createdScheduleIds.push(sH3.id, sH1.id, sH0.id);
    createdDedupKeys.push(
      `daily:${testToday}`,
      `monev:${sH3.id}:h3`,
      `monev:${sH1.id}:h1`,
      `monev:${sH0.id}:h0`
    );

    // First run at 16:30 WITA should trigger daily + H-3 + H-1 + H-0 = 4 reminders
    const first = await runReminderCheck(sampleUtc);
    const typesFirst = new Set(first.details.map((d) => d.type));
    assert.equal(typesFirst.has("daily_reminder"), true);
    assert.equal(typesFirst.has("monev_h3"), true);
    assert.equal(typesFirst.has("monev_h1"), true);
    assert.equal(typesFirst.has("monev_h0"), true);
    assert.equal(first.triggeredCount, 4);

    // Second run must deduplicate (0 newly triggered)
    const second = await runReminderCheck(sampleUtc);
    assert.equal(second.triggeredCount, 0);

    // Before 16:00 WITA with no log should NOT trigger daily_reminder
    await prisma.notificationLog.deleteMany({ where: { dedupKey: `daily:${testToday}` } });
    const earlyRun = await runReminderCheck(new Date("2026-12-29T07:00:00.000Z")); // 15:00 WITA
    assert.equal(
      earlyRun.details.some((d) => d.type === "daily_reminder"),
      false
    );

    // Holiday (25 Des 2026 Natal) at 16:30 WITA must skip daily_reminder
    const holidayRun = await runReminderCheck(new Date("2026-12-25T08:30:00.000Z"));
    assert.equal(
      holidayRun.details.some((d) => d.type === "daily_reminder"),
      false
    );

    // WFH Friday (8 Jan 2027) at 16:30 WITA must trigger daily_reminder mentioning WFH
    const wfhKey = "2027-01-08";
    const backupWfh = await prisma.dailyLogStatus.findUnique({ where: { dateKey: wfhKey } });
    await prisma.dailyLogStatus.deleteMany({ where: { dateKey: wfhKey } });
    createdDedupKeys.push(`daily:${wfhKey}`);
    const wfhRun = await runReminderCheck(new Date("2027-01-08T08:30:00.000Z"));
    assert.equal(
      wfhRun.details.some((d) => d.type === "daily_reminder"),
      true
    );
    const wfhLog = await prisma.notificationLog.findFirst({
      where: { dedupKey: { startsWith: `daily:${wfhKey}` } },
    });
    assert.ok(wfhLog?.title.includes("WFH"));
    if (backupWfh) {
      await prisma.dailyLogStatus.upsert({
        where: { dateKey: wfhKey },
        update: { status: backupWfh.status, source: backupWfh.source, markedAt: backupWfh.markedAt },
        create: { dateKey: wfhKey, status: backupWfh.status, source: backupWfh.source, markedAt: backupWfh.markedAt },
      });
    }

    // Test mock sync updates today to filled
    const mockRes = await syncFromMonevPortal("sync_mock");
    assert.equal(mockRes.ok, true);
    assert.ok(mockRes.message.includes("[MOCK]"));

    // Restore DB state after test
    if (backupToday) {
      await prisma.dailyLogStatus.upsert({
        where: { dateKey: testToday },
        update: {
          status: backupToday.status,
          source: backupToday.source,
          markedAt: backupToday.markedAt,
        },
        create: {
          dateKey: backupToday.dateKey,
          status: backupToday.status,
          source: backupToday.source,
          markedAt: backupToday.markedAt,
        },
      });
    } else {
      await prisma.dailyLogStatus.deleteMany({ where: { dateKey: testToday } });
    }

    if (backupSettings) {
      await prisma.appSettings.update({
        where: { id: 1 },
        data: {
          portalUrl: backupSettings.portalUrl,
          timezone: backupSettings.timezone,
          dailyReminderTime: backupSettings.dailyReminderTime,
          dailyReminderEnabled: backupSettings.dailyReminderEnabled,
          monevReminderEnabled: backupSettings.monevReminderEnabled,
          webPushEnabled: backupSettings.webPushEnabled,
          webhookEnabled: backupSettings.webhookEnabled,
          trackingMode: backupSettings.trackingMode,
          wfhDays: backupSettings.wfhDays,
          skipHolidays: backupSettings.skipHolidays,
          periodStartDate: backupSettings.periodStartDate,
          lastSyncAt: backupSettings.lastSyncAt,
        },
      });
    }
  } finally {
    await prisma.monevSchedule.deleteMany({ where: { id: { in: createdScheduleIds } } });
    await prisma.notificationLog.deleteMany({ where: { dedupKey: { in: createdDedupKeys } } });
    await prisma.$disconnect();
  }

  console.log("All core checks PASSED.");
}

main().catch((error) => {
  console.error("Core verification FAILED:", error);
  process.exit(1);
});
