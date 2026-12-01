"use client";

import { useActionState } from "react";
import Link from "next/link";
import { Field, FormError, inputClassName } from "@/components/ui/form";
import { SubmitButton } from "@/components/ui/SubmitButton";
import { signup } from "../actions";

export function SignupForm({ initialError }: { initialError?: string }) {
  const [state, formAction] = useActionState(signup, undefined);
  const displayError = state?.error ?? initialError;

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <h2 className="text-lg font-medium text-zinc-900 dark:text-zinc-50">Create account</h2>

      {displayError ? (
        <div aria-live="polite">
          <FormError message={displayError} />
        </div>
      ) : null}

      <Field label="Full name">
        <input
          name="full_name"
          type="text"
          required
          autoComplete="name"
          defaultValue={state?.fullName ?? ""}
          className={inputClassName}
        />
      </Field>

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
          minLength={6}
          autoComplete="new-password"
          className={inputClassName}
        />
      </Field>

      <div className="mt-1 flex flex-col">
        <SubmitButton>Sign up</SubmitButton>
      </div>

      <p className="text-center text-sm text-zinc-500">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-zinc-900 underline dark:text-zinc-50">
          Log in
        </Link>
      </p>
    </form>
  );
}
