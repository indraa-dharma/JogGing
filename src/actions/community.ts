"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

type EventRow = Database["public"]["Tables"]["events"]["Row"];
type MessageRow = Database["public"]["Tables"]["event_messages"]["Row"];
type DropOffRow = Database["public"]["Tables"]["drop_off_points"]["Row"];

const HOTSPOT_SAFETY_NOTICE =
  "PERINGATAN SOP KESELAMATAN: Dilarang memungut limbah B3, jarum medis, atau pecahan kaca. Cukup laporkan koordinat dan foto agar ditangani petugas terkait.";

const listEventsSchema = z.object({
  districtArea: z.string().trim().max(50).optional(),
  eventType: z.enum(["official_event", "open_trip"]).optional(),
  upcomingOnly: z.boolean().optional(),
});

const createOpenTripSchema = z
  .object({
    title: z.string().trim().min(3, "Judul minimal 3 karakter").max(150),
    description: z.string().trim().max(2000).optional(),
    districtArea: z.string().trim().min(2).max(50),
    meetingPoint: z.string().trim().min(3).max(150),
    dropOffId: z.uuid("ID titik drop-off tidak valid").optional(),
    startTime: z.iso.datetime("Format waktu mulai harus ISO datetime"),
    endTime: z.iso.datetime("Format waktu selesai harus ISO datetime"),
    maxQuota: z.number().int().min(2).max(500).default(30),
  })
  .refine((d) => new Date(d.endTime) > new Date(d.startTime), {
    message: "Waktu selesai harus setelah waktu mulai.",
  });

const updateOpenTripSchema = z.object({
  eventId: z.uuid("ID event tidak valid"),
  title: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().max(2000).optional(),
  districtArea: z.string().trim().min(2).max(50).optional(),
  meetingPoint: z.string().trim().min(3).max(150).optional(),
  dropOffId: z.uuid().nullable().optional(),
  startTime: z.iso.datetime().optional(),
  endTime: z.iso.datetime().optional(),
  maxQuota: z.number().int().min(2).max(500).optional(),
});

const sendMessageSchema = z.object({
  eventId: z.uuid("ID event tidak valid"),
  message: z.string().trim().min(1, "Pesan tidak boleh kosong").max(1000),
});

const reportHotspotSchema = z.object({
  name: z.string().trim().min(3, "Nama lokasi minimal 3 karakter").max(100),
  address: z.string().trim().min(5, "Deskripsi lokasi minimal 5 karakter").max(500),
  latitude: z.number().min(-8.2, "Koordinat harus di wilayah DIY").max(-7.4),
  longitude: z.number().min(110.0, "Koordinat harus di wilayah DIY").max(110.9),
  wilayahDiy: z.string().trim().max(50).optional(),
  klasterLari: z.string().trim().max(100).optional(),
  operationalNotes: z.string().trim().max(500).optional(),
  containsHazardB3OrGlass: z.boolean().default(false),
});

