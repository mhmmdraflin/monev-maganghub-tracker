import type { AppSettings } from "@prisma/client";
import webPush from "web-push";
import { prisma } from "@/lib/prisma";

export type NotificationType = "daily_reminder" | "monev_h3" | "monev_h1" | "monev_h0" | "test";
export type WhatsappProvider = "openwa" | "fonnte" | "wablas" | "callmebot";

export interface ResolvedWhatsappConfig {
  provider: WhatsappProvider | null;
  target: string;
  apiKey: string;
  wablasDomain: string;
  openwaUrl: string;
  openwaSessionId: string;
  configured: boolean;
  source: "database" | "env" | "none";
}

export interface WebhookConfigStatus {
  telegramConfigured: boolean;
  whatsappProvider: WhatsappProvider | null;
  whatsappConfigured: boolean;
  whatsappSource: "database" | "env" | "none";
  vapidConfigured: boolean;
}

export interface ChannelDispatchResult {
  channel: "web_push" | "telegram" | "whatsapp" | "system";
  status: "sent" | "skipped" | "failed";
  detail: string;
}

const VALID_WA_PROVIDERS = new Set<WhatsappProvider>(["openwa", "fonnte", "wablas", "callmebot"]);
const OPENWA_CHAT_ID_REGEX = /^[\w.-]+@(c\.us|g\.us|lid)$/i;

export function normalizeWhatsappPhone(raw: string): string {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return "";
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  if (normalized.length < 9 || normalized.length > 15) return "";
  return normalized;
}

export function normalizeOpenwaApiBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "http://localhost:2785";
  return trimmed.replace(/\/api$/i, "");
}

export function normalizeOpenwaChatId(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  if (OPENWA_CHAT_ID_REGEX.test(trimmed)) return trimmed;
  const phone = normalizeWhatsappPhone(trimmed);
  return phone ? `${phone}@c.us` : "";
}

export function maskSecret(secret: string): string | null {
  const trimmed = secret.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return "****";
  return `****${trimmed.slice(-4)}`;
}

export function buildCallMeBotUrl(params: {
  phone: string;
  text: string;
  apikey: string;
}): string {
  const normalized = normalizeWhatsappPhone(params.phone);
  const phoneWithPlus = normalized ? `+${normalized}` : params.phone.trim();
  const encodedPhone = encodeURIComponent(phoneWithPlus).replace(/%2B/gi, "+");
  const encodedText = encodeURIComponent(params.text);
  const encodedKey = encodeURIComponent(params.apikey.trim());
  return `https://api.callmebot.com/whatsapp.php?phone=${encodedPhone}&text=${encodedText}&apikey=${encodedKey}`;
}

export function buildCallMeBotPreviewUrl(params: {
  phone: string;
  portalUrl: string;
}): string {
  const sampleText = `Pengingat Logbook Monev Maganghub: ${params.portalUrl}`;
  return buildCallMeBotUrl({
    phone: params.phone || "6281234567890",
    text: sampleText,
    apikey: "APIKEY_ANDA",
  });
}

type WhatsappSettingsSubset = Partial<
  Pick<
    AppSettings,
    | "whatsappProvider"
    | "whatsappTarget"
    | "whatsappApiKey"
    | "whatsappWablasDomain"
    | "whatsappOpenwaUrl"
    | "whatsappOpenwaSessionId"
  >
>;

export function resolveEffectiveWhatsappConfig(
  settings?: WhatsappSettingsSubset
): ResolvedWhatsappConfig {
  const dbProviderRaw = settings?.whatsappProvider?.trim().toLowerCase() ?? "";
  if (VALID_WA_PROVIDERS.has(dbProviderRaw as WhatsappProvider)) {
    const provider = dbProviderRaw as WhatsappProvider;
    const rawTarget = settings?.whatsappTarget?.trim() ?? "";
    const target =
      provider === "openwa" ? normalizeOpenwaChatId(rawTarget) : normalizeWhatsappPhone(rawTarget);
    const apiKey = settings?.whatsappApiKey?.trim() ?? "";
    const wablasDomain = settings?.whatsappWablasDomain?.trim().replace(/\/+$/, "") ?? "";
    const openwaUrl = normalizeOpenwaApiBase(settings?.whatsappOpenwaUrl ?? "http://localhost:2785");
    const openwaSessionId = settings?.whatsappOpenwaSessionId?.trim() ?? "";

    const configured =
      provider === "openwa"
        ? Boolean(openwaUrl && openwaSessionId && apiKey && target)
        : provider === "wablas"
        ? Boolean(target && apiKey && wablasDomain)
        : Boolean(target && apiKey);

    return {
      provider,
      target,
      apiKey,
      wablasDomain,
      openwaUrl,
      openwaSessionId,
      configured,
      source: "database",
    };
  }

  const envProviderRaw = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase() ?? "";
  if (VALID_WA_PROVIDERS.has(envProviderRaw as WhatsappProvider)) {
    const provider = envProviderRaw as WhatsappProvider;
    const rawTarget = process.env.WHATSAPP_TARGET?.trim() ?? "";
    const target =
      provider === "openwa" ? normalizeOpenwaChatId(rawTarget) : normalizeWhatsappPhone(rawTarget);
    const wablasDomain = process.env.WABLAS_DOMAIN?.trim().replace(/\/+$/, "") ?? "";
    const openwaUrl = normalizeOpenwaApiBase(process.env.OPENWA_BASE_URL ?? "http://localhost:2785");
    const openwaSessionId = process.env.OPENWA_SESSION_ID?.trim() ?? "";
    const apiKey =
      provider === "openwa"
        ? process.env.OPENWA_API_KEY?.trim() ?? ""
        : provider === "fonnte"
        ? process.env.FONNTE_TOKEN?.trim() ?? ""
        : provider === "wablas"
        ? process.env.WABLAS_TOKEN?.trim() ?? ""
        : process.env.CALLMEBOT_API_KEY?.trim() ?? "";

    const configured =
      provider === "openwa"
        ? Boolean(openwaUrl && openwaSessionId && apiKey && target)
        : provider === "wablas"
        ? Boolean(target && apiKey && wablasDomain)
        : Boolean(target && apiKey);

    return {
      provider,
      target,
      apiKey,
      wablasDomain,
      openwaUrl,
      openwaSessionId,
      configured,
      source: "env",
    };
  }

  return {
    provider: null,
    target: "",
    apiKey: "",
    wablasDomain: "",
    openwaUrl: "http://localhost:2785",
    openwaSessionId: "",
    configured: false,
    source: "none",
  };
}

