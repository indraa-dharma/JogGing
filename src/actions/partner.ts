"use server";

import { z } from "zod";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

type DropOffRow = Database["public"]["Tables"]["drop_off_points"]["Row"];
type RewardRow = Database["public"]["Tables"]["rewards"]["Row"];

const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;

const proposeDropOffSchema = z.object({
  name: z.string().trim().min(3).max(100),
  address: z.string().trim().min(5).max(500),
  pinCategory: z.enum(["mitra_kafe", "bank_sampah"]),
  latitude: z.number().min(-8.2).max(-7.4),
  longitude: z.number().min(110.0).max(110.9),
  acceptedWaste: z.enum(["pet_only", "mixed", "all"]).default("pet_only"),
  openDays: z.array(z.number().int().min(1).max(7)).min(1).max(7).default([1, 2, 3, 4, 5, 6, 7]),
  openTime: z.string().regex(timeRegex, "Format jam harus HH:MM atau HH:MM:SS"),
  closeTime: z.string().regex(timeRegex, "Format jam harus HH:MM atau HH:MM:SS"),
  wilayahDiy: z.string().trim().max(50).optional(),
  klasterLari: z.string().trim().max(100).optional(),
  operationalNotes: z.string().trim().max(500).optional(),
  contactPhone: z.string().trim().max(30).optional(),
});

const updatePartnerDropOffSchema = z.object({
  dropOffId: z.uuid(),
  name: z.string().trim().min(3).max(100).optional(),
  address: z.string().trim().min(5).max(500).optional(),
  openDays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
  openTime: z.string().regex(timeRegex).optional(),
  closeTime: z.string().regex(timeRegex).optional(),
  operationalNotes: z.string().trim().max(500).nullable().optional(),
  contactPhone: z.string().trim().max(30).nullable().optional(),
});

const createRewardSchema = z.object({
  periodMonth: z.string().regex(/^\d{4}-\d{2}$/, "Format bulan harus YYYY-MM"),
  rankTier: z.enum(["1", "2", "3", "4-10"]),
  rewardType: z.enum(["physical_item", "digital_voucher"]),
  rewardTitle: z.string().trim().min(3).max(150),
  voucherCode: z.string().trim().max(50).optional(),
});

export async function proposePartnerDropOff(
  input: z.input<typeof proposeDropOffSchema>,
): Promise<ActionResult<DropOffRow>> {
  const parsed = proposeDropOffSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["partner", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  // SOP higienitas kafe: mitra_kafe wajib pet_only
  const acceptedWaste =
    parsed.data.pinCategory === "mitra_kafe" ? "pet_only" : parsed.data.acceptedWaste;

  const { data, error } = await auth.supabase
    .from("drop_off_points")
    .insert({
      partner_id: auth.user.id,
      name: parsed.data.name,
      address: parsed.data.address,
      pin_category: parsed.data.pinCategory,
      latitude: parsed.data.latitude,
      longitude: parsed.data.longitude,
      accepted_waste: acceptedWaste,
      open_days: Array.from(new Set(parsed.data.openDays)).sort(),
      open_time: parsed.data.openTime,
      close_time: parsed.data.closeTime,
      wilayah_diy: parsed.data.wilayahDiy ?? null,
      klaster_lari: parsed.data.klasterLari ?? null,
      operational_notes: parsed.data.operationalNotes ?? null,
      contact_phone: parsed.data.contactPhone ?? null,
      is_active: auth.profile?.role === "admin", // Partner submissions await admin activation
    })
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal mengajukan titik mitra.");
  return ok(data);
}

export async function updatePartnerDropOff(
  input: z.input<typeof updatePartnerDropOffSchema>,
): Promise<ActionResult<DropOffRow>> {
  const parsed = updatePartnerDropOffSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["partner", "admin"]);
  if (auth.error) return fail(auth.error);

  const updates: Database["public"]["Tables"]["drop_off_points"]["Update"] = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.address !== undefined) updates.address = parsed.data.address;
  if (parsed.data.openDays !== undefined) {
    updates.open_days = Array.from(new Set(parsed.data.openDays)).sort();
  }
  if (parsed.data.openTime !== undefined) updates.open_time = parsed.data.openTime;
  if (parsed.data.closeTime !== undefined) updates.close_time = parsed.data.closeTime;
  if (parsed.data.operationalNotes !== undefined) {
    updates.operational_notes = parsed.data.operationalNotes;
  }
  if (parsed.data.contactPhone !== undefined) {
    updates.contact_phone = parsed.data.contactPhone;
  }

  const { data, error } = await auth.supabase
    .from("drop_off_points")
    .update(updates)
    .eq("id", parsed.data.dropOffId)
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal memperbarui titik mitra.");
  return ok(data);
}

