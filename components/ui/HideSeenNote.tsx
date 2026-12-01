"use client";

import Link from "next/link";
import { useAuth } from "@/lib/auth";

/**
 * One line saying seen movies are hidden (Settings → Browsing), so a
 * shorter list never looks like missing data. Renders nothing otherwise.
 */
export function HideSeenNote() {
  const { status, hideSeen } = useAuth();
  if (status !== "signed-in" || !hideSeen) return null;
  return (
    <p className="text-sm text-muted">
      Hiding movies you&rsquo;ve seen ·{" "}
      <Link
        href="/settings"
        className="inline-flex min-h-11 items-center rounded font-medium text-soft-blue hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric"
      >
        Change in Settings
      </Link>
    </p>
  );
}
