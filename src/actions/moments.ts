"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

type MomentRow = Database["public"]["Tables"]["plogging_moments"]["Row"];

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_MOMENT_BYTES = 512 * 1024; // 512 KB (matches moment-photos bucket limit)

export type MomentFeedItem = MomentRow & {
  author_short_name: string;
  author_avatar_url: string | null;
  liked_by_me: boolean;
};

const createMomentSchema = z.object({
  photoUrl: z.string().url("URL foto momen tidak valid").max(1000),
  locationLabel: z.string().trim().min(2, "Lokasi wajib diisi").max(120),
  caption: z.string().trim().min(2, "Caption minimal 2 karakter").max(280),
  sessionId: z.uuid("ID sesi tidak valid").optional(),
  dropOffId: z.uuid("ID titik drop-off tidak valid").optional(),
  eventId: z.uuid("ID event tidak valid").optional(),
  distanceKm: z.number().min(0).max(200).optional(),
  weightKg: z.number().min(0).max(50).optional(),
});

export async function listMoments(
  limit = 15,
): Promise<ActionResult<MomentFeedItem[]>> {
  const auth = await requireActiveUser();
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 30);
  const { data: moments, error } = await auth.supabase
    .from("plogging_moments")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (error) return fail(error.message);
  const rows = moments ?? [];
  if (rows.length === 0) return ok([]);

  const momentIds = rows.map((m) => m.id);
  const userIds = Array.from(new Set(rows.map((m) => m.user_id)));

  const [{ data: myLikes }, { data: profiles }] = await Promise.all([
    auth.supabase
      .from("moment_likes")
      .select("moment_id")
      .eq("user_id", auth.user.id)
      .in("moment_id", momentIds),
    auth.supabase.rpc("get_public_profiles", { p_user_ids: userIds }),
  ]);

  const likedSet = new Set((myLikes ?? []).map((l) => l.moment_id));
  const profileMap = new Map<string, { full_name: string; avatar_url: string | null }>();
  for (const p of profiles ?? []) {
    profileMap.set(p.id, { full_name: p.full_name, avatar_url: p.avatar_url });
  }

  return ok(
    rows.map((m) => {
      const prof = profileMap.get(m.user_id);
      const shortName = prof?.full_name.trim().split(/\s+/)[0] || "Pelari";
      return {
        ...m,
        author_short_name: shortName,
        author_avatar_url: prof?.avatar_url ?? null,
        liked_by_me: likedSet.has(m.id),
      };
    }),
  );
}

export async function uploadMomentPhoto(
  formData: FormData,
): Promise<ActionResult<{ path: string; publicUrl: string }>> {
  const auth = await requireActiveUser(["plogger", "operator", "partner", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return fail("File foto momen wajib dipilih.");
  }

  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    return fail("Format foto harus JPEG, PNG, atau WebP.");
  }

  if (file.size === 0 || file.size > MAX_MOMENT_BYTES) {
    return fail("Ukuran foto maksimal 512 KB setelah kompresi.");
  }

  const ext =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${auth.user.id}/${Date.now()}-${randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await auth.supabase.storage
    .from("moment-photos")
    .upload(path, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) return fail(uploadError.message);

  const { data } = auth.supabase.storage.from("moment-photos").getPublicUrl(path);
  return ok({ path, publicUrl: data.publicUrl });
}

export async function createMoment(
  input: z.input<typeof createMomentSchema>,
): Promise<ActionResult<MomentRow>> {
  const parsed = createMomentSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger", "operator", "partner", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const expectedPrefix = supabaseUrl
    ? `${supabaseUrl}/storage/v1/object/public/moment-photos/`
    : null;
  if (expectedPrefix && !parsed.data.photoUrl.startsWith(expectedPrefix)) {
    return fail("URL foto momen harus berasal dari storage resmi JogGing.");
  }

  // Ensure sessionId (if supplied) belongs to the authenticated user
  if (parsed.data.sessionId) {
    const { data: ownSession } = await auth.supabase
      .from("plogging_sessions")
      .select("id")
      .eq("id", parsed.data.sessionId)
      .eq("user_id", auth.user.id)
      .maybeSingle();

    if (!ownSession) {
      return fail("Sesi plogging tidak ditemukan pada akun Anda.");
    }
  }

  const { data, error } = await auth.supabase
    .from("plogging_moments")
    .insert({
      user_id: auth.user.id,
      photo_url: parsed.data.photoUrl,
      location_label: parsed.data.locationLabel,
      caption: parsed.data.caption,
      session_id: parsed.data.sessionId ?? null,
      drop_off_id: parsed.data.dropOffId ?? null,
      event_id: parsed.data.eventId ?? null,
      distance_km: parsed.data.distanceKm ?? null,
      weight_kg: parsed.data.weightKg ?? null,
      likes_count: 0,
    })
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal membagikan momen.");
  return ok(data);
}

export async function toggleMomentLike(
  momentId: string,
): Promise<ActionResult<{ momentId: string; liked: boolean }>> {
  const idCheck = z.uuid("ID momen tidak valid").safeParse(momentId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser();
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data: existing, error: checkErr } = await auth.supabase
    .from("moment_likes")
    .select("id")
    .eq("moment_id", idCheck.data)
    .eq("user_id", auth.user.id)
    .maybeSingle();

  if (checkErr) return fail(checkErr.message);

  if (existing) {
    const { error: delErr } = await auth.supabase
      .from("moment_likes")
      .delete()
      .eq("id", existing.id);
    if (delErr) return fail(delErr.message);
    return ok({ momentId: idCheck.data, liked: false });
  }

  const { error: insErr } = await auth.supabase.from("moment_likes").insert({
    moment_id: idCheck.data,
    user_id: auth.user.id,
  });
  if (insErr) {
    if (insErr.code === "23505") {
      return ok({ momentId: idCheck.data, liked: true });
    }
    return fail(insErr.message);
  }
  return ok({ momentId: idCheck.data, liked: true });
}

export async function deleteMoment(
  momentId: string,
): Promise<ActionResult<{ deleted: boolean }>> {
  const idCheck = z.uuid("ID momen tidak valid").safeParse(momentId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser();
  if (auth.error) return fail(auth.error);

  const { error } = await auth.supabase
    .from("plogging_moments")
    .delete()
    .eq("id", idCheck.data);

  if (error) return fail(error.message);
  return ok({ deleted: true });
}