export async function listMyPartnerDropOffs(): Promise<ActionResult<DropOffRow[]>> {
  const auth = await requireActiveUser(["partner", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data, error } = await auth.supabase
    .from("drop_off_points")
    .select("*")
    .eq("partner_id", auth.user.id)
    .in("pin_category", ["mitra_kafe", "bank_sampah"])
    .order("created_at", { ascending: false });

  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function createPartnerReward(
  input: z.input<typeof createRewardSchema>,
): Promise<
  ActionResult<
    Pick<
      RewardRow,
      "id" | "period_month" | "partner_id" | "rank_tier" | "reward_type" | "reward_title" | "created_at"
    >
  >
> {
  const parsed = createRewardSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["partner", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data, error } = await auth.supabase
    .from("rewards")
    .insert({
      partner_id: auth.user.id,
      period_month: parsed.data.periodMonth,
      rank_tier: parsed.data.rankTier,
      reward_type: parsed.data.rewardType,
      reward_title: parsed.data.rewardTitle,
      voucher_code: parsed.data.voucherCode ?? null,
    })
    .select("id, period_month, partner_id, rank_tier, reward_type, reward_title, created_at")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal membuat hadiah/voucher.");
  return ok(data);
}

export async function listMyPartnerRewards(): Promise<ActionResult<RewardRow[]>> {
  const auth = await requireActiveUser(["partner", "admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase.rpc("get_partner_rewards");
  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function deletePartnerReward(
  rewardId: string,
): Promise<ActionResult<{ deleted: boolean }>> {
  const idCheck = z.uuid("ID reward tidak valid").safeParse(rewardId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["partner", "admin"]);
  if (auth.error) return fail(auth.error);

  const { error } = await auth.supabase
    .from("rewards")
    .delete()
    .eq("id", idCheck.data);

  if (error) return fail(error.message);
  return ok({ deleted: true });
}

export async function getPartnerEsgMetrics(periodMonth?: string): Promise<
  ActionResult<{
    partnerName: string;
    periodMonth: string | "all";
    totalSessions: number;
    totalWeightKg: number;
    petWeightKg: number;
    mixedWeightKg: number;
    totalCo2ReducedKg: number;
    totalDistanceKm: number;
    perDropOffBreakdown: Array<{
      drop_off_id: string;
      name: string;
      sessions: number;
      weight_kg: number;
      co2_kg: number;
    }>;
  }>
> {
  if (periodMonth && !/^\d{4}-\d{2}$/.test(periodMonth)) {
    return fail("Format periodMonth harus YYYY-MM.");
  }

  const auth = await requireActiveUser(["partner", "admin"]);
  if (auth.error || !auth.user || !auth.profile) {
    return fail(auth.error ?? "Tidak terautentikasi.");
  }

  const [{ data: myPins, error: pinErr }, { data: sponsoredEvents, error: evErr }] =
    await Promise.all([
      auth.supabase
        .from("drop_off_points")
        .select("id, name")
        .eq("partner_id", auth.user.id),
      auth.supabase
        .from("events")
        .select("id")
        .eq("sponsor_id", auth.user.id),
    ]);

  if (pinErr) return fail(pinErr.message);
  if (evErr) return fail(evErr.message);

  const pinIds = (myPins ?? []).map((p) => p.id);
  const eventIds = (sponsoredEvents ?? []).map((e) => e.id);
  const pinNameMap = new Map((myPins ?? []).map((p) => [p.id, p.name]));

  // RLS on plogging_sessions already scopes rows to partner's drop_offs or sponsored events
  let query = auth.supabase
    .from("plogging_sessions")
    .select("id, drop_off_id, event_id, estimated_weight_kg, waste_category, co2_reduced_kg, distance_km, created_at")
    .eq("verification_status", "valid");

  if (periodMonth) {
    const start = `${periodMonth}-01T00:00:00+07:00`;
    const [y, m] = periodMonth.split("-").map(Number);
    const nextY = m === 12 ? y + 1 : y;
    const nextM = String(m === 12 ? 1 : m + 1).padStart(2, "0");
    const end = `${nextY}-${nextM}-01T00:00:00+07:00`;
    query = query.gte("created_at", start).lt("created_at", end);
  }

  const { data: sessions, error: sessErr } = await query;
  if (sessErr) return fail(sessErr.message);

  const relevant = (sessions ?? []).filter(
    (s) =>
      pinIds.includes(s.drop_off_id) ||
      (s.event_id !== null && eventIds.includes(s.event_id)),
  );

  let totalWeightKg = 0;
  let petWeightKg = 0;
  let mixedWeightKg = 0;
  let totalCo2ReducedKg = 0;
  let totalDistanceKm = 0;
  const byDropOff = new Map<
    string,
    { drop_off_id: string; name: string; sessions: number; weight_kg: number; co2_kg: number }
  >();

  for (const s of relevant) {
    const w = Number(s.estimated_weight_kg);
    const c = Number(s.co2_reduced_kg);
    totalWeightKg += w;
    totalCo2ReducedKg += c;
    totalDistanceKm += Number(s.distance_km);
    if (s.waste_category === "pet_plastic") petWeightKg += w;
    else mixedWeightKg += w;

    const current = byDropOff.get(s.drop_off_id) ?? {
      drop_off_id: s.drop_off_id,
      name: pinNameMap.get(s.drop_off_id) ?? "Titik Event Sponsor",
      sessions: 0,
      weight_kg: 0,
      co2_kg: 0,
    };
    current.sessions += 1;
    current.weight_kg = Number((current.weight_kg + w).toFixed(2));
    current.co2_kg = Number((current.co2_kg + c).toFixed(2));
    byDropOff.set(s.drop_off_id, current);
  }

  return ok({
    partnerName: auth.profile.full_name,
    periodMonth: periodMonth ?? "all",
    totalSessions: relevant.length,
    totalWeightKg: Number(totalWeightKg.toFixed(2)),
    petWeightKg: Number(petWeightKg.toFixed(2)),
    mixedWeightKg: Number(mixedWeightKg.toFixed(2)),
    totalCo2ReducedKg: Number(totalCo2ReducedKg.toFixed(2)),
    totalDistanceKm: Number(totalDistanceKm.toFixed(2)),
    perDropOffBreakdown: Array.from(byDropOff.values()),
  });
}
