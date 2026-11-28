import { NextResponse } from "next/server";
import { exchangeOAuthCode } from "@/actions/auth";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const nextPath = searchParams.get("next") ?? undefined;

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=missing_code`);
  }

  const res = await exchangeOAuthCode(code, nextPath);
  if (res.error || !res.data) {
    const errParam = encodeURIComponent(res.error ?? "Gagal memverifikasi Google OAuth.");
    return NextResponse.redirect(`${origin}/login?error=${errParam}`);
  }

  return NextResponse.redirect(`${origin}${res.data.redirectPath}`);
}
