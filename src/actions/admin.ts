"use server";

import { z } from "zod";
import { getWibDateParts } from "@/lib/geo";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

type DropOffRow = Database["public"]["Tables"]["drop_off_points"]["Row"];
type UserRow = Database["public"]["Tables"]["users"]["Row"];
type AuditRow = Database["public"]["Tables"]["monthly_winner_audits"]["Row"];
type SessionRow = Database["public"]["Tables"]["plogging_sessions"]["Row"];

const timeRegex = /^\d{2}:\d{2}(:\d{2})?$/;

const adminCreatePinSchema = z.object({
  name: z.string().trim().min(3).max(100),
  address: z.string().trim().max(500).optional(),
  pinCategory: z.enum([
    "smart_dropbox",
    "bank_sampah",
    "mitra_kafe",
    "depo_pemkot",
    "event_temp",
    "wild_hotspot",
  ]),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  acceptedWaste: z.enum(["pet_only", "mixed", "all"]).default("all"),
  openDays: z.array(z.number().int().min(1).max(7)).min(1).max(7).default([1, 2, 3, 4, 5, 6, 7]),
  openTime: z.string().regex(timeRegex).default("00:00:00"),
  closeTime: z.string().regex(timeRegex).default("23:59:59"),
  wilayahDiy: z.string().trim().max(50).optional(),
  klasterLari: z.string().trim().max(100).optional(),
  operationalNotes: z.string().trim().max(500).optional(),
  contactPhone: z.string().trim().max(30).optional(),
  isActive: z.boolean().default(true),
});

const adminUpdatePinSchema = z.object({
  id: z.uuid(),
  name: z.string().trim().min(3).max(100).optional(),
  address: z.string().trim().max(500).nullable().optional(),
  acceptedWaste: z.enum(["pet_only", "mixed", "all"]).optional(),
  openDays: z.array(z.number().int().min(1).max(7)).min(1).max(7).optional(),
  openTime: z.string().regex(timeRegex).optional(),
  closeTime: z.string().regex(timeRegex).optional(),
  wilayahDiy: z.string().trim().max(50).nullable().optional(),
  klasterLari: z.string().trim().max(100).nullable().optional(),
  operationalNotes: z.string().trim().max(500).nullable().optional(),
  contactPhone: z.string().trim().max(30).nullable().optional(),
  linerFillPercent: z.number().int().min(0).max(100).optional(),
  isActive: z.boolean().optional(),
});

const reviewAccountSchema = z.object({
  userId: z.uuid(),
  status: z.enum(["active", "suspended"]),
});

const moderateHotspotSchema = z.object({
  dropOffId: z.uuid(),
  approve: z.boolean(),
});