export function getWebhookConfigStatus(settings?: WhatsappSettingsSubset): WebhookConfigStatus {
  const telegramConfigured = Boolean(
    process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()
  );

  const wa = resolveEffectiveWhatsappConfig(settings);
  const vapidConfigured = Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim()
  );

  return {
    telegramConfigured,
    whatsappProvider: wa.provider,
    whatsappConfigured: wa.configured,
    whatsappSource: wa.source,
    vapidConfigured,
  };
}

export async function checkOpenwaSessionStatus(
  settings: WhatsappSettingsSubset
): Promise<{ ok: boolean; sessionStatus: string | null; detail: string }> {
  const openwaUrl = normalizeOpenwaApiBase(
    settings.whatsappOpenwaUrl || process.env.OPENWA_BASE_URL || "http://localhost:2785"
  );
  const sessionId =
    settings.whatsappOpenwaSessionId?.trim() || process.env.OPENWA_SESSION_ID?.trim() || "";
  const apiKey = settings.whatsappApiKey?.trim() || process.env.OPENWA_API_KEY?.trim() || "";

  if (!sessionId || !apiKey) {
    return {
      ok: false,
      sessionStatus: null,
      detail: "Session ID dan API Key OpenWA wajib diisi dan disimpan terlebih dahulu.",
    };
  }

  const endpoint = `${openwaUrl}/api/sessions/${encodeURIComponent(sessionId)}`;
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(endpoint, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "X-API-Key": apiKey,
      },
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);

    const rawText = await response.text();
    let parsed: { status?: string; state?: string; message?: string } | null = null;
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }

    if (!response.ok) {
      const reason = parsed?.message || rawText.slice(0, 140) || "Periksa API Key atau Session ID";
      return {
        ok: false,
        sessionStatus: null,
        detail: `OpenWA merespons HTTP ${response.status}: ${reason}`,
      };
    }

    const sessionStatus = parsed?.status || parsed?.state || "terhubung";
    return {
      ok: true,
      sessionStatus,
      detail: `Koneksi OpenWA aktif. Status sesi "${sessionId}": ${sessionStatus}.`,
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Tidak dapat menjangkau server OpenWA";
    return {
      ok: false,
      sessionStatus: null,
      detail: `Gagal menghubungi OpenWA di ${openwaUrl}: ${detail}`,
    };
  }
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

