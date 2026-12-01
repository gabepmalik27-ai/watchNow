"use client";

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { FilterChip } from "@/components/ui/FilterChip";
import { Panel } from "@/components/ui/Panel";
import { Skeleton } from "@/components/ui/Skeleton";
import { TextField } from "@/components/ui/TextField";
import type { PreferenceOptions } from "@/lib/preference-options";
import { MOVIE_TYPES, STATED_MAX_PER_LIST } from "@/lib/recommender/constants";
import { EMPTY_PREFERENCES, isEmptyPreferences } from "@/lib/recommender/preferences";
import type { UserPreferences } from "@/types/movie";

/** GET /api/preferences (lib/recommendations.ts → getEditablePreferences). */
type Loaded = {
  preferences: UserPreferences;
  options: PreferenceOptions;
  available: boolean;
};

type Status =
  | { kind: "idle" }
  | { kind: "saving" }
  | { kind: "saved" }
  | { kind: "error"; message: string };

const fold = (name: string) => name.trim().toLowerCase();
const has = (list: readonly string[], name: string) => list.some((n) => fold(n) === fold(name));
const without = (list: readonly string[], name: string) => list.filter((n) => fold(n) !== fold(name));

function sameList(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((name, i) => name === b[i]);
}

function samePreferences(a: UserPreferences, b: UserPreferences): boolean {
  return (
    sameList(a.liked_genres, b.liked_genres) &&
    sameList(a.disliked_genres, b.disliked_genres) &&
    sameList(a.favorite_directors, b.favorite_directors) &&
    sameList(a.favorite_actors, b.favorite_actors) &&
    sameList(a.movie_types, b.movie_types)
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const headingId = useId();
  return (
    <Panel className="flex flex-col gap-4">
      <section aria-labelledby={headingId} className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 id={headingId} className="text-lg font-bold text-text">
            {title}
          </h2>
          <p className="text-sm text-muted">{description}</p>
        </div>
        {children}
      </section>
    </Panel>
  );
}

function ChipGroup({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string;
  options: readonly string[];
  selected: readonly string[];
  onToggle: (name: string) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-col gap-2">
      <h3 className="text-xs font-bold uppercase tracking-widest text-muted">{label}</h3>
      <div className="flex flex-wrap gap-2">
        {options.map((name) => (
          <FilterChip key={name} label={name} selected={has(selected, name)} onClick={() => onToggle(name)} />
        ))}
      </div>
    </div>
  );
}

/** Type-ahead over the pool's names; only names the recommender can match are accepted. */
function PersonPicker({
  id,
  label,
  noun,
  options,
  selected,
  onChange,
}: {
  id: string;
  label: string;
  noun: string;
  options: readonly string[];
  selected: readonly string[];
  onChange: (next: string[]) => void;
}) {
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const listId = `${id}-options`;
  const full = selected.length >= STATED_MAX_PER_LIST;

  function add(event: FormEvent) {
    event.preventDefault();
    const name = draft.trim();
    if (!name) return;
    const match = options.find((option) => fold(option) === fold(name));
    if (!match) {
      setError(`We couldn't find a ${noun} called "${name}" in the catalog. Pick a name from the suggestions.`);
      return;
    }
    if (has(selected, match)) {
      setError(`${match} is already on your list.`);
      return;
    }
    onChange([...selected, match]);
    setDraft("");
    setError(null);
  }

  return (
    <div className="flex flex-col gap-4">
      <form onSubmit={add} className="flex flex-col gap-2 tablet:flex-row tablet:items-start">
        <div className="flex-1">
          <TextField
            id={id}
            label={label}
            list={listId}
            value={draft}
            autoComplete="off"
            disabled={full}
            placeholder={full ? `You've added the most (${STATED_MAX_PER_LIST})` : `Start typing a ${noun}'s name`}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError(null);
            }}
            error={error}
          />
          <datalist id={listId}>
            {options.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </div>
        <button
          type="submit"
          disabled={full || !draft.trim()}
          className="min-h-12 rounded-xl border border-border bg-raised px-6 text-sm font-semibold text-text transition-colors hover:border-electric disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric tablet:mt-8"
        >
          Add
        </button>
      </form>
      {selected.length > 0 ? (
        <ul className="flex flex-wrap gap-2" aria-label={`Your ${label.toLowerCase()}`}>
          {selected.map((name) => (
            <li
              key={name}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-electric bg-electric/15 pl-4 text-sm font-medium text-text"
            >
              {name}
              <button
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => onChange(without(selected, name))}
                className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
              >
                <span aria-hidden="true">×</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">None yet.</p>
      )}
    </div>
  );
}

const HOW_IT_WORKS: { title: string; body: string }[] = [
  {
    title: "A head start",
    body: "Each thing you pick counts like a couple of movies you liked, so your picks feel like you before you've rated much.",
  },
  {
    title: "Your ratings take over",
    body: "The more you rate in an area, the less these matter there. What you actually watch and rate always wins.",
  },
  {
    title: "Skips are soft",
    body: "\u201cI'd rather skip\u201d pushes a genre down, not out, so a standout in it can still reach you.",
  },
];

/** What preferences are for and how they mix with ratings; a welcome line the first time. */
function PreferencesExplainer({ firstTime }: { firstTime: boolean }) {
  return (
    <Panel className="flex flex-col gap-4">
      <section aria-labelledby="preferences-how-heading" className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 id="preferences-how-heading" className="text-lg font-bold text-text">
            {firstTime ? "Tell us what you like" : "How preferences work"}
          </h2>
          <p className="max-w-2xl text-sm text-muted">
            {firstTime
              ? "Nothing here yet. Choose a few genres, kinds of movies or people below and save. It takes about a minute, and you can change it any time."
              : "These guide your recommendations on For You, Home and Recommend. Change them any time."}
          </p>
        </div>
        <ul className="grid gap-4 tablet:grid-cols-3">
          {HOW_IT_WORKS.map((point) => (
            <li key={point.title} className="flex flex-col gap-1 rounded-xl border border-border bg-midnight p-4">
              <span className="text-sm font-semibold text-text">{point.title}</span>
              <span className="text-sm text-muted">{point.body}</span>
            </li>
          ))}
        </ul>
      </section>
    </Panel>
  );
}

/**
 * For You → Preferences: what the user *says* they like, saved to
 * public.user_preferences. The recommender (lib/recommender/preferences.ts)
 * counts each entry as two pretend movies, so it nudges picks while the user
 * has few ratings in that area and fades as real ratings take over.
 */
export function ForYouPreferences() {
  const router = useRouter();
  const statusId = useId();
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<UserPreferences>(EMPTY_PREFERENCES);
  const [status, setStatus] = useState<Status>({ kind: "idle" });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/preferences", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) throw new Error();
        const loaded = (await response.json()) as Loaded;
        if (cancelled) return;
        setData(loaded);
        setDraft(loaded.preferences);
      })
      .catch(() => {
        if (!cancelled) setLoadError("Couldn't load your preferences. Reload the page to try again.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadError) {
    return (
      <p role="alert" className="text-sm text-danger">
        <span aria-hidden="true">⚠ </span>
        {loadError}
      </p>
    );
  }

  if (!data) {
    return (
      <div className="flex flex-col gap-4" role="status" aria-label="Loading your preferences">
        {Array.from({ length: 3 }, (_, i) => (
          <Skeleton key={i} className="h-40 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (!data.available) {
    return (
      <Panel>
        <p className="text-sm text-muted">
          Preferences aren&rsquo;t set up on this database yet (migration 0007_user_preferences.sql hasn&rsquo;t been run).
        </p>
      </Panel>
    );
  }

  const saved = data.preferences;
  const dirty = !samePreferences(draft, saved);

  function update(next: UserPreferences) {
    setDraft(next);
    setStatus({ kind: "idle" });
  }

  // A genre is liked, disliked or neither: choosing one side clears the other.
  function toggleGenre(side: "liked_genres" | "disliked_genres", genre: string) {
    const other = side === "liked_genres" ? "disliked_genres" : "liked_genres";
    if (has(draft[side], genre)) {
      update({ ...draft, [side]: without(draft[side], genre) });
    } else if (draft[side].length < STATED_MAX_PER_LIST) {
      update({ ...draft, [side]: [...draft[side], genre], [other]: without(draft[other], genre) });
    }
  }

  function toggleType(type: string) {
    update({
      ...draft,
      movie_types: has(draft.movie_types, type) ? without(draft.movie_types, type) : [...draft.movie_types, type],
    });
  }

  async function save() {
    setStatus({ kind: "saving" });
    try {
      const response = await fetch("/api/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      if (!response.ok) throw new Error();
      const { preferences } = (await response.json()) as { preferences: UserPreferences };
      setData((current) => (current ? { ...current, preferences } : current));
      setDraft(preferences);
      setStatus({ kind: "saved" });
      // Re-score For You's server-rendered picks with the new preferences.
      router.refresh();
    } catch {
      setStatus({ kind: "error", message: "Couldn't save your preferences. Please try again." });
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <PreferencesExplainer firstTime={isEmptyPreferences(saved)} />

      <Section title="Genres" description="Pick what you like and what you'd rather skip. A genre can only be on one side.">
        <ChipGroup
          label="I like"
          options={data.options.genres}
          selected={draft.liked_genres}
          onToggle={(genre) => toggleGenre("liked_genres", genre)}
        />
        <ChipGroup
          label="I'd rather skip"
          options={data.options.genres}
          selected={draft.disliked_genres}
          onToggle={(genre) => toggleGenre("disliked_genres", genre)}
        />
      </Section>

      <Section title="Kinds of movies" description="Broader tastes that cut across genres.">
        <ChipGroup label="I enjoy" options={MOVIE_TYPES} selected={draft.movie_types} onToggle={toggleType} />
      </Section>

      <Section title="People" description={`Directors and actors whose movies you tend to like (up to ${STATED_MAX_PER_LIST} each).`}>
        <PersonPicker
          id="pref-directors"
          label="Favorite directors"
          noun="director"
          options={data.options.directors}
          selected={draft.favorite_directors}
          onChange={(favorite_directors) => update({ ...draft, favorite_directors })}
        />
        <PersonPicker
          id="pref-actors"
          label="Favorite actors"
          noun="actor"
          options={data.options.actors}
          selected={draft.favorite_actors}
          onChange={(favorite_actors) => update({ ...draft, favorite_actors })}
        />
      </Section>

      <div className="flex flex-wrap items-center gap-4">
        <button
          type="button"
          onClick={save}
          disabled={!dirty || status.kind === "saving"}
          aria-describedby={statusId}
          className="min-h-11 rounded-full bg-electric px-6 text-sm font-semibold text-text transition-colors hover:bg-soft-blue disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight"
        >
          {status.kind === "saving" ? "Saving…" : "Save preferences"}
        </button>
        {dirty && status.kind !== "saving" ? (
          <button
            type="button"
            onClick={() => update(saved)}
            className="min-h-11 rounded-full px-4 text-sm font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
          >
            Discard changes
          </button>
        ) : null}
        <p id={statusId} role="status" aria-live="polite" className="text-sm">
          {status.kind === "saved" ? (
            <span className="text-text">
              <span aria-hidden="true">✓ </span>Saved. Your picks now take these into account.
            </span>
          ) : status.kind === "error" ? (
            <span className="text-danger">
              <span aria-hidden="true">⚠ </span>
              {status.message}
            </span>
          ) : dirty ? (
            <span className="text-muted">You have unsaved changes.</span>
          ) : null}
        </p>
      </div>
    </div>
  );
}
