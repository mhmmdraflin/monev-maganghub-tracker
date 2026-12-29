export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.ENABLE_LOCAL_CRON !== "false" &&
    !process.env.VERCEL
  ) {
    const { startLocalScheduler } = await import("@/lib/scheduler");
    startLocalScheduler();
  }
}
