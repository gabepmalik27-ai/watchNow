"use client";

import Link from "next/link";
import { useEffect, useId, useState, type FormEvent } from "react";
import { PageContainer } from "@/components/layout/PageContainer";
import { Skeleton } from "@/components/ui/Skeleton";
import { useAuth } from "@/lib/auth";
import { cx } from "@/lib/cx";

/** Matches the CHECK on public.profiles.display_name. */
const DISPLAY_NAME_MAX = 50;

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-panel";
const PRIMARY_BUTTON = cx(
  "inline-flex min-h-11 items-center justify-center rounded-full bg-electric px-6 text-sm font-semibold text-text transition-colors hover:bg-soft-blue disabled:cursor-not-allowed disabled:opacity-60",
  FOCUS_RING,
);

type SaveStatus = { kind: "idle" } | { kind: "saving" } | { kind: "saved" } | { kind: "error"; message: string };

export function SettingsClient() {
  const { status, displayName } = useAuth();
  const ready = status === "signed-in" && displayName !== null;

  return (
    <main className="pb-16 pt-8">
      <PageContainer>
        <div className="flex max-w-3xl flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-bold text-text">Settings</h1>
            <p className="text-muted">Your profile and how WatchNow shows movies to you.</p>
          </div>
          {ready ? (
            <>
              <ProfilePanel />
              <BrowsingPanel />
            </>
          ) : (
            <div className="flex flex-col gap-8" role="status" aria-label="Loading settings">
              <Skeleton className="h-48 w-full rounded-2xl" />
              <Skeleton className="h-56 w-full rounded-2xl" />
            </div>
          )}
        </div>
      </PageContainer>
    </main>
  );
}

function Panel({ title, id, children }: { title: string; id: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-6 rounded-2xl border border-border bg-panel p-6">
      <h2 id={id} className="text-lg font-bold text-text">
        {title}
      </h2>
      {children}
    </section>
  );
}

function StatusLine({ status }: { status: SaveStatus }) {
  return (
    <p role="status" className={cx("text-sm", status.kind === "error" ? "text-rating" : "text-muted")}>
      {status.kind === "saving" ? "Saving…" : null}
      {status.kind === "saved" ? (
        <>
          <span aria-hidden="true">✓ </span>Saved
        </>
      ) : null}
      {status.kind === "error" ? status.message : null}
    </p>
  );
}

function ProfilePanel() {
  const { user, displayName, updateProfile } = useAuth();
  const [name, setName] = useState(displayName ?? "");
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const inputId = useId();
  const hintId = useId();

  // Keep the field in step if the name loads or changes elsewhere (another tab).
  useEffect(() => {
    if (displayName !== null) setName(displayName);
  }, [displayName]);

  const trimmed = name.trim();
  const invalid = trimmed.length === 0 || trimmed.length > DISPLAY_NAME_MAX;
  const unchanged = trimmed === displayName;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (invalid || unchanged) return;
    setStatus({ kind: "saving" });
    const ok = await updateProfile({ displayName: trimmed });
    setStatus(ok ? { kind: "saved" } : { kind: "error", message: "Couldn't save your name. Please try again." });
  }

  return (
    <Panel title="Profile" id="profile-heading">
      <form onSubmit={save} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <label htmlFor={inputId} className="text-sm font-semibold text-text">
            Display name
          </label>
          <input
            id={inputId}
            value={name}
            maxLength={DISPLAY_NAME_MAX}
            autoComplete="nickname"
            aria-describedby={hintId}
            aria-invalid={trimmed.length === 0}
            onChange={(event) => {
              setName(event.target.value);
              setStatus({ kind: "idle" });
            }}
            className={cx(
              "h-12 w-full max-w-md rounded-xl border border-border bg-midnight px-4 text-text placeholder:text-muted",
              FOCUS_RING,
            )}
          />
          <p id={hintId} className="text-xs text-muted">
            {trimmed.length === 0
              ? "Enter a name (1–50 characters)."
              : "Shown in the header and on For You. 1–50 characters."}
          </p>
        </div>
        {user?.email ? (
          <div className="flex flex-col gap-1">
            <p className="text-sm font-semibold text-text">Email</p>
            <p className="text-sm text-muted">{user.email}</p>
          </div>
        ) : null}
        <div className="flex flex-wrap items-center gap-4">
          <button type="submit" disabled={invalid || unchanged || status.kind === "saving"} className={PRIMARY_BUTTON}>
            Save name
          </button>
          <StatusLine status={status} />
        </div>
      </form>
    </Panel>
  );
}

const SEEN_OPTIONS = [
  {
    hide: false,
    label: "Show them",
    description: "Home and Search browsing include movies you've watched or rated.",
  },
  {
    hide: true,
    label: "Hide them",
    description: "Home's rows and Search browsing leave out movies you've watched or rated. Typing a title in Search still finds them.",
  },
] as const;

function BrowsingPanel() {
  const { hideSeen, updateProfile } = useAuth();
  const [status, setStatus] = useState<SaveStatus>({ kind: "idle" });
  const groupName = useId();

  async function choose(hide: boolean) {
    if (hide === hideSeen) return;
    setStatus({ kind: "saving" });
    const ok = await updateProfile({ hideSeen: hide });
    setStatus(ok ? { kind: "saved" } : { kind: "error", message: "Couldn't save this setting. Please try again." });
  }

  return (
    <Panel title="Browsing" id="browsing-heading">
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-2 text-sm font-semibold text-text">Movies you&rsquo;ve already seen</legend>
        <div className="grid gap-4 tablet:grid-cols-2">
          {SEEN_OPTIONS.map((option) => {
            const selected = option.hide === hideSeen;
            return (
              <label
                key={option.label}
                className={cx(
                  "flex min-h-11 cursor-pointer gap-4 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-electric",
                  selected ? "border-electric bg-raised" : "border-border bg-midnight hover:bg-raised",
                )}
              >
                <input
                  type="radio"
                  name={groupName}
                  checked={selected}
                  onChange={() => choose(option.hide)}
                  className="sr-only"
                />
                <span
                  aria-hidden="true"
                  className={cx(
                    "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs",
                    selected ? "border-electric bg-electric text-text" : "border-border",
                  )}
                >
                  {selected ? "✓" : null}
                </span>
                <span className="flex flex-col gap-1">
                  <span className="text-sm font-semibold text-text">{option.label}</span>
                  <span className="text-xs text-muted">{option.description}</span>
                </span>
              </label>
            );
          })}
        </div>
        <StatusLine status={status} />
        <p className="text-sm text-muted">
          Recommendations never suggest movies you&rsquo;ve seen. To watch one again, open it and choose
          &ldquo;Add to rewatch list&rdquo;; you&rsquo;ll find it under{" "}
          <Link href="/for-you" className={cx("rounded text-soft-blue hover:underline", FOCUS_RING)}>
            For You → Rewatch
          </Link>
          .
        </p>
      </fieldset>
    </Panel>
  );
}
