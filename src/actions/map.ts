"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import {
  distanceMeters,
  filterPointsByRadius,
  isDropOffOpenNow,
  type LngLat,
} from "@/lib/geo";
import type { Database } from "@/types/database.types";
import { fail, firstZodError, ok, type ActionResult } from "./_shared";

type DropOffRow = Database["public"]["Tables"]["drop_off_points"]["Row"];

export type MapDropOffPin = DropOffRow & {
  is_open_now: boolean;
  distance_m: number | null;
  distance_km: number | null;
};

const getPinsSchema = z.object({
  userLat: z.number().min(-90).max(90).optional(),
  userLng: z.number().min(-180).max(180).optional(),
  radiusKm: z.union([z.literal(1), z.literal(3), z.literal(5)]).optional(),
  pinCategory: z
    .enum([
      "smart_dropbox",
      "bank_sampah",
      "mitra_kafe",
      "depo_pemkot",
      "event_temp",
      "wild_hotspot",
    ])
    .optional(),
  wilayahDiy: z.string().trim().max(50).optional(),
  onlyOpenNow: z.boolean().optional(),
});

export async function getActiveMapPins(
  input: z.input<typeof getPinsSchema> = {},
): Promise<ActionResult<MapDropOffPin[]>> {
  const parsed = getPinsSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const supabase = await createClient();
  let query = supabase
    .from("drop_off_points")
    .select("*")
    .eq("is_active", true)
    .order("pin_category", { ascending: true })
    .order("name", { ascending: true });

  if (parsed.data.pinCategory) {
    query = query.eq("pin_category", parsed.data.pinCategory);
  }
  if (parsed.data.wilayahDiy) {
    query = query.eq("wilayah_diy", parsed.data.wilayahDiy);
  }

  const { data, error } = await query;
  if (error) return fail(error.message);

  const now = new Date();
  const activeNonExpired = (data ?? []).filter(
    (pin) => !pin.expires_at || new Date(pin.expires_at).getTime() > now.getTime(),
  );

  const hasCoords =
    typeof parsed.data.userLat === "number" &&
    typeof parsed.data.userLng === "number";

  let enriched: MapDropOffPin[];

  if (hasCoords) {
    const userCoords: LngLat = [parsed.data.userLng!, parsed.data.userLat!];
    if (parsed.data.radiusKm) {
      enriched = filterPointsByRadius(
        activeNonExpired,
        userCoords,
        parsed.data.radiusKm,
      ).map((pin) => ({
        ...pin,
        is_open_now: isDropOffOpenNow(pin, now),
      }));
    } else {
      enriched = activeNonExpired
        .map((pin) => {
          const distM = distanceMeters(userCoords, [pin.longitude, pin.latitude]);
          return {
            ...pin,
            is_open_now: isDropOffOpenNow(pin, now),
            distance_m: Math.round(distM),
            distance_km: Number((distM / 1000).toFixed(2)),
          };
        })
        .sort((a, b) => (a.distance_m ?? 0) - (b.distance_m ?? 0));
    }
  } else {
    enriched = activeNonExpired.map((pin) => ({
      ...pin,
      is_open_now: isDropOffOpenNow(pin, now),
      distance_m: null,
      distance_km: null,
    }));
  }

  if (parsed.data.onlyOpenNow) {
    enriched = enriched.filter((pin) => pin.is_open_now);
  }

  return ok(enriched);
}

export async function getDropOffPointById(
  id: string,
): Promise<ActionResult<MapDropOffPin>> {
  const idCheck = z.uuid("ID titik tidak valid").safeParse(id);
  if (!idCheck.success) return fail(firstZodError(idCheck.error));

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("drop_off_points")
    .select("*")
    .eq("id", idCheck.data)
    .single();

  if (error || !data) return fail(error?.message ?? "Titik drop-off tidak ditemukan.");

  return ok({
    ...data,
    is_open_now: isDropOffOpenNow(data),
    distance_m: null,
    distance_km: null,
  });
}
