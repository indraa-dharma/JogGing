-- JogGing (Jogja Plogging) — Storage Buckets, Policies & Real DIY Seed Data
-- Total drop_off_points: 36 (25 CSV DIY + 5 smart_dropbox + 3 mitra_kafe + 3 wild_hotspot)

-- 1. Storage Buckets (proof-photos = private, event-posters = public)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
    ('proof-photos', 'proof-photos', FALSE, 524288, ARRAY['image/jpeg', 'image/png', 'image/webp']),
    ('event-posters', 'event-posters', TRUE, 2097152, ARRAY['image/jpeg', 'image/png', 'image/webp'])
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Storage RLS Policies for proof-photos (folder scoped by auth.uid())
CREATE POLICY "proof_photos_insert_own" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'proof-photos'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
        AND public.current_user_status() = 'active'
    );

CREATE POLICY "proof_photos_select_scoped" ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'proof-photos'
        AND (
            (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            OR public.is_admin()
            OR (public.current_user_role() = 'partner' AND public.current_user_status() = 'active')
        )
    );

CREATE POLICY "proof_photos_delete_own_or_admin" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'proof-photos'
        AND (
            (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            OR public.is_admin()
        )
    );

-- Storage RLS Policies for event-posters
CREATE POLICY "event_posters_select_public" ON storage.objects
    FOR SELECT TO anon, authenticated
    USING (bucket_id = 'event-posters');

CREATE POLICY "event_posters_insert_own" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'event-posters'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
        AND public.current_user_status() = 'active'
    );

CREATE POLICY "event_posters_update_own_or_admin" ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'event-posters'
        AND (
            (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            OR public.is_admin()
        )
    );

CREATE POLICY "event_posters_delete_own_or_admin" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'event-posters'
        AND (
            (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            OR public.is_admin()
        )
    );

