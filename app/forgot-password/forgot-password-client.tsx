"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Panel } from "@/components/ui/Panel";
import { TextField } from "@/components/ui/TextField";
import { getSupabaseBrowser } from "@/lib/supabase-browser";

const LINK_CLASS =
  "rounded text-sm font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-panel";

type ForgotPasswordClientProps = {
  /** Arrived from an emailed link that was expired or already used. */
  expired: boolean;
};

/**
 * Asks Supabase to email a reset link. The link lands on /auth/confirm,
 * which signs the user in and sends them to /reset-password.
 */
export function ForgotPasswordClient({ expired }: ForgotPasswordClientProps) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const sentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (sent) sentRef.current?.focus();
  }, [sent]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;
    const trimmed = email.trim();
    if (!trimmed) return setError("Enter your email address.");
    if (!/^\S+@\S+\.\S+$/.test(trimmed)) return setError("Enter a valid email address.");
    setError(null);
    setFormError(null);
    setSubmitting(true);
    const redirectTo = `${window.location.origin}/auth/confirm?next=${encodeURIComponent("/reset-password")}`;
    const { error: resetError } = await getSupabaseBrowser().auth.resetPasswordForEmail(trimmed, { redirectTo });
    setSubmitting(false);
    if (resetError) {
      const lower = resetError.message.toLowerCase();
      setFormError(
        lower.includes("rate limit")
          ? "Too many requests. Wait a few minutes and try again."
          : "We couldn't send the email right now. Try again in a moment.",
      );
      return;
    }
    // Same message whether or not an account exists, so this page can't be
    // used to find out who has one.
    setSent(true);
  }

  return (
    <main className="pb-16 pt-8">
      <PageContainer className="flex justify-center">
        <Panel className="flex w-full max-w-md flex-col gap-6">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold text-text">Reset your password</h1>
            <p className="text-sm text-muted">
              Enter the email you signed up with and we&rsquo;ll send you a link to choose a new password.
            </p>
          </div>

          {expired && !sent ? (
            <p role="alert" className="rounded-xl border border-danger px-4 py-2 text-sm text-danger">
              That reset link has expired or was already used. Request a new one below.
            </p>
          ) : null}

          {sent ? (
            <div ref={sentRef} tabIndex={-1} role="status" className="flex flex-col gap-2 focus-visible:outline-none">
              <p className="font-semibold text-text">Check your email</p>
              <p className="text-sm text-muted">
                If an account exists for {email.trim()}, a reset link is on its way. Open it in this browser. It
                expires after an hour.
              </p>
            </div>
          ) : (
            <form noValidate onSubmit={handleSubmit} aria-busy={submitting} className="flex flex-col gap-4">
              <TextField
                id="email"
                label="Email"
                type="email"
                autoComplete="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                error={error}
              />
              {formError ? (
                <p role="alert" className="rounded-xl border border-danger px-4 py-2 text-sm text-danger">
                  {formError}
                </p>
              ) : null}
              <button
                type="submit"
                disabled={submitting}
                className="mt-2 min-h-11 rounded-full bg-electric px-6 text-sm font-semibold text-text transition-colors hover:bg-soft-blue disabled:cursor-wait disabled:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-panel"
              >
                {submitting ? "Sending…" : "Send reset link"}
              </button>
            </form>
          )}

          <Link href="/login" className={`${LINK_CLASS} inline-flex min-h-11 w-fit items-center`}>
            Back to sign in
          </Link>
        </Panel>
      </PageContainer>
    </main>
  );
}
