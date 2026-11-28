"use server";

import { z } from "zod";
import { fail, firstZodError, ok, requireActiveUser, type ActionResult } from "./_shared";

const claimVestSchema = z.object({
  serialCode: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9-]{4,10}$/, "Format kode seri vest tidak valid (contoh: JG-8842)"),
});

export async function claimVestSerial(
  input: z.input<typeof claimVestSchema>,
): Promise<ActionResult<{ serial_code: string; has_vest: boolean; claimed_at: string }>> {
  const parsed = claimVestSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const auth = await requireActiveUser(["plogger"]);
  if (auth.error) return fail(auth.error);

  const { data, error } = await auth.supabase.rpc("claim_vest_serial", {
    p_serial_code: parsed.data.serialCode,
  });

  if (error) return fail(error.message);
  return ok(data as { serial_code: string; has_vest: boolean; claimed_at: string });
}

export async function getMyVestStatus(): Promise<
  ActionResult<{ hasVest: boolean; serialCode: string | null; claimedAt: string | null }>
> {
  const auth = await requireActiveUser(["plogger", "admin"]);
  if (auth.error || !auth.user || !auth.profile) {
    return fail(auth.error ?? "Tidak terautentikasi.");
  }

  const { data } = await auth.supabase
    .from("vest_serials")
    .select("serial_code, claimed_at")
    .eq("claimed_by_user_id", auth.user.id)
    .maybeSingle();

  return ok({
    hasVest: auth.profile.has_vest,
    serialCode: data?.serial_code ?? null,
    claimedAt: data?.claimed_at ?? null,
  });
}
