import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  // Only ensure singleton AppSettings exists. Do not seed fake logbook history or fake schedules.
  await prisma.appSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      portalUrl: process.env.MONEV_PORTAL_URL || "https://monev.maganghub.kemnaker.go.id/dashboard",
      timezone: process.env.TIMEZONE || "Asia/Makassar",
      dailyReminderTime: "16:00,17:00,18:00,19:00",
      dailyReminderEnabled: true,
      monevReminderEnabled: true,
      webPushEnabled: true,
      webhookEnabled: false,
      trackingMode: "manual",
      wfhDays: "5",
      skipHolidays: true,
      periodStartDate: "2026-12-14",
    },
  });

  console.log("Seed complete: AppSettings (id=1) ready.");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
