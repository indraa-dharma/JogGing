-- JogGing (Jogja Plogging) — Initial Schema, Triggers, Atomic RPCs, RLS & pg_cron
-- Aligned with PRD v1.1 & Architecture v1.1

-- 1. Extensions (install outside public where supported to satisfy security advisors)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS postgis WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS pg_cron;

-- 2. Core Tables (10 Tables)

-- 2.1 Users
CREATE TABLE public.users (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    avatar_url TEXT,
    role VARCHAR(20) NOT NULL DEFAULT 'plogger'
        CHECK (role IN ('plogger', 'operator', 'partner', 'admin')),
    account_status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (account_status IN ('active', 'pending', 'suspended')),
    has_vest BOOLEAN NOT NULL DEFAULT FALSE,
    monthly_points INTEGER NOT NULL DEFAULT 0 CHECK (monthly_points >= 0),
    lifetime_weight_kg NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (lifetime_weight_kg >= 0),
    lifetime_distance_km NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (lifetime_distance_km >= 0),
    lifetime_co2_kg NUMERIC(8,2) NOT NULL DEFAULT 0 CHECK (lifetime_co2_kg >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.2 Vest Serials (1-to-1 Serial Binding)
CREATE TABLE public.vest_serials (
    serial_code VARCHAR(10) PRIMARY KEY,
    is_claimed BOOLEAN NOT NULL DEFAULT FALSE,
    claimed_by_user_id UUID UNIQUE REFERENCES public.users(id) ON DELETE SET NULL,
    claimed_at TIMESTAMPTZ
);

-- 2.3 Drop-Off Points (Unified Pins)
CREATE TABLE public.drop_off_points (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    name VARCHAR(100) NOT NULL,
    address TEXT,
    pin_category VARCHAR(20) NOT NULL CHECK (
        pin_category IN ('smart_dropbox', 'bank_sampah', 'mitra_kafe', 'depo_pemkot', 'event_temp', 'wild_hotspot')
    ),
    latitude DOUBLE PRECISION NOT NULL CHECK (latitude BETWEEN -90 AND 90),
    longitude DOUBLE PRECISION NOT NULL CHECK (longitude BETWEEN -180 AND 180),
    accepted_waste VARCHAR(20) NOT NULL DEFAULT 'all'
        CHECK (accepted_waste IN ('pet_only', 'mixed', 'all')),
    -- ISO weekday: 1 = Senin .. 7 = Minggu
    open_days INTEGER[] NOT NULL DEFAULT '{1,2,3,4,5,6,7}'
        CHECK (open_days <@ ARRAY[1,2,3,4,5,6,7] AND cardinality(open_days) > 0),
    open_time TIME NOT NULL DEFAULT '00:00:00',
    close_time TIME NOT NULL DEFAULT '23:59:59',
    wilayah_diy VARCHAR(50),
    klaster_lari VARCHAR(100),
    operational_notes TEXT,
    contact_phone VARCHAR(30),
    liner_fill_percent INTEGER DEFAULT 0 CHECK (liner_fill_percent BETWEEN 0 AND 100),
    expires_at TIMESTAMPTZ,
    clear_count INTEGER NOT NULL DEFAULT 0 CHECK (clear_count >= 0),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    -- SOP Lapangan: Smart Drop-Box & Mitra Kafe hanya menerima PET bersih/kering
    CONSTRAINT chk_pet_only_channels CHECK (
        pin_category NOT IN ('smart_dropbox', 'mitra_kafe') OR accepted_waste = 'pet_only'
    )
);

-- 2.4 Events (Official Event & Open Trip)
CREATE TABLE public.events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    sponsor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    drop_off_id UUID REFERENCES public.drop_off_points(id) ON DELETE SET NULL,
    event_type VARCHAR(20) NOT NULL CHECK (event_type IN ('official_event', 'open_trip')),
    title VARCHAR(150) NOT NULL,
    description TEXT,
    poster_url TEXT,
    district_area VARCHAR(50) NOT NULL,
    meeting_point VARCHAR(150) NOT NULL,
    event_master_qr VARCHAR(64) UNIQUE,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ NOT NULL,
    max_quota INTEGER NOT NULL DEFAULT 50 CHECK (max_quota > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_event_time CHECK (end_time > start_time)
);

-- 2.5 Event Participants
CREATE TABLE public.event_participants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    status VARCHAR(20) NOT NULL DEFAULT 'joined' CHECK (status IN ('joined', 'checked_in')),
    joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(event_id, user_id)
);

-- 2.6 Event Messages (Realtime Chat)
CREATE TABLE public.event_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    event_id UUID NOT NULL REFERENCES public.events(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    message TEXT NOT NULL CHECK (char_length(trim(message)) BETWEEN 1 AND 1000),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.7 Plogging Sessions (Dual-Channel Verification)
CREATE TABLE public.plogging_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
    drop_off_id UUID NOT NULL REFERENCES public.drop_off_points(id),
    passed_hotspot_id UUID REFERENCES public.drop_off_points(id) ON DELETE SET NULL,
    submission_channel VARCHAR(20) NOT NULL DEFAULT 'partner_photo'
        CHECK (submission_channel IN ('iot_qr', 'partner_photo', 'event_master_qr')),
    qr_receipt_code VARCHAR(64) UNIQUE,
    distance_km NUMERIC(6,2) NOT NULL CHECK (distance_km >= 0),
    duration_sec INTEGER NOT NULL CHECK (duration_sec >= 0),
    route_polyline TEXT NOT NULL,
    waste_size VARCHAR(15) CHECK (waste_size IN ('small', 'medium', 'full', 'iot_exact')),
    waste_category VARCHAR(20) NOT NULL CHECK (waste_category IN ('pet_plastic', 'mixed_residue')),
    estimated_weight_kg NUMERIC(5,2) NOT NULL CHECK (estimated_weight_kg > 0),
    co2_reduced_kg NUMERIC(5,2) NOT NULL CHECK (co2_reduced_kg >= 0),
    points_earned INTEGER NOT NULL CHECK (points_earned >= 0),
    proof_photo_url TEXT,
    verification_status VARCHAR(20) NOT NULL DEFAULT 'valid'
        CHECK (verification_status IN ('valid', 'disqualified')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_proof_requirement CHECK (
        (submission_channel = 'partner_photo' AND proof_photo_url IS NOT NULL) OR
        (submission_channel IN ('iot_qr', 'event_master_qr') AND qr_receipt_code IS NOT NULL)
    )
);

-- 2.8 Rewards (Monthly Prize Pool)
CREATE TABLE public.rewards (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_month VARCHAR(7) NOT NULL CHECK (period_month ~ '^\d{4}-\d{2}$'),
    partner_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
    rank_tier VARCHAR(10) NOT NULL CHECK (rank_tier IN ('1', '2', '3', '4-10')),
    reward_type VARCHAR(20) NOT NULL CHECK (reward_type IN ('physical_item', 'digital_voucher')),
    reward_title VARCHAR(150) NOT NULL,
    voucher_code VARCHAR(50),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2.9 Monthly Winner Audits (Top 15 Quarantine)
CREATE TABLE public.monthly_winner_audits (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    period_month VARCHAR(7) NOT NULL CHECK (period_month ~ '^\d{4}-\d{2}$'),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    snapshot_points INTEGER NOT NULL CHECK (snapshot_points >= 0),
    final_rank INTEGER NOT NULL CHECK (final_rank > 0),
    audit_status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (audit_status IN ('pending', 'approved', 'disqualified')),
    reward_id UUID REFERENCES public.rewards(id) ON DELETE SET NULL,
    shipping_info TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(period_month, user_id)
);

-- 2.10 User Badges (Lifetime Achievements)
CREATE TABLE public.user_badges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    badge_code VARCHAR(30) NOT NULL,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(user_id, badge_code)
);

-- 3. Indexes
CREATE INDEX idx_users_monthly_points ON public.users(monthly_points DESC) WHERE role = 'plogger';
CREATE INDEX idx_dropoff_active ON public.drop_off_points(is_active, pin_category);
CREATE INDEX idx_dropoff_partner ON public.drop_off_points(partner_id) WHERE partner_id IS NOT NULL;
CREATE INDEX idx_events_start_time ON public.events(start_time);
CREATE INDEX idx_events_creator ON public.events(creator_id);
CREATE INDEX idx_event_participants_user ON public.event_participants(user_id);
CREATE INDEX idx_event_messages_event ON public.event_messages(event_id, created_at ASC);
CREATE INDEX idx_sessions_user ON public.plogging_sessions(user_id, created_at DESC);
CREATE INDEX idx_sessions_dropoff ON public.plogging_sessions(drop_off_id);
CREATE INDEX idx_sessions_event ON public.plogging_sessions(event_id) WHERE event_id IS NOT NULL;
CREATE INDEX idx_sessions_hotspot ON public.plogging_sessions(passed_hotspot_id) WHERE passed_hotspot_id IS NOT NULL;
CREATE INDEX idx_rewards_period ON public.rewards(period_month, rank_tier);
CREATE INDEX idx_audits_period_rank ON public.monthly_winner_audits(period_month, final_rank);
CREATE INDEX idx_audits_user ON public.monthly_winner_audits(user_id);

-- 4. Security Helper Functions (avoid RLS recursion)
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT role FROM public.users WHERE id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.current_user_status()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT account_status FROM public.users WHERE id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.users
        WHERE id = (SELECT auth.uid())
          AND role = 'admin'
          AND account_status = 'active'
    );
$$;

-- 5. Triggers

-- 5.1 Auto-create public.users profile on auth.users signup (blocks admin self-escalation)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_requested_role TEXT;
    v_role TEXT;
    v_status TEXT;
    v_full_name TEXT;
BEGIN
    v_requested_role := LOWER(COALESCE(NEW.raw_user_meta_data->>'role', 'plogger'));

    -- Only plogger, operator, partner may be requested at signup; admin is never self-assigned
    IF v_requested_role IN ('plogger', 'operator', 'partner') THEN
        v_role := v_requested_role;
    ELSE
        v_role := 'plogger';
    END IF;

    v_status := CASE WHEN v_role = 'plogger' THEN 'active' ELSE 'pending' END;
    v_full_name := LEFT(
        COALESCE(
            NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
            NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
            SPLIT_PART(COALESCE(NEW.email, 'Plogger'), '@', 1)
        ),
        100
    );

    INSERT INTO public.users (id, full_name, email, avatar_url, role, account_status)
    VALUES (
        NEW.id,
        v_full_name,
        COALESCE(NEW.email, NEW.id::TEXT || '@placeholder.local'),
        NEW.raw_user_meta_data->>'avatar_url',
        v_role,
        v_status
    )
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- 5.2 Prevent non-admin users from tampering with privileged columns on public.users
CREATE OR REPLACE FUNCTION public.guard_user_immutable_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF current_setting('app.bypass_user_guard', true) = 'on'
       OR current_setting('role', true) IN ('service_role', 'postgres', 'supabase_admin')
       OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.account_status IS DISTINCT FROM OLD.account_status
       OR NEW.has_vest IS DISTINCT FROM OLD.has_vest
       OR NEW.monthly_points IS DISTINCT FROM OLD.monthly_points
       OR NEW.lifetime_weight_kg IS DISTINCT FROM OLD.lifetime_weight_kg
       OR NEW.lifetime_distance_km IS DISTINCT FROM OLD.lifetime_distance_km
       OR NEW.lifetime_co2_kg IS DISTINCT FROM OLD.lifetime_co2_kg
       OR NEW.email IS DISTINCT FROM OLD.email THEN
        RAISE EXCEPTION 'Unauthorized modification of protected user fields';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_user_immutable_columns
    BEFORE UPDATE ON public.users
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_user_immutable_columns();

-- 5.3 Prevent partners/operators from self-approving inactive pins or forging telemetry/category
CREATE OR REPLACE FUNCTION public.guard_dropoff_admin_columns()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF current_setting('app.bypass_dropoff_guard', true) = 'on'
       OR current_setting('role', true) IN ('service_role', 'postgres', 'supabase_admin')
       OR public.is_admin() THEN
        RETURN NEW;
    END IF;

    IF NEW.pin_category IS DISTINCT FROM OLD.pin_category
       OR NEW.clear_count IS DISTINCT FROM OLD.clear_count
       OR NEW.liner_fill_percent IS DISTINCT FROM OLD.liner_fill_percent
       OR NEW.partner_id IS DISTINCT FROM OLD.partner_id THEN
        RAISE EXCEPTION 'Unauthorized modification of protected drop_off_points fields';
    END IF;

    IF OLD.is_active = FALSE AND NEW.is_active = TRUE AND OLD.pin_category <> 'event_temp' THEN
        RAISE EXCEPTION 'Hanya Super Admin yang dapat mengaktifkan titik mitra atau hotspot';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_dropoff_admin_columns
    BEFORE UPDATE ON public.drop_off_points
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_dropoff_admin_columns();

-- 5.4 Enforce event max_quota atomically on join
CREATE OR REPLACE FUNCTION public.guard_event_quota()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_max_quota INTEGER;
    v_current_count INTEGER;
BEGIN
    SELECT max_quota INTO v_max_quota
    FROM public.events
    WHERE id = NEW.event_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Event tidak ditemukan';
    END IF;

    SELECT COUNT(*) INTO v_current_count
    FROM public.event_participants
    WHERE event_id = NEW.event_id;

    IF v_current_count >= v_max_quota THEN
        RAISE EXCEPTION 'Kuota peserta event sudah penuh';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER trg_guard_event_quota
    BEFORE INSERT ON public.event_participants
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_event_quota();

-- 6. Atomic RPC Functions (SECURITY DEFINER)

-- 6.1 Claim Vest Serial (1-to-1 atomic binding with row lock)
CREATE OR REPLACE FUNCTION public.claim_vest_serial(p_serial_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := (SELECT auth.uid());
    v_clean_code TEXT := UPPER(TRIM(COALESCE(p_serial_code, '')));
    v_user public.users%ROWTYPE;
    v_serial public.vest_serials%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    IF v_clean_code = '' THEN
        RAISE EXCEPTION 'Kode seri vest wajib diisi';
    END IF;

    SELECT * INTO v_user FROM public.users WHERE id = v_user_id FOR UPDATE;
    IF NOT FOUND OR v_user.account_status <> 'active' THEN
        RAISE EXCEPTION 'Akun tidak aktif';
    END IF;

    IF v_user.has_vest THEN
        RAISE EXCEPTION 'Akun ini sudah memiliki Sustainable Plogging Vest aktif';
    END IF;

    SELECT * INTO v_serial
    FROM public.vest_serials
    WHERE serial_code = v_clean_code
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Kode seri vest tidak ditemukan';
    END IF;

    IF v_serial.is_claimed THEN
        RAISE EXCEPTION 'Kode seri vest sudah pernah diklaim';
    END IF;

    UPDATE public.vest_serials
    SET is_claimed = TRUE,
        claimed_by_user_id = v_user_id,
        claimed_at = NOW()
    WHERE serial_code = v_clean_code;

    PERFORM set_config('app.bypass_user_guard', 'on', true);
    UPDATE public.users
    SET has_vest = TRUE
    WHERE id = v_user_id;

    RETURN jsonb_build_object(
        'serial_code', v_clean_code,
        'has_vest', TRUE,
        'claimed_at', NOW()
    );
END;
$$;

-- 6.2 Submit Plogging Session (Dual-Channel, GPS Pedometer Lock, EcoPoints, CO2e, Hotspot Clear)
CREATE OR REPLACE FUNCTION public.submit_plogging_session(
    p_drop_off_id UUID,
    p_submission_channel TEXT,
    p_distance_km NUMERIC,
    p_duration_sec INTEGER,
    p_route_polyline TEXT,
    p_waste_category TEXT,
    p_weight_kg NUMERIC,
    p_waste_size TEXT DEFAULT NULL,
    p_qr_receipt_code TEXT DEFAULT NULL,
    p_proof_photo_url TEXT DEFAULT NULL,
    p_event_id UUID DEFAULT NULL,
    p_passed_hotspot_id UUID DEFAULT NULL,
    p_liner_fill_percent INTEGER DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := (SELECT auth.uid());
    v_user public.users%ROWTYPE;
    v_drop public.drop_off_points%ROWTYPE;
    v_event public.events%ROWTYPE;
    v_hotspot public.drop_off_points%ROWTYPE;
    v_now_wib TIMESTAMP := (NOW() AT TIME ZONE 'Asia/Jakarta');
    v_wib_dow INTEGER;
    v_wib_time TIME;
    v_qr_code TEXT := NULLIF(TRIM(COALESCE(p_qr_receipt_code, '')), '');
    v_proof_url TEXT := NULLIF(TRIM(COALESCE(p_proof_photo_url, '')), '');
    v_valid_hotspot_id UUID := NULL;
    v_eligible_kg NUMERIC(6,3);
    v_base_rate NUMERIC;
    v_vest_mult NUMERIC;
    v_hotspot_mult NUMERIC;
    v_points INTEGER;
    v_co2 NUMERIC(5,2);
    v_session public.plogging_sessions%ROWTYPE;
    v_distinct_clearers INTEGER;
    v_new_lifetime_weight NUMERIC(8,2);
    v_event_sessions_count INTEGER;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    SELECT * INTO v_user FROM public.users WHERE id = v_user_id FOR UPDATE;
    IF NOT FOUND OR v_user.account_status <> 'active' OR v_user.role <> 'plogger' THEN
        RAISE EXCEPTION 'Hanya akun plogger aktif yang dapat menyetor sesi plogging';
    END IF;

    IF p_submission_channel NOT IN ('iot_qr', 'partner_photo', 'event_master_qr') THEN
        RAISE EXCEPTION 'Kanal verifikasi tidak valid';
    END IF;

    IF p_waste_category NOT IN ('pet_plastic', 'mixed_residue') THEN
        RAISE EXCEPTION 'Kategori sampah tidak valid';
    END IF;

    IF p_distance_km < 0 OR p_distance_km > 200 THEN
        RAISE EXCEPTION 'Jarak GPS tidak valid';
    END IF;

    IF p_duration_sec < 0 OR p_duration_sec > 86400 THEN
        RAISE EXCEPTION 'Durasi sesi tidak valid';
    END IF;

    IF p_weight_kg <= 0 OR p_weight_kg > 50 THEN
        RAISE EXCEPTION 'Berat sampah harus antara 0.01 dan 50 kg';
    END IF;

    IF NULLIF(TRIM(COALESCE(p_route_polyline, '')), '') IS NULL THEN
        RAISE EXCEPTION 'Data rute GPS wajib tersedia';
    END IF;

    -- Validate drop-off point active & open in Asia/Jakarta
    SELECT * INTO v_drop FROM public.drop_off_points WHERE id = p_drop_off_id FOR UPDATE;
    IF NOT FOUND OR NOT v_drop.is_active THEN
        RAISE EXCEPTION 'Titik drop-off tidak ditemukan atau sedang tidak aktif';
    END IF;

    IF v_drop.pin_category = 'wild_hotspot' THEN
        RAISE EXCEPTION 'Hotspot sampah liar bukan titik setor resmi';
    END IF;

    IF v_drop.expires_at IS NOT NULL AND v_drop.expires_at <= NOW() THEN
        RAISE EXCEPTION 'Titik drop-off temporer sudah berakhir';
    END IF;

    v_wib_dow := EXTRACT(ISODOW FROM v_now_wib)::INTEGER;
    v_wib_time := v_now_wib::TIME;

    IF NOT (v_wib_dow = ANY(v_drop.open_days)) THEN
        RAISE EXCEPTION 'Titik drop-off sedang tutup hari ini (WIB)';
    END IF;

    IF v_wib_time < v_drop.open_time OR v_wib_time > v_drop.close_time THEN
        RAISE EXCEPTION 'Titik drop-off berada di luar jam operasional WIB (% - %)', v_drop.open_time, v_drop.close_time;
    END IF;

    -- Enforce SOP: pet_only channels only accept pet_plastic
    IF v_drop.accepted_waste = 'pet_only' AND p_waste_category <> 'pet_plastic' THEN
        RAISE EXCEPTION 'Titik ini hanya menerima botol plastik PET bersih';
    END IF;

    -- Channel-specific verification & anti-duplicate QR receipt check
    IF p_submission_channel = 'partner_photo' THEN
        IF v_proof_url IS NULL THEN
            RAISE EXCEPTION 'Foto bukti live watermark wajib untuk setor di titik mitra';
        END IF;
        v_qr_code := NULL;
    ELSIF p_submission_channel = 'iot_qr' THEN
        IF v_drop.pin_category <> 'smart_dropbox' THEN
            RAISE EXCEPTION 'Kanal iot_qr hanya berlaku pada Smart IoT Drop-Box';
        END IF;
        IF v_qr_code IS NULL THEN
            RAISE EXCEPTION 'Kode kuitansi Dynamic QR wajib diisi';
        END IF;
        IF EXISTS (SELECT 1 FROM public.plogging_sessions WHERE qr_receipt_code = v_qr_code) THEN
            RAISE EXCEPTION 'Kode kuitansi QR sudah pernah diklaim';
        END IF;
        IF p_liner_fill_percent IS NOT NULL THEN
            IF p_liner_fill_percent < 0 OR p_liner_fill_percent > 100 THEN
                RAISE EXCEPTION 'Persentase isi liner harus 0-100';
            END IF;
            PERFORM set_config('app.bypass_dropoff_guard', 'on', true);
            UPDATE public.drop_off_points
            SET liner_fill_percent = p_liner_fill_percent
            WHERE id = v_drop.id;
        END IF;
    ELSIF p_submission_channel = 'event_master_qr' THEN
        IF p_event_id IS NULL THEN
            RAISE EXCEPTION 'Event wajib dipilih untuk kanal event_master_qr';
        END IF;
        IF v_qr_code IS NULL THEN
            RAISE EXCEPTION 'Kode QR Event Master wajib diisi';
        END IF;

        SELECT * INTO v_event FROM public.events WHERE id = p_event_id;
        IF NOT FOUND OR v_event.event_master_qr IS NULL THEN
            RAISE EXCEPTION 'Event resmi atau QR Event Master tidak valid';
        END IF;

        IF v_qr_code <> v_event.event_master_qr THEN
            RAISE EXCEPTION 'Kode QR Event Master tidak cocok dengan event ini';
        END IF;

        -- Scope uniqueness per (event_master_qr, user_id) so each participant claims once
        v_qr_code := LEFT(v_event.event_master_qr, 27) || ':' || v_user_id::TEXT;
        IF EXISTS (SELECT 1 FROM public.plogging_sessions WHERE qr_receipt_code = v_qr_code) THEN
            RAISE EXCEPTION 'Anda sudah pernah melakukan check-out QR pada event ini';
        END IF;

        UPDATE public.event_participants
        SET status = 'checked_in'
        WHERE event_id = p_event_id AND user_id = v_user_id;
    END IF;

    -- Validate optional passed wild_hotspot
    IF p_passed_hotspot_id IS NOT NULL THEN
        SELECT * INTO v_hotspot
        FROM public.drop_off_points
        WHERE id = p_passed_hotspot_id
          AND pin_category = 'wild_hotspot'
          AND is_active = TRUE
        FOR UPDATE;

        IF FOUND THEN
            v_valid_hotspot_id := v_hotspot.id;
        END IF;
    END IF;

    -- GPS Pedometer Lock: max 500 g/km (0.5 kg/km); distance 0 km = 0 points (donation)
    IF p_distance_km <= 0 THEN
        v_eligible_kg := 0;
    ELSE
        v_eligible_kg := LEAST(p_weight_kg, p_distance_km * 0.5);
    END IF;

    -- Zero Burn Rate EcoPoints formula
    v_base_rate := CASE WHEN p_waste_category = 'pet_plastic' THEN 500 ELSE 200 END;
    v_vest_mult := CASE WHEN v_user.has_vest THEN 1.1 ELSE 1.0 END;
    v_hotspot_mult := CASE WHEN v_valid_hotspot_id IS NOT NULL THEN 1.5 ELSE 1.0 END;
    v_points := ROUND(v_eligible_kg * v_base_rate * v_vest_mult * v_hotspot_mult)::INTEGER;

    -- CO2e conversion uses actual physical weight deposited
    v_co2 := ROUND(
        (p_weight_kg * CASE WHEN p_waste_category = 'pet_plastic' THEN 1.5 ELSE 0.5 END)::NUMERIC,
        2
    );

    INSERT INTO public.plogging_sessions (
        user_id,
        event_id,
        drop_off_id,
        passed_hotspot_id,
        submission_channel,
        qr_receipt_code,
        distance_km,
        duration_sec,
        route_polyline,
        waste_size,
        waste_category,
        estimated_weight_kg,
        co2_reduced_kg,
        points_earned,
        proof_photo_url,
        verification_status
    )
    VALUES (
        v_user_id,
        p_event_id,
        p_drop_off_id,
        v_valid_hotspot_id,
        p_submission_channel,
        v_qr_code,
        ROUND(p_distance_km::NUMERIC, 2),
        p_duration_sec,
        p_route_polyline,
        COALESCE(p_waste_size, CASE WHEN p_submission_channel = 'iot_qr' THEN 'iot_exact' ELSE NULL END),
        p_waste_category,
        ROUND(p_weight_kg::NUMERIC, 2),
        v_co2,
        v_points,
        v_proof_url,
        'valid'
    )
    RETURNING * INTO v_session;

    -- Update user stats atomically
    PERFORM set_config('app.bypass_user_guard', 'on', true);
    UPDATE public.users
    SET monthly_points = monthly_points + v_points,
        lifetime_weight_kg = lifetime_weight_kg + ROUND(p_weight_kg::NUMERIC, 2),
        lifetime_distance_km = lifetime_distance_km + ROUND(p_distance_km::NUMERIC, 2),
        lifetime_co2_kg = lifetime_co2_kg + v_co2
    WHERE id = v_user_id
    RETURNING lifetime_weight_kg INTO v_new_lifetime_weight;

    -- Update hotspot clear_count by distinct ploggers (auto-deactivate at 3 distinct runners)
    IF v_valid_hotspot_id IS NOT NULL THEN
        SELECT COUNT(DISTINCT user_id) INTO v_distinct_clearers
        FROM public.plogging_sessions
        WHERE passed_hotspot_id = v_valid_hotspot_id
          AND verification_status = 'valid';

        PERFORM set_config('app.bypass_dropoff_guard', 'on', true);
        UPDATE public.drop_off_points
        SET clear_count = v_distinct_clearers,
            is_active = CASE WHEN v_distinct_clearers >= 3 THEN FALSE ELSE is_active END
        WHERE id = v_valid_hotspot_id;
    END IF;

    -- Unlock lifetime badges automatically
    INSERT INTO public.user_badges (user_id, badge_code)
    VALUES (v_user_id, 'first_plog')
    ON CONFLICT (user_id, badge_code) DO NOTHING;

    IF v_new_lifetime_weight >= 5 THEN
        INSERT INTO public.user_badges (user_id, badge_code)
        VALUES (v_user_id, '5kg_hero')
        ON CONFLICT (user_id, badge_code) DO NOTHING;
    END IF;

    IF v_new_lifetime_weight >= 20 THEN
        INSERT INTO public.user_badges (user_id, badge_code)
        VALUES (v_user_id, 'jogja_clean_warrior')
        ON CONFLICT (user_id, badge_code) DO NOTHING;
    END IF;

    IF p_event_id IS NOT NULL THEN
        SELECT COUNT(DISTINCT event_id) INTO v_event_sessions_count
        FROM public.plogging_sessions
        WHERE user_id = v_user_id
          AND event_id IS NOT NULL
          AND verification_status = 'valid';

        IF v_event_sessions_count >= 5 THEN
            INSERT INTO public.user_badges (user_id, badge_code)
            VALUES (v_user_id, '5x_event_finisher')
            ON CONFLICT (user_id, badge_code) DO NOTHING;
        END IF;
    END IF;

    RETURN to_jsonb(v_session) || jsonb_build_object('eligible_weight_kg', v_eligible_kg);
END;
$$;

-- 6.3 Admin Approve Monthly Top 10 & Map Rewards
CREATE OR REPLACE FUNCTION public.approve_monthly_top_10(p_period_month TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_rec RECORD;
    v_rank INTEGER := 0;
    v_tier TEXT;
    v_reward_id UUID;
    v_approved_count INTEGER := 0;
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Hanya Super Admin yang dapat mengesahkan pemenang bulanan';
    END IF;

    IF p_period_month !~ '^\d{4}-\d{2}$' THEN
        RAISE EXCEPTION 'Format period_month harus YYYY-MM';
    END IF;

    FOR v_rec IN
        SELECT id, user_id, snapshot_points, final_rank
        FROM public.monthly_winner_audits
        WHERE period_month = p_period_month
          AND audit_status <> 'disqualified'
        ORDER BY final_rank ASC, snapshot_points DESC
        LIMIT 10
        FOR UPDATE
    LOOP
        v_rank := v_rank + 1;
        v_tier := CASE
            WHEN v_rank = 1 THEN '1'
            WHEN v_rank = 2 THEN '2'
            WHEN v_rank = 3 THEN '3'
            ELSE '4-10'
        END;

        -- Prefer unassigned reward in tier first; fallback to shared tier reward
        SELECT r.id INTO v_reward_id
        FROM public.rewards r
        WHERE r.period_month = p_period_month
          AND r.rank_tier = v_tier
          AND NOT EXISTS (
              SELECT 1 FROM public.monthly_winner_audits mwa
              WHERE mwa.reward_id = r.id
                AND mwa.period_month = p_period_month
                AND mwa.id <> v_rec.id
          )
        ORDER BY r.created_at ASC
        LIMIT 1;

        IF v_reward_id IS NULL THEN
            SELECT r.id INTO v_reward_id
            FROM public.rewards r
            WHERE r.period_month = p_period_month
              AND r.rank_tier = v_tier
            ORDER BY r.created_at ASC
            LIMIT 1;
        END IF;

        UPDATE public.monthly_winner_audits
        SET final_rank = v_rank,
            audit_status = 'approved',
            reward_id = v_reward_id
        WHERE id = v_rec.id;

        v_approved_count := v_approved_count + 1;
    END LOOP;

    RETURN jsonb_build_object(
        'period_month', p_period_month,
        'approved_count', v_approved_count
    );
END;
$$;

-- 6.4 Admin Disqualify Session (atomic stat rollback)
CREATE OR REPLACE FUNCTION public.disqualify_plogging_session(p_session_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_session public.plogging_sessions%ROWTYPE;
    v_session_month TEXT;
    v_current_month TEXT := TO_CHAR(NOW() AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM');
BEGIN
    IF NOT public.is_admin() THEN
        RAISE EXCEPTION 'Hanya Super Admin yang dapat mendiskualifikasi sesi';
    END IF;

    SELECT * INTO v_session
    FROM public.plogging_sessions
    WHERE id = p_session_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Sesi plogging tidak ditemukan';
    END IF;

    IF v_session.verification_status = 'disqualified' THEN
        RETURN jsonb_build_object('id', v_session.id, 'verification_status', 'disqualified');
    END IF;

    UPDATE public.plogging_sessions
    SET verification_status = 'disqualified'
    WHERE id = p_session_id;

    v_session_month := TO_CHAR(v_session.created_at AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM');

    PERFORM set_config('app.bypass_user_guard', 'on', true);
    UPDATE public.users
    SET monthly_points = CASE
            WHEN v_session_month = v_current_month THEN GREATEST(0, monthly_points - v_session.points_earned)
            ELSE monthly_points
        END,
        lifetime_weight_kg = GREATEST(0, lifetime_weight_kg - v_session.estimated_weight_kg),
        lifetime_distance_km = GREATEST(0, lifetime_distance_km - v_session.distance_km),
        lifetime_co2_kg = GREATEST(0, lifetime_co2_kg - v_session.co2_reduced_kg)
    WHERE id = v_session.user_id;

    RETURN jsonb_build_object('id', v_session.id, 'verification_status', 'disqualified');
END;
$$;

-- 6.5 Privacy-Preserving Public Data RPCs (never leak user emails or unclaimed voucher codes)
CREATE OR REPLACE FUNCTION public.get_monthly_leaderboard(p_limit INTEGER DEFAULT 50)
RETURNS TABLE (
    rank BIGINT,
    user_id UUID,
    full_name VARCHAR(100),
    avatar_url TEXT,
    has_vest BOOLEAN,
    monthly_points INTEGER,
    lifetime_weight_kg NUMERIC(8,2),
    lifetime_co2_kg NUMERIC(8,2)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        ROW_NUMBER() OVER (ORDER BY u.monthly_points DESC, u.lifetime_weight_kg DESC, u.created_at ASC) AS rank,
        u.id AS user_id,
        u.full_name,
        u.avatar_url,
        u.has_vest,
        u.monthly_points,
        u.lifetime_weight_kg,
        u.lifetime_co2_kg
    FROM public.users u
    WHERE u.role = 'plogger'
      AND u.account_status = 'active'
    ORDER BY u.monthly_points DESC, u.lifetime_weight_kg DESC, u.created_at ASC
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 50), 1), 100);
$$;

CREATE OR REPLACE FUNCTION public.get_my_leaderboard_rank()
RETURNS TABLE (
    rank BIGINT,
    monthly_points INTEGER,
    top_10_cutoff_points INTEGER,
    points_to_top_10 INTEGER
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    WITH ranked AS (
        SELECT
            u.id,
            u.monthly_points,
            ROW_NUMBER() OVER (ORDER BY u.monthly_points DESC, u.lifetime_weight_kg DESC, u.created_at ASC) AS rnk
        FROM public.users u
        WHERE u.role = 'plogger'
          AND u.account_status = 'active'
    ),
    cutoff AS (
        SELECT COALESCE((SELECT monthly_points FROM ranked WHERE rnk = 10), 0) AS tenth_points
    )
    SELECT
        r.rnk AS rank,
        r.monthly_points,
        c.tenth_points AS top_10_cutoff_points,
        GREATEST(0, c.tenth_points - r.monthly_points + CASE WHEN r.rnk > 10 THEN 1 ELSE 0 END) AS points_to_top_10
    FROM ranked r
    CROSS JOIN cutoff c
    WHERE r.id = (SELECT auth.uid());
$$;

CREATE OR REPLACE FUNCTION public.get_public_profiles(p_user_ids UUID[])
RETURNS TABLE (
    id UUID,
    full_name VARCHAR(100),
    avatar_url TEXT,
    has_vest BOOLEAN
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT u.id, u.full_name, u.avatar_url, u.has_vest
    FROM public.users u
    WHERE u.id = ANY(p_user_ids);
$$;

CREATE OR REPLACE FUNCTION public.get_my_rewards()
RETURNS TABLE (
    audit_id UUID,
    period_month VARCHAR(7),
    final_rank INTEGER,
    snapshot_points INTEGER,
    audit_status VARCHAR(20),
    shipping_info TEXT,
    reward_id UUID,
    rank_tier VARCHAR(10),
    reward_type VARCHAR(20),
    reward_title VARCHAR(150),
    voucher_code VARCHAR(50)
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        a.id AS audit_id,
        a.period_month,
        a.final_rank,
        a.snapshot_points,
        a.audit_status,
        a.shipping_info,
        r.id AS reward_id,
        r.rank_tier,
        r.reward_type,
        r.reward_title,
        CASE WHEN a.audit_status = 'approved' THEN r.voucher_code ELSE NULL END AS voucher_code
    FROM public.monthly_winner_audits a
    LEFT JOIN public.rewards r ON r.id = a.reward_id
    WHERE a.user_id = (SELECT auth.uid())
    ORDER BY a.period_month DESC, a.final_rank ASC;
$$;

CREATE OR REPLACE FUNCTION public.get_partner_rewards()
RETURNS SETOF public.rewards
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT r.*
    FROM public.rewards r
    WHERE public.is_admin() OR r.partner_id = (SELECT auth.uid())
    ORDER BY r.period_month DESC, r.rank_tier ASC;
$$;

-- 7. Row Level Security (RLS) on all 10 tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vest_serials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drop_off_points ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_participants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.event_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.plogging_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rewards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.monthly_winner_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_badges ENABLE ROW LEVEL SECURITY;

-- Column-level protection for rewards.voucher_code (prevent PostgREST exfiltration by non-winners)
REVOKE SELECT ON public.rewards FROM anon, authenticated;
GRANT SELECT (id, period_month, partner_id, rank_tier, reward_type, reward_title, created_at)
    ON public.rewards TO anon, authenticated;

-- 7.1 users policies
CREATE POLICY "users_select_own_or_admin" ON public.users
    FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY "users_update_own_or_admin" ON public.users
    FOR UPDATE TO authenticated
    USING (id = (SELECT auth.uid()) OR public.is_admin())
    WITH CHECK (id = (SELECT auth.uid()) OR public.is_admin());

-- 7.2 vest_serials policies (claiming happens via claim_vest_serial RPC)
CREATE POLICY "vest_serials_select_own_or_admin" ON public.vest_serials
    FOR SELECT TO authenticated
    USING (claimed_by_user_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY "vest_serials_insert_admin" ON public.vest_serials
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

CREATE POLICY "vest_serials_update_admin" ON public.vest_serials
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "vest_serials_delete_admin" ON public.vest_serials
    FOR DELETE TO authenticated
    USING (public.is_admin());

-- 7.3 drop_off_points policies
CREATE POLICY "dropoff_select_active_or_owner_admin" ON public.drop_off_points
    FOR SELECT TO anon, authenticated
    USING (
        is_active = TRUE
        OR partner_id = (SELECT auth.uid())
        OR public.is_admin()
    );

-- Ploggers can submit wild_hotspot reports (inactive until admin moderates or active as reported? Allow pending is_active=false for moderation)
-- Partners can propose mitra_kafe / bank_sampah (is_active=false pending admin approval, bound to partner_id)
-- Operators can create event_temp pins for their official events
-- Admins can create any pin
CREATE POLICY "dropoff_insert_role_scoped" ON public.drop_off_points
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            public.current_user_role() = 'plogger'
            AND public.current_user_status() = 'active'
            AND pin_category = 'wild_hotspot'
            AND is_active = FALSE
            AND partner_id = (SELECT auth.uid())
        )
        OR (
            public.current_user_role() = 'partner'
            AND public.current_user_status() = 'active'
            AND pin_category IN ('mitra_kafe', 'bank_sampah')
            AND partner_id = (SELECT auth.uid())
            AND is_active = FALSE
        )
        OR (
            public.current_user_role() = 'operator'
            AND public.current_user_status() = 'active'
            AND pin_category = 'event_temp'
            AND partner_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "dropoff_update_owner_or_admin" ON public.drop_off_points
    FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR (
            partner_id = (SELECT auth.uid())
            AND public.current_user_status() = 'active'
            AND pin_category IN ('mitra_kafe', 'bank_sampah', 'event_temp')
        )
    )
    WITH CHECK (
        public.is_admin()
        OR (
            partner_id = (SELECT auth.uid())
            AND pin_category IN ('mitra_kafe', 'bank_sampah', 'event_temp')
        )
    );

CREATE POLICY "dropoff_delete_admin" ON public.drop_off_points
    FOR DELETE TO authenticated
    USING (public.is_admin());

-- 7.4 events policies
CREATE POLICY "events_select_all" ON public.events
    FOR SELECT TO anon, authenticated
    USING (TRUE);

CREATE POLICY "events_insert_role_scoped" ON public.events
    FOR INSERT TO authenticated
    WITH CHECK (
        creator_id = (SELECT auth.uid())
        AND public.current_user_status() = 'active'
        AND (
            (event_type = 'open_trip' AND public.current_user_role() IN ('plogger', 'operator', 'admin'))
            OR (event_type = 'official_event' AND public.current_user_role() IN ('operator', 'admin'))
        )
    );

CREATE POLICY "events_update_creator_or_admin" ON public.events
    FOR UPDATE TO authenticated
    USING (creator_id = (SELECT auth.uid()) OR public.is_admin())
    WITH CHECK (creator_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY "events_delete_creator_or_admin" ON public.events
    FOR DELETE TO authenticated
    USING (creator_id = (SELECT auth.uid()) OR public.is_admin());

-- 7.5 event_participants policies
CREATE POLICY "participants_select_authenticated" ON public.event_participants
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "participants_insert_self" ON public.event_participants
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = (SELECT auth.uid())
        AND status = 'joined'
        AND public.current_user_status() = 'active'
    );

CREATE POLICY "participants_update_creator_or_admin" ON public.event_participants
    FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.events e
            WHERE e.id = event_participants.event_id
              AND e.creator_id = (SELECT auth.uid())
        )
    )
    WITH CHECK (
        public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.events e
            WHERE e.id = event_participants.event_id
              AND e.creator_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "participants_delete_self_or_admin" ON public.event_participants
    FOR DELETE TO authenticated
    USING (user_id = (SELECT auth.uid()) OR public.is_admin());

-- 7.6 event_messages policies
CREATE POLICY "messages_select_authenticated" ON public.event_messages
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "messages_insert_participant_or_creator" ON public.event_messages
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = (SELECT auth.uid())
        AND public.current_user_status() = 'active'
        AND (
            public.is_admin()
            OR EXISTS (
                SELECT 1 FROM public.event_participants ep
                WHERE ep.event_id = event_messages.event_id
                  AND ep.user_id = (SELECT auth.uid())
            )
            OR EXISTS (
                SELECT 1 FROM public.events e
                WHERE e.id = event_messages.event_id
                  AND e.creator_id = (SELECT auth.uid())
            )
        )
    );

CREATE POLICY "messages_delete_own_or_admin" ON public.event_messages
    FOR DELETE TO authenticated
    USING (user_id = (SELECT auth.uid()) OR public.is_admin());

-- 7.7 plogging_sessions policies (INSERT goes exclusively through submit_plogging_session RPC)
CREATE POLICY "sessions_select_scoped" ON public.plogging_sessions
    FOR SELECT TO authenticated
    USING (
        user_id = (SELECT auth.uid())
        OR public.is_admin()
        OR EXISTS (
            SELECT 1 FROM public.drop_off_points d
            WHERE d.id = plogging_sessions.drop_off_id
              AND d.partner_id = (SELECT auth.uid())
        )
        OR EXISTS (
            SELECT 1 FROM public.events e
            WHERE e.id = plogging_sessions.event_id
              AND (e.creator_id = (SELECT auth.uid()) OR e.sponsor_id = (SELECT auth.uid()))
        )
    );

CREATE POLICY "sessions_update_admin_only" ON public.plogging_sessions
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

-- 7.8 rewards policies (voucher_code column is revoked from direct SELECT)
CREATE POLICY "rewards_select_public_showcase" ON public.rewards
    FOR SELECT TO anon, authenticated
    USING (TRUE);

CREATE POLICY "rewards_insert_partner_or_admin" ON public.rewards
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            public.current_user_role() = 'partner'
            AND public.current_user_status() = 'active'
            AND partner_id = (SELECT auth.uid())
        )
    );

CREATE POLICY "rewards_update_owner_or_admin" ON public.rewards
    FOR UPDATE TO authenticated
    USING (public.is_admin() OR partner_id = (SELECT auth.uid()))
    WITH CHECK (public.is_admin() OR partner_id = (SELECT auth.uid()));

CREATE POLICY "rewards_delete_owner_or_admin" ON public.rewards
    FOR DELETE TO authenticated
    USING (public.is_admin() OR partner_id = (SELECT auth.uid()));

-- 7.9 monthly_winner_audits policies
CREATE POLICY "audits_select_own_or_admin" ON public.monthly_winner_audits
    FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()) OR public.is_admin());

-- Winners may update only shipping_info on their approved row; admin manages all
CREATE POLICY "audits_update_admin" ON public.monthly_winner_audits
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "audits_insert_admin" ON public.monthly_winner_audits
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

-- Winner shipping info RPC (prevents tampering with audit_status/final_rank)
CREATE OR REPLACE FUNCTION public.update_my_reward_shipping(p_audit_id UUID, p_shipping_info TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := (SELECT auth.uid());
    v_updated public.monthly_winner_audits%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required';
    END IF;

    UPDATE public.monthly_winner_audits
    SET shipping_info = LEFT(TRIM(COALESCE(p_shipping_info, '')), 500)
    WHERE id = p_audit_id
      AND user_id = v_user_id
      AND audit_status = 'approved'
    RETURNING * INTO v_updated;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Data hadiah disetujui tidak ditemukan';
    END IF;

    RETURN jsonb_build_object('id', v_updated.id, 'shipping_info', v_updated.shipping_info);
END;
$$;

-- 7.10 user_badges policies
CREATE POLICY "badges_select_authenticated" ON public.user_badges
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "badges_insert_admin" ON public.user_badges
    FOR INSERT TO authenticated
    WITH CHECK (public.is_admin());

CREATE POLICY "badges_update_admin" ON public.user_badges
    FOR UPDATE TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

CREATE POLICY "badges_delete_admin" ON public.user_badges
    FOR DELETE TO authenticated
    USING (public.is_admin());

-- 7.11 Tighten RPC execute permissions
REVOKE ALL ON FUNCTION public.claim_vest_serial(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.claim_vest_serial(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.submit_plogging_session(UUID, TEXT, NUMERIC, INTEGER, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_plogging_session(UUID, TEXT, NUMERIC, INTEGER, TEXT, TEXT, NUMERIC, TEXT, TEXT, TEXT, UUID, UUID, INTEGER) TO authenticated;

REVOKE ALL ON FUNCTION public.approve_monthly_top_10(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.approve_monthly_top_10(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.disqualify_plogging_session(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.disqualify_plogging_session(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.get_monthly_leaderboard(INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_monthly_leaderboard(INTEGER) TO anon, authenticated;

REVOKE ALL ON FUNCTION public.get_my_leaderboard_rank() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_leaderboard_rank() TO authenticated;

REVOKE ALL ON FUNCTION public.get_public_profiles(UUID[]) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_profiles(UUID[]) TO authenticated;

REVOKE ALL ON FUNCTION public.get_my_rewards() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_my_rewards() TO authenticated;

REVOKE ALL ON FUNCTION public.get_partner_rewards() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_partner_rewards() TO authenticated;

REVOKE ALL ON FUNCTION public.update_my_reward_shipping(UUID, TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.update_my_reward_shipping(UUID, TEXT) TO authenticated;

-- 8. Enable Supabase Realtime on event_messages
ALTER PUBLICATION supabase_realtime ADD TABLE public.event_messages;

-- 9. Automated Monthly Leaderboard Reset via pg_cron
-- Runs at 17:00 UTC on days 28-31 (= 00:00 WIB on day 1 of next month).
-- NOW() AT TIME ZONE 'Asia/Jakarta' already converts UTC to WIB (no + INTERVAL '7 hours').
SELECT cron.schedule(
    'monthly-leaderboard-reset',
    '0 17 28-31 * *',
    $$
    DO $job$
    BEGIN
        IF EXTRACT(DAY FROM (NOW() AT TIME ZONE 'Asia/Jakarta')) = 1 THEN
            INSERT INTO public.monthly_winner_audits (period_month, user_id, snapshot_points, final_rank)
            SELECT
                TO_CHAR((NOW() AT TIME ZONE 'Asia/Jakarta') - INTERVAL '1 day', 'YYYY-MM'),
                id,
                monthly_points,
                ROW_NUMBER() OVER (ORDER BY monthly_points DESC, lifetime_weight_kg DESC, created_at ASC)
            FROM public.users
            WHERE role = 'plogger'
              AND account_status = 'active'
              AND monthly_points > 0
            ORDER BY monthly_points DESC, lifetime_weight_kg DESC, created_at ASC
            LIMIT 15
            ON CONFLICT (period_month, user_id) DO NOTHING;

            PERFORM set_config('app.bypass_user_guard', 'on', true);
            UPDATE public.users
            SET monthly_points = 0
            WHERE role = 'plogger';
        END IF;
    END
    $job$;
    $$
);
