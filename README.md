# monev-maganghub-tracker

Aplikasi web ringan untuk memantau status kepatuhan logbook harian dan mengirim pengingat tenggat Monev Maganghub.

Aplikasi ini bersifat **read-only tracking dan pengingat**. Di dalamnya tidak ada formulir pengisian logbook atau unggah laporan. Pengisian tetap dilakukan langsung di portal resmi Monev Maganghub melalui tombol tautan cepat (**Isi di Portal Monev**), lalu pengguna kembali untuk menandai atau menyinkronkan statusnya.

## Fitur Utama

- **Dashboard Status Hari Ini:** Indikator kontras untuk status *Belum Diisi* (kuning/merah) dan *Sudah Diisi* (hijau), lengkap dengan tombol tautan langsung ke portal resmi dan tombol update cepat.
- **Countdown Monev:** Hitung mundur menuju jadwal Monev aktif berikutnya (mingguan/bulanan/kustom) dengan penanda urgensi H-3, H-1, dan Hari-H.
- **Kalender Kepatuhan 7 / 30 Hari:** Riwayat tanggal dengan kode warna + ikon + label aksesibilitas. Klik tanggal untuk menandai atau membatalkan status.
- **Mode Tracking Fleksibel:** Default mode manual, dilengkapi modul terpisah `src/services/monevSync.ts` (read-only) dengan *mock mode* dan kerangka fetch API eksternal.
- **Notifikasi & Pengingat Otomatis (WITA / `Asia/Makassar`):**
  - Pengingat harian pada slot jam pilihan (default `16:00, 17:00, 18:00, 19:00 WITA`), hanya terkirim selama logbook hari ini masih *Belum Diisi*.
  - Pengingat tenggat Monev otomatis pada **H-3**, **H-1**, dan **Hari-H**.
  - Kanal **Web Push Notification** di browser dengan tombol aksi membuka URL Portal Monev.
  - Integrasi opsional webhook **Telegram Bot** dan **WhatsApp API** (Fonnte atau Wablas) via variabel `.env`.
- **Halaman Pengaturan:** Ubah URL portal, jam pengingat, jadwal Monev, mode tracking, aktifkan/nonaktifkan notifikasi, dan jalankan **Test Kirim Notifikasi**.

## Struktur Folder

```text
prisma/
  schema.prisma         # Skema PostgreSQL Supabase (AppSettings, DailyLogStatus, MonevSchedule, PushSubscription, NotificationLog)
  seed.ts               # Seed awal AppSettings (tanpa data logbook palsu)
public/
  sw.js                 # Service worker Web Push dengan tombol buka portal
scripts/
  generate-vapid.ts     # Generator pasangan kunci VAPID Web Push
  scheduler.ts          # Runner node-cron mandiri (opsional)
  verify-core.ts        # Self-check logika waktu WITA, sync service, dan scheduler
src/
  instrumentation.ts    # Auto-start node-cron saat server Next.js lokal berjalan
  services/
    monevSync.ts        # Layanan integrasi read-only (manual / mock / API)
  lib/
    prisma.ts           # Singleton Prisma client
    time.ts             # Utilitas tanggal & jam zona waktu Asia/Makassar (WITA)
    notifications.ts    # Pengirim Web Push, Telegram, dan WhatsApp (Fonnte/Wablas)
    scheduler.ts        # Evaluasi aturan pengingat harian & H-3/H-1/Hari-H
  app/
    page.tsx            # Dashboard tracking ringkas
    settings/page.tsx   # Pengaturan portal, jadwal, dan notifikasi
    api/                # API routes (dashboard, tracking, sync, schedules, settings, push, notifications, cron)
  components/           # Komponen UI responsif dan aksesibel (Light & Dark mode)
```

## Prasyarat

- Node.js 20 atau lebih baru
- npm

## Cara Menjalankan Secara Lokal

1. **Pasang dependensi:**
   ```bash
   npm install
   ```

2. **Salin konfigurasi environment:**
   ```bash
   cp .env.example .env
   ```

3. **Generate kunci VAPID untuk Web Push (opsional tapi disarankan):**
   ```bash
   npm run vapid:generate
   ```
   Salin nilai `NEXT_PUBLIC_VAPID_PUBLIC_KEY` dan `VAPID_PRIVATE_KEY` ke dalam file `.env`.