export async function listEvents(
  input: z.input<typeof listEventsSchema> = {},
): Promise<ActionResult<EventRow[]>> {
  const parsed = listEventsSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const supabase = await createClient();
  let query = supabase
    .from("events")
    .select("*")
    .order("start_time", { ascending: true });

  if (parsed.data.districtArea) {
    query = query.eq("district_area", parsed.data.districtArea);
  }
  if (parsed.data.eventType) {
    query = query.eq("event_type", parsed.data.eventType);
  }
  if (parsed.data.upcomingOnly) {
    query = query.gte("end_time", new Date().toISOString());
  }

  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function getEventDetail(eventId: string): Promise<
  ActionResult<{
    event: EventRow;
    participantCount: number;
    participants: Array<{
      id: string;
      user_id: string;
      status: string;
      joined_at: string;
      full_name: string;
      avatar_url: string | null;
      has_vest: boolean;
    }>;
  }>
> {
  const idCheck = z.uuid("ID event tidak valid").safeParse(eventId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser();
  if (auth.error) return fail(auth.error);

  const { data: event, error: eventErr } = await auth.supabase
    .from("events")
    .select("*")
    .eq("id", idCheck.data)
    .single();

  if (eventErr || !event) return fail("Event tidak ditemukan.");

  const { data: rows, error: partErr } = await auth.supabase
    .from("event_participants")
    .select("id, user_id, status, joined_at")
    .eq("event_id", event.id)
    .order("joined_at", { ascending: true });

  if (partErr) return fail(partErr.message);

  const userIds = (rows ?? []).map((r) => r.user_id);
  const profileMap = new Map<string, { full_name: string; avatar_url: string | null; has_vest: boolean }>();

  if (userIds.length > 0) {
    const { data: profiles } = await auth.supabase.rpc("get_public_profiles", {
      p_user_ids: userIds,
    });
    for (const p of profiles ?? []) {
      profileMap.set(p.id, {
        full_name: p.full_name,
        avatar_url: p.avatar_url,
        has_vest: p.has_vest,
      });
    }
  }

  const participants = (rows ?? []).map((r) => {
    const prof = profileMap.get(r.user_id);
    return {
      ...r,
      full_name: prof?.full_name ?? "Plogger",
      avatar_url: prof?.avatar_url ?? null,
      has_vest: prof?.has_vest ?? false,
    };
  });

  return ok({
    event,
    participantCount: participants.length,
    participants,
  });
}

export async function createOpenTrip(
  input: z.input<typeof createOpenTripSchema>,
): Promise<ActionResult<EventRow>> {
  const parsed = createOpenTripSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger", "operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data, error } = await auth.supabase
    .from("events")
    .insert({
      creator_id: auth.user.id,
      event_type: "open_trip",
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      district_area: parsed.data.districtArea,
      meeting_point: parsed.data.meetingPoint,
      drop_off_id: parsed.data.dropOffId ?? null,
      start_time: parsed.data.startTime,
      end_time: parsed.data.endTime,
      max_quota: parsed.data.maxQuota,
    })
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal membuat Open Trip.");

  await auth.supabase.from("event_participants").insert({
    event_id: data.id,
    user_id: auth.user.id,
    status: "joined",
  });

  return ok(data);
}

export async function updateOpenTrip(
  input: z.input<typeof updateOpenTripSchema>,
): Promise<ActionResult<EventRow>> {
  const parsed = updateOpenTripSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger", "operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const updates: Database["public"]["Tables"]["events"]["Update"] = {};
  if (parsed.data.title !== undefined) updates.title = parsed.data.title;
  if (parsed.data.description !== undefined) updates.description = parsed.data.description;
  if (parsed.data.districtArea !== undefined) updates.district_area = parsed.data.districtArea;
  if (parsed.data.meetingPoint !== undefined) updates.meeting_point = parsed.data.meetingPoint;
  if (parsed.data.dropOffId !== undefined) updates.drop_off_id = parsed.data.dropOffId;
  if (parsed.data.startTime !== undefined) updates.start_time = parsed.data.startTime;
  if (parsed.data.endTime !== undefined) updates.end_time = parsed.data.endTime;
  if (parsed.data.maxQuota !== undefined) updates.max_quota = parsed.data.maxQuota;

  const { data, error } = await auth.supabase
    .from("events")
    .update(updates)
    .eq("id", parsed.data.eventId)
    .eq("event_type", "open_trip")
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal memperbarui Open Trip.");
  return ok(data);
}

export async function deleteOpenTrip(
  eventId: string,
): Promise<ActionResult<{ deleted: boolean }>> {
  const idCheck = z.uuid("ID event tidak valid").safeParse(eventId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["plogger", "operator", "admin"]);
  if (auth.error) return fail(auth.error);

  const { error } = await auth.supabase
    .from("events")
    .delete()
    .eq("id", idCheck.data)
    .eq("event_type", "open_trip");

  if (error) return fail(error.message);
  return ok({ deleted: true });
}

export async function joinEvent(
  eventId: string,
): Promise<ActionResult<{ eventId: string; status: "joined" }>> {
  const idCheck = z.uuid("ID event tidak valid").safeParse(eventId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["plogger", "operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { error } = await auth.supabase.from("event_participants").insert({
    event_id: idCheck.data,
    user_id: auth.user.id,
    status: "joined",
  });

  if (error) return fail(error.message);
  return ok({ eventId: idCheck.data, status: "joined" });
}

export async function cancelEventJoin(
  eventId: string,
): Promise<ActionResult<{ eventId: string; cancelled: boolean }>> {
  const idCheck = z.uuid("ID event tidak valid").safeParse(eventId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["plogger", "operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { error } = await auth.supabase
    .from("event_participants")
    .delete()
    .eq("event_id", idCheck.data)
    .eq("user_id", auth.user.id);

  if (error) return fail(error.message);
  return ok({ eventId: idCheck.data, cancelled: true });
}

export async function sendEventMessage(
  input: z.input<typeof sendMessageSchema>,
): Promise<ActionResult<MessageRow>> {
  const parsed = sendMessageSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger", "operator", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data, error } = await auth.supabase
    .from("event_messages")
    .insert({
      event_id: parsed.data.eventId,
      user_id: auth.user.id,
      message: parsed.data.message,
    })
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal mengirim pesan.");
  return ok(data);
}

export async function getEventMessages(
  eventId: string,
  limit = 100,
): Promise<
  ActionResult<
    Array<MessageRow & { sender_name: string; sender_avatar_url: string | null }>
  >
> {
  const idCheck = z.uuid("ID event tidak valid").safeParse(eventId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser();
  if (auth.error) return fail(auth.error);

  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 200);
  const { data, error } = await auth.supabase
    .from("event_messages")
    .select("*")
    .eq("event_id", idCheck.data)
    .order("created_at", { ascending: true })
    .limit(safeLimit);

  if (error) return fail(error.message);

  const userIds = Array.from(new Set((data ?? []).map((m) => m.user_id)));
  const profileMap = new Map<string, { full_name: string; avatar_url: string | null }>();

  if (userIds.length > 0) {
    const { data: profiles } = await auth.supabase.rpc("get_public_profiles", {
      p_user_ids: userIds,
    });
    for (const p of profiles ?? []) {
      profileMap.set(p.id, { full_name: p.full_name, avatar_url: p.avatar_url });
    }
  }

  return ok(
    (data ?? []).map((m) => ({
      ...m,
      sender_name: profileMap.get(m.user_id)?.full_name ?? "Plogger",
      sender_avatar_url: profileMap.get(m.user_id)?.avatar_url ?? null,
    })),
  );
}

export async function reportWildHotspot(
  input: z.input<typeof reportHotspotSchema>,
): Promise<ActionResult<{ hotspot: DropOffRow; safetyNotice: string }>> {
  const parsed = reportHotspotSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const hazardTag = parsed.data.containsHazardB3OrGlass
    ? "[WASPADA B3/KACA - JANGAN DIPUNGUT MANUAL] "
    : "";
  const notes = `${hazardTag}${parsed.data.operationalNotes ?? "Laporan sampah liar warga; menunggu moderasi Admin."}`;

  const { data, error } = await auth.supabase
    .from("drop_off_points")
    .insert({
      partner_id: auth.user.id,
      name: parsed.data.name,
      address: parsed.data.address,
      pin_category: "wild_hotspot",
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      accepted_waste: "all",
      open_days: [1, 2, 3, 4, 5, 6, 7],
      open_time: "00:00:00",
      close_time: "23:59:59",
      wilayah_diy: parsed.data.wilayahDiy ?? null,
      klaster_lari: parsed.data.klasterLari ?? null,
      operational_notes: notes,
      is_active: false, // Pending Super Admin moderation before becoming active Red Pin
    })
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal melaporkan titik sampah liar.");

  return ok({
    hotspot: data,
    safetyNotice: HOTSPOT_SAFETY_NOTICE,
  });
}
