import { createBrowserClient } from "@supabase/ssr";
import { requireSupabaseConfig } from "./env";

/**
 * Browser-side Supabase client.
 * Created inside event handlers / components at runtime — never at module load —
 * so `next build` never needs live credentials. Uses the public anon key, which
 * is safe to ship to the browser because Row-Level Security enforces access.
 */
export function createClient() {
  const { url, anonKey } = requireSupabaseConfig();
  return createBrowserClient(url, anonKey);
}
