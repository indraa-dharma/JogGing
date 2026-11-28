import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database.types";
import type { UserRole } from "@/lib/supabase/middleware";
import type { ZodError } from "zod";

export type ActionResult<T> = {
  data: T | null;
  error: string | null;
};

export function ok<T>(data: T): ActionResult<T> {
  return { data, error: null };
}

export function fail<T = never>(message: string): ActionResult<T> {
  return { data: null, error: message };
}

export function firstZodError(err: ZodError): string {
  return err.issues[0]?.message ?? "Input tidak valid";
}

export type UserProfileRow = Database["public"]["Tables"]["users"]["Row"];

export async function requireActiveUser(allowedRoles?: UserRole[]) {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return { supabase, user: null, profile: null, error: "Sesi tidak valid. Silakan login kembali." };
  }

  const { data: profile, error: profileError } = await supabase
    .from("users")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profileError || !profile) {
    return { supabase, user: null, profile: null, error: "Profil pengguna tidak ditemukan." };
  }

  if (profile.account_status !== "active") {
    return {
      supabase,
      user: null,
      profile: null,
      error:
        profile.account_status === "pending"
          ? "Akun Anda masih menunggu persetujuan Super Admin."
          : "Akun Anda sedang dinonaktifkan.",
    };
  }

  if (allowedRoles && !allowedRoles.includes(profile.role as UserRole)) {
    return {
      supabase,
      user: null,
      profile: null,
      error: "Anda tidak memiliki izin untuk aksi ini.",
    };
  }

  return { supabase, user, profile, error: null };
}
