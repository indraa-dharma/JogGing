-- JogGing — Galeri Momen (Storage Bucket, Tables, Triggers & RLS)
-- Strictly zero impact on users.monthly_points (Zero Burn Rate integrity)

-- 1. Storage Bucket: moment-photos (public read, max 512 KB, JPEG/PNG/WebP)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'moment-photos',
    'moment-photos',
    TRUE,
    524288,
    ARRAY['image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

CREATE POLICY "moment_photos_select_public" ON storage.objects
    FOR SELECT TO anon, authenticated
    USING (bucket_id = 'moment-photos');

CREATE POLICY "moment_photos_insert_own" ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'moment-photos'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
        AND public.current_user_status() = 'active'
    );

CREATE POLICY "moment_photos_delete_own_or_admin" ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'moment-photos'
        AND (
            (storage.foldername(name))[1] = (SELECT auth.uid())::TEXT
            OR public.is_admin()
        )
    );

-- 2. Tables: plogging_moments & moment_likes
CREATE TABLE public.plogging_moments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    session_id UUID REFERENCES public.plogging_sessions(id) ON DELETE SET NULL,
    drop_off_id UUID REFERENCES public.drop_off_points(id) ON DELETE SET NULL,
    event_id UUID REFERENCES public.events(id) ON DELETE SET NULL,
    photo_url TEXT NOT NULL,
    location_label VARCHAR(120) NOT NULL,
    distance_km NUMERIC(6,2) CHECK (distance_km IS NULL OR distance_km >= 0),
    weight_kg NUMERIC(5,2) CHECK (weight_kg IS NULL OR weight_kg >= 0),
    caption VARCHAR(280) NOT NULL CHECK (char_length(trim(caption)) >= 1),
    likes_count INTEGER NOT NULL DEFAULT 0 CHECK (likes_count >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE public.moment_likes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    moment_id UUID NOT NULL REFERENCES public.plogging_moments(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(moment_id, user_id)
);

-- Covering indexes
CREATE INDEX idx_moments_created_at ON public.plogging_moments(created_at DESC);
CREATE INDEX idx_moments_user ON public.plogging_moments(user_id);
CREATE INDEX idx_moments_session ON public.plogging_moments(session_id) WHERE session_id IS NOT NULL;
CREATE INDEX idx_moments_dropoff ON public.plogging_moments(drop_off_id) WHERE drop_off_id IS NOT NULL;
CREATE INDEX idx_moments_event ON public.plogging_moments(event_id) WHERE event_id IS NOT NULL;
CREATE INDEX idx_moment_likes_user ON public.moment_likes(user_id);

-- 3. Atomic likes_count sync trigger
CREATE OR REPLACE FUNCTION public.sync_moment_likes_count()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
    IF TG_OP = 'INSERT' THEN
        UPDATE public.plogging_moments
        SET likes_count = likes_count + 1
        WHERE id = NEW.moment_id;
        RETURN NEW;
    ELSIF TG_OP = 'DELETE' THEN
        UPDATE public.plogging_moments
        SET likes_count = GREATEST(0, likes_count - 1)
        WHERE id = OLD.moment_id;
        RETURN OLD;
    END IF;
    RETURN NULL;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.sync_moment_likes_count() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_sync_moment_likes_count
    AFTER INSERT OR DELETE ON public.moment_likes
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_moment_likes_count();

-- 4. Row Level Security
ALTER TABLE public.plogging_moments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.moment_likes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "moments_select_authenticated" ON public.plogging_moments
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "moments_insert_own_active" ON public.plogging_moments
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = (SELECT auth.uid())
        AND public.current_user_status() = 'active'
        AND likes_count = 0
    );

CREATE POLICY "moments_delete_own_or_admin" ON public.plogging_moments
    FOR DELETE TO authenticated
    USING (user_id = (SELECT auth.uid()) OR public.is_admin());

CREATE POLICY "moment_likes_select_authenticated" ON public.moment_likes
    FOR SELECT TO authenticated
    USING (TRUE);

CREATE POLICY "moment_likes_insert_own_active" ON public.moment_likes
    FOR INSERT TO authenticated
    WITH CHECK (
        user_id = (SELECT auth.uid())
        AND public.current_user_status() = 'active'
    );

CREATE POLICY "moment_likes_delete_own_or_admin" ON public.moment_likes
    FOR DELETE TO authenticated
    USING (user_id = (SELECT auth.uid()) OR public.is_admin());