-- 2. Seed 25 Real DIY Drop-Off Points from CSV (Nominatim OSM geocoded)
INSERT INTO public.drop_off_points (
    name, pin_category, klaster_lari, wilayah_diy, address,
    accepted_waste, open_days, open_time, close_time,
    operational_notes, contact_phone, latitude, longitude, is_active
)
VALUES
    -- 1
    (
        'Bank Sampah Induk Jogja (BSI.Jogja)', 'bank_sampah', 'Kotagede & Umbulharjo', 'Kota Yogyakarta',
        'Jl. Kemasan No.22, Prenggan, Kec. Kotagede, Kota Yogyakarta, DIY 55172',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Pusat bank sampah induk kota; konfirmasi jam operasional harian', NULL,
        -7.823809, 110.399249, TRUE
    ),
    -- 2
    (
        'Bank Sampah Suryo Resik', 'bank_sampah', 'Alun-Alun & Mantrijeron', 'Kota Yogyakarta',
        'Mj 2/822, RT.44/RW.13, Suryodiningratan, Kec. Mantrijeron, Kota Yogyakarta, DIY 55141',
        'all', '{1,2,3,4,5,6,7}', '10:00:00', '17:30:00',
        'Buka Senin-Sabtu 10:00-17:30, Minggu 08:00-10:30', '0813-2839-8772',
        -7.819829, 110.359247, TRUE
    ),
    -- 3
    (
        'Bank Sampah Kusuma Pertiwi', 'bank_sampah', 'Gondomanan & Alun-Alun Utara', 'Kota Yogyakarta',
        'Jl. Ibu Ruswo No.35, Yudonegaran, Prawirodirjan, Kec. Gondomanan, Kota Yogyakarta, DIY 55121',
        'pet_only', '{5}', '00:00:00', '23:59:59',
        'Hanya buka hari Jumat (24 jam); hari lain tutup', '0895-2640-3560',
        -7.800848, 110.366458, TRUE
    ),
    -- 4
    (
        'Bank Sampah Surolaras', 'bank_sampah', 'Malioboro & Ngampilan', 'Kota Yogyakarta',
        'Jl. Suronatan Blok NG-2/51, Notoprajan, Ngampilan, Kota Yogyakarta, DIY 55262',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Aktif berbasis komunitas (@banksampah_surolaras); konfirmasi jadwal setor', NULL,
        -7.804768, 110.354997, TRUE
    ),
    -- 5
    (
        'Bank Sampah Catur Membangun (BSCM)', 'bank_sampah', 'Mandala Krida & Umbulharjo', 'Kota Yogyakarta',
        'Jl. Semaki, Semaki, Kec. Umbulharjo, Kota Yogyakarta, DIY 55166',
        'pet_only', '{6}', '09:00:00', '12:00:00',
        'Hanya buka hari Sabtu pukul 09:00-12:00', '0877-6443-1669',
        -7.801183, 110.384281, TRUE
    ),
    -- 6
    (
        'Depo Sampah Sorosutan', 'depo_pemkot', 'Umbulharjo Selatan', 'Kota Yogyakarta',
        'Sorosutan, Kec. Umbulharjo, Kota Yogyakarta, DIY 55162',
        'mixed', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Titik fallback sampah residu dan lari sore/malam', NULL,
        -7.826162, 110.382353, TRUE
    ),
    -- 7
    (
        'DEPO PRINGGOKUSUMAN', 'depo_pemkot', 'Malioboro & Gedong Tengen', 'Kota Yogyakarta',
        'Jl. Letjen Suprapto No.129, Pringgokusuman, Gedong Tengen, Kota Yogyakarta, DIY 55272',
        'mixed', '{1,2,3,4,5,6,7}', '05:00:00', '06:00:00',
        'Jam operasional sangat terbatas khusus pagi 05:00-06:00', NULL,
        -7.794060, 110.360112, TRUE
    ),
    -- 8
    (
        'Depo TPS Lempuyangan', 'depo_pemkot', 'Kotabaru & Danurejan', 'Kota Yogyakarta',
        'Jl. Hayam Wuruk No.120, Tegal Panggung, Kec. Danurejan, Kota Yogyakarta, DIY 55212',
        'mixed', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Dekat jalur lari Kotabaru-Stasiun Lempuyangan; titik fallback residu', NULL,
        -7.795035, 110.370962, TRUE
    ),
    -- 9
    (
        'Tempat Pembuangan Sampah THR', 'depo_pemkot', 'Prawirotaman & Mergangsan', 'Kota Yogyakarta',
        'Keparakan, Kec. Mergangsan, Kota Yogyakarta, DIY 55131',
        'mixed', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Titik fallback residu area Mergangsan/Prawirotaman', NULL,
        -7.810042, 110.371920, TRUE
    ),
    -- 10
    (
        'Depo / TPS Gedongkuning', 'depo_pemkot', 'Kotagede & Gembira Loka', 'Kota Yogyakarta',
        'Rejowinangun, Kec. Kotagede, Kota Yogyakarta, DIY 55171',
        'mixed', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Titik fallback residu koridor Gedongkuning', NULL,
        -7.802968, 110.401652, TRUE
    ),
    -- 11
    (
        'Tempat Pembuangan Sementara Demangan', 'depo_pemkot', 'Demangan & Lembah UGM', 'Kota Yogyakarta',
        'Demangan, Kec. Gondokusuman, Kota Yogyakarta, DIY 55221',
        'mixed', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Dekat klaster lari Lembah UGM/UNY; titik fallback residu', NULL,
        -7.784871, 110.390031, TRUE
    ),
    -- 12
    (
        'Bank Sampah Wimalandaru', 'bank_sampah', 'Depok & Lembah UGM', 'Kabupaten Sleman',
        'Jl. Sanca, Karang Gayam, Caturtunggal, Kec. Depok, Kabupaten Sleman, DIY 55281',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Sangat strategis untuk rute lari sekitar UGM/UNY', '0811-1202-178',
        -7.763276, 110.387145, TRUE
    ),
    -- 13
    (
        'Bank Sampah Rejeki', 'bank_sampah', 'Depok & Caturtunggal', 'Kabupaten Sleman',
        'Manggung, Caturtunggal, Kec. Depok, Kabupaten Sleman, DIY 55281',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Koridor Ring Road Utara / Caturtunggal', NULL,
        -7.756820, 110.382450, TRUE
    ),
    -- 14
    (
        'Bank Sampah Sumber Rejeki', 'bank_sampah', 'Depok & Condongcatur', 'Kabupaten Sleman',
        'Jl. Mijil No.22, Ngabean Wetan, Condongcatur, Kec. Depok, Kabupaten Sleman, DIY 55281',
        'pet_only', '{7}', '09:00:00', '11:00:00',
        'Hanya buka hari Minggu pukul 09:00-11:00 (pas untuk Sunday Plogging)', '0821-3274-8948',
        -7.755073, 110.399410, TRUE
    ),
    -- 15
    (
        'Bank Sampah APEL', 'bank_sampah', 'Depok & Condongcatur', 'Kabupaten Sleman',
        'Jl. Cemp. No.143 b, Gempol, Condongcatur, Kec. Depok, Kabupaten Sleman, DIY 55281',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Koridor Gempol Condongcatur', '0853-2727-1935',
        -7.749477, 110.409830, TRUE
    ),
    -- 16
    (
        'Bank Sampah Ngudi Barokah', 'bank_sampah', 'Depok & Condongcatur', 'Kabupaten Sleman',
        'Gg. Pucung II, RT.02/RW.23, Ngropoh, Condongcatur, Kec. Depok, Kabupaten Sleman, DIY 55281',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Koridor Ngropoh Condongcatur', NULL,
        -7.762276, 110.404079, TRUE
    ),
    -- 17
    (
        'TPS 3R WONOSOBO RESIK (SBY)', 'bank_sampah', 'Ngaglik & Jakal UII', 'Kabupaten Sleman',
        'Wonosobo, Sardonoharjo, Kec. Ngaglik, Kabupaten Sleman, DIY 55581',
        'all', '{1,2,3,4,5,6}', '08:00:00', '16:00:00',
        'Buka Senin-Sabtu 08:00-16:00; dekat koridor Jl. Kaliurang Km 12-14 (UII)', '0888-2555-000',
        -7.699921, 110.408702, TRUE
    ),
    -- 18
    (
        'TPS 3R Brama Muda', 'bank_sampah', 'Ngaglik & Jakal UII', 'Kabupaten Sleman',
        'Dayakan, RT.5/RW.36, Drono, Sardonoharjo, Kec. Ngaglik, Kabupaten Sleman, DIY 55581',
        'all', '{1,2,3,4,5,6}', '08:00:00', '16:00:00',
        'Buka Senin-Sabtu 08:00-16:00; koridor Sardonoharjo Ngaglik', '0896-7392-0834',
        -7.706850, 110.407120, TRUE
    ),
    -- 19
    (
        'TPS 3R Randu Alas', 'bank_sampah', 'Ngaglik & Jakal UII', 'Kabupaten Sleman',
        'Candi Karang, Sardonoharjo, Kec. Ngaglik, Kabupaten Sleman, DIY 55581',
        'all', '{1,2,3,4,5,6}', '08:00:00', '16:00:00',
        'Buka Senin-Sabtu 08:00-16:00; dekat area kampus UII', '0818-0404-0384',
        -7.704563, 110.411676, TRUE
    ),
    -- 20
    (
        'Bank Sampah Candisari', 'bank_sampah', 'Ngaglik & Jakal UII', 'Kabupaten Sleman',
        'Candisari, RT.07/RW.10, Candi Karang, Sardonoharjo, Kec. Ngaglik, Kabupaten Sleman, DIY 55581',
        'pet_only', '{7}', '09:00:00', '11:00:00',
        'Hanya buka hari Minggu pukul 09:00-11:00 (cocok untuk komunitas lari Minggu pagi)', '0889-8044-3255',
        -7.700417, 110.415216, TRUE
    ),
    -- 21
    (
        'Bank Sampah Terpadu BST MINA SEMBADA', 'bank_sampah', 'Ngaglik & Minomartani', 'Kabupaten Sleman',
        'Jl. Kakap I, Mladangan, Minomartani, Kec. Ngaglik, Kabupaten Sleman, DIY 55581',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Koridor Minomartani / Jl. Kaliurang Km 8', NULL,
        -7.742760, 110.408362, TRUE
    ),
    -- 22
    (
        'Bank Sampah KaNgen', 'bank_sampah', 'Ngaglik & Sinduharjo', 'Kabupaten Sleman',
        'Gg. Bougenville No.18, RT.03/RW.24, Kadipuro, Sinduharjo, Kec. Ngaglik, Kabupaten Sleman, DIY 55581',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Koridor Sinduharjo / Jl. Damai', NULL,
        -7.718966, 110.406458, TRUE
    ),
    -- 23
    (
        'TPS3R GAMBIR ASRI', 'bank_sampah', 'Pakem & Kaliurang Atas', 'Kabupaten Sleman',
        'Area Sawah, Pakembinangun, Kec. Pakem, Kabupaten Sleman, DIY 55582',
        'all', '{1,2,3,4,5,6}', '08:00:00', '15:00:00',
        'Buka Senin-Sabtu 08:00-15:00; rute trail/lari pagi Pakem-Kaliurang', NULL,
        -7.657949, 110.422540, TRUE
    ),
    -- 24
    (
        'Bank Sampah Induk SURYA MULYA', 'bank_sampah', 'Godean & Sleman Barat', 'Kabupaten Sleman',
        'Jl. Gancahan No.V, Gancakan Kulon, Sidomulyo, Kec. Godean, Kabupaten Sleman, DIY 55564',
        'all', '{1,2,3,4,5,6,7}', '08:00:00', '16:00:00',
        'Buka setiap hari Senin-Minggu 08:00-16:00', '0812-2774-4844',
        -7.786176, 110.298542, TRUE
    ),
    -- 25
    (
        'Bank Sampah Gemah Ripah Bantul', 'bank_sampah', 'Kota Bantul', 'Kabupaten Bantul',
        'Jl. Urip Sumoharjo, Badegan RT 12, Bejen, Kec. Bantul, Kabupaten Bantul, DIY 55711',
        'all', '{1,2,3,4,5,6}', '09:00:00', '16:00:00',
        'Buka Senin-Sabtu 09:00-16:00; pionir bank sampah nasional di Bantul', '0812-2756-871',
        -7.891025, 110.325800, TRUE
    ),

    -- 3. 5 Smart IoT Drop-Box Units (24/7, pet_only, TOTP Dynamic QR 30s)
    (
        'Smart Drop-Box UII Terpadu', 'smart_dropbox', 'Ngaglik & Jakal UII', 'Kabupaten Sleman',
        'Kampus Terpadu UII, Jl. Kaliurang Km 14,5, Umbulmartani, Ngaglik, Sleman, DIY 55584',
        'pet_only', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Unit Smart IoT Drop-Box 24 jam (100% Offline Edge-AI, TOTP Dynamic QR 30 dtk); khusus PET bersih', NULL,
        -7.687400, 110.414300, TRUE
    ),
    (
        'Smart Drop-Box Lembah UGM', 'smart_dropbox', 'Depok & Lembah UGM', 'Kabupaten Sleman',
        'Kawasan Lembah UGM, Jl. Olahraga, Caturtunggal, Depok, Sleman, DIY 55281',
        'pet_only', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Unit Smart IoT Drop-Box 24 jam di jalur lari favorit Lembah UGM; khusus PET bersih', NULL,
        -7.771380, 110.382150, TRUE
    ),
    (
        'Smart Drop-Box Tugu–Malioboro', 'smart_dropbox', 'Tugu & Malioboro', 'Kota Yogyakarta',
        'Koridor Tugu Pal Putih – Jl. Margo Utomo, Gowongan, Jetis, Kota Yogyakarta, DIY 55232',
        'pet_only', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Unit Smart IoT Drop-Box 24 jam koridor sport tourism Tugu–Malioboro; khusus PET bersih', NULL,
        -7.782920, 110.367070, TRUE
    ),
    (
        'Smart Drop-Box Alun-Alun Utara Jogja', 'smart_dropbox', 'Alun-Alun & Gondomanan', 'Kota Yogyakarta',
        'Taman Kota / Alun-Alun Utara Yogyakarta, Ngupasan, Gondomanan, Kota Yogyakarta, DIY 55122',
        'pet_only', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Unit Smart IoT Drop-Box 24 jam dekat area lari pagi Alun-Alun Yogyakarta; khusus PET bersih', NULL,
        -7.803850, 110.364650, TRUE
    ),
    (
        'Smart Drop-Box Rotasi Event (JEC–Prambanan)', 'smart_dropbox', 'Banguntapan & JEC', 'Kabupaten Bantul',
        'Kawasan Jogja Expo Center (JEC), Jl. Raya Janti, Banguntapan, Bantul, DIY 55198',
        'pet_only', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Unit Smart IoT Drop-Box rotasi event besar DIY (JEC / Prambanan); khusus PET bersih', NULL,
        -7.799140, 110.403680, TRUE
    ),

    -- 4. 3 Mitra Kafe (pet_only per hygiene SOP)
    (
        'Kopi Nalar Runner Hub Kotabaru', 'mitra_kafe', 'Kotabaru & Danurejan', 'Kota Yogyakarta',
        'Jl. Suroto No.14, Kotabaru, Kec. Gondokusuman, Kota Yogyakarta, DIY 55224',
        'pet_only', '{1,2,3,4,5,6,7}', '06:00:00', '21:00:00',
        'Mitra Kafe JogGing (Zero-Cost Barter voucher kopi); khusus botol PET bersih & kering', '0812-3400-9101',
        -7.786420, 110.374850, TRUE
    ),
    (
        'Kafe Sehat Jakal Pace', 'mitra_kafe', 'Depok & Jakal', 'Kabupaten Sleman',
        'Jl. Kaliurang Km 7,5, Condongcatur, Kec. Depok, Kabupaten Sleman, DIY 55283',
        'pet_only', '{1,2,3,4,5,6,7}', '06:00:00', '20:00:00',
        'Mitra Kafe komunitas lari koridor Jakal; khusus botol PET bersih & kering', '0812-3400-9102',
        -7.743820, 110.390150, TRUE
    ),
    (
        'Kafe Taman Wisdom Park UGM', 'mitra_kafe', 'Depok & Lembah UGM', 'Kabupaten Sleman',
        'Jl. Olahraga No.3, Wisdom Park UGM, Caturtunggal, Depok, Sleman, DIY 55281',
        'pet_only', '{1,2,3,4,5,6,7}', '06:30:00', '19:00:00',
        'Mitra Kafe sebelah jalur jogging Wisdom Park; khusus botol PET bersih & kering', '0812-3400-9103',
        -7.770410, 110.380680, TRUE
    ),

    -- 5. 3 Wild Hotspots (Pin Merah, Bonus 1.5x, auto-clear after 3 distinct ploggers)
    (
        'Hotspot Tumpukan Botol Selokan Mataram', 'wild_hotspot', 'Depok & Lembah UGM', 'Kabupaten Sleman',
        'Sepanjang koridor lari Selokan Mataram, Pogung–Karang Gayam, Depok, Sleman, DIY',
        'all', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Bonus 1,5x EcoPoints bila dilewati rute GPS <= 50m; dilarang pungut B3/kaca', NULL,
        -7.762950, 110.376820, TRUE
    ),
    (
        'Hotspot Sampah Bahu Ring Road Utara', 'wild_hotspot', 'Depok & Condongcatur', 'Kabupaten Sleman',
        'Bahu jalur lambat Ring Road Utara dekat simpang Kentungan, Depok, Sleman, DIY',
        'all', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Bonus 1,5x EcoPoints bila dilewati rute GPS <= 50m; waspada lalu lintas pagi', NULL,
        -7.752410, 110.392180, TRUE
    ),
    (
        'Hotspot Bantaran Kali Code Gondolayu', 'wild_hotspot', 'Tugu & Kotabaru', 'Kota Yogyakarta',
        'Sisi timur Kali Code bawah Jembatan Gondolayu, Kotabaru, Kota Yogyakarta, DIY',
        'all', '{1,2,3,4,5,6,7}', '00:00:00', '23:59:59',
        'Bonus 1,5x EcoPoints bila dilewati rute GPS <= 50m; dilarang pungut B3/kaca', NULL,
        -7.788520, 110.369420, TRUE
    );

