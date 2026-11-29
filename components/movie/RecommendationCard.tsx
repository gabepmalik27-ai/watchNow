import { MovieCard } from "@/components/movie/MovieCard";
import type { CatalogMovie } from "@/types/movie";

type RecommendationCardProps = {
  movie: CatalogMovie;
  /** One-line explanation from lib/recommender/explain.ts. */
  reason: string;
};

/** MovieCard plus the reason it was recommended. */
export function RecommendationCard({ movie, reason }: RecommendationCardProps) {
  return (
    <div className="flex flex-col gap-1">
      <MovieCard movie={movie} />
      {reason ? (
        <p className="line-clamp-2 px-1 text-xs font-medium text-soft-blue" title={reason}>
          {reason}
        </p>
      ) : null}
    </div>
  );
}
