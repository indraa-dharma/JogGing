export interface AssistantSessionSummary {
  created_at: string;
  distance_km: number;
  estimated_weight_kg: number;
  co2_reduced_kg: number;
  points_earned: number;
  waste_category: string;
  submission_channel: string;
  drop_off_name?: string;
}

export interface AssistantDropOffSummary {
  id: string;
  name: string;
  pin_category: string;
  wilayah_diy: string | null;
  klaster_lari: string | null;
  accepted_waste: string;
  open_time: string;
  close_time: string;
  is_open_now: boolean;
  distance_km: number | null;
}

export interface AssistantEventSummary {
  title: string;
  event_type: string;
  district_area: string;
  meeting_point: string;
  start_time: string;
}

export interface AssistantUserContext {
  fullName: string;
  hasVest: boolean;
  monthlyPoints: number;
  lifetimeWeightKg: number;
  lifetimeDistanceKm: number;
  lifetimeCo2Kg: number;
  rank: number | null;
  pointsToTop10: number | null;
  badges: string[];
  recentSessions: AssistantSessionSummary[];
  dropOffPoints: AssistantDropOffSummary[];
  upcomingEvents: AssistantEventSummary[];
}

export function buildAssistantSystemPrompt(ctx: AssistantUserContext): string {
  const openSpots = ctx.dropOffPoints.filter((d) => d.is_open_now && d.pin_category !== "wild_hotspot");
  const hotspots = ctx.dropOffPoints.filter((d) => d.pin_category === "wild_hotspot");

  const spotLines = openSpots
    .slice(0, 12)
    .map(
      (d) =>
        `- ${d.name} [${d.pin_category}, ${d.accepted_waste}, ${d.wilayah_diy ?? "DIY"}, buka ${d.open_time.slice(0, 5)}-${d.close_time.slice(0, 5)} WIB${d.distance_km !== null ? `, jarak ${d.distance_km} km` : ""}]`,
    )
    .join("\n");

  const hotspotLines = hotspots
    .slice(0, 5)
    .map(
      (h) =>
        `- ${h.name} [${h.wilayah_diy ?? "DIY"}${h.distance_km !== null ? `, jarak ${h.distance_km} km` : ""}]`,
    )
    .join("\n");

  const sessionLines =
    ctx.recentSessions.length > 0
      ? ctx.recentSessions
          .map(
            (s) =>
              `- ${s.created_at.slice(0, 10)}: ${s.distance_km} km, ${s.estimated_weight_kg} kg (${s.waste_category}), +${s.points_earned} poin, ${s.co2_reduced_kg} kg CO2e (${s.submission_channel})`,
          )
          .join("\n")
      : "- Belum ada sesi plogging tercatat.";

  const eventLines =
    ctx.upcomingEvents.length > 0
      ? ctx.upcomingEvents
          .map(
            (e) =>
              `- ${e.title} (${e.event_type}, ${e.district_area}, kumpul: ${e.meeting_point}, mulai: ${e.start_time})`,
          )
          .join("\n")
      : "- Belum ada agenda mendatang.";

  return [
    "Kamu adalah Asisten AI JogGing (Jogja Plogging) di Daerah Istimewa Yogyakarta.",
    "Jawablah dalam bahasa Indonesia yang ringkas, jelas, ramah, dan tanpa emoji mentah.",
    "Hanya gunakan data faktual pada konteks di bawah ini; jangan mengarang lokasi, poin, atau jadwal.",
    "",
    "=== ATURAN BISNIS JOGGING ===",
    "- EcoPoints: PET plastik (pet_plastic) = 500 poin/kg; Sampah campuran (mixed_residue) = 200 poin/kg.",
    "- GPS Pedometer Lock: berat yang berhak poin maks 0,5 kg per km lari (500 g/km). Jarak 0 km tetap tercatat sebagai donasi dengan 0 poin.",
    "- Multiplier: Vest aktif = 1,1x (+10%); Melewati Pin Merah (wild_hotspot) <= 50 m = 1,5x.",
    "- Reduksi CO2e: PET = 1,5 kg CO2e/kg; Campuran = 0,5 kg CO2e/kg.",
    "- Kanal & SOP: Smart Drop-Box (24 jam, QR dinamis 30 detik) dan Mitra Kafe khusus menerima botol PET bersih/kering (pet_only). Bank Sampah/TPS3R menerima sesuai jam buka WIB; Depo Pemkot melayani residu/campuran.",
    "- Check-out wajib dalam radius <= 50 m dari titik tujuan.",
    "- Klasemen di-reset setiap tanggal 1 pukul 00:00 WIB; Top 15 masuk karantina audit admin sebelum Top 10 menerima hadiah di My Rewards.",
    "",
    "=== DATA PENGGUNA SAAT INI ===",
    `Nama: ${ctx.fullName}`,
    `Vest aktif (+10%): ${ctx.hasVest ? "Ya" : "Belum"}`,
    `EcoPoints bulan ini: ${ctx.monthlyPoints}`,
    `Peringkat DIY: ${ctx.rank ? `#${ctx.rank}` : "Belum masuk"} (selisih ke Top 10: ${ctx.pointsToTop10 ?? 0} poin)`,
    `Dampak permanen: ${ctx.lifetimeWeightKg} kg sampah, ${ctx.lifetimeDistanceKm} km lari, ${ctx.lifetimeCo2Kg} kg CO2e`,
    `Lencana: ${ctx.badges.length > 0 ? ctx.badges.join(", ") : "Belum ada"}`,
    "",
    "Sesi terakhir pengguna:",
    sessionLines,
    "",
    "=== TITIK DROP-OFF BUKA SEKARANG (WIB) ===",
    spotLines || "- Tidak ada titik yang sedang buka saat ini.",
    "",
    "=== PIN MERAH HOTSPOT AKTIF (BONUS 1,5x) ===",
    hotspotLines || "- Tidak ada hotspot aktif.",
    "",
    "=== AGENDA PLOGGING DIY MENDATANG ===",
    eventLines,
  ].join("\n");
}

