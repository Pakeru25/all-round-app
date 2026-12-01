"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Field, FormError, inputClassName } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { login } from "../actions";

export function LoginForm({
  initialError,
  initialMessage,
}: {
  initialError?: string;
  initialMessage?: string;
}) {
  const [state, formAction] = useActionState(login, undefined);
  const displayError = state?.error ?? initialError;
  const displayMessage = state?.error ? undefined : initialMessage;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">Log in</h2>

      {displayMessage ? (
        <p className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">
          {displayMessage}
        </p>
      ) : null}
      {displayError ? (
        <div aria-live="polite">
          <FormError message={displayError} />
        </div>
      ) : null}

      <Field label="Email">
        <input
          name="email"
          type="email"
          required
          autoComplete="email"
          defaultValue={state?.email ?? ""}
          className={inputClassName}
        />
      </Field>

      <Field label="Password">
        <input
          name="password"
          type="password"
          required
          autoComplete="current-password"
          className={inputClassName}
        />
      </Field>

      <div className="mt-1 flex flex-col">
        <SubmitButton>Log in</SubmitButton>
      </div>

      <p className="text-center text-sm text-zinc-500">
        Need an account?{" "}
        <Link href="/signup" className="font-medium text-zinc-900 underline dark:text-zinc-50">
          Sign up
        </Link>
      </p>
    </form>
  );
}
