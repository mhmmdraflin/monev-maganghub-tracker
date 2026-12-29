import { runReminderCheck, startLocalScheduler } from "../src/lib/scheduler";

async function main() {
  console.log("Menjalankan scheduler Monev Maganghub secara mandiri...");
  const initial = await runReminderCheck(new Date());
  console.log(
    `[scheduler] Pemeriksaan awal (${initial.checkedAtWita}): ${initial.triggeredCount} pengingat diproses.`
  );
  startLocalScheduler();
}

main().catch((error) => {
  console.error("Scheduler error:", error);
  process.exit(1);
});
