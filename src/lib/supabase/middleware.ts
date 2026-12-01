import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { formatAuthError, isNetworkOrConfigAuthError, logAuthError } from "@/lib/auth/errors";
import { getSupabaseConfig } from "./env";

const PUBLIC_PREFIXES = ["/login", "/signup", "/auth"];

/**
 * Refreshes the Supabase auth session on every request and guards app routes.
 * Invoked from src/proxy.ts (the Next.js 16 replacement for middleware.ts).
 *
 * IMPORTANT: do not run other logic between creating the client and calling
 * `getUser()` — it must revalidate the token with Supabase first.
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const config = getSupabaseConfig();

  // If Supabase isn't configured yet (e.g. a CI build), skip auth gracefully.
  if (!config) {
    return supabaseResponse;
  }

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options),
        );
      },
    },
  });

  let user = null;
  let upstreamError: unknown = null;

  try {
    const { data, error } = await supabase.auth.getUser();
    user = data.user;
    if (error && isNetworkOrConfigAuthError(error)) {
      upstreamError = error;
    }
  } catch (err) {
    upstreamError = err;
  }

  const path = request.nextUrl.pathname;
  const isPublic =
    path === "/" || PUBLIC_PREFIXES.some((p) => path.startsWith(p));

  if (upstreamError) {
    logAuthError("middleware.getUser", upstreamError);
    if (!isPublic) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = "/login";
      redirectUrl.searchParams.set("error", formatAuthError(upstreamError));
      return NextResponse.redirect(redirectUrl);
    }
    return supabaseResponse;
  }

  // Not signed in and trying to reach a protected page -> send to login.
  if (!user && !isPublic) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/login";
    return NextResponse.redirect(redirectUrl);
  }

  // Signed in on an auth page -> send to the dashboard, unless we arrived on
  // /login with an explicit error (e.g. missing profile) to avoid a loop.
  const isLoginWithError =
    path.startsWith("/login") && request.nextUrl.searchParams.has("error");
  if (user && ((path.startsWith("/login") && !isLoginWithError) || path.startsWith("/signup"))) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = "/dashboard";
    return NextResponse.redirect(redirectUrl);
  }

  return supabaseResponse;
}
