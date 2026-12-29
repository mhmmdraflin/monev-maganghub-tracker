"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertIcon,
  BellIcon,
  CalendarIcon,
  CheckIcon,
  ExternalLinkIcon,
  PlusIcon,
  TrashIcon,
} from "@/components/icons";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input, Label, Select } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";

interface HolidayEntry {
  dateKey: string;
  formattedDate: string;
  name: string;
  kind: "libur_nasional" | "cuti_bersama";
}

interface WhatsappConfigState {
  provider: "" | "openwa" | "fonnte" | "wablas" | "callmebot";
  target: string;
  wablasDomain: string;
  openwaUrl: string;
  openwaSessionId: string;
  hasApiKey: boolean;
  apiKeyPreview: string | null;
  effectiveProvider: "openwa" | "fonnte" | "wablas" | "callmebot" | null;
  configured: boolean;
  source: "database" | "env" | "none";
}

interface SettingsPayload {
  settings: {
    portalUrl: string;
    timezone: string;
    dailyReminderTime: string;
    dailyReminderTimes?: string[];
    dailyReminderEnabled: boolean;
    monevReminderEnabled: boolean;
    webPushEnabled: boolean;
    webhookEnabled: boolean;
    trackingMode: "manual" | "sync_mock" | "sync_api";
    wfhDays: number[];
    skipHolidays: boolean;
    periodStartDate: string;
    lastSyncAt: string | null;
  };
  whatsappConfig: WhatsappConfigState;
  holidaysList: HolidayEntry[];
  pushSubscriptionCount: number;
  webhookStatus: {
    telegramConfigured: boolean;
    whatsappProvider: "openwa" | "fonnte" | "wablas" | "callmebot" | null;
    whatsappConfigured: boolean;
    whatsappSource?: "database" | "env" | "none";
    vapidConfigured: boolean;
  };
}

interface MonevScheduleItem {
  id: string;
  title: string;
  frequency: "weekly" | "monthly" | "custom";
  dueDate: string;
  formattedDueDate: string;
  isCompleted: boolean;
}

interface TestResult {
  channel: string;
  status: "sent" | "skipped" | "failed";
  detail: string;
}

const WEEKDAY_OPTIONS = [
  { day: 1, short: "Sen", label: "Senin" },
  { day: 2, short: "Sel", label: "Selasa" },
  { day: 3, short: "Rab", label: "Rabu" },
  { day: 4, short: "Kam", label: "Kamis" },
  { day: 5, short: "Jum", label: "Jumat" },
  { day: 6, short: "Sab", label: "Sabtu" },
  { day: 0, short: "Min", label: "Minggu" },
];

function urlBase64ToUint8Array(base64String: string): ArrayBuffer {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray.buffer;
}

function frequencyLabel(freq: string): string {
  if (freq === "weekly") return "Mingguan";
  if (freq === "monthly") return "Bulanan";
  return "Kustom";
}