-- 6. Seed 10 Vest Serials (JG-8842 + JG-1001..JG-1009)
INSERT INTO public.vest_serials (serial_code)
VALUES
    ('JG-8842'),
    ('JG-1001'),
    ('JG-1002'),
    ('JG-1003'),
    ('JG-1004'),
    ('JG-1005'),
    ('JG-1006'),
    ('JG-1007'),
    ('JG-1008'),
    ('JG-1009')
ON CONFLICT (serial_code) DO NOTHING;

-- 7. Seed 4 Monthly Rewards for current WIB month
INSERT INTO public.rewards (period_month, rank_tier, reward_type, reward_title, voucher_code)
VALUES
    (
        TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM'),
        '1', 'physical_item', 'Sepatu Lari Lokal Edisi Eco-Run + Paket CSR JogGing', NULL
    ),
    (
        TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM'),
        '2', 'physical_item', 'Smartwatch Sport Tracker + Sustainable Plogging Vest', NULL
    ),
    (
        TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM'),
        '3', 'physical_item', 'Running Hydration Pack + Jersey Eksklusif JogGing DIY', NULL
    ),
    (
        TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM'),
        '4-10', 'digital_voucher', 'Voucher Kopi & Sehat Mitra Kafe Jogja senilai Rp100.000', 'JOGGING-KAFE-100K'
    );
