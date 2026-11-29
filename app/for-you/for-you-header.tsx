"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { greetingForHour } from "@/lib/taste-summary";
import { tmdbImageLoader } from "@/lib/tmdb-image";
import type { CatalogMovie } from "@/types/movie";

type ForYouHeaderProps = {
  displayName: string | null;
  /** One line from tasteSummary(). */
  summary: string;
  /** A movie the user loves (or their top pick), shown faintly behind the greeting. */
  backdropMovie: CatalogMovie | null;
};

/** The For You banner: greeting by time of day, the taste summary, a backdrop from a favourite. */
export function ForYouHeader({ displayName, summary, backdropMovie }: ForYouHeaderProps) {
  // The server doesn't know the visitor's clock, so the time-of-day greeting
  // is filled in after mount; "Welcome back" avoids a hydration mismatch.
  const [greeting, setGreeting] = useState("Welcome back");
  useEffect(() => setGreeting(greetingForHour(new Date().getHours())), []);

  return (
    <section className="relative isolate overflow-hidden rounded-2xl border border-border bg-panel">
      {backdropMovie?.backdrop_path ? (
        <Image
          key={backdropMovie.id}
          loader={tmdbImageLoader}
          src={backdropMovie.backdrop_path}
          alt=""
          fill
          priority
          sizes="(min-width: 1440px) 1296px, 100vw"
          className="-z-20 object-cover object-center opacity-60"
        />
      ) : null}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-r from-midnight via-midnight/85 to-midnight/30"
      />
      <div
        aria-hidden="true"
        className="absolute -left-24 -top-24 -z-10 h-72 w-72 rounded-full bg-electric/25 blur-3xl"
      />
      <div className="flex flex-col gap-4 px-6 py-8 tablet:flex-row tablet:items-end tablet:justify-between tablet:px-10 tablet:py-10">
        <div className="flex flex-col gap-2">
          <p className="text-xs font-bold uppercase tracking-widest text-soft-blue">Your movie profile</p>
          <h1 className="text-3xl font-bold text-text tablet:text-4xl">
            {greeting}
            {displayName ? `, ${displayName}` : ""}
          </h1>
          <p className="max-w-xl text-base text-text/85 tablet:text-lg">{summary}</p>
        </div>
        <Link
          href="/recommend"
          className="inline-flex min-h-11 w-fit shrink-0 items-center gap-2 rounded-full border border-white/20 bg-midnight/50 px-6 text-sm font-semibold text-text backdrop-blur transition-colors hover:border-soft-blue hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-midnight"
        >
          Pick for tonight <span aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  );
}
