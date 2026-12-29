import type { AppSettings } from "@prisma/client";
import webPush from "web-push";
import { prisma } from "@/lib/prisma";

export type NotificationType = "daily_reminder" | "monev_h3" | "monev_h1" | "monev_h0" | "test";

export interface WebhookConfigStatus {
  telegramConfigured: boolean;
  whatsappProvider: "fonnte" | "wablas" | null;
  whatsappConfigured: boolean;
  vapidConfigured: boolean;
}

export interface ChannelDispatchResult {
  channel: "web_push" | "telegram" | "whatsapp" | "system";
  status: "sent" | "skipped" | "failed";
  detail: string;
}

export function getWebhookConfigStatus(): WebhookConfigStatus {
  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()
  );

  const rawProvider = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase();
  const whatsappTarget = process.env.WHATSAPP_TARGET?.trim();

  let whatsappProvider: "fonnte" | "wablas" | null = null;
  let whatsappConfigured = false;

  if (rawProvider === "fonnte") {
    whatsappProvider = "fonnte";
    whatsappConfigured = Boolean(process.env.FONNTE_TOKEN?.trim() && whatsappTarget);
  } else if (rawProvider === "wablas") {
    whatsappProvider = "wablas";
    whatsappConfigured = Boolean(
      process.env.WABLAS_DOMAIN?.trim() && process.env.WABLAS_TOKEN?.trim() && whatsappTarget
    );
  }

  const vapidConfigured = Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim()
  );

  return {
    telegramConfigured,
    whatsappProvider,
    whatsappConfigured,
    vapidConfigured,
  };
}

function configureWebPush(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim() || "mailto:admin@example.com";

  if (!publicKey || !privateKey) return false;
  webPush.setVapidDetails(subject, publicKey, privateKey);
  return true;
}

async function logNotification(params: {
  dedupKey?: string;
  type: NotificationType;
  channel: ChannelDispatchResult["channel"];
  title: string;
  message: string;
  status: ChannelDispatchResult["status"];
  errorDetail?: string;
}) {
  try {
    await prisma.notificationLog.create({
      data: {
        dedupKey: params.dedupKey,
        type: params.type,
        channel: params.channel,
        title: params.title,
        message: params.message,
        status: params.status,
        errorDetail: params.errorDetail,
      },
    });
  } catch (error) {
    // Ignore unique constraint collision if another worker logged the same dedupKey concurrently.
    const code = (error as { code?: string })?.code;
    if (code !== "P2002") {
      console.error("Failed to write NotificationLog:", error);
    }
  }
}