export async function adminListDropOffPoints(filter?: {
  pinCategory?: DropOffRow["pin_category"];
  isActive?: boolean;
}): Promise<ActionResult<DropOffRow[]>> {
  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  let query = auth.supabase
    .from("drop_off_points")
    .select("*")
    .order("created_at", { ascending: false });

  if (filter?.pinCategory) query = query.eq("pin_category", filter.pinCategory);
  if (typeof filter?.isActive === "boolean") query = query.eq("is_active", filter.isActive);

  const { data, error } = await query;
  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function adminCreateDropOffPoint(
  input: z.input<typeof adminCreatePinSchema>,
): Promise<ActionResult<DropOffRow>> {
  const parsed = adminCreatePinSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const acceptedWaste =
    parsed.data.pinCategory === "smart_dropbox" || parsed.data.pinCategory === "mitra_kafe"
      ? "pet_only"
      : parsed.data.acceptedWaste;

  const { data, error } = await auth.supabase
    .from("drop_off_points")
    .insert({
      name: parsed.data.name,
      address: parsed.data.address ?? null,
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
      is_active: parsed.data.isActive,
    })
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal menambahkan titik drop-off.");
  return ok(data);
}

export async function adminUpdateDropOffPoint(
  input: z.input<typeof adminUpdatePinSchema>,
): Promise<ActionResult<DropOffRow>> {
  const parsed = adminUpdatePinSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const updates: Database["public"]["Tables"]["drop_off_points"]["Update"] = {};
  if (parsed.data.name !== undefined) updates.name = parsed.data.name;
  if (parsed.data.address !== undefined) updates.address = parsed.data.address;
  if (parsed.data.acceptedWaste !== undefined) updates.accepted_waste = parsed.data.acceptedWaste;
  if (parsed.data.openDays !== undefined) {
    updates.open_days = Array.from(new Set(parsed.data.openDays)).sort();
  }
  if (parsed.data.openTime !== undefined) updates.open_time = parsed.data.openTime;
  if (parsed.data.closeTime !== undefined) updates.close_time = parsed.data.closeTime;
  if (parsed.data.wilayahDiy !== undefined) updates.wilayah_diy = parsed.data.wilayahDiy;
  if (parsed.data.klasterLari !== undefined) updates.klaster_lari = parsed.data.klasterLari;
  if (parsed.data.operationalNotes !== undefined) {
    updates.operational_notes = parsed.data.operationalNotes;
  }
  if (parsed.data.contactPhone !== undefined) updates.contact_phone = parsed.data.contactPhone;
  if (parsed.data.linerFillPercent !== undefined) {
    updates.liner_fill_percent = parsed.data.linerFillPercent;
  }
  if (parsed.data.isActive !== undefined) updates.is_active = parsed.data.isActive;

  const { data, error } = await auth.supabase
    .from("drop_off_points")
    .update(updates)
    .eq("id", parsed.data.id)
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal memperbarui titik drop-off.");
  return ok(data);
}

export async function adminDeleteDropOffPoint(
  id: string,
): Promise<ActionResult<{ deleted: boolean }>> {
  const idCheck = z.uuid("ID titik tidak valid").safeParse(id);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const { error } = await auth.supabase
    .from("drop_off_points")
    .delete()
    .eq("id", idCheck.data);

  if (error) return fail(error.message);
  return ok({ deleted: true });
}

export async function adminModerateHotspot(
  input: z.input<typeof moderateHotspotSchema>,
): Promise<ActionResult<{ dropOffId: string; status: "approved" | "rejected" }>> {
  const parsed = moderateHotspotSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  if (parsed.data.approve) {
    const { error } = await auth.supabase
      .from("drop_off_points")
      .update({ is_active: true })
      .eq("id", parsed.data.dropOffId)
      .eq("pin_category", "wild_hotspot");

    if (error) return fail(error.message);
    return ok({ dropOffId: parsed.data.dropOffId, status: "approved" });
  }

  const { error } = await auth.supabase
    .from("drop_off_points")
    .delete()
    .eq("id", parsed.data.dropOffId)
    .eq("pin_category", "wild_hotspot");

  if (error) return fail(error.message);
  return ok({ dropOffId: parsed.data.dropOffId, status: "rejected" });
}

export async function adminListPendingAccounts(): Promise<ActionResult<UserRow[]>> {
  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase
    .from("users")
    .select("*")
    .eq("account_status", "pending")
    .in("role", ["operator", "partner"])
    .order("created_at", { ascending: true });

  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function adminReviewAccount(
  input: z.input<typeof reviewAccountSchema>,
): Promise<ActionResult<UserRow>> {
  const parsed = reviewAccountSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase
    .from("users")
    .update({ account_status: parsed.data.status })
    .eq("id", parsed.data.userId)
    .select("*")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal memperbarui status akun.");
  return ok(data);
}

export async function adminGetMonthlyAuditTop15(periodMonth?: string): Promise<
  ActionResult<
    Array<{
      audit: AuditRow;
      user: Pick<UserRow, "id" | "full_name" | "email" | "has_vest" | "monthly_points"> | null;
      sessions: Array<
        SessionRow & {
          grams_per_km: number | null;
          avg_pace_min_per_km: number | null;
        }
      >;
    }>
  >
> {
  const targetPeriod = periodMonth ?? getWibDateParts().periodMonth;
  if (!/^\d{4}-\d{2}$/.test(targetPeriod)) {
    return fail("Format periodMonth harus YYYY-MM.");
  }

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const { data: audits, error: auditErr } = await auth.supabase
    .from("monthly_winner_audits")
    .select("*")
    .eq("period_month", targetPeriod)
    .order("final_rank", { ascending: true })
    .limit(15);

  if (auditErr) return fail(auditErr.message);

  const userIds = (audits ?? []).map((a) => a.user_id);
  if (userIds.length === 0) return ok([]);

  const [y, m] = targetPeriod.split("-").map(Number);
  const start = `${targetPeriod}-01T00:00:00+07:00`;
  const nextY = m === 12 ? y + 1 : y;
  const nextM = String(m === 12 ? 1 : m + 1).padStart(2, "0");
  const end = `${nextY}-${nextM}-01T00:00:00+07:00`;

  const [{ data: users }, { data: sessions }] = await Promise.all([
    auth.supabase
      .from("users")
      .select("id, full_name, email, has_vest, monthly_points")
      .in("id", userIds),
    auth.supabase
      .from("plogging_sessions")
      .select("*")
      .in("user_id", userIds)
      .gte("created_at", start)
      .lt("created_at", end)
      .order("created_at", { ascending: false }),
  ]);

  const userMap = new Map((users ?? []).map((u) => [u.id, u]));
  const sessionMap = new Map<string, SessionRow[]>();
  for (const s of sessions ?? []) {
    const arr = sessionMap.get(s.user_id) ?? [];
    arr.push(s);
    sessionMap.set(s.user_id, arr);
  }

  return ok(
    (audits ?? []).map((audit) => ({
      audit,
      user: userMap.get(audit.user_id) ?? null,
      sessions: (sessionMap.get(audit.user_id) ?? []).map((s) => {
        const dist = Number(s.distance_km);
        const weight = Number(s.estimated_weight_kg);
        return {
          ...s,
          grams_per_km: dist > 0 ? Math.round((weight * 1000) / dist) : null,
          avg_pace_min_per_km:
            dist > 0 ? Number((s.duration_sec / 60 / dist).toFixed(2)) : null,
        };
      }),
    })),
  );
}

export async function adminApproveMonthlyTop10(
  periodMonth: string,
): Promise<ActionResult<{ period_month: string; approved_count: number }>> {
  if (!/^\d{4}-\d{2}$/.test(periodMonth)) {
    return fail("Format periodMonth harus YYYY-MM.");
  }

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase.rpc("approve_monthly_top_10", {
    p_period_month: periodMonth,
  });

  if (error) return fail(error.message);
  return ok(data as { period_month: string; approved_count: number });
}

export async function adminDisqualifySession(
  sessionId: string,
): Promise<ActionResult<{ id: string; verification_status: string }>> {
  const idCheck = z.uuid("ID sesi tidak valid").safeParse(sessionId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase.rpc("disqualify_plogging_session", {
    p_session_id: idCheck.data,
  });

  if (error) return fail(error.message);
  return ok(data as { id: string; verification_status: string });
}

export async function adminDisqualifyAuditEntry(
  auditId: string,
): Promise<ActionResult<{ id: string; audit_status: "disqualified" }>> {
  const idCheck = z.uuid("ID audit tidak valid").safeParse(auditId);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase
    .from("monthly_winner_audits")
    .update({ audit_status: "disqualified", reward_id: null })
    .eq("id", idCheck.data)
    .select("id")
    .single();

  if (error || !data) return fail(error?.message ?? "Gagal mendiskualifikasi entri audit.");
  return ok({ id: data.id, audit_status: "disqualified" });
}

export async function adminGetCityWasteHeatmap(filter?: {
  periodMonth?: string;
  wilayahDiy?: string;
}): Promise<
  ActionResult<{
    collectionPoints: Array<{
      id: string;
      name: string;
      pin_category: string;
      wilayah_diy: string | null;
      klaster_lari: string | null;
      latitude: number;
      longitude: number;
      session_count: number;
      total_weight_kg: number;
      total_co2_kg: number;
      liner_fill_percent: number | null;
    }>;
    wildHotspots: Array<
      Pick<
        DropOffRow,
        "id" | "name" | "wilayah_diy" | "klaster_lari" | "latitude" | "longitude" | "clear_count" | "is_active" | "operational_notes"
      >
    >;
  }>
> {
  if (filter?.periodMonth && !/^\d{4}-\d{2}$/.test(filter.periodMonth)) {
    return fail("Format periodMonth harus YYYY-MM.");
  }

  const auth = await requireActiveUser(["admin"]);
  if (auth.error) return fail(auth.error);

  let pinQuery = auth.supabase.from("drop_off_points").select("*");
  if (filter?.wilayahDiy) pinQuery = pinQuery.eq("wilayah_diy", filter.wilayahDiy);

  let sessionQuery = auth.supabase
    .from("plogging_sessions")
    .select("drop_off_id, estimated_weight_kg, co2_reduced_kg")
    .eq("verification_status", "valid");

  if (filter?.periodMonth) {
    const [y, m] = filter.periodMonth.split("-").map(Number);
    const start = `${filter.periodMonth}-01T00:00:00+07:00`;
    const nextY = m === 12 ? y + 1 : y;
    const nextM = String(m === 12 ? 1 : m + 1).padStart(2, "0");
    const end = `${nextY}-${nextM}-01T00:00:00+07:00`;
    sessionQuery = sessionQuery.gte("created_at", start).lt("created_at", end);
  }

  const [{ data: pins, error: pinErr }, { data: sessions, error: sessErr }] =
    await Promise.all([pinQuery, sessionQuery]);

  if (pinErr) return fail(pinErr.message);
  if (sessErr) return fail(sessErr.message);

  const statsMap = new Map<string, { count: number; weight: number; co2: number }>();
  for (const s of sessions ?? []) {
    const cur = statsMap.get(s.drop_off_id) ?? { count: 0, weight: 0, co2: 0 };
    cur.count += 1;
    cur.weight += Number(s.estimated_weight_kg);
    cur.co2 += Number(s.co2_reduced_kg);
    statsMap.set(s.drop_off_id, cur);
  }

  const collectionPoints = (pins ?? [])
    .filter((p) => p.pin_category !== "wild_hotspot")
    .map((p) => {
      const st = statsMap.get(p.id) ?? { count: 0, weight: 0, co2: 0 };
      return {
        id: p.id,
        name: p.name,
        pin_category: p.pin_category,
        wilayah_diy: p.wilayah_diy,
        klaster_lari: p.klaster_lari,
        latitude: p.latitude,
        longitude: p.longitude,
        session_count: st.count,
        total_weight_kg: Number(st.weight.toFixed(2)),
        total_co2_kg: Number(st.co2.toFixed(2)),
        liner_fill_percent: p.liner_fill_percent,
      };
    });

  const wildHotspots = (pins ?? [])
    .filter((p) => p.pin_category === "wild_hotspot")
    .map((p) => ({
      id: p.id,
      name: p.name,
      wilayah_diy: p.wilayah_diy,
      klaster_lari: p.klaster_lari,
      latitude: p.latitude,
      longitude: p.longitude,
      clear_count: p.clear_count,
      is_active: p.is_active,
      operational_notes: p.operational_notes,
    }));

  return ok({ collectionPoints, wildHotspots });
}
