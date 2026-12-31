import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { resolveOrCreateMemberForAuthUser } from "@/lib/auth";

interface PendingCookie {
  name: string;
  value: string;
  options: CookieOptions;
}

function applyCookies(
  response: NextResponse,
  cookiesToApply: PendingCookie[],
  isSecure: boolean
) {
  cookiesToApply.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, {
      ...options,
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
    });
  });
  return response;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const rawNext = requestUrl.searchParams.get("next") || "/";

  // Proteção contra Open Redirect: permite apenas caminhos relativos internos
  const safeNext =
    rawNext.startsWith("/") &&
    !rawNext.startsWith("//") &&
    !rawNext.includes("://") &&
    !rawNext.includes("\\")
      ? rawNext
      : "/";

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=missing_code", requestUrl.origin)
    );
  }

  const supabaseUrl =
    process.env["NEXT_PUBLIC_SUPABASE_URL"] || process.env["SUPABASE_URL"];
  const supabaseAnonKey =
    process.env["NEXT_PUBLIC_SUPABASE_ANON_KEY"] ||
    process.env["SUPABASE_ANON_KEY"];

  if (!supabaseUrl || !supabaseAnonKey) {
    return NextResponse.redirect(
      new URL("/login?error=server_config", requestUrl.origin)
    );
  }

  const pendingCookies: PendingCookie[] = [];
  const isSecure =
    requestUrl.protocol === "https:" || process.env.NODE_ENV === "production";

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value, options }) => {
          pendingCookies.push({ name, value, options });
        });
      },
    },
  });

  const { data, error } = await supabase.auth.exchangeCodeForSession(code);
  if (error || !data.user) {
    return applyCookies(
      NextResponse.redirect(
        new URL("/login?error=oauth_failed", requestUrl.origin)
      ),
      pendingCookies,
      isSecure
    );
  }

  try {
    const member = await resolveOrCreateMemberForAuthUser(data.user);
    if (!member) {
      await supabase.auth.signOut();
      return applyCookies(
        NextResponse.redirect(
          new URL("/login?error=account_inactive", requestUrl.origin)
        ),
        pendingCookies,
        isSecure
      );
    }
  } catch {
    return applyCookies(
      NextResponse.redirect(
        new URL("/login?error=profile_sync_failed", requestUrl.origin)
      ),
      pendingCookies,
      isSecure
    );
  }

  return applyCookies(
    NextResponse.redirect(new URL(safeNext, requestUrl.origin)),
    pendingCookies,
    isSecure
  );
}
