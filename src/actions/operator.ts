"use server";

import { randomBytes } from "node:crypto";
import { z } from "zod";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

type EventRow = Database["public"]["Tables"]["events"]["Row"];
type DropOffRow = Database["public"]["Tables"]["drop_off_points"]["Row"];

const createOfficialEventSchema = z
  .object({
    title: z.string().trim().min(3).max(150),
    description: z.string().trim().max(3000).optional(),
    posterUrl: z.string().url().optional(),
    districtArea: z.string().trim().min(2).max(50),
    meetingPoint: z.string().trim().min(3).max(150),
    finishPinName: z.string().trim().min(3).max(100),
    finishAddress: z.string().trim().min(5).max(500),
    finishLatitude: z.number().min(-8.2).max(-7.4),
    finishLongitude: z.number().min(110.0).max(110.9),
    sponsorId: z.uuid().optional(),
    startTime: z.iso.datetime(),
    endTime: z.iso.datetime(),
    maxQuota: z.number().int().min(5).max(5000).default(100),
  })
  .refine((d) => new Date(d.endTime) > new Date(d.startTime), {
    message: "Waktu selesai harus setelah waktu mulai.",
  });

const updateOfficialEventSchema = z.object({
  eventId: z.uuid(),
  title: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().max(3000).optional(),
  posterUrl: z.string().url().nullable().optional(),
  districtArea: z.string().trim().min(2).max(50).optional(),
  meetingPoint: z.string().trim().min(3).max(150).optional(),
  startTime: z.iso.datetime().optional(),
  endTime: z.iso.datetime().optional(),
  maxQuota: z.number().int().min(5).max(5000).optional(),
});

const checkInSchema = z.object({
  eventId: z.uuid(),
  participantUserId: z.uuid(),
});

export async function createOfficialEvent(
  input: z.input<typeof createOfficialEventSchema>,
): Promise<ActionResult<{ event: EventRow; eventTempPin: DropOffRow }>> {
  const parsed = createOfficialEventSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  // Pin Ungu active from event start until end_time + 2 hours per PRD v1.1
  const expiresAt = new Date(
    new Date(parsed.data.endTime).getTime() + 2 * 60 * 60 * 1000,
  ).toISOString();

  const { data: pin, error: pinError } = await auth.supabase
    .from("drop_off_points")
    .insert({
      partner_id: auth.user.id,
      name: parsed.data.finishPinName,
      address: parsed.data.finishAddress,
      pin_category: "event_temp",
      latitude: parsed.data.finishLatitude,
      longitude: parsed.data.finishLongitude,
      accepted_waste: "all",
      open_days: [1, 2, 3, 4, 5, 6, 7],
      open_time: "00:00:00",
      close_time: "23:59:59",
      wilayah_diy: parsed.data.districtArea,
      operational_notes: `Pos Finis Temporer Event: ${parsed.data.title}`,
      expires_at: expiresAt,
      is_active: true,
    })
    .select("*")
    .single();

  if (pinError || !pin) {
    return fail(pinError?.message ?? "Gagal membuat Pin Ungu finis event.");
  }

  const eventMasterQr = `EVT-${randomBytes(8).toString("hex").toUpperCase()}`;

  const { data: event, error: eventError } = await auth.supabase
    .from("events")
    .insert({
      creator_id: auth.user.id,
      sponsor_id: parsed.data.sponsorId ?? null,
      drop_off_id: pin.id,
      event_type: "official_event",
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      poster_url: parsed.data.posterUrl ?? null,
      district_area: parsed.data.districtArea,
      meeting_point: parsed.data.meetingPoint,
      event_master_qr: eventMasterQr,
      start_time: parsed.data.startTime,
      end_time: parsed.data.endTime,
      max_quota: parsed.data.maxQuota,
    })
    .select("*")
    .single();

  if (eventError || !event) {
    // Deactivate orphan temp pin if event creation failed
    await auth.supabase
      .from("drop_off_points")
      .update({ is_active: false })
      .eq("id", pin.id);
    return fail(eventError?.message ?? "Gagal membuat Official Event.");
  }

  return ok({ event, eventTempPin: pin });
}

