import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/types/database.types";

export type UserRole = "plogger" | "operator" | "partner" | "admin";
export type AccountStatus = "active" | "pending" | "suspended";

const PUBLIC_PATHS = ["/welcome", "/login", "/register", "/auth/callback"];
const PENDING_PATH = "/pending-approval";

const ROLE_HOME: Record<UserRole, string> = {
  plogger: "/home",
  operator: "/operator",
  partner: "/partner",
  admin: "/admin",
};

const ROLE_ALLOWED_PREFIXES: Record<UserRole, string[]> = {
  plogger: ["/home", "/map", "/tracker", "/leaderboard", "/community", "/profile"],
  operator: ["/operator"],
  partner: ["/partner"],
  admin: ["/admin"],
};

function matchesPrefix(pathname: string, prefixes: string[]): boolean {
  return prefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function redirectWithCookies(
  request: NextRequest,
  targetPath: string,
  baseResponse: NextResponse,
): NextResponse {
  const url = request.nextUrl.clone();
  url.pathname = targetPath;
  const redirectResponse = NextResponse.redirect(url);
  baseResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  // Always verify session with Supabase Auth server via getUser() (never trust getSession() cookie claims)
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;

  // API routes return JSON 401/403 directly instead of HTML redirects
  if (pathname.startsWith("/api/")) {
    return response;
  }

  const isPublic = matchesPrefix(pathname, PUBLIC_PATHS);

  if (!user) {
    if (isPublic || pathname === "/") {
      return response;
    }
    return redirectWithCookies(request, "/login", response);
  }

  const { data: profile } = await supabase
    .from("users")
    .select("role, account_status")
    .eq("id", user.id)
    .single();

  if (!profile) {
    if (pathname === "/login") return response;
    return redirectWithCookies(request, "/login", response);
  }

  const role = profile.role as UserRole;
  const status = profile.account_status as AccountStatus;

  if (status === "pending") {
    if (pathname === PENDING_PATH) return response;
    return redirectWithCookies(request, PENDING_PATH, response);
  }

  if (status === "suspended") {
    if (pathname === "/login") return response;
    return redirectWithCookies(request, "/login", response);
  }

  // Active user hitting auth/pending/root pages goes straight to their role dashboard
  if (isPublic || pathname === PENDING_PATH || pathname === "/") {
    return redirectWithCookies(request, ROLE_HOME[role], response);
  }

  // Enforce strict RBAC route boundaries across all 4 roles
  const allowedPrefixes = ROLE_ALLOWED_PREFIXES[role];
  if (!matchesPrefix(pathname, allowedPrefixes)) {
    return redirectWithCookies(request, ROLE_HOME[role], response);
  }

  return response;
}
