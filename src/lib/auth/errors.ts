import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { SupabaseConfigError } from "@/lib/supabase/env";

interface ErrorDetails {
  name?: string;
  message: string;
  status?: number;
  code?: string;
  cause?: unknown;
}

const AUTH_CODE_MESSAGES: Record<string, string> = {
  invalid_credentials: "Invalid email or password.",
  email_not_confirmed: "Please confirm your email address before logging in.",
  user_already_exists: "An account with this email already exists.",
  email_exists: "An account with this email already exists.",
  over_request_rate_limit: "Too many attempts. Please wait a moment and try again.",
  over_email_send_rate_limit: "Too many email requests. Please wait a moment and try again.",
  signup_disabled: "New account sign-ups are currently disabled.",
  otp_expired: "This confirmation link has expired. Please request a new one.",
};

const NETWORK_PATTERN =
  /fetch failed|failed to fetch|networkerror|econnrefused|enotfound|etimedout|eai_again|und_err_|socket hang up/i;

function extractDetails(error: unknown): ErrorDetails {
  if (error instanceof Error) {
    const record = error as unknown as Record<string, unknown>;
    return {
      name: error.name,
      message: error.message.trim(),
      status: typeof record.status === "number" ? record.status : undefined,
      code: typeof record.code === "string" ? record.code : undefined,
      cause: record.cause,
    };
  }
  if (typeof error === "object" && error !== null) {
    const record = error as Record<string, unknown>;
    return {
      name: typeof record.name === "string" ? record.name : undefined,
      message: typeof record.message === "string" ? record.message.trim() : "",
      status: typeof record.status === "number" ? record.status : undefined,
      code: typeof record.code === "string" ? record.code : undefined,
      cause: record.cause,
    };
  }
  if (typeof error === "string") {
    return { message: error.trim() };
  }
  return { message: "" };
}

/**
 * Returns true when an auth failure was caused by missing config or a
 * network / upstream outage (such as a paused or starting Supabase project).
 */
export function isNetworkOrConfigAuthError(error: unknown): boolean {
  if (error instanceof SupabaseConfigError) return true;
  if (isAuthRetryableFetchError(error)) return true;

  const details = extractDetails(error);
  if (details.name === "AuthRetryableFetchError") return true;
  if (typeof details.status === "number" && (details.status === 0 || details.status >= 500)) {
    return true;
  }
  if (NETWORK_PATTERN.test(details.message)) return true;

  const causeText =
    details.cause instanceof Error
      ? `${details.cause.name} ${details.cause.message}`
      : typeof details.cause === "string"
        ? details.cause
        : "";
  return NETWORK_PATTERN.test(causeText);
}

/**
 * Maps Supabase Auth, config, and fetch exceptions to clear user-facing errors.
 */
export function formatAuthError(error: unknown): string {
  if (error instanceof SupabaseConfigError) {
    return "Authentication is unavailable: Supabase environment variables are missing or invalid.";
  }

  const details = extractDetails(error);

  if (isNetworkOrConfigAuthError(error)) {
    if (typeof details.status === "number" && details.status >= 500) {
      return `Authentication service is temporarily unavailable (HTTP ${details.status}). If your database was just resumed, wait a moment and try again.`;
    }
    return "Unable to reach the authentication service. The database may still be resuming or unreachable — please wait a moment and try again.";
  }

  if (details.code && details.code in AUTH_CODE_MESSAGES) {
    return AUTH_CODE_MESSAGES[details.code];
  }

  const lower = details.message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return AUTH_CODE_MESSAGES.invalid_credentials;
  }
  if (lower.includes("email not confirmed")) {
    return AUTH_CODE_MESSAGES.email_not_confirmed;
  }
  if (lower.includes("user already registered")) {
    return AUTH_CODE_MESSAGES.user_already_exists;
  }
  if (details.status === 429) {
    return AUTH_CODE_MESSAGES.over_request_rate_limit;
  }

  if (
    !details.message ||
    details.message === "{}" ||
    details.name === "AuthUnknownError" ||
    /unexpected (token|end of json)/i.test(details.message)
  ) {
    return "The authentication service returned an unexpected response. If your database was just resumed, wait a moment and try again.";
  }

  return details.message;
}

/**
 * Logs non-PII diagnostic details on the server for troubleshooting.
 */
export function logAuthError(context: string, error: unknown): void {
  const details = extractDetails(error);
  const cause = details.cause
    ? extractDetails(details.cause)
    : undefined;

  console.error(`[auth:${context}]`, {
    name: details.name,
    status: details.status,
    code: details.code,
    message: details.message || "(empty)",
    cause: cause ? { name: cause.name, code: cause.code, message: cause.message } : undefined,
  });
}
