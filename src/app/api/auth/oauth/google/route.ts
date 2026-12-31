import { NextResponse, type NextRequest } from "next/server";
import { createServerClient, type CookieOptions } from "@supabase/ssr";

interface PendingCookie {
  name: string;
  value: string;
  options: CookieOptions;
}

function getSafeNext(rawNext: string | null): string {
  const value = rawNext || "/";
  if (
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("://") &&
    !value.includes("\\")
  ) {
    return value;
  }
  return "/";
}

/**
 * Inicia o fluxo Google OAuth (PKCE) no servidor usando as variáveis de ambiente em runtime
 * do Cloudflare Worker / servidor, eliminando dependência de NEXT_PUBLIC_* no bundle do navegador.
 */
export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const safeNext = getSafeNext(requestUrl.searchParams.get("next"));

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

  const redirectTo = `${requestUrl.origin}/auth/callback?next=${encodeURIComponent(
    safeNext
  )}`;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      queryParams: {
        prompt: "select_account",
      },
      skipBrowserRedirect: true,
    },
  });

  if (error || !data?.url) {
    return NextResponse.redirect(
      new URL("/login?error=oauth_start_failed", requestUrl.origin)
    );
  }

  const response = NextResponse.redirect(data.url);
  const isSecure =
    requestUrl.protocol === "https:" || process.env.NODE_ENV === "production";

  pendingCookies.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, {
      ...options,
      httpOnly: true,
      sameSite: "lax",
      secure: isSecure,
    });
  });

  return response;
}
