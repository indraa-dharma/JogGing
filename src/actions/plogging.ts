"use server";

import { randomUUID } from "node:crypto";
import { z } from "zod";
import { isWithinCheckOutRadius } from "@/lib/geo";
import { WASTE_SIZE_WEIGHT_KG } from "@/lib/calculators";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

type PloggingSessionRow = Database["public"]["Tables"]["plogging_sessions"]["Row"];

const ALLOWED_IMAGE_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);
const MAX_PROOF_BYTES = 512 * 1024; // 512 KB (matches bucket file_size_limit)

const submitSessionSchema = z
  .object({
    dropOffId: z.uuid("ID titik drop-off tidak valid"),
    submissionChannel: z.enum(["iot_qr", "partner_photo", "event_master_qr"]),
    distanceKm: z.number().min(0).max(200),
    durationSec: z.number().int().min(0).max(86400),
    routePolyline: z.string().trim().min(1, "Data rute GPS wajib ada").max(100000),
    wasteCategory: z.enum(["pet_plastic", "mixed_residue"]),
    wasteSize: z.enum(["small", "medium", "full", "iot_exact"]).optional(),
    weightKg: z.number().gt(0).max(50).optional(),
    qrReceiptCode: z.string().trim().min(4).max(64).optional(),
    proofPhotoUrl: z.string().trim().min(1).max(1000).optional(),
    eventId: z.uuid("ID event tidak valid").optional(),
    passedHotspotId: z.uuid("ID hotspot tidak valid").optional(),
    linerFillPercent: z.number().int().min(0).max(100).optional(),
    userLat: z.number().min(-90).max(90).optional(),
    userLng: z.number().min(-180).max(180).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.submissionChannel === "partner_photo" && !val.proofPhotoUrl) {
      ctx.addIssue({
        code: "custom",
        message: "Foto bukti watermark wajib diunggah untuk titik mitra.",
      });
    }
    if (
      (val.submissionChannel === "iot_qr" || val.submissionChannel === "event_master_qr") &&
      !val.qrReceiptCode
    ) {
      ctx.addIssue({
        code: "custom",
        message: "Kode QR wajib diisi untuk verifikasi QR.",
      });
    }
    if (val.submissionChannel === "event_master_qr" && !val.eventId) {
      ctx.addIssue({
        code: "custom",
        message: "ID event wajib diisi untuk QR Event Master.",
      });
    }
  });

export type SubmittedSessionResult = PloggingSessionRow & {
  eligible_weight_kg: number;
};

export async function submitPloggingSession(
  input: z.input<typeof submitSessionSchema>,
): Promise<ActionResult<SubmittedSessionResult>> {
  const parsed = submitSessionSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data: dropOff, error: dropError } = await auth.supabase
    .from("drop_off_points")
    .select("id, latitude, longitude, pin_category")
    .eq("id", parsed.data.dropOffId)
    .single();

  if (dropError || !dropOff) {
    return fail("Titik drop-off tidak ditemukan.");
  }

  // Enforce 50m geofencing when client submits GPS check-out position
  if (
    typeof parsed.data.userLat === "number" &&
    typeof parsed.data.userLng === "number" &&
    !isWithinCheckOutRadius(
      [parsed.data.userLng, parsed.data.userLat],
      [dropOff.longitude, dropOff.latitude],
    )
  ) {
    return fail("Anda berada di luar radius 50 meter dari titik drop-off.");
  }

  const resolvedWeightKg =
    parsed.data.weightKg ??
    (parsed.data.wasteSize && parsed.data.wasteSize !== "iot_exact"
      ? WASTE_SIZE_WEIGHT_KG[parsed.data.wasteSize]
      : undefined);

  if (!resolvedWeightKg || resolvedWeightKg <= 0) {
    return fail("Berat sampah atau ukuran beban wajib diisi.");
  }

  const { data, error } = await auth.supabase.rpc("submit_plogging_session", {
    p_drop_off_id: parsed.data.dropOffId,
    p_submission_channel: parsed.data.submissionChannel,
    p_distance_km: parsed.data.distanceKm,
    p_duration_sec: parsed.data.durationSec,
    p_route_polyline: parsed.data.routePolyline,
    p_waste_category: parsed.data.wasteCategory,
    p_weight_kg: resolvedWeightKg,
    p_waste_size: parsed.data.wasteSize ?? undefined,
    p_qr_receipt_code: parsed.data.qrReceiptCode ?? undefined,
    p_proof_photo_url: parsed.data.proofPhotoUrl ?? undefined,
    p_event_id: parsed.data.eventId ?? undefined,
    p_passed_hotspot_id: parsed.data.passedHotspotId ?? undefined,
    p_liner_fill_percent: parsed.data.linerFillPercent ?? undefined,
  });

  if (error) return fail(error.message);
  return ok(data as unknown as SubmittedSessionResult);
}

export async function getMyPloggingSessions(
  limit = 30,
): Promise<ActionResult<PloggingSessionRow[]>> {
  const auth = await requireActiveUser(["plogger", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const { data, error } = await auth.supabase
    .from("plogging_sessions")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false })
    .limit(safeLimit);

  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function uploadProofPhoto(
  formData: FormData,
): Promise<ActionResult<{ path: string; signedUrl: string }>> {
  const auth = await requireActiveUser(["plogger"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return fail("File foto bukti wajib diunggah.");
  }

  if (!ALLOWED_IMAGE_MIME.has(file.type)) {
    return fail("Format foto harus JPEG, PNG, atau WebP.");
  }

  if (file.size === 0 || file.size > MAX_PROOF_BYTES) {
    return fail("Ukuran foto maksimal 512 KB (kompresi <= 300 KB disarankan).");
  }

  const ext =
    file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
  const path = `${auth.user.id}/${Date.now()}-${randomUUID()}.${ext}`;
  const buffer = Buffer.from(await file.arrayBuffer());

  const { error: uploadError } = await auth.supabase.storage
    .from("proof-photos")
    .upload(path, buffer, {
      contentType: file.type,
      upsert: false,
    });

  if (uploadError) return fail(uploadError.message);

  const { data: signed, error: signError } = await auth.supabase.storage
    .from("proof-photos")
    .createSignedUrl(path, 3600);

  if (signError || !signed) {
    return ok({ path, signedUrl: path });
  }

  return ok({ path, signedUrl: signed.signedUrl });
}
