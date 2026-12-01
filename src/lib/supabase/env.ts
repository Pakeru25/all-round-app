export class SupabaseConfigError extends Error {
  constructor(message = "Authentication service is not configured properly.") {
    super(message);
    this.name = "SupabaseConfigError";
  }
}

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

/**
 * Reads and trims the public Supabase config, returning null when missing or
 * invalid (e.g. CI builds without real env vars or malformed URLs).
 */
export function getSupabaseConfig(): SupabaseConfig | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;

  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
  } catch {
    return null;
  }

  return { url, anonKey };
}

/**
 * Returns validated Supabase config or throws `SupabaseConfigError`.
 */
export function requireSupabaseConfig(): SupabaseConfig {
  const config = getSupabaseConfig();
  if (!config) {
    throw new SupabaseConfigError(
      "Supabase is not configured. Check NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.",
    );
  }
  return config;
}
