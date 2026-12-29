import { prisma } from "@/lib/prisma";
import { DEFAULT_TIMEZONE, getDateKeyInTz, isValidDateKey } from "@/lib/time";

export type TrackingMode = "manual" | "sync_mock" | "sync_api";

export interface SyncPayload {
  todayFilled: boolean;
  recentFilledDates?: string[];
  checkedAt: string;
}

export interface SyncResult {
  ok: boolean;
  mode: TrackingMode;
  message: string;
  updatedDates: string[];
  syncedAt: string | null;
}

/**
 * Read-only integration boundary for Monev Maganghub status syncing.
 * This service never submits or edits logbooks on the external portal.
 */
export async function syncFromMonevPortal(mode: TrackingMode): Promise<SyncResult> {
  if (mode === "manual") {
    return {
      ok: true,
      mode,
      message: "Mode manual aktif. Tandai status langsung dari dashboard setelah mengisi di portal resmi.",
      updatedDates: [],
      syncedAt: null,
    };
  }

  const now = new Date();
  const settings = await prisma.appSettings.findUnique({ where: { id: 1 } });
  const timeZone = settings?.timezone || DEFAULT_TIMEZONE;
  const todayKey = getDateKeyInTz(now, timeZone);

  if (mode === "sync_mock") {
    // Deterministic read-only mock response for integration testing before real API credentials exist.
    const payload: SyncPayload = {
      todayFilled: true,
      recentFilledDates: [todayKey],
      checkedAt: now.toISOString(),
    };

    const updatedDates = await applyReadOnlyPayload(payload, todayKey, now);

    return {
      ok: true,
      mode,
      message: `[MOCK] Simulasi sinkronisasi read-only selesai. Status ${todayKey} diperbarui menjadi Sudah Diisi.`,
      updatedDates,
      syncedAt: now.toISOString(),
    };
  }

  const apiUrl = process.env.MONEV_SYNC_API_URL?.trim();
  if (!apiUrl) {
    return {
      ok: false,
      mode,
      message: "MONEV_SYNC_API_URL belum diatur di .env. Gunakan mode Manual atau Mock Sync untuk pengujian.",
      updatedDates: [],
      syncedAt: null,
    };
  }

  const apiToken = process.env.MONEV_SYNC_API_TOKEN?.trim();
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (apiToken) {
    headers.Authorization = `Bearer ${apiToken}`;
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    const response = await fetch(apiUrl, {
      method: "GET",
      headers,
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);

    if (!response.ok) {
      return {
        ok: false,
        mode,
        message: `Endpoint sync merespons HTTP ${response.status}. Pastikan URL read-only dan token valid.`,
        updatedDates: [],
        syncedAt: null,
      };
    }

    const raw = (await response.json()) as Partial<SyncPayload>;
    if (typeof raw.todayFilled !== "boolean") {
      return {
        ok: false,
        mode,
        message: "Format JSON API tidak valid. Field boolean 'todayFilled' wajib ada.",
        updatedDates: [],
        syncedAt: null,
      };
    }

    const validDates = Array.isArray(raw.recentFilledDates)
      ? raw.recentFilledDates.filter((d): d is string => typeof d === "string" && isValidDateKey(d) && d <= todayKey)
      : [];

    const payload: SyncPayload = {
      todayFilled: raw.todayFilled,
      recentFilledDates: validDates,
      checkedAt: raw.checkedAt || now.toISOString(),
    };

    const updatedDates = await applyReadOnlyPayload(payload, todayKey, now);

    return {
      ok: true,
      mode,
      message: `Sinkronisasi read-only berhasil. ${updatedDates.length} tanggal diperbarui.`,
      updatedDates,
      syncedAt: now.toISOString(),
    };
  } catch (error) {
    const detail = error instanceof Error ? error.message : "Gagal menghubungi endpoint sync";
    return {
      ok: false,
      mode,
      message: `Sinkronisasi API gagal: ${detail}`,
      updatedDates: [],
      syncedAt: null,
    };
  }
}

async function applyReadOnlyPayload(payload: SyncPayload, todayKey: string, now: Date): Promise<string[]> {
  const updatedDates = new Set<string>();

  await prisma.dailyLogStatus.upsert({
    where: { dateKey: todayKey },
    update: {
      status: payload.todayFilled ? "filled" : "pending",
      source: "sync",
      markedAt: payload.todayFilled ? now : null,
    },
    create: {
      dateKey: todayKey,
      status: payload.todayFilled ? "filled" : "pending",
      source: "sync",
      markedAt: payload.todayFilled ? now : null,
    },
  });
  updatedDates.add(todayKey);

  for (const dateKey of payload.recentFilledDates ?? []) {
    if (dateKey > todayKey) continue;
    await prisma.dailyLogStatus.upsert({
      where: { dateKey },
      update: {
        status: "filled",
        source: "sync",
        markedAt: now,
      },
      create: {
        dateKey,
        status: "filled",
        source: "sync",
        markedAt: now,
      },
    });
    updatedDates.add(dateKey);
  }

  await prisma.appSettings.upsert({
    where: { id: 1 },
    update: { lastSyncAt: now },
    create: { id: 1, lastSyncAt: now },
  });

  return Array.from(updatedDates).sort();
}
