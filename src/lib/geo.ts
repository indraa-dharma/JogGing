import * as turf from "@turf/turf";

export type LngLat = [number, number]; // [longitude, latitude]
export type RadiusKm = 1 | 3 | 5;

export const CHECKOUT_RADIUS_METERS = 50;

export function distanceMeters(from: LngLat, to: LngLat): number {
  return turf.distance(turf.point(from), turf.point(to), { units: "meters" });
}

export function distanceKm(from: LngLat, to: LngLat): number {
  return turf.distance(turf.point(from), turf.point(to), { units: "kilometers" });
}

export function isWithinCheckOutRadius(
  userCoords: LngLat,
  dropOffCoords: LngLat,
): boolean {
  return distanceMeters(userCoords, dropOffCoords) <= CHECKOUT_RADIUS_METERS;
}

export function checkPassedHotspot(
  routeCoordinates: LngLat[],
  hotspotCoords: LngLat,
): boolean {
  if (routeCoordinates.length < 2) return false;
  const line = turf.lineString(routeCoordinates);
  const pt = turf.point(hotspotCoords);
  const dist = turf.pointToLineDistance(pt, line, { units: "meters" });
  return dist <= CHECKOUT_RADIUS_METERS;
}

const WEEKDAY_TO_ISO: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function getWibDateParts(now: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).formatToParts(now);

  const map: Record<string, string> = {};
  for (const p of parts) {
    if (p.type !== "literal") map[p.type] = p.value;
  }

  // Some ICU implementations emit "24" for midnight under hour12: false
  const hour = map.hour === "24" ? "00" : map.hour;

  return {
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
    isoDayOfWeek: WEEKDAY_TO_ISO[map.weekday] ?? 1,
    timeHHMMSS: `${hour}:${map.minute}:${map.second}`,
    periodMonth: `${map.year}-${map.month}`,
  };
}

function normalizeTime(timeStr: string): string {
  const parts = timeStr.trim().split(":");
  const hh = (parts[0] ?? "00").padStart(2, "0");
  const mm = (parts[1] ?? "00").padStart(2, "0");
  const ss = (parts[2] ?? "00").slice(0, 2).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export interface SchedulableDropOff {
  open_days: number[];
  open_time: string;
  close_time: string;
  is_active?: boolean;
  expires_at?: string | null;
}

export function isDropOffOpenNow(
  point: SchedulableDropOff,
  now: Date = new Date(),
): boolean {
  if (point.is_active === false) return false;
  if (point.expires_at && new Date(point.expires_at).getTime() <= now.getTime()) {
    return false;
  }

  const { isoDayOfWeek, timeHHMMSS } = getWibDateParts(now);
  if (!point.open_days.includes(isoDayOfWeek)) return false;

  const open = normalizeTime(point.open_time);
  const close = normalizeTime(point.close_time);
  return timeHHMMSS >= open && timeHHMMSS <= close;
}

export function filterPointsByRadius<
  T extends { latitude: number; longitude: number },
>(
  points: T[],
  userCoords: LngLat,
  radiusKm: RadiusKm | number,
): (T & { distance_m: number; distance_km: number })[] {
  const maxMeters = radiusKm * 1000;
  return points
    .map((point) => {
      const distM = distanceMeters(userCoords, [point.longitude, point.latitude]);
      return {
        ...point,
        distance_m: Math.round(distM),
        distance_km: Number((distM / 1000).toFixed(2)),
      };
    })
    .filter((p) => p.distance_m <= maxMeters)
    .sort((a, b) => a.distance_m - b.distance_m);
}
