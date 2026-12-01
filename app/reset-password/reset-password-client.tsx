"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Panel } from "@/components/ui/Panel";
import { TextField } from "@/components/ui/TextField";
import { DEFAULT_AFTER_LOGIN } from "@/lib/safe-next";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

/** Same minimum as sign-up (app/login). */
const MIN_PASSWORD = 8;

const PRIMARY =
  "mt-2 inline-flex min-h-11 items-center justify-center rounded-full bg-electric px-6 text-sm font-semibold text-text transition-colors hover:bg-soft-blue disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-panel";

type Errors = Partial<Record<"password" | "confirm", string>>;

export function ResetPasswordClient({ signedIn }: { signedIn: boolean }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const next: Errors = {};
    if (password.length < MIN_PASSWORD) next.password = `Use at least ${MIN_PASSWORD} characters.`;
    if (confirm !== password) next.confirm = "The passwords don't match.";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    setSubmitting(true);
    const { error } = await getSupabaseBrowser().auth.updateUser({ password });
    if (error) {
      const lower = error.message.toLowerCase();
      setFormError(
        lower.includes("different from the old")
          ? "Choose a password you haven't used here before."
          : lower.includes("session")
            ? "Your reset link has expired. Request a new one."
            : "We couldn't update your password. Try again in a moment.",
      );
      setSubmitting(false);
      return;
    }
    router.replace(DEFAULT_AFTER_LOGIN);
    router.refresh();
  }

  return (
    <main className="pb-16 pt-8">
      <PageContainer className="flex justify-center">
        <Panel className="flex w-full max-w-md flex-col gap-6">
          {signedIn ? (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="text-2xl font-bold text-text">Choose a new password</h1>
                <p className="text-sm text-muted">You&rsquo;ll stay signed in on this device.</p>
              </div>
              <form noValidate onSubmit={handleSubmit} aria-busy={submitting} className="flex flex-col gap-4">
                <TextField
                  id="new-password"
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  hint={`At least ${MIN_PASSWORD} characters.`}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  error={errors.password}
                />
                <TextField
                  id="confirm-password"
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  error={errors.confirm}
                />
                {formError ? (
                  <p role="alert" className="rounded-xl border border-danger px-4 py-2 text-sm text-danger">
                    {formError}
                  </p>
                ) : null}
                <button type="submit" disabled={submitting} className={PRIMARY}>
                  {submitting ? "Saving…" : "Save new password"}
                </button>
              </form>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <h1 className="text-2xl font-bold text-text">This link isn&rsquo;t valid anymore</h1>
                <p className="text-sm text-muted">
                  Reset links expire after an hour and work once. Request a new one and open it in this browser.
                </p>
              </div>
              <Link href="/forgot-password" className={PRIMARY}>
                Request a new link
              </Link>
            </>
          )}
        </Panel>
      </PageContainer>
    </main>
  );
}
