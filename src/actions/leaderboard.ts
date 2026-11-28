"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getNextMonthlyResetCountdown } from "@/lib/calculators";
import { getWibDateParts } from "@/lib/geo";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

type LeaderboardRow = Database["public"]["Functions"]["get_monthly_leaderboard"]["Returns"][number];
type MyRankRow = Database["public"]["Functions"]["get_my_leaderboard_rank"]["Returns"][number];
type MyRewardRow = Database["public"]["Functions"]["get_my_rewards"]["Returns"][number];
type BadgeRow = Database["public"]["Tables"]["user_badges"]["Row"];

export type PublicRewardShowcase = Pick<
  Database["public"]["Tables"]["rewards"]["Row"],
  "id" | "period_month" | "partner_id" | "rank_tier" | "reward_type" | "reward_title" | "created_at"
>;

const periodSchema = z.string().regex(/^\d{4}-\d{2}$/, "Format bulan harus YYYY-MM");

const shippingSchema = z.object({
  auditId: z.uuid("ID audit hadiah tidak valid"),
  shippingInfo: z.string().trim().min(5, "Alamat/info pengambilan minimal 5 karakter").max(500),
});

export async function getMonthlyLeaderboard(
  limit = 50,
): Promise<ActionResult<LeaderboardRow[]>> {
  const safeLimit = Math.min(Math.max(1, Math.trunc(limit)), 100);
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("get_monthly_leaderboard", {
    p_limit: safeLimit,
  });

  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function getMyLeaderboardRank(): Promise<ActionResult<MyRankRow | null>> {
  const auth = await requireActiveUser(["plogger", "admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase.rpc("get_my_leaderboard_rank");
  if (error) return fail(error.message);
  return ok(data?.[0] ?? null);
}

export async function getResetCountdown() {
  return ok(getNextMonthlyResetCountdown());
}

export async function getMonthlyRewardsShowcase(
  periodMonth?: string,
): Promise<ActionResult<PublicRewardShowcase[]>> {
  const targetPeriod = periodMonth ?? getWibDateParts().periodMonth;
  const parsed = periodSchema.safeParse(targetPeriod);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const supabase = await createClient();
  // Select only public columns (voucher_code is revoked at DB level for security)
  const { data, error } = await supabase
    .from("rewards")
    .select("id, period_month, partner_id, rank_tier, reward_type, reward_title, created_at")
    .eq("period_month", parsed.data)
    .order("rank_tier", { ascending: true });

  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function getMyRewards(): Promise<ActionResult<MyRewardRow[]>> {
  const auth = await requireActiveUser(["plogger", "admin"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase.rpc("get_my_rewards");
  if (error) return fail(error.message);
  return ok(data ?? []);
}

export async function updateMyRewardShipping(
  input: z.input<typeof shippingSchema>,
): Promise<ActionResult<{ id: string; shipping_info: string }>> {
  const parsed = shippingSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase.rpc("update_my_reward_shipping", {
    p_audit_id: parsed.data.auditId,
    p_shipping_info: parsed.data.shippingInfo,
  });

  if (error) return fail(error.message);
  return ok(data as { id: string; shipping_info: string });
}

export async function getMyBadges(): Promise<ActionResult<BadgeRow[]>> {
  const auth = await requireActiveUser(["plogger", "admin"]);
  if (auth.error || !auth.user) return fail(auth.error ?? "Tidak terautentikasi.");

  const { data, error } = await auth.supabase
    .from("user_badges")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("unlocked_at", { ascending: false });

  if (error) return fail(error.message);
  return ok(data ?? []);
}
