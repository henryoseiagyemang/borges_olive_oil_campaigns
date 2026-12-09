import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { publicEnv } from "@/lib/env";

/**
 * Cookie-free anonymous client for PUBLIC data (RLS applies as `anon`).
 * Safe inside "use cache" functions because it never reads request state,
 * so public pages can be cached and shared between visitors.
 */
export function getPublicSupabase() {
  return createClient<Database>(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
