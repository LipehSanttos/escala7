import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Cria o cliente Supabase no servidor vinculado aos cookies HttpOnly da requisição.
 * Sempre valide o usuário autenticado usando `supabase.auth.getUser()` (nunca `getSession()`).
 */
export async function createSupabaseServerClient(): Promise<SupabaseClient | null> {
  // Garante renderização dinâmica em rotas/layouts protegidos que validam sessão
  const cookieStore = await cookies();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  return createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: "lax",
              secure: process.env.NODE_ENV === "production",
            });
          });
        } catch {
          // Chamado a partir de um Server Component onde set() não é permitido;
          // o refresh de cookies será tratado pelo proxy/route handler.
        }
      },
    },
  });
}