async function dispatchWhatsapp(params: {
  wa: ResolvedWhatsappConfig;
  title: string;
  message: string;
  portalUrl: string;
}): Promise<{ status: "sent" | "failed"; detail: string }> {
  const { wa, title, message, portalUrl } = params;
  const fullText = `*${title}*\n\n${message}\n\nBuka Portal Monev:\n${portalUrl}`;

  if (!wa.provider || !wa.configured) {
    return {
      status: "failed",
      detail:
        "Konfigurasi WhatsApp belum lengkap. Pilih layanan, nomor/chat ID tujuan, dan token/API key di Pengaturan.",
    };
  }

  try {
    if (wa.provider === "openwa") {
      const endpoint = `${wa.openwaUrl}/api/sessions/${encodeURIComponent(
        wa.openwaSessionId
      )}/messages/send-text`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": wa.apiKey,
        },
        body: JSON.stringify({
          chatId: wa.target,
          text: fullText,
        }),
      });
      const rawText = await response.text();
      let parsed: { message?: string; error?: string } | null = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      if (!response.ok) {
        const reason = parsed?.message || parsed?.error || rawText.slice(0, 140);
        return {
          status: "failed",
          detail: `OpenWA gagal (${response.status}): ${reason}`,
        };
      }
      return {
        status: "sent",
        detail: `Pesan WhatsApp terkirim via OpenWA (sesi ${wa.openwaSessionId}) ke ${wa.target}.`,
      };
    }

    if (wa.provider === "fonnte") {
      const form = new URLSearchParams({
        target: wa.target,
        message: fullText,
        countryCode: "62",
      });
      const response = await fetch("https://api.fonnte.com/send", {
        method: "POST",
        headers: {
          Authorization: wa.apiKey,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      });
      const rawText = await response.text();
      let parsed: { status?: boolean; reason?: string; detail?: string } | null = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      if (!response.ok || parsed?.status === false) {
        const reason = parsed?.reason || parsed?.detail || rawText.slice(0, 140);
        return {
          status: "failed",
          detail: `Fonnte gagal (${response.status}): ${reason}`,
        };
      }
      return {
        status: "sent",
        detail: `Pesan WhatsApp terkirim via Fonnte ke ${wa.target}.`,
      };
    }

    if (wa.provider === "wablas") {
      const response = await fetch(`${wa.wablasDomain}/api/send-message`, {
        method: "POST",
        headers: {
          Authorization: wa.apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone: wa.target,
          message: fullText,
        }),
      });
      const rawText = await response.text();
      let parsed: { status?: boolean; message?: string } | null = null;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }

      if (!response.ok || parsed?.status === false) {
        const reason = parsed?.message || rawText.slice(0, 140);
        return {
          status: "failed",
          detail: `Wablas gagal (${response.status}): ${reason}`,
        };
      }
      return {
        status: "sent",
        detail: `Pesan WhatsApp terkirim via Wablas ke ${wa.target}.`,
      };
    }

    // CallMeBot (free personal WhatsApp API via HTTP GET)
    const callMeBotUrl = buildCallMeBotUrl({
      phone: wa.target,
      text: fullText,
      apikey: wa.apiKey,
    });

    const response = await fetch(callMeBotUrl, { method: "GET" });
    const rawText = await response.text();
    const lowered = rawText.toLowerCase();
    if (
      !response.ok ||
      lowered.includes("error") ||
      lowered.includes("invalid") ||
      lowered.includes("not allowed")
    ) {
      return {
        status: "failed",
        detail: `CallMeBot gagal (${response.status}): ${rawText.replace(/<[^>]*>/g, " ").trim().slice(0, 140)}`,
      };
    }

    return {
      status: "sent",
      detail: `Pesan WhatsApp terkirim via CallMeBot ke ${wa.target}.`,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : "Koneksi gagal";
    return {
      status: "failed",
      detail: `WhatsApp (${wa.provider}) gagal: ${msg}`,
    };
  }
}

export async function sendNotificationAllChannels(params: {
  type: NotificationType;
  dedupKey?: string;
  title: string;
  message: string;
  portalUrl: string;
  settings: AppSettings;
  onlyChannel?: "whatsapp";
}): Promise<{ skippedDuplicate: boolean; results: ChannelDispatchResult[] }> {
  const { type, dedupKey, title, message, portalUrl, settings, onlyChannel } = params;

  if (dedupKey) {
    const existing = await prisma.notificationLog.findFirst({
      where: {
        OR: [{ dedupKey }, { dedupKey: { startsWith: `${dedupKey}:` } }],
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
  const config = getWebhookConfigStatus(settings);
  const waConfig = resolveEffectiveWhatsappConfig(settings);

  // Dedicated WhatsApp test path
  if (onlyChannel === "whatsapp") {
    const outcome = await dispatchWhatsapp({
      wa: waConfig,
      title,
      message,
      portalUrl,
    });
    results.push({ channel: "whatsapp", status: outcome.status, detail: outcome.detail });
    await logNotification({
      dedupKey: dedupKey ? `${dedupKey}:whatsapp` : undefined,
      type,
      channel: "whatsapp",
      title,
      message,
      status: outcome.status,
      errorDetail: outcome.status === "failed" ? outcome.detail : undefined,
    });
    return { skippedDuplicate: false, results };
  }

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

  // 3. WhatsApp API (OpenWA, Fonnte, Wablas, or CallMeBot) via Settings UI or .env
  if (settings.webhookEnabled && waConfig.configured) {
    const waOutcome = await dispatchWhatsapp({
      wa: waConfig,
      title,
      message,
      portalUrl,
    });
    results.push({
      channel: "whatsapp",
      status: waOutcome.status,
      detail: waOutcome.detail,
    });
    await logNotification({
      dedupKey: dedupKey ? `${dedupKey}:whatsapp` : undefined,
      type,
      channel: "whatsapp",
      title,
      message,
      status: waOutcome.status,
      errorDetail: waOutcome.status === "failed" ? waOutcome.detail : undefined,
    });
  }

  // Record a single system log when nothing actually attempted delivery so history remains transparent.
  const anyAttempted = results.some((r) => r.status === "sent" || r.status === "failed");
  if (!anyAttempted) {
    const detail =
      results.length > 0
        ? results.map((r) => r.detail).join(" ")
        : "Tidak ada kanal notifikasi aktif. Aktifkan Web Push atau WhatsApp di Pengaturan.";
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
