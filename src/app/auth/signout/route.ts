import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";
import { logAuthError } from "@/lib/auth/errors";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { error } = await supabase.auth.signOut();
    if (error) {
      logAuthError("signout.signOut", error);
    }
  } catch (err) {
    unstable_rethrow(err);
    logAuthError("signout.unexpected", err);
  }

  const { origin } = new URL(request.url);
  // 303 so the browser follows with a GET after the POST.
  return NextResponse.redirect(`${origin}/login`, { status: 303 });
}
