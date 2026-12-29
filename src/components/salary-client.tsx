"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertIcon,
  CalendarIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  WalletIcon,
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
import { Input, Label } from "@/components/ui/input";
import {
  calculatePeriodSalary,
  formatRupiah,
  type SalaryMode,
} from "@/lib/salary";
import { cn } from "@/lib/utils";

interface SalaryApiResponse {
  period: {
    offset: number;
    periodNumber: number;
    startDate: string;
    endDate: string;
    formattedRange: string;
  };
  todayKey: string;
  counts: {
    totalDays: number;
    totalWorkdays: number;
    wfoWorkdays: number;
    wfhWorkdays: number;
    holidayCount: number;
    filledWorkdays: number;
    filledWfo: number;
    filledWfh: number;
    missedWorkdays: number;
    remainingWorkdays: number;
  };
  config: {
    salaryMode: SalaryMode;
    salaryAmount: number;
    salaryAllowance: number;
  };
  namedHolidays: Array<{
    dateKey: string;
    shortDate: string;
    formattedDate: string;
    name: string;
    kind: "libur_nasional" | "cuti_bersama";
  }>;
}

function parseDigits(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  if (!digits) return 0;
  const num = Number.parseInt(digits, 10);
  return Number.isFinite(num) ? Math.min(num, 1_000_000_000) : 0;
}

