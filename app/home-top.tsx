"use client";

import { HomeHero, type HeroSlide } from "@/components/home/HomeHero";
import { PageContainer } from "@/components/layout/PageContainer";
import type { CatalogMovie } from "@/types/movie";
import { HomeRecommendedRow, useHomeRecommendations } from "./home-recommended-row";

/** How many movies the hero slideshow cycles through. */
const HERO_SLIDE_COUNT = 5;

type HomeTopProps = {
  /** Highly rated movies from the server: the slideshow for signed-out visitors and while recommendations load. */
  topRated: CatalogMovie[];
};

/**
 * The top of Home: the hero slideshow and the "Recommended for you" row,
 * sharing one recommendations request. Signed-in users' hero shows their top
 * picks; everyone else (and anyone whose list fails or is empty) sees top-rated movies.
 */
export function HomeTop({ topRated }: HomeTopProps) {
  const recommendations = useHomeRecommendations();

  const personal: HeroSlide[] =
    recommendations.status === "ready"
      ? recommendations.data.results
          .filter((r) => r.movie.backdrop_path)
          .slice(0, HERO_SLIDE_COUNT)
          .map((r) => ({ movie: r.movie, reason: r.reason }))
      : [];
  const fallback: HeroSlide[] = topRated
    .filter((movie) => movie.backdrop_path)
    .slice(0, HERO_SLIDE_COUNT)
    .map((movie) => ({ movie, reason: null }));

  const usePersonal = personal.length > 0;
  const slides = usePersonal ? personal : fallback;

  return (
    <>
      <PageContainer className="pt-6">
        <HomeHero
          // A new set of slides (recommendations replacing trending) starts at slide 1.
          key={usePersonal ? "personal" : "top-rated"}
          slides={slides}
          label={usePersonal ? "Top pick for you" : "Top rated"}
        />
      </PageContainer>
      {recommendations.status === "signed-out" ? null : (
        <PageContainer>
          <HomeRecommendedRow state={recommendations} />
        </PageContainer>
      )}
    </>
  );
}