export async function sendNotificationAllChannels(params: {
  type: NotificationType;
  dedupKey?: string;
  title: string;
  message: string;
  portalUrl: string;
  settings: AppSettings;
}): Promise<{ skippedDuplicate: boolean; results: ChannelDispatchResult[] }> {
  const { type, dedupKey, title, message, portalUrl, settings } = params;

  if (dedupKey) {
    const existing = await prisma.notificationLog.findFirst({
      where: {
        OR: [
          { dedupKey },
          { dedupKey: { startsWith: `${dedupKey}:` } },
        ],
      },
      select: { id: true },
    });
    if (existing) {
      return {
        skippedDuplicate: true,
        results: [
          {
            channel: "system",
            status: "skipped",
            detail: `Pengingat sudah tercatat (${dedupKey}).`,
          },
        ],
      };
    }
  }

  const results: ChannelDispatchResult[] = [];
  const config = getWebhookConfigStatus();

  // 1. Web Push Notifications
  if (settings.webPushEnabled && config.vapidConfigured) {
    const subscriptions = await prisma.pushSubscription.findMany();
    if (subscriptions.length === 0) {
      results.push({
        channel: "web_push",
        status: "skipped",
        detail: "Belum ada perangkat browser yang mengaktifkan Web Push.",
      });
    } else if (configureWebPush()) {
      const payload = JSON.stringify({
        title,
        body: message,
        url: portalUrl,
        tag: type,
      });

      let sentCount = 0;
      let failedCount = 0;
      let lastError = "";

      for (const sub of subscriptions) {
        try {
          await webPush.sendNotification(
            {
              endpoint: sub.endpoint,
              keys: {
                p256dh: sub.p256dh,
                auth: sub.auth,
              },
            },
            payload
          );
          sentCount += 1;
        } catch (error) {
          const statusCode = (error as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await prisma.pushSubscription.delete({ where: { id: sub.id } }).catch(() => {});
          }
          failedCount += 1;
          lastError = error instanceof Error ? error.message : "Push gagal";
        }
      }

      const pushStatus: ChannelDispatchResult["status"] = sentCount > 0 ? "sent" : "failed";
      const pushDetail =
        sentCount > 0
          ? `Terkirim ke ${sentCount} perangkat${failedCount > 0 ? `, ${failedCount} gagal` : ""}.`
          : `Gagal mengirim ke ${failedCount} perangkat: ${lastError}`;

      results.push({ channel: "web_push", status: pushStatus, detail: pushDetail });
      await logNotification({
        dedupKey: dedupKey ? `${dedupKey}:web_push` : undefined,
        type,
        channel: "web_push",
        title,
        message,
        status: pushStatus,
        errorDetail: pushStatus === "failed" ? pushDetail : undefined,
      });
    }
  } else if (settings.webPushEnabled && !config.vapidConfigured) {
    results.push({
      channel: "web_push",
      status: "skipped",
      detail: "VAPID key belum dikonfigurasi di .env (jalankan npm run vapid:generate).",
    });
  }

  // 2. Telegram Bot Webhook
  if (settings.webhookEnabled && config.telegramConfigured) {
    const token = process.env.TELEGRAM_BOT_TOKEN!.trim();
    const chatId = process.env.TELEGRAM_CHAT_ID!.trim();

    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: `${title}\n\n${message}`,
          reply_markup: {
            inline_keyboard: [[{ text: "Buka Portal Monev Maganghub", url: portalUrl }]],
          },
        }),
      });

      if (!response.ok) {
        const bodyText = await response.text();
        const detail = `Telegram HTTP ${response.status}: ${bodyText.slice(0, 140)}`;
        results.push({ channel: "telegram", status: "failed", detail });
        await logNotification({
          dedupKey: dedupKey ? `${dedupKey}:telegram` : undefined,
          type,
          channel: "telegram",
          title,
          message,
          status: "failed",
          errorDetail: detail,
        });
      } else {
        const detail = "Notifikasi Telegram terkirim.";
        results.push({ channel: "telegram", status: "sent", detail });
        await logNotification({
          dedupKey: dedupKey ? `${dedupKey}:telegram` : undefined,
          type,
          channel: "telegram",
          title,
          message,
          status: "sent",
        });
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Telegram gagal";
      results.push({ channel: "telegram", status: "failed", detail });
      await logNotification({
        dedupKey: dedupKey ? `${dedupKey}:telegram` : undefined,
        type,
        channel: "telegram",
        title,
        message,
        status: "failed",
        errorDetail: detail,
      });
    }
  }

  // 3. WhatsApp API Webhook (Fonnte or Wablas)
  if (settings.webhookEnabled && config.whatsappConfigured && config.whatsappProvider) {
    const target = process.env.WHATSAPP_TARGET!.trim();
    const fullText = `${title}\n\n${message}\n\nPortal Monev: ${portalUrl}`;

    try {
      let response: Response;
      if (config.whatsappProvider === "fonnte") {
        const form = new URLSearchParams({
          target,
          message: fullText,
        });
        response = await fetch("https://api.fonnte.com/send", {
          method: "POST",
          headers: {
            Authorization: process.env.FONNTE_TOKEN!.trim(),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: form.toString(),
        });
      } else {
        const domain = process.env.WABLAS_DOMAIN!.trim().replace(/\/+$/, "");
        response = await fetch(`${domain}/api/send-message`, {
          method: "POST",
          headers: {
            Authorization: process.env.WABLAS_TOKEN!.trim(),
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            phone: target,
            message: fullText,
          }),
        });
      }

      if (!response.ok) {
        const bodyText = await response.text();
        const detail = `WhatsApp (${config.whatsappProvider}) HTTP ${response.status}: ${bodyText.slice(0, 140)}`;
        results.push({ channel: "whatsapp", status: "failed", detail });
        await logNotification({
          dedupKey: dedupKey ? `${dedupKey}:whatsapp` : undefined,
          type,
          channel: "whatsapp",
          title,
          message,
          status: "failed",
          errorDetail: detail,
        });
      } else {
        const detail = `Notifikasi WhatsApp (${config.whatsappProvider}) terkirim.`;
        results.push({ channel: "whatsapp", status: "sent", detail });
        await logNotification({
          dedupKey: dedupKey ? `${dedupKey}:whatsapp` : undefined,
          type,
          channel: "whatsapp",
          title,
          message,
          status: "sent",
        });
      }
    } catch (error) {
      const detail = error instanceof Error ? error.message : "WhatsApp gagal";
      results.push({ channel: "whatsapp", status: "failed", detail });
      await logNotification({
        dedupKey: dedupKey ? `${dedupKey}:whatsapp` : undefined,
        type,
        channel: "whatsapp",
        title,
        message,
        status: "failed",
        errorDetail: detail,
      });
    }
  }

  // Record a single system log when nothing actually attempted delivery so history remains transparent.
  const anyAttempted = results.some((r) => r.status === "sent" || r.status === "failed");
  if (!anyAttempted) {
    const detail =
      results.length > 0
        ? results.map((r) => r.detail).join(" ")
        : "Tidak ada kanal notifikasi aktif. Aktifkan Web Push atau Webhook di Pengaturan.";
    results.push({
      channel: "system",
      status: "skipped",
      detail,
    });
    await logNotification({
      dedupKey,
      type,
      channel: "system",
      title,
      message,
      status: "skipped",
      errorDetail: detail,
    });
  }

  return { skippedDuplicate: false, results };
}
