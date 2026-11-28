import { getWibDateParts } from "@/lib/geo";

export type WasteCategory = "pet_plastic" | "mixed_residue";
export type WasteSize = "small" | "medium" | "full" | "iot_exact";

export const WASTE_SIZE_WEIGHT_KG: Record<Exclude<WasteSize, "iot_exact">, number> = {
  small: 0.3,
  medium: 0.7,
  full: 1.5,
};

export const MAX_KG_PER_KM = 0.5; // GPS Pedometer Lock: <= 500 g/km
export const POINTS_PER_KG: Record<WasteCategory, number> = {
  pet_plastic: 500,
  mixed_residue: 200,
};
export const CO2_KG_PER_KG: Record<WasteCategory, number> = {
  pet_plastic: 1.5,
  mixed_residue: 0.5,
};

export interface SessionImpactInput {
  distanceKm: number;
  weightKg: number;
  wasteCategory: WasteCategory;
  hasVest: boolean;
  passedHotspot: boolean;
}

export interface SessionImpactResult {
  eligibleWeightKg: number;
  pointsEarned: number;
  co2ReducedKg: number;
  vestMultiplier: number;
  hotspotMultiplier: number;
  pedometerCapped: boolean;
  isDonationOnly: boolean;
}

export function calculateSessionImpact(
  params: SessionImpactInput,
): SessionImpactResult {
  const { distanceKm, weightKg, wasteCategory, hasVest, passedHotspot } = params;

  const safeDistance = Math.max(0, distanceKm);
  const safeWeight = Math.max(0, weightKg);
  const isDonationOnly = safeDistance <= 0;

  const maxAllowedByDistance = safeDistance * MAX_KG_PER_KM;
  const eligibleWeightKg = isDonationOnly
    ? 0
    : Number(Math.min(safeWeight, maxAllowedByDistance).toFixed(3));
  const pedometerCapped = isDonationOnly || safeWeight > maxAllowedByDistance;

  const baseRatePerKg = POINTS_PER_KG[wasteCategory];
  const vestMultiplier = hasVest ? 1.1 : 1.0;
  const hotspotMultiplier = passedHotspot ? 1.5 : 1.0;

  const pointsEarned = Math.round(
    eligibleWeightKg * baseRatePerKg * vestMultiplier * hotspotMultiplier,
  );

  // CO2e reduction always credits actual physical waste deposited
  const co2ReducedKg = Number((safeWeight * CO2_KG_PER_KG[wasteCategory]).toFixed(2));

  return {
    eligibleWeightKg,
    pointsEarned,
    co2ReducedKg,
    vestMultiplier,
    hotspotMultiplier,
    pedometerCapped,
    isDonationOnly,
  };
}

export function getNextMonthlyResetCountdown(now: Date = new Date()) {
  const { year, month, periodMonth } = getWibDateParts(now);
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  const nextMonthStr = String(nextMonth).padStart(2, "0");

  // 1st of next month at 00:00:00 WIB (+07:00)
  const resetAt = new Date(`${nextYear}-${nextMonthStr}-01T00:00:00+07:00`);
  const remainingMs = Math.max(0, resetAt.getTime() - now.getTime());
  const totalSeconds = Math.floor(remainingMs / 1000);

  return {
    currentPeriodMonth: periodMonth,
    resetAtIso: resetAt.toISOString(),
    remainingMs,
    days: Math.floor(totalSeconds / 86400),
    hours: Math.floor((totalSeconds % 86400) / 3600),
    minutes: Math.floor((totalSeconds % 3600) / 60),
    seconds: totalSeconds % 60,
  };
}
