import type { Metadata } from "next";
import Link from "next/link";
import { PageContainer } from "@/components/layout/PageContainer";

export const metadata: Metadata = {
  title: "Page not found · WatchNow",
};

const PRIMARY =
  "inline-flex min-h-11 items-center rounded-full bg-electric px-6 text-sm font-semibold text-text transition-colors hover:bg-soft-blue focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-panel";
const SECONDARY =
  "inline-flex min-h-11 items-center rounded-full border border-border px-6 text-sm font-semibold text-text transition-colors hover:border-soft-blue hover:bg-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric focus-visible:ring-offset-2 focus-visible:ring-offset-panel";

/** Any URL that doesn't match a page, and any notFound() call. */
export default function NotFound() {
  return (
    <main className="pb-16 pt-8">
      <PageContainer>
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-panel px-6 py-16 text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-soft-blue">Error 404</p>
          <h1 className="text-2xl font-bold text-text tablet:text-3xl">This scene didn&rsquo;t make the final cut</h1>
          <p className="max-w-md text-sm text-muted tablet:text-base">
            The page you&rsquo;re looking for doesn&rsquo;t exist or has moved. Check the address, or head back and
            find something to watch.
          </p>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            <Link href="/" className={PRIMARY}>
              Go to Home
            </Link>
            <Link href="/search" className={SECONDARY}>
              Search movies
            </Link>
          </div>
        </div>
      </PageContainer>
    </main>
  );
}
