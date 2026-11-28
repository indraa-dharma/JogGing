"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { formatNumberId, formatWibDateTime } from "@/lib/formatters";

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch("/images/logo-jogging.png");
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export interface EventLpjPayload {
  eventTitle: string;
  districtArea: string;
  meetingPoint: string;
  startTime: string;
  endTime: string;
  totalRegistered: number;
  totalCheckedIn: number;
  totalValidSessions: number;
  totalDistanceKm: number;
  totalWeightKg: number;
  petWeightKg: number;
  mixedWeightKg: number;
  totalCo2ReducedKg: number;
  totalPointsAwarded: number;
}

export async function exportEventLpjPdf(data: EventLpjPayload) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const logo = await loadLogoDataUrl();

  if (logo) {
    doc.addImage(logo, "PNG", 14, 12, 16, 16);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text("Laporan Pertanggungjawaban (LPJ) Event Plogging", logo ? 34 : 14, 19);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text("JogGing (Jogja Plogging) • Daerah Istimewa Yogyakarta", logo ? 34 : 14, 25);

  doc.setDrawColor(16, 185, 129);
  doc.setLineWidth(0.7);
  doc.line(14, 32, 196, 32);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(data.eventTitle, 14, 41);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Wilayah DIY: ${data.districtArea}`, 14, 48);
  doc.text(`Titik Kumpul: ${data.meetingPoint}`, 14, 53);
  doc.text(
    `Jadwal: ${formatWibDateTime(data.startTime)} s/d ${formatWibDateTime(data.endTime)}`,
    14,
    58,
  );

  autoTable(doc, {
    startY: 66,
    head: [["Indikator Dampak Acara", "Capaian Terverifikasi"]],
    body: [
      ["Total Peserta Terdaftar", `${formatNumberId(data.totalRegistered)} orang`],
      ["Total Peserta Check-In / Hadir", `${formatNumberId(data.totalCheckedIn)} orang`],
      ["Total Sesi Setoran Valid", `${formatNumberId(data.totalValidSessions)} sesi`],
      ["Total Jarak Kolektif GPS", `${formatNumberId(data.totalDistanceKm, 2)} km`],
      ["Total Sampah Terkumpul", `${formatNumberId(data.totalWeightKg, 2)} kg`],
      ["Rincian Botol Plastik PET", `${formatNumberId(data.petWeightKg, 2)} kg`],
      ["Rincian Sampah Campuran / Residu", `${formatNumberId(data.mixedWeightKg, 2)} kg`],
      ["Total Reduksi Emisi Karbon", `${formatNumberId(data.totalCo2ReducedKg, 2)} kg CO2e`],
      ["Total EcoPoints Diterbitkan", `${formatNumberId(data.totalPointsAwarded)} poin`],
    ],
    theme: "grid",
    headStyles: { fillColor: [16, 185, 129], textColor: 255, fontStyle: "bold" },
    styles: { fontSize: 10, cellPadding: 3.5 },
  });

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dicetak otomatis melalui Portal Komunitas/EO JogGing pada ${formatWibDateTime(new Date())}`,
    14,
    284,
  );

  const safeSlug = data.eventTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 40);
  doc.save(`LPJ-JogGing-${safeSlug}.pdf`);
}

export interface PartnerEsgPayload {
  partnerName: string;
  periodMonth: string | "all";
  totalSessions: number;
  totalWeightKg: number;
  petWeightKg: number;
  mixedWeightKg: number;
  totalCo2ReducedKg: number;
  totalDistanceKm: number;
  perDropOffBreakdown: Array<{
    name: string;
    sessions: number;
    weight_kg: number;
    co2_kg: number;
  }>;
}

export async function exportPartnerEsgPdf(data: PartnerEsgPayload) {
  const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
  const logo = await loadLogoDataUrl();

  if (logo) {
    doc.addImage(logo, "PNG", 14, 12, 16, 16);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(15, 23, 42);
  doc.text("Laporan Dampak ESG & Reduksi Karbon", logo ? 34 : 14, 19);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139);
  doc.text("JogGing (Jogja Plogging) • Sertifikat Dampak Sirkular DIY", logo ? 34 : 14, 25);

  doc.setDrawColor(14, 165, 233);
  doc.setLineWidth(0.7);
  doc.line(14, 32, 196, 32);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(`Mitra / Sponsor: ${data.partnerName}`, 14, 41);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Periode Pelaporan: ${data.periodMonth === "all" ? "Seluruh Periode Aktif" : data.periodMonth}`,
    14,
    48,
  );
  doc.text("Metodologi Konversi: PET 1,5 kg CO2e/kg | Campuran 0,5 kg CO2e/kg", 14, 53);

  autoTable(doc, {
    startY: 60,
    head: [["Metrik ESG Terverifikasi", "Nilai"]],
    body: [
      ["Total Sesi Setoran Valid", `${formatNumberId(data.totalSessions)} sesi`],
      ["Total Sampah Terkelola", `${formatNumberId(data.totalWeightKg, 2)} kg`],
      ["Botol Plastik PET Bersih (rPET)", `${formatNumberId(data.petWeightKg, 2)} kg`],
      ["Sampah Campuran / Residu", `${formatNumberId(data.mixedWeightKg, 2)} kg`],
      ["Total Reduksi Emisi Karbon", `${formatNumberId(data.totalCo2ReducedKg, 2)} kg CO2e`],
      ["Total Jarak Lari Terafiliasi", `${formatNumberId(data.totalDistanceKm, 2)} km`],
    ],
    theme: "grid",
    headStyles: { fillColor: [14, 165, 233], textColor: 255, fontStyle: "bold" },
    styles: { fontSize: 10, cellPadding: 3.2 },
  });

  if (data.perDropOffBreakdown.length > 0) {
    const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 130;
    autoTable(doc, {
      startY: finalY + 10,
      head: [["Nama Titik Mitra / Sponsor", "Sesi Valid", "Sampah (kg)", "Reduksi CO2e (kg)"]],
      body: data.perDropOffBreakdown.map((row) => [
        row.name,
        String(row.sessions),
        formatNumberId(row.weight_kg, 2),
        formatNumberId(row.co2_kg, 2),
      ]),
      theme: "striped",
      headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: "bold" },
      styles: { fontSize: 9.5, cellPadding: 3 },
    });
  }

  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Dokumen ESG siap audit dihasilkan oleh sistem JogGing pada ${formatWibDateTime(new Date())}`,
    14,
    284,
  );

  doc.save(`ESG-Report-JogGing-${data.periodMonth}.pdf`);
}
