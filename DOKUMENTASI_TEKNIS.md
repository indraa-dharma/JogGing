# JOGGING (Jogja Plogging)
## Dokumentasi Teknis Lengkap: Arsitektur Sistem, Alur Fitur, Gamifikasi, dan Penukaran Reward

Dokumen ini menjabarkan spesifikasi teknis menyeluruh aplikasi **JogGing (Jogja Plogging)** berdasarkan implementasi aktual pada kode sumber Next.js App Router dan skema database Supabase PostgreSQL. Seluruh alur diuraikan dari proses autentikasi hingga sistem gamifikasi, audit klasemen bulanan, dan penukaran hadiah (*reward redemption*).

---

## 1. Ringkasan Arsitektur & Tech Stack

JogGing adalah platform *civic-tech* dan *plogging* terintegrasi untuk Daerah Istimewa Yogyakarta (DIY) yang menghubungkan pelari (*Plogger*), penyelenggara acara (*Operator/EO*), mitra bisnis/bank sampah (*Partner*), dan *Super Admin* dalam satu ekosistem terverifikasi.

| Lapisan | Teknologi & Implementasi |
| :--- | :--- |
| **Framework Web** | Next.js `16.4.6` (App Router), React `19.3.0`, TypeScript `5` |
| **Styling & UI** | Tailwind CSS `4.3.3`, Radix UI primitives, Lucide Icons, Sonner (Toast) |
| **Backend & Database** | Supabase (Auth, PostgreSQL, PostGIS, Realtime, Storage, `pg_cron`) |
| **Validasi & Keamanan** | Zod `4.6.7`, Server Actions (`src/actions/*`), Row Level Security (RLS), `SECURITY DEFINER` RPCs |
| **Geospasial & Peta** | Turf.js `7.4.0` (geofencing & jarak rute), Leaflet `1.9.4` & `react-leaflet` `5.0.0` |
| **QR & Pelaporan** | `html5-qrcode` `2.3.8` (scanner), `qrcode` `1.5.4` (generator), `jspdf` & `jspdf-autotable` (LPJ & ESG PDF) |
| **Dukungan Luring** | IndexedDB (`jogging-offline-queue`) untuk antrean kuitansi QR saat koneksi terputus |

---

## 2. Alur Autentikasi, Registrasi, dan RBAC (`proxy.ts`)

Sistem autentikasi dikelola melalui `src/actions/auth.ts`, callback OAuth di `src/app/auth/callback/route.ts`, dan penjaga rute (*middleware/proxy*) di `src/proxy.ts` serta `src/lib/supabase/middleware.ts`.

### 2.1 Onboarding & Login
1. **Halaman Pembuka (`/welcome`)**: Menampilkan 3 *slide* pengenalan ekosistem JogGing (pelacakan GPS, setor ke Smart Drop-Box/Mitra DIY, dan EcoPoints/Klasemen Top 10).
2. **Login (`/login`)**:
   - **Email & Kata Sandi**: Memanggil `loginWithPassword()` dengan validasi Zod (email valid, kata sandi minimal 6 karakter). Memverifikasi kredensial ke `supabase.auth.signInWithPassword()`.
   - **Google OAuth**: Memanggil `getGoogleOAuthUrl()` menuju `/auth/callback`, lalu menukar `code` menjadi sesi melalui `exchangeOAuthCode()`.
   - **Lupa Kata Sandi**: Memanggil `requestPasswordReset()` yang mengirim tautan pemulihan melalui `supabase.auth.resetPasswordForEmail()`.
3. **Registrasi (`/register`)**:
   - Memanggil `registerWithPassword()` dengan pilihan 3 peran (*role*): `plogger` (Pelari), `operator` (Komunitas/EO), atau `partner` (Mitra Bisnis).
   - **Proteksi Escalation**: Trigger database `handle_new_user()` otomatis membuat baris di `public.users` saat `auth.users` bertambah. Peran `admin` **tidak pernah** bisa didaftarkan sendiri (*self-assigned*).
   - **Status Akun Awal**:
     - `plogger` $\rightarrow$ `account_status = 'active'` (langsung masuk ke `/home`).
     - `operator` dan `partner` $\rightarrow$ `account_status = 'pending'` (diarahkan ke `/pending-approval` hingga disetujui Super Admin).