export function SettingsClient() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{
    tone: "green" | "amber" | "red";
    text: string;
  } | null>(null);

  // Settings fields
  const [portalUrl, setPortalUrl] = useState("https://monev.maganghub.kemnaker.go.id/dashboard");
  const [timezone, setTimezone] = useState("Asia/Makassar");
  const [dailyReminderTimes, setDailyReminderTimes] = useState<string[]>([
    "16:00",
    "17:00",
    "18:00",
    "19:00",
  ]);
  const [newReminderSlot, setNewReminderSlot] = useState("20:00");
  const [dailyReminderEnabled, setDailyReminderEnabled] = useState(true);
  const [monevReminderEnabled, setMonevReminderEnabled] = useState(true);
  const [webPushEnabled, setWebPushEnabled] = useState(true);
  const [webhookEnabled, setWebhookEnabled] = useState(false);
  const [trackingMode, setTrackingMode] = useState<"manual" | "sync_mock" | "sync_api">("manual");
  const [wfhDays, setWfhDays] = useState<number[]>([5]);
  const [skipHolidays, setSkipHolidays] = useState(true);
  const [periodStartDate, setPeriodStartDate] = useState("2026-12-14");
  const [holidaysList, setHolidaysList] = useState<HolidayEntry[]>([]);
  const [pushCount, setPushCount] = useState(0);
  const [webhookStatus, setWebhookStatus] = useState<SettingsPayload["webhookStatus"]>({
    telegramConfigured: false,
    whatsappProvider: null,
    whatsappConfigured: false,
    vapidConfigured: false,
  });

  // WhatsApp connection fields
  const [waProvider, setWaProvider] = useState<"" | "openwa" | "fonnte" | "wablas" | "callmebot">("");
  const [waTarget, setWaTarget] = useState("");
  const [waWablasDomain, setWaWablasDomain] = useState("");
  const [waOpenwaUrl, setWaOpenwaUrl] = useState("http://localhost:2785");
  const [waOpenwaSessionId, setWaOpenwaSessionId] = useState("");
  const [waApiKeyInput, setWaApiKeyInput] = useState("");
  const [waHasApiKey, setWaHasApiKey] = useState(false);
  const [waApiKeyPreview, setWaApiKeyPreview] = useState<string | null>(null);
  const [waConfigured, setWaConfigured] = useState(false);
  const [waSource, setWaSource] = useState<"database" | "env" | "none">("none");
  const [checkingOpenwa, setCheckingOpenwa] = useState(false);
  const [testingWa, setTestingWa] = useState(false);
  const [waTestResult, setWaTestResult] = useState<TestResult | null>(null);
  const [copiedCallMeBot, setCopiedCallMeBot] = useState(false);

  // Schedules state
  const [schedules, setSchedules] = useState<MonevScheduleItem[]>([]);
  const [newTitle, setNewTitle] = useState("");
  const [newFrequency, setNewFrequency] = useState<"weekly" | "monthly" | "custom">("monthly");
  const [newDueDate, setNewDueDate] = useState("");
  const [addingSchedule, setAddingSchedule] = useState(false);
  const [busyScheduleId, setBusyScheduleId] = useState<string | null>(null);

  // Browser Web Push state
  const [pushSupported, setPushSupported] = useState(false);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | "unsupported">("unsupported");
  const [isSubscribedLocally, setIsSubscribedLocally] = useState(false);
  const [busyPush, setBusyPush] = useState(false);

  // Test notification state
  const [testingNotify, setTestingNotify] = useState(false);
  const [testResults, setTestResults] = useState<TestResult[] | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [settingsRes, schedulesRes] = await Promise.all([
        fetch("/api/settings", { cache: "no-store" }),
        fetch("/api/schedules", { cache: "no-store" }),
      ]);
      if (!settingsRes.ok || !schedulesRes.ok) {
        throw new Error("Gagal memuat pengaturan atau jadwal Monev.");
      }
      const settingsData = (await settingsRes.json()) as SettingsPayload;
      const schedulesData = (await schedulesRes.json()) as { schedules: MonevScheduleItem[] };

      setPortalUrl(settingsData.settings.portalUrl);
      setTimezone(settingsData.settings.timezone);
      const loadedSlots =
        settingsData.settings.dailyReminderTimes &&
        settingsData.settings.dailyReminderTimes.length > 0
          ? settingsData.settings.dailyReminderTimes
          : settingsData.settings.dailyReminderTime
              .split(",")
              .map((s) => s.trim())
              .filter(Boolean);
      setDailyReminderTimes(loadedSlots.length > 0 ? loadedSlots : ["16:00"]);
      setDailyReminderEnabled(settingsData.settings.dailyReminderEnabled);
      setMonevReminderEnabled(settingsData.settings.monevReminderEnabled);
      setWebPushEnabled(settingsData.settings.webPushEnabled);
      setWebhookEnabled(settingsData.settings.webhookEnabled);
      setTrackingMode(settingsData.settings.trackingMode);
      setWfhDays(settingsData.settings.wfhDays ?? [5]);
      setSkipHolidays(settingsData.settings.skipHolidays ?? true);
      setPeriodStartDate(settingsData.settings.periodStartDate ?? "2026-12-14");
      setHolidaysList(settingsData.holidaysList ?? []);
      setPushCount(settingsData.pushSubscriptionCount);
      setWebhookStatus(settingsData.webhookStatus);
      setWaProvider(settingsData.whatsappConfig?.provider ?? "");
      setWaTarget(settingsData.whatsappConfig?.target ?? "");
      setWaWablasDomain(settingsData.whatsappConfig?.wablasDomain ?? "");
      setWaOpenwaUrl(settingsData.whatsappConfig?.openwaUrl ?? "http://localhost:2785");
      setWaOpenwaSessionId(settingsData.whatsappConfig?.openwaSessionId ?? "");
      setWaHasApiKey(Boolean(settingsData.whatsappConfig?.hasApiKey));
      setWaApiKeyPreview(settingsData.whatsappConfig?.apiKeyPreview ?? null);
      setWaConfigured(Boolean(settingsData.whatsappConfig?.configured));
      setWaSource(settingsData.whatsappConfig?.source ?? "none");
      setSchedules(schedulesData.schedules);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan saat memuat data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    const supported =
      typeof window !== "undefined" &&
      "Notification" in window &&
      "serviceWorker" in navigator &&
      "PushManager" in window;
    setPushSupported(supported);
    if (!supported) {
      setBrowserPermission("unsupported");
      return;
    }
    setBrowserPermission(Notification.permission);
    navigator.serviceWorker
      .getRegistration("/sw.js")
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => setIsSubscribedLocally(Boolean(sub)))
      .catch(() => {});
  }, []);

  function toggleWfhDay(day: number) {
    setWfhDays((prev) =>
      prev.includes(day)
        ? prev.filter((item) => item !== day)
        : [...prev, day].sort((a, b) => a - b)
    );
  }

  function handleAddReminderSlot() {
    const trimmed = newReminderSlot.trim();
    if (!/^([01]\d|2[0-3]):([0-5]\d)$/.test(trimmed)) return;
    setDailyReminderTimes((prev) =>
      prev.includes(trimmed) ? prev : [...prev, trimmed].sort()
    );
  }

  function handleRemoveReminderSlot(slot: string) {
    setDailyReminderTimes((prev) =>
      prev.length <= 1 ? prev : prev.filter((item) => item !== slot)
    );
  }

  async function handleSaveSettings(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          portalUrl,
          dailyReminderTimes,
          dailyReminderEnabled,
          monevReminderEnabled,
          webPushEnabled,
          webhookEnabled,
          trackingMode,
          wfhDays,
          skipHolidays,
          periodStartDate,
          whatsappProvider: waProvider,
          whatsappTarget: waTarget,
          whatsappWablasDomain: waWablasDomain,
          whatsappOpenwaUrl: waOpenwaUrl,
          whatsappOpenwaSessionId: waOpenwaSessionId,
          whatsappApiKey: waApiKeyInput.trim() || undefined,
        }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(json.error || "Gagal menyimpan pengaturan.");
      }
      setWaApiKeyInput("");
      setStatusMessage({ tone: "green", text: "Pengaturan berhasil disimpan." });
      await loadAll();
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal menyimpan pengaturan.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleClearWaToken() {
    setSaving(true);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clearWhatsappApiKey: true }),
      });
      if (!response.ok) throw new Error("Gagal menghapus token WhatsApp.");
      setWaApiKeyInput("");
      setStatusMessage({ tone: "amber", text: "Token/API Key WhatsApp dihapus." });
      await loadAll();
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal menghapus token.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCheckOpenwaStatus() {
    setCheckingOpenwa(true);
    setWaTestResult(null);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/whatsapp/openwa/status", { cache: "no-store" });
      const json = (await response.json()) as {
        ok?: boolean;
        sessionStatus?: string | null;
        detail?: string;
      };
      const result: TestResult = {
        channel: "whatsapp",
        status: json.ok ? "sent" : "failed",
        detail: json.detail || "Gagal memeriksa status OpenWA.",
      };
      setWaTestResult(result);
      setStatusMessage({
        tone: json.ok ? "green" : "red",
        text: result.detail,
      });
    } catch {
      setStatusMessage({
        tone: "red",
        text: "Tidak dapat terhubung ke endpoint pemeriksaan OpenWA.",
      });
    } finally {
      setCheckingOpenwa(false);
    }
  }

  async function handleTestWhatsapp() {
    setTestingWa(true);
    setWaTestResult(null);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/notifications/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ channel: "whatsapp" }),
      });
      const json = (await response.json()) as {
        ok?: boolean;
        results?: TestResult[];
        error?: string;
      };
      if (!response.ok || !json.results || json.results.length === 0) {
        throw new Error(json.error || "Gagal menguji pengiriman WhatsApp.");
      }
      const result = json.results[0];
      setWaTestResult(result);
      setStatusMessage({
        tone: result.status === "sent" ? "green" : "red",
        text: result.detail,
      });
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Uji kirim WhatsApp gagal.",
      });
    } finally {
      setTestingWa(false);
    }
  }

  async function handleAddSchedule(event: React.FormEvent) {
    event.preventDefault();
    setAddingSchedule(true);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/schedules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          frequency: newFrequency,
          dueDate: newDueDate,
        }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(json.error || "Gagal menambahkan jadwal Monev.");
      }
      setNewTitle("");
      setNewDueDate("");
      setStatusMessage({ tone: "green", text: "Jadwal Monev ditambahkan." });
      await loadAll();
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal menambahkan jadwal.",
      });
    } finally {
      setAddingSchedule(false);
    }
  }

  async function handleToggleSchedule(item: MonevScheduleItem) {
    setBusyScheduleId(item.id);
    setStatusMessage(null);
    try {
      const response = await fetch(`/api/schedules/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isCompleted: !item.isCompleted }),
      });
      if (!response.ok) throw new Error("Gagal memperbarui jadwal.");
      await loadAll();
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal memperbarui jadwal.",
      });
    } finally {
      setBusyScheduleId(null);
    }
  }

  async function handleDeleteSchedule(item: MonevScheduleItem) {
    setBusyScheduleId(item.id);
    setStatusMessage(null);
    try {
      const response = await fetch(`/api/schedules/${item.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Gagal menghapus jadwal.");
      setStatusMessage({ tone: "amber", text: `Jadwal "${item.title}" dihapus.` });
      await loadAll();
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal menghapus jadwal.",
      });
    } finally {
      setBusyScheduleId(null);
    }
  }

  async function handleSubscribeBrowserPush() {
    if (!pushSupported) return;
    setBusyPush(true);
    setStatusMessage(null);
    try {
      const keyRes = await fetch("/api/push/subscribe", { cache: "no-store" });
      const { publicKey } = (await keyRes.json()) as { publicKey: string | null };
      if (!publicKey) {
        throw new Error(
          "VAPID public key belum tersedia di .env. Jalankan npm run vapid:generate lalu restart server."
        );
      }

      const permission = await Notification.requestPermission();
      setBrowserPermission(permission);
      if (permission !== "granted") {
        throw new Error("Izin notifikasi ditolak oleh browser.");
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });

      const saveRes = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription.toJSON()),
      });
      if (!saveRes.ok) {
        throw new Error("Gagal menyimpan langganan Web Push di server.");
      }

      setIsSubscribedLocally(true);
      setStatusMessage({
        tone: "green",
        text: "Notifikasi Web Push browser berhasil diaktifkan.",
      });
      await loadAll();
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Gagal mengaktifkan Web Push.",
      });
    } finally {
      setBusyPush(false);
    }
  }

  async function handleUnsubscribeBrowserPush() {
    if (!pushSupported) return;
    setBusyPush(true);
    setStatusMessage(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/push/subscribe", {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ endpoint: sub.endpoint }),
        });
        await sub.unsubscribe();
      }
      setIsSubscribedLocally(false);
      setStatusMessage({ tone: "amber", text: "Langganan Web Push browser dinonaktifkan." });
      await loadAll();
    } catch {
      setStatusMessage({ tone: "red", text: "Gagal menonaktifkan Web Push." });
    } finally {
      setBusyPush(false);
    }
  }

  async function handleTestNotification() {
    setTestingNotify(true);
    setTestResults(null);
    setStatusMessage(null);
    try {
      const response = await fetch("/api/notifications/test", { method: "POST" });
      const json = (await response.json()) as {
        ok?: boolean;
        results?: TestResult[];
        error?: string;
      };
      if (!response.ok || !json.results) {
        throw new Error(json.error || "Gagal menjalankan uji notifikasi.");
      }
      setTestResults(json.results);
      const anySent = json.results.some((r) => r.status === "sent");
      const anyFailed = json.results.some((r) => r.status === "failed");
      setStatusMessage({
        tone: anySent ? "green" : anyFailed ? "red" : "amber",
        text: anySent
          ? "Notifikasi uji coba berhasil dikirim."
          : "Uji notifikasi tercatat. Lihat rincian kanal di bawah.",
      });
    } catch (err) {
      setStatusMessage({
        tone: "red",
        text: err instanceof Error ? err.message : "Uji notifikasi gagal.",
      });
    } finally {
      setTestingNotify(false);
    }
  }

  if (loading) {
    const reminderTimesSummary = `${dailyReminderTimes.join(", ")} WITA`;

  return (
      <div className="space-y-4" role="status" aria-live="polite">
        <p className="text-sm font-medium text-[var(--muted)]">Memuat pengaturan...</p>
        <div className="h-48 rounded-lg border border-[var(--border)] bg-[var(--card)]" />
        <div className="h-48 rounded-lg border border-[var(--border)] bg-[var(--card)]" />
      </div>
    );
  }

  if (error) {
    const reminderTimesSummary = `${dailyReminderTimes.join(", ")} WITA`;

  return (
      <Card className="border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertIcon width={20} height={20} />
            Gagal Memuat Pengaturan
          </CardTitle>
          <CardDescription className="text-[var(--status-red-text)]">
            {error}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" onClick={loadAll}>
            Muat Ulang
          </Button>
        </CardContent>
      </Card>
    );
  }

  const reminderTimesSummary = `${dailyReminderTimes.join(", ")} WITA`;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
          Pengaturan Tracker &amp; Notifikasi
        </h1>
        <p className="text-sm text-[var(--muted)]">
          Atur tautan portal resmi, jadwal WFH, libur nasional, jam pengingat ({timezone}), dan kanal notifikasi.
        </p>
      </div>

      {statusMessage && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex items-center justify-between gap-3 rounded-md border px-4 py-3 text-sm font-medium",
            statusMessage.tone === "green" &&
              "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]",
            statusMessage.tone === "amber" &&
              "border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-text)]",
            statusMessage.tone === "red" &&
              "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]"
          )}
        >
          <span>{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            className="min-h-[32px] px-2 text-xs font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      <form onSubmit={handleSaveSettings} className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>Portal Monev &amp; Mode Tracking</CardTitle>
            <CardDescription>
              URL ini dipakai pada tombol quick link dan tombol aksi di notifikasi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="portal-url">URL Portal Monev Maganghub</Label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <Input
                  id="portal-url"
                  type="url"
                  required
                  value={portalUrl}
                  onChange={(e) => setPortalUrl(e.target.value)}
                  placeholder="https://monev.maganghub.kemnaker.go.id/dashboard"
                />
                <a
                  href={portalUrl || "https://monev.maganghub.kemnaker.go.id/dashboard"}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(
                    buttonVariants({ variant: "secondary" }),
                    "shrink-0"
                  )}
                >
                  <span>Cek Tautan</span>
                  <ExternalLinkIcon width={15} height={15} />
                </a>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tracking-mode">Mode Tracking Status</Label>
              <Select
                id="tracking-mode"
                value={trackingMode}
                onChange={(e) =>
                  setTrackingMode(e.target.value as "manual" | "sync_mock" | "sync_api")
                }
              >
                <option value="manual">Manual (Default: tandai sendiri di dashboard)</option>
                <option value="sync_mock">Read-Only Sync (Mock mode untuk uji integrasi)</option>
                <option value="sync_api">Read-Only Sync (API eksternal via .env)</option>
              </Select>
              <p className="text-xs text-[var(--muted)]">
                Logika sinkronisasi berada di{" "}
                <code className="font-mono-num text-[var(--ink)]">src/services/monevSync.ts</code>{" "}
                dan hanya membaca status (read-only).
              </p>
            </div>
          </CardContent>
        </Card>

        <Card id="jadwal-kerja">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon width={18} height={18} />
              Jadwal Kerja, WFH &amp; Hari Libur
            </CardTitle>
            <CardDescription>
              Sesuaikan hari WFH rutin, tanggal mulai periode aktif, dan jeda pengingat pada tanggal merah (SKB 3 Menteri Des 2026 &amp; 2027).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="space-y-2">
              <Label>Hari WFH Rutin (tetap wajib isi logbook pada hari kerja)</Label>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Pilih hari WFH">
                {WEEKDAY_OPTIONS.map((opt) => {
                  const active = wfhDays.includes(opt.day);
                  const reminderTimesSummary = `${dailyReminderTimes.join(", ")} WITA`;

  return (
                    <button
                      key={opt.day}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${opt.label} ${active ? "WFH aktif" : "WFH nonaktif"}`}
                      onClick={() => toggleWfhDay(opt.day)}
                      className={cn(
                        "min-h-[44px] min-w-[56px] rounded-md border px-3 text-sm font-semibold transition-colors cursor-pointer",
                        active
                          ? "border-[var(--wfh-border)] bg-[var(--wfh-bg)] text-[var(--wfh-text)]"
                          : "border-[var(--border-control)] bg-[var(--card)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--inset)]"
                      )}
                    >
                      {opt.short}
                    </button>
                  );
                })}
              </div>
              <p className="text-xs text-[var(--muted)]">
                Saat hari WFH bertepatan dengan tanggal merah, status otomatis berubah menjadi Libur.
              </p>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-4">
              <div>
                <Label htmlFor="skip-holidays" className="text-sm font-semibold">
                  Lewati Akhir Pekan &amp; Tanggal Merah (Des 2026 &amp; 2027)
                </Label>
                <p className="text-xs text-[var(--muted)]">
                  Pengingat harian dijeda otomatis dan tanggal merah tidak dihitung sebagai terlewat.
                </p>
              </div>
              <Switch
                id="skip-holidays"
                checked={skipHolidays}
                onCheckedChange={setSkipHolidays}
                aria-label="Lewati akhir pekan dan tanggal merah"
              />
            </div>

            <div className="grid gap-4 border-t border-[var(--border)] pt-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="period-start">Tanggal Mulai Periode Aktif</Label>
                <Input
                  id="period-start"
                  type="date"
                  required
                  value={periodStartDate}
                  onChange={(e) => setPeriodStartDate(e.target.value)}
                  className="font-mono-num"
                />
                <p className="text-xs text-[var(--muted)]">
                  Contoh: 2026-12-14 menghasilkan tampilan Periode 1 (14 Des 2026 - 13 Jan 2027).
                </p>
              </div>
            </div>

            <details
              id="daftar-libur"
              className="rounded-md border border-[var(--border)] bg-[var(--inset)] p-4"
            >
              <summary className="cursor-pointer text-sm font-semibold text-[var(--ink)]">
                Lihat Daftar Tanggal Merah Des 2026 &amp; 2027 ({holidaysList.length} hari)
              </summary>
              <ul className="mt-3 divide-y divide-[var(--border)]">
                {holidaysList.map((h) => (
                  <li
                    key={h.dateKey}
                    className="flex flex-col gap-1 py-2 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div>
                      <span className="text-sm font-medium text-[var(--ink)]">{h.name}</span>
                      <div className="font-mono-num text-xs text-[var(--muted)]">
                        {h.formattedDate} ({h.dateKey})
                      </div>
                    </div>
                    <Badge
                      variant={h.kind === "cuti_bersama" ? "amber" : "neutral"}
                      className="self-start sm:self-center shrink-0"
                    >
                      {h.kind === "cuti_bersama" ? "Cuti Bersama" : "Libur Nasional"}
                    </Badge>
                  </li>
                ))}
              </ul>
            </details>
          </CardContent>
        </Card>

        <Card id="whatsapp">
          <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BellIcon width={18} height={18} />
                Koneksi WhatsApp (Pengingat {reminderTimesSummary})
              </CardTitle>
              <CardDescription>
                Pada jam {reminderTimesSummary} (hari kerja) saat logbook masih Belum Diisi, pengingat beserta link portal Monev otomatis dikirim ke WhatsApp dan Telegram Anda.
              </CardDescription>
            </div>
            <Badge
              variant={webhookEnabled && waConfigured ? "green" : "amber"}
              className="self-start shrink-0"
            >
              {webhookEnabled && waConfigured
                ? `Terhubung (${waSource === "env" ? ".env" : "UI"})`
                : waConfigured
                ? "Siap (toggle mati)"
                : "Belum terhubung"}
            </Badge>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
              <div>
                <Label htmlFor="wa-webhook-enabled" className="text-sm font-semibold">
                  Aktifkan Pengiriman WhatsApp &amp; Webhook
                </Label>
                <p className="text-xs text-[var(--muted)]">
                  Berlaku untuk pengingat harian {reminderTimesSummary} serta tenggat Monev H-3, H-1, dan Hari-H.
                </p>
              </div>
              <Switch
                id="wa-webhook-enabled"
                checked={webhookEnabled}
                onCheckedChange={setWebhookEnabled}
                aria-label="Aktifkan pengiriman WhatsApp dan webhook"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="wa-provider">Layanan WhatsApp</Label>
                <Select
                  id="wa-provider"
                  value={waProvider}
                  onChange={(e) =>
                    setWaProvider(
                      e.target.value as "" | "openwa" | "fonnte" | "wablas" | "callmebot"
                    )
                  }
                >
                  <option value="">Tidak digunakan</option>
                  <option value="openwa">OpenWA (Self-Hosted Open Source, gratis)</option>
                  <option value="fonnte">Fonnte (Gateway WA Indonesia, scan QR)</option>
                  <option value="callmebot">CallMeBot (Gratis untuk WA pribadi, tanpa QR)</option>
                  <option value="wablas">Wablas (Gateway WA Bisnis)</option>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="wa-target">
                  {waProvider === "openwa"
                    ? "Nomor WA / Chat ID Tujuan"
                    : "Nomor WhatsApp Tujuan"}
                </Label>
                <Input
                  id="wa-target"
                  type="text"
                  value={waTarget}
                  onChange={(e) => setWaTarget(e.target.value)}
                  placeholder={
                    waProvider === "openwa"
                      ? "081234567890 atau 6281234567890@c.us"
                      : "081234567890 atau 6281234567890"
                  }
                  className="font-mono-num"
                />
              </div>
            </div>

            {waProvider === "openwa" && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="wa-openwa-url">URL Server OpenWA</Label>
                  <Input
                    id="wa-openwa-url"
                    type="url"
                    value={waOpenwaUrl}
                    onChange={(e) => setWaOpenwaUrl(e.target.value)}
                    placeholder="http://localhost:2785"
                    className="font-mono-num"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wa-openwa-session">Session ID OpenWA</Label>
                  <Input
                    id="wa-openwa-session"
                    type="text"
                    value={waOpenwaSessionId}
                    onChange={(e) => setWaOpenwaSessionId(e.target.value)}
                    placeholder="Contoh: my-bot"
                    className="font-mono-num"
                  />
                </div>
              </div>
            )}

            {waProvider === "wablas" && (
              <div className="space-y-1.5">
                <Label htmlFor="wa-wablas-domain">Domain Server Wablas</Label>
                <Input
                  id="wa-wablas-domain"
                  type="url"
                  value={waWablasDomain}
                  onChange={(e) => setWaWablasDomain(e.target.value)}
                  placeholder="https://solo.wablas.com"
                />
              </div>
            )}

            {waProvider !== "" && (
              <>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label htmlFor="wa-api-key">
                      {waProvider === "openwa"
                        ? "API Key OpenWA (X-API-Key)"
                        : waProvider === "callmebot"
                        ? "API Key CallMeBot"
                        : waProvider === "fonnte"
                        ? "Token Device Fonnte"
                        : "Token API Wablas"}
                    </Label>
                    {waHasApiKey && (
                      <div className="flex items-center gap-2">
                        <Badge variant="green">
                          Tersimpan ({waApiKeyPreview})
                        </Badge>
                        <button
                          type="button"
                          onClick={handleClearWaToken}
                          className="min-h-[32px] px-2 text-xs font-semibold text-[var(--status-red-text)] underline cursor-pointer"
                        >
                          Hapus Token
                        </button>
                      </div>
                    )}
                  </div>
                  <Input
                    id="wa-api-key"
                    type="password"
                    value={waApiKeyInput}
                    onChange={(e) => setWaApiKeyInput(e.target.value)}
                    placeholder={
                      waHasApiKey
                        ? "Biarkan kosong jika tidak ingin mengganti token"
                        : "Tempel token atau API key di sini"
                    }
                    autoComplete="off"
                  />
                </div>

                <div className="rounded-md border border-[var(--border)] bg-[var(--inset)] p-3.5 text-xs text-[var(--muted)] space-y-1.5">
                  <div className="font-semibold text-[var(--ink)]">
                    Langkah cepat aktivasi{" "}
                    {waProvider === "openwa"
                      ? "OpenWA"
                      : waProvider === "fonnte"
                      ? "Fonnte"
                      : waProvider === "callmebot"
                      ? "CallMeBot"
                      : "Wablas"}
                    :
                  </div>
                  {waProvider === "openwa" && (
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>Jalankan server OpenWA (Docker atau lokal) di <code className="font-mono-num text-[var(--ink)]">http://localhost:2785</code>.</li>
                      <li>Buka dashboard OpenWA, buat sesi (misalnya <code className="font-mono-num text-[var(--ink)]">my-bot</code>), lalu scan QR WhatsApp (disarankan nomor cadangan).</li>
                      <li>Buat API key (boleh dibatasi khusus sesi dan nomor tujuan), tempel di kolom API Key, klik Simpan, lalu Cek Koneksi atau Test Kirim Pesan WA.</li>
                    </ol>
                  )}
                  {waProvider === "fonnte" && (
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>Daftar di fonnte.com lalu hubungkan nomor WA Anda via scan QR.</li>
                      <li>Buka menu Device dan salin Token Device.</li>
                      <li>Masukkan nomor tujuan, tempel token di atas, klik Simpan, lalu Test Kirim Pesan WA.</li>
                    </ol>
                  )}
                  {waProvider === "callmebot" && (() => {
                    const digits = waTarget.replace(/[^\d]/g, "");
                    const normalizedPhone = digits
                      ? digits.startsWith("0")
                        ? `62${digits.slice(1)}`
                        : digits
                      : "6281234567890";
                    const sampleText = encodeURIComponent(
                      `Pengingat Logbook Monev Maganghub: ${portalUrl}`
                    );
                    const previewLink = `https://api.callmebot.com/whatsapp.php?phone=+${normalizedPhone}&text=${sampleText}&apikey=APIKEY_ANDA`;
                    const reminderTimesSummary = `${dailyReminderTimes.join(", ")} WITA`;

  return (
                      <div className="space-y-2.5">
                        <ol className="list-decimal pl-4 space-y-1">
                          <li>
                            Buka{" "}
                            <a
                              href="https://www.callmebot.com/blog/free-api-whatsapp-messages/"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="font-semibold text-[var(--accent-link)] underline"
                            >
                              halaman resmi CallMeBot
                            </a>{" "}
                            untuk mengambil nomor bot aktif terbaru, lalu simpan di kontak HP.
                          </li>
                          <li>
                            Kirim pesan WhatsApp ke bot tersebut:{" "}
                            <code className="font-mono-num text-[var(--ink)]">
                              I allow callmebot to send me messages
                            </code>
                          </li>
                          <li>
                            Salin API Key yang dibalas bot, tempel di kolom API Key, klik Simpan, lalu Test Kirim Pesan WA.
                          </li>
                        </ol>
                        <div className="space-y-1.5 border-t border-[var(--border)] pt-2.5">
                          <div className="font-semibold text-[var(--ink)]">
                            Template Link API CallMeBot (memakai parameter <code className="font-mono-num">text</code>):
                          </div>
                          <code className="block break-all rounded border border-[var(--border)] bg-[var(--card)] p-2 font-mono-num text-[11px] text-[var(--ink)]">
                            {previewLink}
                          </code>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(previewLink);
                                setCopiedCallMeBot(true);
                                setTimeout(() => setCopiedCallMeBot(false), 2000);
                              } catch {
                                setCopiedCallMeBot(false);
                              }
                            }}
                          >
                            {copiedCallMeBot ? "Tersalin" : "Salin Template Link"}
                          </Button>
                        </div>
                      </div>
                    );
                  })()}
                  {waProvider === "wablas" && (
                    <ol className="list-decimal pl-4 space-y-1">
                      <li>Login ke dashboard Wablas dan pastikan device berstatus Connected.</li>
                      <li>Salin domain server (contoh: https://solo.wablas.com) dan API Token.</li>
                      <li>Isi form di atas, klik Simpan, lalu Test Kirim Pesan WA.</li>
                    </ol>
                  )}
                </div>
              </>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center pt-1">
              <Button type="submit" variant="primary" disabled={saving}>
                <CheckIcon width={16} height={16} />
                <span>{saving ? "Menyimpan..." : "Simpan Konfigurasi WA"}</span>
              </Button>
              {waProvider === "openwa" && (
                <Button
                  type="button"
                  variant="secondary"
                  disabled={checkingOpenwa || !waOpenwaSessionId || !waHasApiKey}
                  onClick={handleCheckOpenwaStatus}
                >
                  <span>{checkingOpenwa ? "Memeriksa..." : "Cek Koneksi OpenWA"}</span>
                </Button>
              )}
              <Button
                type="button"
                variant="secondary"
                disabled={testingWa || !waConfigured}
                onClick={handleTestWhatsapp}
              >
                <BellIcon width={16} height={16} />
                <span>{testingWa ? "Mengirim ke WA..." : "Test Kirim Pesan WA"}</span>
              </Button>
            </div>

            {waTestResult && (
              <div
                role="status"
                aria-live="polite"
                className={cn(
                  "flex flex-wrap items-center justify-between gap-2 rounded-md border px-3.5 py-2.5 text-sm",
                  waTestResult.status === "sent"
                    ? "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]"
                    : "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]"
                )}
              >
                <span>{waTestResult.detail}</span>
                <Badge variant={waTestResult.status === "sent" ? "green" : "red"}>
                  {waTestResult.status === "sent" ? "Terkirim" : "Gagal"}
                </Badge>
              </div>
            )}
          </CardContent>
        </Card>

        <Card id="notifikasi">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BellIcon width={18} height={18} />
              Jadwal Pengingat &amp; Kanal Notifikasi
            </CardTitle>
            <CardDescription>
              Pengingat harian hanya terkirim pada hari kerja jika status hari ini masih Belum Diisi.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4">
              <div>
                <Label htmlFor="daily-enabled" className="text-sm font-semibold">
                  Pengingat Harian Logbook
                </Label>
                <p className="text-xs text-[var(--muted)]">
                  Kirim pengingat otomatis jika logbook hari ini belum ditandai selesai.
                </p>
              </div>
              <Switch
                id="daily-enabled"
                checked={dailyReminderEnabled}
                onCheckedChange={setDailyReminderEnabled}
                aria-label="Aktifkan pengingat harian logbook"
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2 border-b border-[var(--border)] pb-4">
              <div className="space-y-2">
                <Label htmlFor="reminder-time-add">Jam Pengingat Harian (WITA)</Label>
                <div className="flex flex-wrap gap-2">
                  {dailyReminderTimes.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      disabled={dailyReminderTimes.length <= 1}
                      onClick={() => handleRemoveReminderSlot(slot)}
                      aria-label={`Hapus jam pengingat ${slot} WITA`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[var(--wfh-border)] bg-[var(--wfh-bg)] px-3 font-mono-num text-sm font-semibold text-[var(--wfh-text)] cursor-pointer disabled:cursor-default disabled:opacity-75"
                    >
                      <span>{slot}</span>
                      {dailyReminderTimes.length > 1 && (
                        <span aria-hidden="true" className="text-xs font-bold">
                          x
                        </span>
                      )}
                    </button>
                  ))}
                </div>
                <div className="flex gap-2">
                  <Input
                    id="reminder-time-add"
                    type="time"
                    value={newReminderSlot}
                    onChange={(e) => setNewReminderSlot(e.target.value)}
                    className="font-mono-num"
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    onClick={handleAddReminderSlot}
                    className="shrink-0"
                  >
                    <PlusIcon width={15} height={15} />
                    <span>Tambah</span>
                  </Button>
                </div>
                <p className="text-xs text-[var(--muted)]">
                  Pengingat berhenti otomatis hari itu begitu status ditandai Sudah Diisi. Klik chip jam untuk menghapus.
                </p>
              </div>
              <div className="flex items-center justify-between gap-3 pt-1 sm:pt-6">
                <div>
                  <Label htmlFor="monev-enabled" className="text-sm font-semibold">
                    Pengingat Tenggat Monev (H-3, H-1, Hari-H)
                  </Label>
                </div>
                <Switch
                  id="monev-enabled"
                  checked={monevReminderEnabled}
                  onCheckedChange={setMonevReminderEnabled}
                  aria-label="Aktifkan pengingat tenggat Monev"
                />
              </div>
            </div>

            <div className="flex flex-col gap-3 border-b border-[var(--border)] pb-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="webpush-enabled" className="text-sm font-semibold">
                    Web Push Notification (Browser)
                  </Label>
                  <p className="text-xs text-[var(--muted)]">
                    Perangkat terdaftar: {pushCount}. Status izin browser:{" "}
                    {browserPermission === "unsupported"
                      ? "Tidak didukung"
                      : browserPermission === "granted"
                      ? "Diizinkan"
                      : browserPermission === "denied"
                      ? "Diblokir"
                      : "Belum diminta"}
                    .
                  </p>
                </div>
                <Switch
                  id="webpush-enabled"
                  checked={webPushEnabled}
                  onCheckedChange={setWebPushEnabled}
                  aria-label="Aktifkan pengiriman Web Push"
                />
              </div>

              {pushSupported && (
                <div className="flex flex-wrap gap-2">
                  {!isSubscribedLocally ? (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busyPush || !webhookStatus.vapidConfigured}
                      onClick={handleSubscribeBrowserPush}
                    >
                      {busyPush ? "Memproses..." : "Aktifkan Notifikasi Browser"}
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      disabled={busyPush}
                      onClick={handleUnsubscribeBrowserPush}
                    >
                      {busyPush ? "Memproses..." : "Nonaktifkan Perangkat Ini"}
                    </Button>
                  )}
                  {!webhookStatus.vapidConfigured && (
                    <span className="self-center text-xs text-[var(--status-amber-text)]">
                      Isi VAPID key di .env terlebih dahulu.
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Label htmlFor="webhook-enabled" className="text-sm font-semibold">
                    Webhook Eksternal (Telegram / WhatsApp)
                  </Label>
                  <p className="text-xs text-[var(--muted)]">
                    Kredensial dibaca dari variabel lingkungan (.env), tidak disimpan di browser.
                  </p>
                </div>
                <Switch
                  id="webhook-enabled"
                  checked={webhookEnabled}
                  onCheckedChange={setWebhookEnabled}
                  aria-label="Aktifkan webhook eksternal"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <Badge variant={webhookStatus.telegramConfigured ? "green" : "neutral"}>
                  Telegram: {webhookStatus.telegramConfigured ? "Siap" : "Belum diisi di .env"}
                </Badge>
                <Badge variant={webhookStatus.whatsappConfigured ? "green" : "neutral"}>
                  WhatsApp:{" "}
                  {webhookStatus.whatsappConfigured
                    ? `Siap (${webhookStatus.whatsappProvider})`
                    : "Belum diisi di .env"}
                </Badge>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 pt-2 sm:flex-row sm:items-center">
              <Button type="submit" variant="primary" disabled={saving}>
                <CheckIcon width={16} height={16} />
                <span>{saving ? "Menyimpan..." : "Simpan Pengaturan"}</span>
              </Button>
              <Button
                type="button"
                variant="secondary"
                disabled={testingNotify}
                onClick={handleTestNotification}
              >
                <BellIcon width={16} height={16} />
                <span>{testingNotify ? "Mengirim uji..." : "Test Kirim Notifikasi"}</span>
              </Button>
            </div>

            {testResults && (
              <div className="rounded-md border border-[var(--border)] bg-[var(--inset)] p-4 space-y-2">
                <div className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">
                  Hasil Uji Pengiriman
                </div>
                <ul className="space-y-1.5 text-sm">
                  {testResults.map((res, idx) => (
                    <li
                      key={`${res.channel}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2"
                    >
                      <span className="text-[var(--ink)]">{res.detail}</span>
                      <Badge
                        variant={
                          res.status === "sent"
                            ? "green"
                            : res.status === "failed"
                            ? "red"
                            : "amber"
                        }
                      >
                        {res.status === "sent"
                          ? "Terkirim"
                          : res.status === "failed"
                          ? "Gagal"
                          : "Dilewati"}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </CardContent>
        </Card>
      </form>

      {/* Monev Schedules Manager */}
      <Card id="jadwal-monev">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon width={18} height={18} />
            Jadwal &amp; Tenggat Monev
          </CardTitle>
          <CardDescription>
            Tambahkan tenggat mingguan atau bulanan untuk mengaktifkan countdown dan pengingat H-3, H-1, Hari-H.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-6">
          <form
            onSubmit={handleAddSchedule}
            className="grid gap-3 rounded-md border border-[var(--border)] bg-[var(--inset)] p-4 md:grid-cols-12 md:items-end"
          >
            <div className="space-y-1.5 md:col-span-5">
              <Label htmlFor="schedule-title">Judul Jadwal Monev</Label>
              <Input
                id="schedule-title"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Contoh: Laporan Monev Bulan 1"
              />
            </div>

            <div className="space-y-1.5 md:col-span-3">
              <Label htmlFor="schedule-frequency">Frekuensi</Label>
              <Select
                id="schedule-frequency"
                value={newFrequency}
                onChange={(e) =>
                  setNewFrequency(e.target.value as "weekly" | "monthly" | "custom")
                }
              >
                <option value="weekly">Mingguan</option>
                <option value="monthly">Bulanan</option>
                <option value="custom">Kustom</option>
              </Select>
            </div>

            <div className="space-y-1.5 md:col-span-2">
              <Label htmlFor="schedule-date">Tenggat</Label>
              <Input
                id="schedule-date"
                type="date"
                required
                value={newDueDate}
                onChange={(e) => setNewDueDate(e.target.value)}
                className="font-mono-num"
              />
            </div>

            <div className="md:col-span-2">
              <Button
                type="submit"
                variant="primary"
                disabled={addingSchedule}
                className="w-full"
              >
                <PlusIcon width={16} height={16} />
                <span>{addingSchedule ? "Menambah..." : "Tambah"}</span>
              </Button>
            </div>
          </form>

          {schedules.length === 0 ? (
            <div className="rounded-md border border-[var(--border)] bg-[var(--card)] p-4 text-sm text-[var(--muted)]">
              Belum ada jadwal Monev tersimpan. Isi formulir di atas untuk menambahkan jadwal pertama.
            </div>
          ) : (
            <ul className="divide-y divide-[var(--border)]">
              {schedules.map((item) => {
                const isBusy = busyScheduleId === item.id;
                const reminderTimesSummary = `${dailyReminderTimes.join(", ")} WITA`;

  return (
                  <li
                    key={item.id}
                    className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={cn(
                            "text-sm font-semibold text-[var(--ink)]",
                            item.isCompleted && "line-through text-[var(--muted)]"
                          )}
                        >
                          {item.title}
                        </span>
                        <Badge variant={item.isCompleted ? "green" : "amber"}>
                          {item.isCompleted ? "Selesai" : "Aktif"}
                        </Badge>
                        <span className="text-xs font-medium text-[var(--muted)]">
                          {frequencyLabel(item.frequency)}
                        </span>
                      </div>
                      <div className="font-mono-num text-xs text-[var(--muted)]">
                        Tenggat: {item.formattedDueDate} ({item.dueDate})
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={isBusy}
                        onClick={() => handleToggleSchedule(item)}
                      >
                        <CheckIcon width={14} height={14} />
                        <span>{item.isCompleted ? "Buka Lagi" : "Tandai Selesai"}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="danger"
                        size="icon"
                        disabled={isBusy}
                        aria-label={`Hapus jadwal ${item.title}`}
                        onClick={() => handleDeleteSchedule(item)}
                      >
                        <TrashIcon width={16} height={16} />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
