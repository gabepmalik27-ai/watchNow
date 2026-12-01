import { EndlessCatalogRow } from "@/components/movie/EndlessCatalogRow";
import { PageContainer } from "@/components/layout/PageContainer";
import { HideSeenNote } from "@/components/ui/HideSeenNote";
import { getHomeRows } from "@/lib/catalog";
import { HomeTop } from "./home-top";

// Rebuild the page at most once a day; the catalog is reseeded rarely.
export const revalidate = 86400;

export default async function HomePage() {
  const rows = await getHomeRows();
  // "Top Rated" feeds the hero slideshow for signed-out visitors.
  const topRated = rows.find((row) => row.title === "Top Rated")?.movies ?? [];

  return (
    <main className="flex flex-col gap-12 pb-16">
      <HomeTop topRated={topRated} />

      <PageContainer className="flex flex-col gap-10">
        <HideSeenNote />
        {rows.map((row) => (
          <EndlessCatalogRow
            key={row.title}
            title={row.title}
            initial={row.movies}
            genre={row.genre}
            sort={row.sort}
            respectHideSeen
          />
        ))}
      </PageContainer>
    </main>
  );
}