### 2.2 Penegakan RBAC & Status Akun (`updateSession`)
Setiap permintaan halaman melewati `proxy()` (`src/proxy.ts`) yang memanggil `updateSession()` (`src/lib/supabase/middleware.ts`):
- Verifikasi sesi selalu menggunakan `supabase.auth.getUser()` ke server Auth Supabase (bukan sekadar membaca cookie lokal).
- **Jika belum login**: Hanya boleh mengakses `/`, `/welcome`, `/login`, `/register`, dan `/auth/callback`; rute lain diarahkan ke `/login`.
- **Jika status `pending`**: Seluruh rute diarahkan ke `/pending-approval`.
- **Jika status `suspended`**: Diarahkan ke `/login`.
- **Batasan Prefix per Peran (`ROLE_ALLOWED_PREFIXES`)**:
  - `plogger`: `/home`, `/map`, `/tracker`, `/leaderboard`, `/community`, `/profile` (beranda: `/home`)
  - `operator`: `/operator` (beranda: `/operator`)
  - `partner`: `/partner` (beranda: `/partner`)
  - `admin`: `/admin` (beranda: `/admin`)

---

## 3. Struktur Database & Mekanisme Keamanan

Skema inti berada di `supabase/migrations/001_initial_schema.sql` dan diperkeras oleh `supabase/migrations/003_security_hardening.sql`.

### 3.1 Daftar 10 Tabel Inti
1. **`public.users`**: Profil pengguna, `role`, `account_status`, status kepemilikan rompi (`has_vest`), `monthly_points`, dan statistik seumur hidup (`lifetime_weight_kg`, `lifetime_distance_km`, `lifetime_co2_kg`).
2. **`public.vest_serials`**: Daftar kode seri rompi (*Sustainable Plogging Vest*) dengan pengikatan 1-ke-1 (`claimed_by_user_id UNIQUE`).
3. **`public.drop_off_points`**: Pin terpadu untuk 6 kategori titik di DIY, dilengkapi jadwal buka (`open_days` ISO 1–7, `open_time`, `close_time`), `accepted_waste` (`pet_only`, `mixed`, `all`), `liner_fill_percent`, `expires_at`, dan `clear_count`.
4. **`public.events`**: Agenda `official_event` (memiliki `event_master_qr` unik dan terhubung ke pin `event_temp`) dan `open_trip` komunitas.
5. **`public.event_participants`**: Daftar keikutsertaan peserta dengan status `joined` atau `checked_in` dan constraint `UNIQUE(event_id, user_id)`.
6. **`public.event_messages`**: Pesan obrolan *real-time* per event (maksimal 1.000 karakter) yang dipublikasikan melalui `supabase_realtime`.
7. **`public.plogging_sessions`**: Catatan setiap sesi setor yang sah (`valid` atau `disqualified`), menyimpan jarak, durasi, `route_polyline`, kanal verifikasi, `qr_receipt_code`, `proof_photo_url`, berat, reduksi CO2e, dan poin.
8. **`public.rewards`**: Katalog hadiah bulanan per `period_month` (`YYYY-MM`) dan `rank_tier` (`'1'`, `'2'`, `'3'`, `'4-10'`), bertipe `physical_item` atau `digital_voucher`.
9. **`public.monthly_winner_audits`**: Karantina 15 besar klasemen bulanan (`pending`, `approved`, `disqualified`), pemetaan `reward_id`, dan `shipping_info` pemenang.
10. **`public.user_badges`**: Pencapaian lencana (*badges*) permanen milik pengguna (`UNIQUE(user_id, badge_code)`).

