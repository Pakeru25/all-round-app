"use server";

import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { formatAuthError, logAuthError } from "@/lib/auth/errors";
import { MISSING_PROFILE_MESSAGE } from "@/lib/auth/session";
import { str } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";

export interface AuthActionState {
  error?: string;
  email?: string;
  fullName?: string;
}

async function resolveOrigin(): Promise<string | undefined> {
  const hdrs = await headers();
  const origin = hdrs.get("origin");
  if (origin) return origin;

  const host = hdrs.get("x-forwarded-host") ?? hdrs.get("host");
  if (!host) return undefined;
  const proto = hdrs.get("x-forwarded-proto") ?? "https";
  return `${proto}://${host}`;
}

export async function login(
  _prevState: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const email = str(formData.get("email"));
  const password = String(formData.get("password") ?? "");

  if (!email || !password) {
    return { error: "Please enter both your email and password.", email };
  }

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      logAuthError("login.signInWithPassword", error);
      return { error: formatAuthError(error), email };
    }

    if (!data.user) {
      return { error: "Could not complete sign in. Please try again.", email };
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", data.user.id)
      .maybeSingle();

    if (profileError) {
      logAuthError("login.profileLookup", profileError);
      await supabase.auth.signOut().catch(() => undefined);
      return {
        error:
          "Signed in, but could not load your profile. If the database was just resumed, wait a moment and try again.",
        email,
      };
    }

    if (!profile) {
      await supabase.auth.signOut().catch(() => undefined);
      return { error: MISSING_PROFILE_MESSAGE, email };
    }
  } catch (err) {
    unstable_rethrow(err);
    logAuthError("login.unexpected", err);
    return { error: formatAuthError(err), email };
  }

  revalidatePath("/", "layout");
  redirect("/dashboard");
}

export async function signup(
  _prevState: AuthActionState | undefined,
  formData: FormData,
): Promise<AuthActionState> {
  const fullName = str(formData.get("full_name"));
  const email = str(formData.get("email"));
  const password = String(formData.get("password") ?? "");

  if (!fullName || !email || !password) {
    return { error: "Please complete all required fields.", email, fullName };
  }
  if (password.length < 6) {
    return { error: "Password must be at least 6 characters.", email, fullName };
  }

  let hasSession = false;

  try {
    const supabase = await createClient();
    const origin = await resolveOrigin();

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: origin ? `${origin}/auth/callback` : undefined,
        data: { full_name: fullName },
      },
    });

    if (error) {
      logAuthError("signup.signUp", error);
      return { error: formatAuthError(error), email, fullName };
    }

    hasSession = Boolean(data.session);
  } catch (err) {
    unstable_rethrow(err);
    logAuthError("signup.unexpected", err);
    return { error: formatAuthError(err), email, fullName };
  }

  if (hasSession) {
    revalidatePath("/", "layout");
    redirect("/dashboard");
  }

  redirect(
    "/login?message=" +
      encodeURIComponent("Account created. Check your email to confirm, then log in."),
  );
}