export async function updateOfficialEvent(
  input: z.input<typeof updateOfficialEventSchema>,
): Promise<ActionResult<EventRow>> {
  const parsed = updateOfficialEventSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["operator", "admin"]);
  if (auth.error) return fail(auth.error);

  const updates: Database["public"]["Tables"]["events"]["Update"] = {};
  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;
  if (parsed.data.posterUrl !== undefined) updates.poster_url = parsed.data.posterUrl;
  if (parsed.data.districtArea !== undefined) updates.district_area = parsed.data.districtArea;
  if (parsed.data.meetingPoint !== undefined) updates.meeting_point = parsed.data.meetingPoint;
  if (parsed.data.startTime !== undefined) updates.start_time = parsed.data.startTime;
  if (parsed.data.endTime !== undefined) updates.end_time = parsed.data.endTime;
  if (parsed.data.maxQuota !== undefined) updates.max_quota = parsed.data.maxQuota;

  const { data, error } = await auth.supabase
    .from("events")
    .update(updates)
    .eq("id", parsed.data.eventId)
    .eq("event_type", "official_event")
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal memperbarui Official Event.");

  if (parsed.data.endTime && data.drop_off_id) {
    const newExpiresAt = new Date(
      new Date(parsed.data.endTime).getTime() + 2 * 60 * 60 * 1000,
    ).toISOString();
    await auth.supabase
      .from("drop_off_points")
      .update({ expires_at: newExpiresAt })
      .eq("id", data.drop_off_id);
  }

  return ok(data);
}

export async function listMyOfficialEvents(): Promise<ActionResult<EventRow[]>> {
  const auth = await requireActiveUser(["operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  let query = auth.supabase
    .from("events")
    .select("*")
    .eq("event_type", "official_event")
    .order("start_time", { ascending: false });

  if (auth.profile?.role !== "admin") {
    query = query.eq("creator_id", auth.user.id);
  }

  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function checkInEventParticipant(
  input: z.input<typeof checkInSchema>,
): Promise<ActionResult<{ eventId: string; userId: string; status: "checked_in" }>> {
  const parsed = checkInSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["operator", "admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase
    .from("event_participants")
    .update({ status: "checked_in" })
    .eq("event_id", parsed.data.eventId)
    .eq("user_id", parsed.data.participantUserId)
    .select("event_id, user_id, status")
    .single();

  if (error || !data) {
    return fail(error?.message ?? "Peserta tidak ditemukan atau Anda bukan penyelenggara event ini.");
  }

  return ok({
    eventId: data.event_id,
    userId: data.user_id,
    status: "checked_in",
  });
}

export async function getEventLpjSummary(eventId: string): Promise<
  ActionResult<{
    event: EventRow;
    totalRegistered: number;
    totalCheckedIn: number;
    totalValidSessions: number;
    totalDistanceKm: number;
    totalWeightKg: number;
    petWeightKg: number;
    mixedWeightKg: number;
    totalCo2ReducedKg: number;
    totalPointsAwarded: number;
  }>
> {
  const idCheck = z.uuid("ID event tidak valid").safeParse(eventId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data: event, error: evErr } = await auth.supabase
    .from("events")
    .select("*")
    .eq("id", idCheck.data)
    .single();

  if (evErr || !event) return fail("Event tidak ditemukan.");
  if (auth.profile?.role !== "admin" && event.creator_id !== auth.user.id) {
    return fail("Anda tidak memiliki akses ke LPJ event ini.");
  }

  const [{ data: participants, error: pErr }, { data: sessions, error: sErr }] =
    await Promise.all([
      auth.supabase
        .from("event_participants")
        .select("status")
        .eq("event_id", event.id),
      auth.supabase
        .from("plogging_sessions")
        .select("distance_km, estimated_weight_kg, waste_category, co2_reduced_kg, points_earned")
        .eq("event_id", event.id)
        .eq("verification_status", "valid"),
    ]);

  if (pErr) return fail(pErr.message);
  if (sErr) return fail(sErr.message);

  let totalDistanceKm = 0;
  let totalWeightKg = 0;
  let petWeightKg = 0;
  let mixedWeightKg = 0;
  let totalCo2ReducedKg = 0;
  let totalPointsAwarded = 0;

  for (const s of sessions ?? []) {
    const w = Number(s.estimated_weight_kg);
    totalDistanceKm += Number(s.distance_km);
    totalWeightKg += w;
    if (s.waste_category === "pet_plastic") petWeightKg += w;
    else mixedWeightKg += w;
    totalCo2ReducedKg += Number(s.co2_reduced_kg);
    totalPointsAwarded += s.points_earned;
  }

  return ok({
    event,
    totalRegistered: (participants ?? []).length,
    totalCheckedIn: (participants ?? []).filter((p) => p.status === "checked_in").length,
    totalValidSessions: (sessions ?? []).length,
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    totalWeightKg: Number(totalWeightKg.toFixed(2)),
    petWeightKg: Number(petWeightKg.toFixed(2)),
    mixedWeightKg: Number(mixedWeightKg.toFixed(2)),
    totalCo2ReducedKg: Number(totalCo2ReducedKg.toFixed(2)),
    totalPointsAwarded,
  });
}