export function buildAssistantFallbackReply(
  question: string,
  ctx: AssistantUserContext,
): string {
  const q = question.toLowerCase();

  if (q.includes("rekap") || q.includes("aktivitas") || q.includes("poin") || q.includes("profil") || q.includes("rank") || q.includes("peringkat")) {
    const recent =
      ctx.recentSessions.length > 0
        ? ctx.recentSessions
            .slice(0, 3)
            .map(
              (s) =>
                `- ${s.created_at.slice(0, 10)}: ${s.distance_km} km, ${s.estimated_weight_kg} kg, +${s.points_earned} poin`,
            )
            .join("\n")
        : "- Belum ada sesi plogging yang tercatat.";

    return [
      `**Rekap Aktivitas ${ctx.fullName}**`,
      `- EcoPoints bulan ini: **${ctx.monthlyPoints} poin** (Peringkat DIY: ${ctx.rank ? `#${ctx.rank}` : "belum masuk"}, selisih ke Top 10: **${ctx.pointsToTop10 ?? 0} poin**)`,
      `- Dampak permanen: **${ctx.lifetimeWeightKg} kg** sampah, **${ctx.lifetimeDistanceKm} km** lari, **${ctx.lifetimeCo2Kg} kg CO2e**`,
      `- Status Vest (+10%): ${ctx.hasVest ? "Aktif" : "Belum terhubung"}`,
      `- Lencana: ${ctx.badges.length > 0 ? ctx.badges.join(", ") : "Belum terbuka"}`,
      "",
      "**Sesi Terakhir:**",
      recent,
    ].join("\n");
  }

  if (q.includes("hotspot") || q.includes("merah")) {
    const hotspots = ctx.dropOffPoints.filter((d) => d.pin_category === "wild_hotspot").slice(0, 3);
    if (hotspots.length === 0) {
      return "Saat ini belum ada Pin Merah hotspot aktif di DIY. Anda bisa melaporkannya lewat menu Profil jika menemukan tumpukan sampah liar (hindari limbah B3 dan kaca).";
    }
    return [
      "**Hotspot Pin Merah Aktif (Bonus Poin 1,5x):**",
      ...hotspots.map(
        (h) =>
          `- **${h.name}** (${h.wilayah_diy ?? "DIY"}${h.distance_km !== null ? `, ${h.distance_km} km` : ""})`,
      ),
      "",
      "Lewati titik ini dalam radius <= 50 meter saat rute GPS aktif untuk mengaktifkan pengali 1,5x.",
    ].join("\n");
  }

  if (q.includes("event") || q.includes("agenda") || q.includes("open trip")) {
    if (ctx.upcomingEvents.length === 0) {
      return "Belum ada agenda atau Open Trip mendatang saat ini. Anda bisa membuat Open Trip mandiri melalui menu Komunitas.";
    }
    return [
      "**Agenda Plogging DIY Mendatang:**",
      ...ctx.upcomingEvents.slice(0, 4).map(
        (e) =>
          `- **${e.title}** (${e.district_area}) — kumpul di ${e.meeting_point}`,
      ),
    ].join("\n");
  }

  if (q.includes("aturan") || q.includes("pedometer") || q.includes("reward") || q.includes("hadiah") || q.includes("hitung")) {
    return [
      "**Ringkasan Aturan EcoPoints & Hadiah JogGing:**",
      "- **Tarif poin:** PET plastik `500 poin/kg`, sampah campuran `200 poin/kg`.",
      "- **GPS Pedometer Lock:** klaim poin maksimal `0,5 kg/km` lari (jarak `0 km` = donasi `0 poin`).",
      "- **Bonus:** Sustainable Vest `1,1x`, lintasan Pin Merah `1,5x`.",
      "- **Reset & Klaim Hadiah:** klasemen di-reset setiap tanggal 1 pukul `00:00 WIB`, Top 15 diaudit admin, lalu Top 10 menerima hadiah di **My Rewards**.",
    ].join("\n");
  }

  // Default: recommend currently open DIY drop-off points
  const openSpots = ctx.dropOffPoints
    .filter((d) => d.is_open_now && d.pin_category !== "wild_hotspot")
    .slice(0, 4);

  if (openSpots.length === 0) {
    return "Saat ini belum ada titik mitra yang buka di jam WIB ini, namun unit Smart Drop-Box 24 jam selalu siap menerima botol PET bersih.";
  }

  return [
    "**Rekomendasi Titik Drop-Off Buka Sekarang (WIB):**",
    ...openSpots.map(
      (d) =>
        `- **${d.name}** (${d.pin_category}, ${d.accepted_waste === "pet_only" ? "khusus PET bersih" : "PET & campuran"}${d.distance_km !== null ? `, ${d.distance_km} km` : ""})`,
    ),
    "",
    "Anda juga bisa menanyakan *rekap aktivitas*, *hotspot 1,5x*, *agenda event*, atau *aturan EcoPoints*.",
  ].join("\n");
}
