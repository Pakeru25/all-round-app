import "server-only";

import { redirect, unstable_rethrow } from "next/navigation";
import { formatAuthError, isNetworkOrConfigAuthError, logAuthError } from "@/lib/auth/errors";
import { getSupabaseConfig } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import type { Organization, Profile, Role } from "@/types/database";

export interface SessionContext {
  profile: Profile;
  organization: Organization | null;
}

export type SessionState =
  | { status: "ok"; context: SessionContext }
  | { status: "unauthenticated" }
  | { status: "missing_profile"; userId: string }
  | { status: "error"; message: string };

export const MISSING_PROFILE_MESSAGE =
  "Your account does not have an organization profile configured yet. Ask an owner or administrator to complete your setup.";

export function loginPathForState(state: Exclude<SessionState, { status: "ok" }>): string {
  if (state.status === "missing_profile") {
    return `/login?error=${encodeURIComponent(MISSING_PROFILE_MESSAGE)}`;
  }
  if (state.status === "error") {
    return `/login?error=${encodeURIComponent(state.message)}`;
  }
  return "/login";
}

/**
 * Loads the signed-in user's session, profile, and organization with explicit
 * failure states so callers can distinguish signed-out users from missing
 * profiles or backend outages.
 */
export async function getSessionState(): Promise<SessionState> {
  if (!getSupabaseConfig()) {
    return { status: "unauthenticated" };
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError) {
      if (isNetworkOrConfigAuthError(userError)) {
        logAuthError("session.getUser", userError);
        return { status: "error", message: formatAuthError(userError) };
      }
      return { status: "unauthenticated" };
    }
    if (!user) return { status: "unauthenticated" };

    const { data: profileData, error: profileError } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (profileError) {
      logAuthError("session.profile", profileError);
      return {
        status: "error",
        message:
          "Could not load your user profile. If the database was just resumed, wait a moment and try again.",
      };
    }

    const profile = profileData as Profile | null;
    if (!profile) {
      return { status: "missing_profile", userId: user.id };
    }

    const { data: orgData, error: orgError } = await supabase
      .from("organizations")
      .select("*")
      .eq("id", profile.organization_id)
      .maybeSingle();

    if (orgError) {
      logAuthError("session.organization", orgError);
    }

    const organization = (orgData as Organization | null) ?? null;
    return { status: "ok", context: { profile, organization } };
  } catch (err) {
    unstable_rethrow(err);
    logAuthError("session.unexpected", err);
    return { status: "error", message: formatAuthError(err) };
  }
}

/**
 * Loads the signed-in user's profile (and org). Returns null when there is no
 * session, no profile row yet, or an auth lookup failure. Server Components / actions only.
 */
export async function getSessionContext(): Promise<SessionContext | null> {
  const state = await getSessionState();
  return state.status === "ok" ? state.context : null;
}

/**
 * Server-side guard for pages/actions. Redirects to /login when signed out or
 * missing a profile, and to /dashboard when the role is not permitted.
 */
export async function requireRole(allowed: Role[]): Promise<SessionContext> {
  const state = await getSessionState();
  if (state.status !== "ok") redirect(loginPathForState(state));
  if (!allowed.includes(state.context.profile.role)) redirect("/dashboard");
  return state.context;
}
