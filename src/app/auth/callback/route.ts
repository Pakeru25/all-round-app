import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { formatAuthError, logAuthError } from "@/lib/auth/errors";
import { createClient } from "@/lib/supabase/server";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) {
    return "/dashboard";
  }
  return raw;
}

function loginErrorRedirect(origin: string, err: unknown): NextResponse {
  return NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent(formatAuthError(err))}`,
  );
}

/**
 * Handles the link Supabase emails for confirmation / magic links by exchanging
 * the one-time code for a session, then redirecting into the app.
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));

  const oauthError = searchParams.get("error_description") ?? searchParams.get("error");
  if (oauthError) {
    logAuthError("callback.queryError", oauthError);
    return loginErrorRedirect(origin, oauthError);
  }

  if (code) {
    try {
      const supabase = await createClient();
      const { error } = await supabase.auth.exchangeCodeForSession(code);
      if (!error) {
        return NextResponse.redirect(`${origin}${next}`);
      }
      logAuthError("callback.exchangeCode", error);
      return loginErrorRedirect(origin, error);
    } catch (err) {
      unstable_rethrow(err);
      logAuthError("callback.unexpected", err);
      return loginErrorRedirect(origin, err);
    }
  }

  return loginErrorRedirect(origin, "Confirmation link is invalid or incomplete. Please try again.");
}
