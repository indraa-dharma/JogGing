import { NextResponse } from "next/server";
import { z } from "zod";
import {
  buildAssistantFallbackReply,
  buildAssistantSystemPrompt,
  type AssistantUserContext,
} from "@/lib/assistant";
import { distanceKm, isDropOffOpenNow } from "@/lib/geo";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  message: z.string().trim().min(1, "Pertanyaan wajib diisi").max(600),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().trim().min(1).max(1200),
      }),
    )
    .max(6)
    .optional(),
  userLat: z.number().min(-90).max(90).optional(),
  userLng: z.number().min(-180).max(180).optional(),
});

const GEMINI_MODEL = "gemini-3.5-flash-lite";

async function callGemini(
  apiKey: string,
  systemPrompt: string,
  history: Array<{ role: "user" | "assistant"; content: string }>,
  userMessage: string,
): Promise<string | null> {
  const contents = [
    ...history.map((item) => ({
      role: item.role === "assistant" ? "model" : "user",
      parts: [{ text: item.content }],
    })),
    { role: "user", parts: [{ text: userMessage }] },
  ];

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents,
          generationConfig: {
            temperature: 0.4,
            maxOutputTokens: 550,
          },
        }),
      },
    );

    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
    return text || null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return NextResponse.json({ error: "Autentikasi diperlukan." }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Input tidak valid." },
      { status: 400 },
    );
  }

  const { data: profile } = await supabase
    .from("users")
    .select("*")
    .eq("id", user.id)
    .single();

  if (!profile || profile.account_status !== "active") {
    return NextResponse.json({ error: "Akun tidak aktif." }, { status: 403 });
  }

  const now = new Date();
  const [rankRes, sessionsRes, badgesRes, dropOffsRes, eventsRes] = await Promise.all([
    supabase.rpc("get_my_leaderboard_rank"),
    supabase
      .from("plogging_sessions")
      .select(
        "created_at, distance_km, estimated_weight_kg, co2_reduced_kg, points_earned, waste_category, submission_channel",
      )
      .eq("user_id", user.id)
      .eq("verification_status", "valid")
      .order("created_at", { ascending: false })
      .limit(5),
    supabase.from("user_badges").select("badge_code").eq("user_id", user.id),
    supabase.from("drop_off_points").select("*").eq("is_active", true),
    supabase
      .from("events")
      .select("title, event_type, district_area, meeting_point, start_time")
      .gte("end_time", now.toISOString())
      .order("start_time", { ascending: true })
      .limit(5),
  ]);

  const hasCoords =
    typeof parsed.data.userLat === "number" &&
    typeof parsed.data.userLng === "number";

  const dropOffPoints = (dropOffsRes.data ?? [])
    .filter((d) => !d.expires_at || new Date(d.expires_at).getTime() > now.getTime())
    .map((d) => ({
      id: d.id,
      name: d.name,
      pin_category: d.pin_category,
      wilayah_diy: d.wilayah_diy,
      klaster_lari: d.klaster_lari,
      accepted_waste: d.accepted_waste,
      open_time: d.open_time,
      close_time: d.close_time,
      is_open_now: isDropOffOpenNow(d, now),
      distance_km: hasCoords
        ? Number(
            distanceKm(
              [parsed.data.userLng!, parsed.data.userLat!],
              [d.longitude, d.latitude],
            ).toFixed(2),
          )
        : null,
    }))
    .sort((a, b) => {
      if (a.distance_km !== null && b.distance_km !== null) {
        return a.distance_km - b.distance_km;
      }
      return Number(b.is_open_now) - Number(a.is_open_now);
    });

  const rankRow = rankRes.data?.[0] ?? null;

  const context: AssistantUserContext = {
    fullName: profile.full_name,
    hasVest: profile.has_vest,
    monthlyPoints: profile.monthly_points,
    lifetimeWeightKg: Number(profile.lifetime_weight_kg),
    lifetimeDistanceKm: Number(profile.lifetime_distance_km),
    lifetimeCo2Kg: Number(profile.lifetime_co2_kg),
    rank: rankRow?.rank ?? null,
    pointsToTop10: rankRow?.points_to_top_10 ?? null,
    badges: (badgesRes.data ?? []).map((b) => b.badge_code),
    recentSessions: (sessionsRes.data ?? []).map((s) => ({
      created_at: s.created_at,
      distance_km: Number(s.distance_km),
      estimated_weight_kg: Number(s.estimated_weight_kg),
      co2_reduced_kg: Number(s.co2_reduced_kg),
      points_earned: s.points_earned,
      waste_category: s.waste_category,
      submission_channel: s.submission_channel,
    })),
    dropOffPoints,
    upcomingEvents: eventsRes.data ?? [],
  };

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    const systemPrompt = buildAssistantSystemPrompt(context);
    const geminiReply = await callGemini(
      apiKey,
      systemPrompt,
      parsed.data.history ?? [],
      parsed.data.message,
    );
    if (geminiReply) {
      return NextResponse.json({ reply: geminiReply, source: "gemini" });
    }
  }

  return NextResponse.json({
    reply: buildAssistantFallbackReply(parsed.data.message, context),
    source: "fallback",
  });
}
