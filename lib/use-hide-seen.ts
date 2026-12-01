"use client";

import { useCallback } from "react";
import { useAuth } from "@/lib/auth";
import { isSeen } from "@/lib/user-movie-rules";
import { useUserState } from "@/lib/user-state";

/**
 * Settings → "Movies you've already seen": whether to show a movie on Home's
 * rows and in Search browsing. Always true when the setting is off or the
 * visitor is signed out.
 */
export function useSeenFilter(): (movie: { id: number }) => boolean {
  const { status, hideSeen } = useAuth();
  const { getUserMovie } = useUserState();
  const active = status === "signed-in" && hideSeen;
  return useCallback((movie) => !active || !isSeen(getUserMovie(movie.id)), [active, getUserMovie]);
}