export function SalaryClient() {
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<SalaryApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [mode, setMode] = useState<SalaryMode>("monthly");
  const [amountInput, setAmountInput] = useState("0");
  const [allowanceInput, setAllowanceInput] = useState("0");
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: "green" | "red";
    text: string;
  } | null>(null);

  const loadSalary = useCallback(async (targetOffset: number) => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/salary?offset=${targetOffset}`, {
        cache: "no-store",
      });
      if (!response.ok) {
        throw new Error("Server gagal memuat perhitungan gaji periode.");
      }
      const json = (await response.json()) as SalaryApiResponse;
      setData(json);
      setMode(json.config.salaryMode);
      setAmountInput(String(json.config.salaryAmount));
      setAllowanceInput(String(json.config.salaryAllowance));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Tidak dapat terhubung ke server perhitungan gaji."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSalary(offset);
  }, [offset, loadSalary]);

  const numericAmount = useMemo(() => parseDigits(amountInput), [amountInput]);
  const numericAllowance = useMemo(
    () => parseDigits(allowanceInput),
    [allowanceInput]
  );

  const liveCalc = useMemo(() => {
    if (!data) return null;
    return calculatePeriodSalary({
      mode,
      baseAmount: numericAmount,
      allowance: numericAllowance,
      totalWorkdays: data.counts.totalWorkdays,
      filledWorkdays: data.counts.filledWorkdays,
      missedWorkdays: data.counts.missedWorkdays,
      remainingWorkdays: data.counts.remainingWorkdays,
    });
  }, [data, mode, numericAmount, numericAllowance]);

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const response = await fetch("/api/salary", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          salaryMode: mode,
          salaryAmount: numericAmount,
          salaryAllowance: numericAllowance,
        }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        throw new Error(json.error || "Gagal menyimpan nominal gaji.");
      }
      setFeedback({
        tone: "green",
        text: "Pengaturan nominal gaji berhasil disimpan.",
      });
    } catch (err) {
      setFeedback({
        tone: "red",
        text:
          err instanceof Error ? err.message : "Gagal menyimpan pengaturan gaji.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <p className="text-sm font-medium text-[var(--muted)]">
          Menghitung hari kerja dan estimasi gaji periode...
        </p>
        <div className="liquid-glass h-48 rounded-2xl p-6" />
        <div className="grid gap-4 md:grid-cols-5">
          <div className="liquid-glass h-56 rounded-2xl md:col-span-3" />
          <div className="liquid-glass h-56 rounded-2xl md:col-span-2" />
        </div>
      </div>
    );
  }

  if (error || !data || !liveCalc) {
    return (
      <Card className="border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertIcon width={20} height={20} />
            Gagal Memuat Hitung Gaji
          </CardTitle>
          <CardDescription className="text-[var(--status-red-text)]">
            {error || "Data periode belum tersedia."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button variant="secondary" onClick={() => loadSalary(offset)}>
            Coba Muat Ulang
          </Button>
        </CardContent>
      </Card>
    );
  }

  const hasNominal = numericAmount > 0 || numericAllowance > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Hitung Gaji per Periode
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Terhubung otomatis ke kalender kepatuhan, hari libur nasional, dan jadwal WFH Jumat.
          </p>
        </div>

        <div className="liquid-glass flex items-center justify-between gap-2 rounded-2xl p-1.5 sm:justify-start">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={offset <= -12 || loading}
            aria-label="Periode sebelumnya"
            onClick={() => setOffset((prev) => Math.max(-12, prev - 1))}
          >
            <ChevronLeftIcon width={18} height={18} />
          </Button>

          <div className="px-2 text-center">
            <div className="text-xs font-semibold text-[var(--ink)]">
              Periode {data.period.periodNumber}
            </div>
            <div className="font-mono-num text-[11px] text-[var(--muted)] whitespace-nowrap">
              {data.period.formattedRange}
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={offset >= 24 || loading}
            aria-label="Periode berikutnya"
            onClick={() => setOffset((prev) => Math.min(24, prev + 1))}
          >
            <ChevronRightIcon width={18} height={18} />
          </Button>
        </div>
      </div>

      {offset !== 0 && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setOffset(0)}
            className="min-h-[36px] rounded-lg px-2 text-xs font-semibold text-[var(--accent-link)] hover:underline cursor-pointer"
          >
            Kembali ke Periode 1
          </button>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            "flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium",
            feedback.tone === "green"
              ? "border-[var(--status-green-border)] bg-[var(--status-green-bg)] text-[var(--status-green-text)]"
              : "border-[var(--status-red-border)] bg-[var(--status-red-bg)] text-[var(--status-red-text)]"
          )}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="min-h-[32px] px-2 text-xs font-semibold underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Primary Focal Card: Projected Salary Summary */}
      <Card className="p-5 sm:p-6">
        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-medium text-[var(--muted)]">
                <WalletIcon width={16} height={16} />
                <span>Estimasi Gaji Bersih Periode {data.period.periodNumber}</span>
              </div>
              <div className="font-mono-num text-3xl sm:text-4xl font-bold tracking-tight text-[var(--ink)]">
                {formatRupiah(liveCalc.projectedTotal)}
              </div>
              <p className="text-xs sm:text-sm text-[var(--muted)]">
                {hasNominal
                  ? mode === "monthly"
                    ? "Dihitung proporsional dari gaji bulanan dikurangi hari kerja terlewat (hari libur & akhir pekan tidak dipotong)."
                    : "Dihitung dari tarif harian dikalikan jumlah hari kerja terisi ditambah sisa hari kerja periode ini."
                  : "Masukkan nominal gaji atau uang saku Anda di bawah untuk melihat estimasi otomatis."}
              </p>
            </div>
            <Badge variant={data.counts.missedWorkdays === 0 ? "green" : "amber"} className="self-start shrink-0">
              {mode === "monthly" ? "Bulanan Proporsional" : "Tarif Harian"}
            </Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="liquid-glass-inset rounded-xl p-4">
              <div className="text-xs font-medium text-[var(--muted)]">
                Akumulasi Terisi ({data.counts.filledWorkdays} hari)
              </div>
              <div className="mt-1 font-mono-num text-lg font-bold text-[var(--status-green-text)]">
                {formatRupiah(liveCalc.earnedSoFar)}
              </div>
            </div>

            <div className="liquid-glass-inset rounded-xl p-4">
              <div className="text-xs font-medium text-[var(--muted)]">
                Tarif per Hari Kerja
              </div>
              <div className="mt-1 font-mono-num text-lg font-bold text-[var(--ink)]">
                {formatRupiah(liveCalc.dailyRate)}
              </div>
            </div>

            <div className="liquid-glass-inset rounded-xl p-4">
              <div className="text-xs font-medium text-[var(--muted)]">
                Potongan Terlewat ({data.counts.missedWorkdays} hari)
              </div>
              <div className="mt-1 font-mono-num text-lg font-bold text-[var(--status-red-text)]">
                {liveCalc.deductionMissed > 0
                  ? `-${formatRupiah(liveCalc.deductionMissed)}`
                  : formatRupiah(0)}
              </div>
            </div>
          </div>
        </div>
      </Card>

      {/* Asymmetric Split: Configuration Form + Workday Breakdown */}
      <div className="grid gap-4 md:grid-cols-5">
        <Card className="md:col-span-3">
          <CardHeader>
            <CardTitle>Pengaturan Perhitungan Gaji</CardTitle>
            <CardDescription>
              Pilih skema perhitungan dan simpan agar tersinkron ke database.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-5">
              <div className="space-y-2">
                <Label>Skema Perhitungan</Label>
                <div
                  role="tablist"
                  aria-label="Skema perhitungan gaji"
                  className="grid grid-cols-1 gap-2 rounded-xl border border-[var(--border)] bg-[var(--inset)] p-1 sm:grid-cols-2"
                >
                  {(
                    [
                      { id: "monthly", label: "Bulanan Proporsional" },
                      { id: "daily", label: "Tarif Harian" },
                    ] as const
                  ).map((opt) => {
                    const active = mode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setMode(opt.id)}
                        className={cn(
                          "min-h-[44px] rounded-lg px-3 text-sm font-semibold transition-colors cursor-pointer",
                          active
                            ? "bg-[var(--card)] text-[var(--ink)] border border-[var(--border-glass)] shadow-sm"
                            : "text-[var(--muted)] border border-transparent hover:text-[var(--ink)]"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="salary-amount">
                  {mode === "monthly"
                    ? "Nominal Gaji / Uang Saku per Periode (Rp)"
                    : "Tarif per Hari Kerja (Rp)"}
                </Label>
                <Input
                  id="salary-amount"
                  type="text"
                  inputMode="numeric"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="Contoh: 3000000"
                  className="font-mono-num"
                />
                <p className="text-xs text-[var(--muted)]">
                  Terbaca: <span className="font-mono-num font-semibold text-[var(--ink)]">{formatRupiah(numericAmount)}</span>
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="salary-allowance">
                  Tunjangan Tambahan Tetap per Periode (Rp, opsional)
                </Label>
                <Input
                  id="salary-allowance"
                  type="text"
                  inputMode="numeric"
                  value={allowanceInput}
                  onChange={(e) => setAllowanceInput(e.target.value.replace(/[^\d]/g, ""))}
                  placeholder="Contoh: 0"
                  className="font-mono-num"
                />
                <p className="text-xs text-[var(--muted)]">
                  Misalnya transport atau makan yang tidak dipotong per hari kerja.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button type="submit" variant="primary" disabled={saving}>
                  <CheckIcon width={16} height={16} />
                  <span>{saving ? "Menyimpan..." : "Simpan Nominal Gaji"}</span>
                </Button>
                <Link
                  href="/"
                  className={buttonVariants({ variant: "secondary" })}
                >
                  Cek Kalender Kehadiran
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon width={18} height={18} />
              Rincian Hari Periode {data.period.periodNumber}
            </CardTitle>
            <CardDescription>{data.period.formattedRange}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <dl className="space-y-2.5 text-sm">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                <dt className="text-[var(--muted)]">Total hari kerja</dt>
                <dd className="font-mono-num font-semibold text-[var(--ink)]">
                  {data.counts.totalWorkdays} hari
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                <dt className="text-[var(--muted)]">WFO / WFH (Jumat)</dt>
                <dd className="font-mono-num font-medium text-[var(--ink)]">
                  {data.counts.wfoWorkdays} WFO / {data.counts.wfhWorkdays} WFH
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                <dt className="text-[var(--muted)]">Logbook sudah diisi</dt>
                <dd className="font-mono-num font-semibold text-[var(--status-green-text)]">
                  {data.counts.filledWorkdays} hari ({data.counts.filledWfh} WFH)
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                <dt className="text-[var(--muted)]">Hari kerja terlewat</dt>
                <dd className="font-mono-num font-semibold text-[var(--status-red-text)]">
                  {data.counts.missedWorkdays} hari
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-2">
                <dt className="text-[var(--muted)]">Sisa hari kerja</dt>
                <dd className="font-mono-num font-medium text-[var(--ink)]">
                  {data.counts.remainingWorkdays} hari
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-[var(--muted)]">Akhir pekan &amp; libur</dt>
                <dd className="font-mono-num font-medium text-[var(--muted)]">
                  {data.counts.holidayCount} hari
                </dd>
              </div>
            </dl>

            <div className="liquid-glass-inset rounded-xl p-3.5 space-y-2">
              <div className="text-xs font-semibold text-[var(--ink)]">
                Tanggal Merah pada Periode Ini:
              </div>
              {data.namedHolidays.length === 0 ? (
                <p className="text-xs text-[var(--muted)]">
                  Tidak ada tanggal merah nasional di periode ini.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-[var(--muted)]">
                  {data.namedHolidays.map((h) => (
                    <li key={h.dateKey} className="flex items-start gap-2">
                      <span className="font-mono-num font-semibold text-[var(--ink)] shrink-0">
                        {h.shortDate}:
                      </span>
                      <span>{h.name}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