### 3.2 Trigger & Proteksi Integritas Data
- **`guard_user_immutable_columns`**: Mencegah pengguna non-admin mengubah kolom sensitif (`role`, `account_status`, `has_vest`, `monthly_points`, `lifetime_*`, `email`) secara langsung via API. Perubahan hanya bisa dilakukan oleh fungsi `SECURITY DEFINER` terotorisasi atau Super Admin.
- **`guard_dropoff_admin_columns`**: Mencegah *partner*/*operator* memalsukan `pin_category`, `clear_count`, `liner_fill_percent`, atau mengaktifkan titik mitra sendiri tanpa persetujuan Super Admin.
- **`guard_event_quota`**: Mengunci baris event (`FOR UPDATE`) saat peserta mendaftar agar kuota `max_quota` tidak pernah terlampaui pada kondisi *race condition*.
- **`chk_pet_only_channels`**: Constraint database yang memastikan kategori `smart_dropbox` dan `mitra_kafe` wajib berstatus `accepted_waste = 'pet_only'`.
- **Proteksi `voucher_code`**: `REVOKE SELECT ON public.rewards` diterapkan untuk `anon` dan `authenticated`, lalu `GRANT SELECT` hanya diberikan untuk kolom publik tanpa `voucher_code`. Kode voucher hanya dibuka kepada pemenang berstatus `approved` melalui RPC `get_my_rewards()`.

---

## 4. Fitur Peta Ekosistem & Pelaporan Hotspot (`/map`)

Dikelola oleh `src/actions/map.ts` dan helper `src/lib/geo.ts`.

### 4.1 Kategori Pin (`PIN_CATEGORY_META`)
1. **Smart IoT Drop-Box (`smart_dropbox`)**: Beroperasi 24 jam, khusus botol PET bersih (`pet_only`), verifikasi via Dynamic QR (`iot_qr`).
2. **Bank Sampah / TPS3R (`bank_sampah`)**: Titik mitra komunitas, verifikasi via foto watermark.
3. **Mitra Kafe & Running Spot (`mitra_kafe`)**: Khusus PET bersih (`pet_only`) demi higienitas kafe, verifikasi via foto watermark.
4. **Depo / TPS Pemkot (`depo_pemkot`)**: Titik resmi pemerintah daerah, menerima sampah campuran/residu.
5. **Finis Event Temporer (`event_temp`)**: Pin Ungu sementara untuk acara resmi; aktif hingga `end_time + 2 jam`.
6. **Hotspot Sampah Liar (`wild_hotspot`)**: Titik tumpukan sampah liar yang dilaporkan pelari; memberikan **bonus pengali 1,5x poin** jika dilewati rute lari.

### 4.2 Filter & Status Operasional WIB
- **Filter Radius**: Mendukung radius `1 km`, `3 km`, atau `5 km` dari koordinat pengguna menggunakan perhitungan jarak geodesik Turf.js (`filterPointsByRadius`).
- **Status Buka Real-Time (`isDropOffOpenNow`)**: Mengevaluasi waktu saat ini di zona `Asia/Jakarta` (WIB) terhadap `open_days`, `open_time`, `close_time`, status `is_active`, dan `expires_at`.
- **Navigasi**: Setiap pin menyediakan tautan rute jalan kaki langsung ke Google Maps (`getGoogleMapsDirectionsUrl`).

### 4.3 Pelaporan Hotspot Sampah Liar (`reportWildHotspot`)
Pelari aktif dapat melaporkan lokasi sampah liar di wilayah DIY (lat `-8.2` s/d `-7.4`, lng `110.0` s/d `110.9`).
- Sistem menyertakan **SOP Keselamatan**: larangan memungut limbah B3, jarum medis, atau pecahan kaca (`containsHazardB3OrGlass`).
- Laporan masuk sebagai `is_active = false` untuk dimoderasi terlebih dahulu oleh Super Admin sebelum tampil sebagai zona bonus 1,5x di peta publik.

---

## 5. Fitur Plogging Tracker, Geofencing, & Verifikasi Jalur Ganda (`/tracker`)

Inti aktivitas pelari berjalan melalui `PloggingTrackerClient.tsx`, `CheckOutModal.tsx`, dan `src/actions/plogging.ts`.

### 5.1 Pelacakan Rute & Deteksi Hotspot
- Saat sesi dimulai, browser merekam titik koordinat GPS secara berkala membentuk `route_polyline` dan menghitung total jarak (`distance_km`) serta durasi (`duration_sec`).
- **Deteksi Hotspot (`checkPassedHotspot`)**: Menggunakan `turf.pointToLineDistance()` untuk memeriksa apakah garis rute lari melewati titik `wild_hotspot` aktif dalam radius $\le 50\text{ meter}$. Jika ya, `passedHotspotId` otomatis terlampir untuk bonus 1,5x.

### 5.2 Geofencing Check-Out (Radius 50 Meter)
- Saat pelari menekan *Check-Out* pada titik drop-off tujuan, fungsi `isWithinCheckOutRadius()` (di klien dan diverifikasi ulang di server action `submitPloggingSession`) memastikan posisi GPS pelari berada dalam jarak **$\le 50\text{ meter}$** dari koordinat drop-off.
- Titik `wild_hotspot` tidak dapat dipilih sebagai titik setor resmi.

### 5.3 Tiga Kanal Verifikasi (`submission_channel`)
Sesuai constraint `chk_proof_requirement` di database, setiap sesi wajib memilih salah satu kanal:
1. **`iot_qr` (Smart IoT Drop-Box)**:
   - Hanya berlaku pada pin `smart_dropbox`.
   - Pelari memindai QR dinamis dari mesin (via `QrScannerPanel` / `html5-qrcode`) yang dapat memuat JSON `{ qr_receipt_code, weight_kg / delta_w, liner_fill_percent }`.
   - `qr_receipt_code` dicek keunikannya agar tidak bisa diklaim ulang. Jika `liner_fill_percent` disertakan, kapasitas tempat sampah ikut diperbarui di database.
2. **`partner_photo` (Titik Mitra / Depo / Bank Sampah)**:
   - Pelari memilih ukuran beban kantong (`small = 0.3 kg`, `medium = 0.7 kg`, `full = 1.5 kg`) dan kategori sampah (`pet_plastic` atau `mixed_residue`, terkunci ke `pet_plastic` untuk titik `pet_only`).
   - Pelari mengambil foto bukti langsung ber-watermark (`LiveCameraWatermark`) yang diunggah melalui `uploadProofPhoto()` ke bucket `proof-photos` (format JPEG/PNG/WebP, maks `512 KB`).
3. **`event_master_qr` (Pos Finis Event Resmi)**:
   - Pelari memindai kode `event_master_qr` milik acara resmi yang diikuti.
   - Server memvalidasi kecocokan kode dengan `events.event_master_qr` dan membentuk kunci unik `<prefix_27_char>:<user_id>` sehingga setiap peserta hanya dapat *check-out* satu kali per event. Status peserta pada `event_participants` otomatis berubah menjadi `checked_in`.

### 5.4 Antrean Luring (*Offline Queue*) via IndexedDB
- Jika koneksi internet terputus saat hendak menyetor kuitansi QR (`iot_qr` atau `event_master_qr`), pelari dapat menyimpan payload sesi ke penyimpanan lokal browser melalui `enqueueOfflineQrSession()` (`src/lib/offline-queue.ts`, database `jogging-offline-queue`, store `pending_qr_sessions`).
- Sesi tersimpan dapat disinkronkan kembali ke server begitu perangkat kembali daring.

---

## 6. Sistem Gamifikasi Lengkap

Seluruh perhitungan poin, reduksi karbon, pengikatan vest, dan pembukaan lencana dieksekusi secara atomik di dalam RPC PostgreSQL `submit_plogging_session()` (dan dipratinjau di UI menggunakan `calculateSessionImpact()` di `src/lib/calculators.ts`).

### 6.1 Formula EcoPoints (*Zero Burn Rate*) & GPS Pedometer Lock
Untuk mencegah kecurangan (*cheating*) seperti menyetor sampah rumah tangga tanpa berlari, sistem menerapkan **GPS Pedometer Lock**:

$$\text{Berat Layak Poin (kg)} = \begin{cases} 0, & \text{jika } \text{jarak} \le 0\text{ km (Mode Donasi)} \\ \min(\text{berat\_setor}, \text{jarak\_km} \times 0{,}5), & \text{jika } \text{jarak} > 0\text{ km} \end{cases}$$

- Batas maksimal berat yang dihitung poin adalah **500 gram/km** (`MAX_KG_PER_KM = 0.5`).
- Jika jarak `0 km`, sesi tetap dicatat sebagai **donasi** (reduksi CO2e tetap dihitung dari berat fisik, namun poin = `0`).

Perhitungan poin akhir:

$$\text{EcoPoints} = \text{round}\left(\text{Berat Layak Poin} \times \text{Tarif Dasar} \times \text{Pengali Vest} \times \text{Pengali Hotspot}\right)$$

| Komponen Formula | Nilai / Aturan |
| :--- | :--- |
| **Tarif Dasar (`POINTS_PER_KG`)** | `pet_plastic` (Botol PET bersih) = **500 poin/kg**<br>`mixed_residue` (Sampah campuran/residu) = **200 poin/kg** |
| **Pengali Vest (`vest_mult`)** | `1.1` (**+10%**) jika `users.has_vest = true`, selainnya `1.0` |
| **Pengali Hotspot (`hotspot_mult`)** | `1.5` (**1,5x**) jika rute melewati `wild_hotspot` aktif, selainnya `1.0` |

### 6.2 Konversi Reduksi Emisi Karbon ($\text{CO}_2\text{e}$)
Berbeda dengan poin, perhitungan reduksi karbon selalu memakai **berat fisik aktual** (`estimated_weight_kg`) yang disetor:
- `pet_plastic`: **1,5 kg $\text{CO}_2\text{e}$ / kg**
- `mixed_residue`: **0,5 kg $\text{CO}_2\text{e}$ / kg**

### 6.3 Aktivasi Sustainable Plogging Vest (+10% Permanen)
Dikelola oleh `src/actions/vest.ts` dan RPC `claim_vest_serial(p_serial_code)`:
1. Pelari memasukkan kode seri fisik pada rompi (format `^[A-Z0-9-]{4,10}$`, contoh: `JG-8842`) di halaman `/profile`.
2. RPC mengunci baris `users` dan `vest_serials` (`FOR UPDATE`), memastikan kode ada dan `is_claimed = false`, serta akun belum memiliki vest aktif.
3. `vest_serials` ditandai `is_claimed = true`, `claimed_by_user_id = auth.uid()`, dan `users.has_vest` diubah menjadi `true`. Bonus +10% berlaku permanen pada seluruh sesi berikutnya.

### 6.4 Pembersihan Hotspot Otomatis (`clear_count`)
- Setiap kali sesi valid menyertakan `passed_hotspot_id`, sistem menghitung jumlah **pelari unik** (`COUNT(DISTINCT user_id)`) yang telah melewati hotspot tersebut.
- Nilai `drop_off_points.clear_count` diperbarui. Jika sudah dilewati oleh **$\ge 3$ pelari unik**, status `is_active` otomatis diubah menjadi `false` (hotspot dinyatakan bersih).

### 6.5 Lencana Seumur Hidup (*Lifetime Badges*)
Di akhir transaksi `submit_plogging_session()`, sistem otomatis menyisipkan lencana ke `user_badges` (`ON CONFLICT DO NOTHING`) berdasarkan katalog `BADGE_CATALOG` (`src/lib/formatters.ts`):

| Kode Lencana (`badge_code`) | Judul di UI | Syarat Pembukaan |
| :--- | :--- | :--- |
| `first_plog` | **First Plog** | Menyelesaikan 1 sesi plogging terverifikasi pertama. |
| `5kg_hero` | **5kg Hero** | Akumulasi `lifetime_weight_kg >= 5` kg. |
| `jogja_clean_warrior` | **Jogja Clean Warrior** | Akumulasi `lifetime_weight_kg >= 20` kg. |
| `5x_event_finisher` | **5x Event Finisher** | Menyelesaikan sesi valid pada $\ge 5$ event berbeda (`COUNT(DISTINCT event_id) >= 5`). |

---

## 7. Klasemen Bulanan, Reset Otomatis, Audit, dan Penukaran Reward (`/leaderboard`)

Siklus kompetisi bulanan berjalan menggunakan zona waktu **WIB (`Asia/Jakarta`)** dan dikelola melalui `src/actions/leaderboard.ts`, `src/actions/admin.ts`, serta `pg_cron`.

### 7.1 Papan Peringkat & Penghitung Mundur
- **Peringkat Publik (`get_monthly_leaderboard`)**: Mengurutkan `plogger` aktif berdasarkan `monthly_points DESC`, lalu *tie-breaker* `lifetime_weight_kg DESC`, kemudian `created_at ASC`.
- **Posisi Saya (`get_my_leaderboard_rank`)**: Menampilkan peringkat pribadi pelari, batas poin peringkat ke-10 (`top_10_cutoff_points`), dan selisih poin yang dibutuhkan untuk menembus Top 10 (`points_to_top_10`).
- **Countdown Reset**: `getNextMonthlyResetCountdown()` menghitung mundur menuju **tanggal 1 bulan berikutnya pukul 00:00:00 WIB**.

### 7.2 Reset Bulanan Otomatis & Karantina Top 15 (`pg_cron`)
Job `monthly-leaderboard-reset` dijadwalkan pada `0 17 28-31 * *` (17:00 UTC pada tanggal 28–31, yang bertepatan dengan 00:00 WIB hari berikutnya). Ketika `EXTRACT(DAY FROM (NOW() AT TIME ZONE 'Asia/Jakarta')) = 1`:
1. **Snapshot Top 15**: Sistem mengambil 15 pelari aktif teratas dengan `monthly_points > 0` dan menyimpannya ke tabel `monthly_winner_audits` untuk periode bulan yang baru berakhir (`YYYY-MM`), dengan `audit_status = 'pending'`.
2. **Reset Poin**: Seluruh `monthly_points` milik pengguna `role = 'plogger'` di-reset menjadi `0` untuk memulai musim bulan baru.

### 7.3 Audit Kecurangan & Pengesahan Top 10 (Super Admin)
1. **Inspeksi Audit Top 15 (`adminGetMonthlyAuditTop15`)**: Super Admin meninjau riwayat sesi 15 kandidat pemenang selama bulan terkait, lengkap dengan metrik anti-fraud (`grams_per_km` dan `avg_pace_min_per_km`).
2. **Diskualifikasi Sesi / Kandidat**:
   - Jika ditemukan sesi curang, `disqualify_plogging_session()` menandai sesi `disqualified` dan melakukan **rollback atomik** terhadap `lifetime_weight_kg`, `lifetime_distance_km`, `lifetime_co2_kg` (serta `monthly_points` jika masih di bulan berjalan).
   - Kandidat juga dapat didiskualifikasi langsung dari daftar audit (`adminDisqualifyAuditEntry`), sehingga peringkat di bawahnya (peringkat 11–15) dapat naik mengisi slot Top 10.
3. **Pengesahan Top 10 (`approve_monthly_top_10`)**:
   - Mengambil 10 kandidat teratas yang tidak didiskualifikasi, menetapkan `final_rank` 1 sampai 10, mengubah `audit_status = 'approved'`, dan memetakan hadiah dari tabel `rewards` sesuai `rank_tier`:
     - Peringkat 1 $\rightarrow$ `rank_tier = '1'`
     - Peringkat 2 $\rightarrow$ `rank_tier = '2'`
     - Peringkat 3 $\rightarrow$ `rank_tier = '3'`
     - Peringkat 4–10 $\rightarrow$ `rank_tier = '4-10'`
   - Hadiah yang belum terpakai pada tier tersebut diprioritaskan lebih dulu sebelum *fallback* ke hadiah bersama di tier yang sama.

### 7.4 Alur Klaim & Penukaran Reward oleh Pemenang
Pelari membuka tab **"Hadiah & Saya"** pada halaman `/leaderboard?tab=rewards`:
1. Aplikasi memanggil `getMyRewards()` (RPC `get_my_rewards()`) yang menampilkan daftar status audit pemenang (`pending`, `approved`, `disqualified`), peringkat akhir, dan detail hadiah.
2. **Jika `audit_status = 'approved'`**:
   - **Hadiah Digital (`digital_voucher`)**: Kolom `voucher_code` dari tabel `rewards` kini terbuka dan ditampilkan kepada pemenang dengan tombol salin kode (*copy to clipboard*) untuk ditukarkan di mitra terkait.
   - **Hadiah Fisik (`physical_item`)**: Pemenang mengisi alamat pengiriman atau instruksi pengambilan pada kolom *shipping info*, lalu menyimpannya melalui `updateMyRewardShipping()` (RPC `update_my_reward_shipping()`, maks 500 karakter).

---

## 8. Fitur Komunitas, Event, & Realtime Chat (`/community`)

Dikelola melalui `src/actions/community.ts`:
- **Daftar Agenda (`listEvents`)**: Menampilkan gabungan `official_event` dan `open_trip`, dapat difilter per kabupaten/kota DIY (`Kota Yogyakarta`, `Sleman`, `Bantul`, `Kulon Progo`, `Gunungkidul`) dan agenda mendatang.
- **Buat Open Trip (`createOpenTrip`)**: Pelari dapat membuat agenda lari bersama (kuota 2–500 peserta, titik kumpul, jadwal, opsional titik drop-off). Pembuat otomatis terdaftar sebagai peserta.
- **Gabung / Keluar Event (`joinEvent`, `leaveEvent`)**: Dilindungi oleh trigger `guard_event_quota` agar pendaftaran berhenti otomatis saat kuota penuh.
- **Realtime Chat (`event_messages`)**: Peserta yang sudah bergabung atau pembuat acara dapat mengirim dan menerima pesan secara *real-time* melalui langganan `supabase_realtime` pada tabel `event_messages`.

---

## 9. Portal Manajemen Web (Operator/EO, Partner/ESG, & Super Admin)

### 9.1 Dashboard Komunitas / EO (`/operator` — `src/actions/operator.ts`)
- **Buat Official Event (`createOfficialEvent`)**: Otomatis membuat dua entitas sekaligus:
  1. Pin Ungu temporer (`event_temp`) pada peta dengan masa aktif hingga `end_time + 2 jam`.
  2. Kode QR unik `event_master_qr` berformat `EVT-<16_HEX_CHARS>` untuk dicetak/ditampilkan di pos finis acara.
- **Manajemen Peserta**: Melihat daftar pendaftar dan melakukan *check-in* manual (`checkInEventParticipant`).
- **Ekspor LPJ PDF (`exportEventLpjPdf`)**: Menghasilkan dokumen PDF Laporan Pertanggungjawaban acara berisi jumlah pendaftar, hadir, sesi valid, jarak kolektif, rincian berat PET vs Residu, reduksi $\text{CO}_2\text{e}$, dan total EcoPoints.

### 9.2 Dashboard Mitra Bisnis & ESG (`/partner` — `src/actions/partner.ts`)
- **Pengajuan Titik Drop-Off (`proposePartnerDropOff`)**: Mitra kafe atau bank sampah dapat mengajukan titik baru (`is_active = false` menunggu aktivasi Super Admin). Khusus `mitra_kafe`, sistem memaksa `accepted_waste = 'pet_only'`. Mitra juga dapat memperbarui jam operasional dan catatan titik miliknya.
- **Katalog Hadiah & Voucher (`createPartnerReward`)**: Mitra dapat menyumbangkan hadiah fisik atau voucher digital beserta `voucher_code` untuk periode dan `rank_tier` tertentu.
- **Metrik & Sertifikat ESG PDF (`getPartnerEsgMetrics`, `exportPartnerEsgPdf`)**: Menghitung total sampah terkelola dan reduksi $\text{CO}_2\text{e}$ dari seluruh titik drop-off milik mitra maupun event yang disponsori, lengkap dengan ekspor laporan PDF siap audit.

### 9.3 Dashboard Super Admin (`/admin` — `src/actions/admin.ts`)
- **Verifikasi Akun (`adminListPendingAccounts`, `adminReviewAccount`)**: Menyetujui (`active`) atau menangguhkan (`suspended`) pendaftar `operator` dan `partner`.
- **Moderasi Hotspot (`adminModerateHotspot`)**: Menyetujui laporan `wild_hotspot` dari pelari agar aktif di peta (`is_active = true`) atau menghapus laporan palsu.
- **CRUD Titik Drop-Off**: Membuat, mengubah (termasuk `liner_fill_percent` & status aktif), dan menghapus titik drop-off di seluruh DIY.
- **Audit Top 15 & Pengesahan Top 10**: Menjalankan verifikasi bulanan klasemen dan diskualifikasi sesi/kandidat curang.
- **Heatmap Sebaran Sampah DIY (`adminGetCityWasteHeatmap`)**: Memantau distribusi titik pengumpulan, volume sampah, reduksi $\text{CO}_2\text{e}$, tingkat kepenuhan *liner* Smart Drop-Box, serta status hotspot liar per wilayah DIY.