4. **Siapkan database Supabase PostgreSQL:**
   Isi `DATABASE_URL` (port `6543`, `?pgbouncer=true`) dan `DIRECT_URL` (port `5432`) di `.env` dari Supabase Dashboard (`Connect` -> `ORMs` -> `Prisma`), lalu jalankan:
   ```bash
   npx prisma db push
   npx prisma generate
   npm run db:seed
   ```

5. **Jalankan aplikasi:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000`.

## Menjalankan Scheduler Pengingat

### 1. Otomatis bersama server Next.js lokal (default)
Saat `ENABLE_LOCAL_CRON="true"` di `.env` dan bukan di lingkungan Vercel, `src/instrumentation.ts` otomatis menjalankan `node-cron` setiap menit dengan zona waktu `Asia/Makassar` (WITA).

### 2. Scheduler mandiri (terpisah dari server web)
Atur `ENABLE_LOCAL_CRON="false"` di `.env`, lalu jalankan:
```bash
npm run scheduler
```

### 3. Deploy di Vercel + Supabase (Gratis / Hobby)
1. Buat project baru di **Supabase**, lalu salin `DATABASE_URL` (Transaction pooler, port `6543`, `?pgbouncer=true`) dan `DIRECT_URL` (Session/Direct, port `5432`).
2. Jalankan migrasi tabel & seed sekali dari komputer lokal (dengan `DATABASE_URL` & `DIRECT_URL` Supabase di `.env`):
   ```bash
   npx prisma db push
   npm run db:seed
   ```
3. Import repository GitHub ini di **Vercel**, lalu isi Environment Variables:
   - `DATABASE_URL`
   - `DIRECT_URL`
   - `TIMEZONE="Asia/Makassar"`
   - `ENABLE_LOCAL_CRON="false"`
   - `CRON_SECRET` (string acak rahasia untuk mengamankan endpoint cron)
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (opsional, untuk Web Push)
4. File `vercel.json` sudah dijadwalkan `"0 8 * * *"` (`08:00 UTC` = **`16:00 WITA`**, kompatibel dengan Vercel Hobby gratis) untuk memanggil `/api/cron/reminders`.
5. Setelah deploy selesai, buka `/settings#whatsapp` untuk menyambungkan WhatsApp (OpenWA publik `https://...`, Fonnte, CallMeBot, atau Wablas) dan klik **Test Kirim Pesan WA**.

## Mengaktifkan WhatsApp & Webhook Eksternal (Opsional)

Untuk **WhatsApp**, Anda bisa langsung mengatur koneksi di halaman **Pengaturan** bagian **Koneksi WhatsApp** tanpa menyentuh file `.env` (mendukung **OpenWA**, **Fonnte**, **CallMeBot** gratis, dan **Wablas**), lalu klik **Test Kirim Pesan WA**.

Sebagai alternatif melalui `.env`, atur variabel berikut lalu aktifkan toggle **Webhook Eksternal** di halaman **Pengaturan**:

- **Telegram Bot:** isi `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID`. Pesan akan menyertakan tombol inline **Buka Portal Monev Maganghub**.
- **WhatsApp via OpenWA (self-hosted):** isi `WHATSAPP_PROVIDER="openwa"`, `OPENWA_BASE_URL` (default `http://localhost:2785`), `OPENWA_SESSION_ID`, `OPENWA_API_KEY`, dan `WHATSAPP_TARGET`. Endpoint yang dipanggil: `POST /api/sessions/{sessionId}/messages/send-text` dengan header `X-API-Key`.
- **WhatsApp via Fonnte:** isi `WHATSAPP_PROVIDER="fonnte"`, `FONNTE_TOKEN`, dan `WHATSAPP_TARGET`.
- **WhatsApp via CallMeBot:** isi `WHATSAPP_PROVIDER="callmebot"`, `CALLMEBOT_API_KEY`, dan `WHATSAPP_TARGET`.
- **WhatsApp via Wablas:** isi `WHATSAPP_PROVIDER="wablas"`, `WABLAS_DOMAIN`, `WABLAS_TOKEN`, dan `WHATSAPP_TARGET`.

## Verifikasi Logika Inti

```bash
npm run test:core
```

Skrip ini memverifikasi perhitungan zona waktu WITA (`diffCalendarDays`, `H-3/H-1/Hari-H`), mode `monevSync`, aturan pemicu scheduler, serta deduplikasi pengingat agar tidak terkirim ganda.
