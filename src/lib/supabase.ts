import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { getSupabaseAdmin } from "./supabase/admin";

let _publicClient: SupabaseClient | null = null;

export const isSupabaseConfigured = Boolean(
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)
);

/**
 * Cliente público anônimo do Supabase (sujeito às políticas RLS de `anon`).
 */
export function getSupabase(): SupabaseClient | null {
  if (_publicClient) return _publicClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    return null;
  }

  _publicClient = createClient(url, anonKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  return _publicClient;
}

/**
 * Cliente privilegiado (service_role) exclusivo do servidor.
 */
export function getServiceRoleClient(): SupabaseClient | null {
  return getSupabaseAdmin();
}
