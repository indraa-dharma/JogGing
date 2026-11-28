"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { fail, firstZodError, ok, type ActionResult, type UserProfileRow } from "./_shared";

const loginSchema = z.object({
  email: z.email("Format email tidak valid").max(100),
  password: z.string().min(6, "Kata sandi minimal 6 karakter").max(128),
});

const registerSchema = z.object({
  fullName: z.string().trim().min(2, "Nama minimal 2 karakter").max(100),
  email: z.email("Format email tidak valid").max(100),
  password: z.string().min(8, "Kata sandi minimal 8 karakter").max(128),
  role: z.enum(["plogger", "operator", "partner"]),
});

const resetPasswordSchema = z.object({
  email: z.email("Format email tidak valid").max(100),
  redirectTo: z.string().url("URL redirect tidak valid").optional(),
});

const oauthSchema = z.object({
  redirectTo: z.string().url("URL callback tidak valid"),
  role: z.enum(["plogger", "operator", "partner"]).default("plogger"),
});

function sanitizeNextPath(nextPath?: string): string {
  if (!nextPath || !nextPath.startsWith("/") || nextPath.startsWith("//")) {
    return "/home";
  }
  return nextPath;
}

export async function loginWithPassword(
  input: z.input<typeof loginSchema>,
): Promise<ActionResult<{ userId: string; role: string; accountStatus: string }>> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error || !data.user) {
    return fail(error?.message ?? "Email atau kata sandi salah.");
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role, account_status")
    .eq("id", data.user.id)
    .single();

  return ok({
    userId: data.user.id,
    role: profile?.role ?? "plogger",
    accountStatus: profile?.account_status ?? "active",
  });
}

export async function registerWithPassword(
  input: z.input<typeof registerSchema>,
): Promise<ActionResult<{ userId: string; role: string; accountStatus: "active" | "pending" }>> {
  const parsed = registerSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: {
        full_name: parsed.data.fullName,
        role: parsed.data.role,
      },
    },
  });

  if (error || !data.user) {
    return fail(error?.message ?? "Gagal mendaftar akun.");
  }

  return ok({
    userId: data.user.id,
    role: parsed.data.role,
    accountStatus: parsed.data.role === "plogger" ? "active" : "pending",
  });
}

export async function getGoogleOAuthUrl(
  input: z.input<typeof oauthSchema>,
): Promise<ActionResult<{ url: string }>> {
  const parsed = oauthSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const supabase = await createClient();
  const callbackUrl = new URL(parsed.data.redirectTo);
  callbackUrl.searchParams.set("role", parsed.data.role);

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: callbackUrl.toString(),
    },
  });

  if (error || !data.url) {
    return fail(error?.message ?? "Gagal memulai Google Sign-In.");
  }

  return ok({ url: data.url });
}

export async function exchangeOAuthCode(
  code: string,
  nextPath?: string,
): Promise<ActionResult<{ redirectPath: string }>> {
  if (!code || code.trim().length === 0) {
    return fail("Kode OAuth tidak valid.");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return fail(error?.message ?? "Gagal memverifikasi sesi Google OAuth.");
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role, account_status")
    .eq("id", data.user.id)
    .single();

  if (profile?.account_status === "pending") {
    return ok({ redirectPath: "/pending-approval" });
  }

  const defaultByRole: Record<string, string> = {
    plogger: "/home",
    operator: "/operator",
    partner: "/partner",
    admin: "/admin",
  };

  return ok({
    redirectPath: nextPath
      ? sanitizeNextPath(nextPath)
      : defaultByRole[profile?.role ?? "plogger"] ?? "/home",
  });
}

export async function logout(): Promise<ActionResult<{ signedOut: boolean }>> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signOut();
  if (error) return fail(error.message);
  return ok({ signedOut: true });
}

export async function requestPasswordReset(
  input: z.input<typeof resetPasswordSchema>,
): Promise<ActionResult<{ sent: boolean }>> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) return fail(firstZodError(parsed.error));

  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: parsed.data.redirectTo,
  });

  if (error) return fail(error.message);
  return ok({ sent: true });
}

export async function getCurrentProfile(): Promise<ActionResult<UserProfileRow>> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return fail("Belum login.");

  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("id", user.id)
    .single();

  if (error || !data) return fail(error?.message ?? "Profil tidak ditemukan.");
  return ok(data);
}
